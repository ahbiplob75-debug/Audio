import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  buildLineStyleHint,
  buildSingleTakeStyleHint,
  parseStoryLines,
  type NarrationPace,
} from './src/utils/storyParser.ts';
import {
  concatPcmWithPauses,
  detectWavHeader,
  wrapPcmToWav,
} from './src/utils/wavEncoder.ts';
import {
  DEFAULT_TTS_MODEL,
  EXPRESSIVE_TTS_MODEL,
  formatTtsError,
  isRateLimitError,
  type TtsModelId,
} from './src/utils/ttsError.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_VOICES = new Set(['Charon', 'Fenrir', 'Puck', 'Kore', 'Zephyr']);
const ALLOWED_PACES = new Set<NarrationPace>(['slow', 'medium', 'dramatic']);
const ALLOWED_MODELS = new Set<TtsModelId>([
  DEFAULT_TTS_MODEL,
  EXPRESSIVE_TTS_MODEL,
]);
const MAX_SCRIPT_CHARS = 25000;
const MAX_STITCHED_LINES = 100;

// Dedicated v1beta client for Gemini 3.8 TTS models (required on SDK >= 2.31 / 3.x)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const app = express();
app.use(express.json({ limit: '2mb' }));

function validateVoice(value: unknown, fallback = 'Charon'): string {
  return typeof value === 'string' && ALLOWED_VOICES.has(value) ? value : fallback;
}

function validatePace(value: unknown): NarrationPace {
  return typeof value === 'string' && ALLOWED_PACES.has(value as NarrationPace)
    ? (value as NarrationPace)
    : 'slow';
}

function validateModel(value: unknown): TtsModelId {
  return typeof value === 'string' && ALLOWED_MODELS.has(value as TtsModelId)
    ? (value as TtsModelId)
    : DEFAULT_TTS_MODEL;
}

function validatePause(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0.9;
  return Math.min(2.5, Math.max(0.2, num));
}

function stripWavHeaderIfPresent(bytes: Uint8Array): Uint8Array {
  if (detectWavHeader(bytes) && bytes.length > 44) {
    return bytes.subarray(44);
  }
  return bytes;
}

async function createSingleSpeakerTts(params: {
  model: TtsModelId;
  text: string;
  style: string;
  voice: string;
  rawPcm?: boolean;
}) {
  return audioAi.interactions.create({
    model: params.model,
    input: [
      {
        type: 'text',
        text: params.text,
        annotations: [
          {
            type: 'speech_metadata',
            style: params.style,
          },
        ],
      },
    ],
    response_format: params.rawPcm
      ? {
          type: 'audio',
          mime_type: 'audio/l16',
          sample_rate: 24000,
        }
      : { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: params.voice }],
    },
    store: false,
  });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, model: DEFAULT_TTS_MODEL });
});

app.post('/api/tts/generate', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেল থেকে কী যুক্ত করুন।',
    });
    return;
  }

  try {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const stylePrompt =
      typeof req.body?.stylePrompt === 'string' ? req.body.stylePrompt.trim() : '';
    const voice = validateVoice(req.body?.voice, 'Charon');
    const dialogueVoice = validateVoice(req.body?.dialogueVoice, 'Fenrir');
    const twoSpeaker = Boolean(req.body?.twoSpeaker) && dialogueVoice !== voice;
    const pace = validatePace(req.body?.pace);
    const pauseSeconds = validatePause(req.body?.pauseSeconds);
    const mode = req.body?.mode === 'stitched' ? 'stitched' : 'single';
    const requestedModel = validateModel(req.body?.model);

    if (!rawText) {
      res.status(400).json({ error: 'ভয়েস তৈরির জন্য গল্পের লেখা দিন।' });
      return;
    }

    if (rawText.length > MAX_SCRIPT_CHARS) {
      res.status(400).json({ error: 'গল্পটি অনেক বড়। অনুগ্রহ করে ২৫,০০০ অক্ষরের মধ্যে রাখুন।' });
      return;
    }

    const lines = parseStoryLines(rawText, pace);
    if (lines.length === 0) {
      res.status(400).json({ error: 'অন্তত একটি বৈধ লাইন লিখুন।' });
      return;
    }

    const styleHint = buildSingleTakeStyleHint({
      stylePrompt:
        stylePrompt ||
        'প্রমিত নয়, বাংলাদেশের গ্রামের গল্প বলার ভঙ্গিতে পড়ো। ধীরে, স্পষ্ট করে, টানটান আবেগ দিয়ে।',
      pauseSeconds,
      pace,
    });

    const fullJoinedText = lines.map((l) => l.text).join('\n');
    let usedModel: TtsModelId = twoSpeaker ? EXPRESSIVE_TTS_MODEL : requestedModel;
    let usedFallbackNotice: string | undefined;

    // Mode 1: Stitched line-by-line generation for exact silence pauses between every line
    if (mode === 'stitched') {
      if (lines.length > MAX_STITCHED_LINES) {
        res.status(400).json({
          error: 'লাইন-বাই-লাইন মোডে সর্বোচ্চ ১০০টি লাইন সমর্থিত। বড় গল্পের জন্য সিঙ্গেল টেক মোড ব্যবহার করুন।',
        });
        return;
      }

      const pcmChunks: Uint8Array[] = [];
      let lineModel: TtsModelId = requestedModel;
      for (const line of lines) {
        const chosenVoice =
          twoSpeaker && line.kind === 'dialogue' ? dialogueVoice : voice;
        const lineStyle = buildLineStyleHint(line, stylePrompt);

        let interaction;
        try {
          interaction = await createSingleSpeakerTts({
            model: lineModel,
            text: line.text,
            style: lineStyle,
            voice: chosenVoice,
            rawPcm: true,
          });
        } catch (err) {
          if (lineModel === EXPRESSIVE_TTS_MODEL && isRateLimitError(err)) {
            lineModel = DEFAULT_TTS_MODEL;
            usedFallbackNotice =
              'Flash TTS-এর দৈনিক ফ্রি কোটা পূর্ণ হওয়ায় স্বয়ংক্রিয়ভাবে Flash Lite TTS দিয়ে অডিও তৈরি করা হয়েছে।';
            interaction = await createSingleSpeakerTts({
              model: lineModel,
              text: line.text,
              style: lineStyle,
              voice: chosenVoice,
              rawPcm: true,
            });
          } else {
            throw err;
          }
        }

        const base64Audio = interaction.output_audio?.data;
        if (!base64Audio) {
          throw new Error(`লাইন ${line.index}-এর অডিও পাওয়া যায়নি।`);
        }

        const rawBytes = new Uint8Array(Buffer.from(base64Audio, 'base64'));
        pcmChunks.push(stripWavHeaderIfPresent(rawBytes));
      }

      const combinedPcm = concatPcmWithPauses(pcmChunks, 24000, pauseSeconds);
      const wavBytes = wrapPcmToWav(combinedPcm, 24000, 1, 16);
      const wavBase64 = Buffer.from(wavBytes).toString('base64');

      res.json({
        audioBase64: wavBase64,
        mimeType: 'audio/wav',
        sampleRate: 24000,
        mode: 'stitched',
        usedModel: lineModel,
        fallbackNotice: usedFallbackNotice,
        lineCount: lines.length,
        durationEstimateSeconds:
          Math.round((combinedPcm.length / (24000 * 2)) * 10) / 10,
      });
      return;
    }

    // Mode 2 (Default): Unary single-take generation returns a complete RIFF/WAVE file directly.
    // Do NOT add a WAV header here.
    let interaction;
    if (twoSpeaker && lines.some((l) => l.kind === 'dialogue')) {
      const inputBlocks = lines.map((line) => {
        const speakerName = line.kind === 'dialogue' ? 'Dialogue' : 'Narrator';
        const lineStyle = buildLineStyleHint(line, styleHint);
        return {
          type: 'text' as const,
          text: `${speakerName}: ${line.text}`,
          annotations: [
            {
              type: 'speech_metadata' as const,
              speaker: speakerName,
              style: lineStyle,
            },
          ],
        };
      });

      try {
        interaction = await audioAi.interactions.create({
          model: EXPRESSIVE_TTS_MODEL,
          input: inputBlocks,
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: {
              speakers: [
                { speaker: 'Narrator', voice },
                { speaker: 'Dialogue', voice: dialogueVoice },
              ],
            },
          },
          store: false,
        });
      } catch (err) {
        if (isRateLimitError(err)) {
          usedModel = DEFAULT_TTS_MODEL;
          usedFallbackNotice =
            'দ্বৈত কণ্ঠের (Flash TTS) দৈনিক ফ্রি কোটা পূর্ণ হওয়ায় স্বয়ংক্রিয়ভাবে একক কণ্ঠে Flash Lite TTS দিয়ে পুরো গল্পের অডিও তৈরি করা হয়েছে।';
          interaction = await createSingleSpeakerTts({
            model: DEFAULT_TTS_MODEL,
            text: fullJoinedText,
            style: styleHint,
            voice,
          });
        } else {
          throw err;
        }
      }
    } else {
      try {
        interaction = await createSingleSpeakerTts({
          model: usedModel,
          text: fullJoinedText,
          style: styleHint,
          voice,
        });
      } catch (err) {
        if (usedModel === EXPRESSIVE_TTS_MODEL && isRateLimitError(err)) {
          usedModel = DEFAULT_TTS_MODEL;
          usedFallbackNotice =
            'Flash TTS-এর দৈনিক ফ্রি কোটা পূর্ণ হওয়ায় স্বয়ংক্রিয়ভাবে Flash Lite TTS দিয়ে অডিও তৈরি করা হয়েছে।';
          interaction = await createSingleSpeakerTts({
            model: DEFAULT_TTS_MODEL,
            text: fullJoinedText,
            style: styleHint,
            voice,
          });
        } else {
          throw err;
        }
      }
    }

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'ভয়েস মডেল থেকে কোনো অডিও ডেটা পাওয়া যায়নি।' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      sampleRate: 24000,
      mode: 'single',
      usedModel,
      fallbackNotice: usedFallbackNotice,
      lineCount: lines.length,
    });
  } catch (error) {
    console.error('TTS generation error:', error);
    const { status, message } = formatTtsError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/tts/line', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেল থেকে কী যুক্ত করুন।',
    });
    return;
  }

  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const stylePrompt =
      typeof req.body?.stylePrompt === 'string' ? req.body.stylePrompt.trim() : '';
    const kind = req.body?.kind === 'dialogue' ? 'dialogue' : 'narration';
    const voice = validateVoice(req.body?.voice, 'Charon');
    let model = validateModel(req.body?.model);

    if (!text) {
      res.status(400).json({ error: 'লাইনের লেখা খালি রাখা যাবে না।' });
      return;
    }

    const lineHint = buildLineStyleHint(
      { id: 'single', index: 1, text, kind, wordCount: text.split(/\s+/).length, estimatedSeconds: 2 },
      stylePrompt ||
        'প্রমিত নয়, বাংলাদেশের গ্রামের গল্প বলার ভঙ্গিতে পড়ো। ধীরে, স্পষ্ট করে, টানটান আবেগ দিয়ে।'
    );

    let interaction;
    let fallbackNotice: string | undefined;
    try {
      interaction = await createSingleSpeakerTts({
        model,
        text,
        style: lineHint,
        voice,
      });
    } catch (err) {
      if (model === EXPRESSIVE_TTS_MODEL && isRateLimitError(err)) {
        model = DEFAULT_TTS_MODEL;
        fallbackNotice =
          'Flash TTS কোটা পূর্ণ হওয়ায় Flash Lite TTS দিয়ে লাইনটি তৈরি করা হয়েছে।';
        interaction = await createSingleSpeakerTts({
          model,
          text,
          style: lineHint,
          voice,
        });
      } else {
        throw err;
      }
    }

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'এই লাইনের অডিও তৈরি করা যায়নি।' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      sampleRate: 24000,
      usedModel: model,
      fallbackNotice,
    });
  } catch (error) {
    console.error('TTS single-line error:', error);
    const { status, message } = formatTtsError(error);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still emits a WebSocket transport in /@vite/client even when hmr/ws are false,
    // which causes "[vite] Error: WebSocket closed without opened." behind non-WS proxies.
    // Replacing the transport with a no-op also silences SendBeforeConnectError from plugins (e.g. PWA dev SW).
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const startMarker = 'const transport = normalizeModuleRunnerTransport((() => {';
        const endMarker = 'let willUnload = false;';
        const startIdx = result.code.indexOf(startMarker);
        const endIdx = startIdx !== -1 ? result.code.indexOf(endMarker, startIdx) : -1;
        const patched =
          startIdx !== -1 && endIdx !== -1
            ? `${result.code.slice(0, startIdx)}const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {}, async invoke() { return { result: null }; } });\n${result.code.slice(endIdx)}`
            : result.code;
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`GolpoKothok Studio server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
