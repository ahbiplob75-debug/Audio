import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  ClipboardPaste,
  CornerDownLeft,
  Download,
  FileSpreadsheet,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_STORY_TEXT,
  DEFAULT_STORY_TITLE,
  DEFAULT_STYLE_DIRECTION,
  NARRATION_PRESETS,
  SILVER_BANGLE_IMG,
  VOICE_OPTIONS,
} from '../constants/story';
import {
  estimateTotalDurationSeconds,
  formatBengaliNumber,
  formatDuration,
  parseStoryLines,
  sanitizeFilename,
  type NarrationPace,
  type StoryLine,
} from '../utils/storyParser';
import { base64ToUint8Array } from '../utils/wavEncoder';
import {
  DEFAULT_TTS_MODEL,
  EXPRESSIVE_TTS_MODEL,
  type TtsModelId,
} from '../utils/ttsError';
import { AudioPlayerBar } from './AudioPlayerBar';
import { PWAInstallButton } from './PWAInstallButton';

export interface GeneratedAudioState {
  url: string;
  filename: string;
  sampleRate: number;
  sizeBytes: number;
  mode: 'single' | 'stitched';
  title: string;
  usedModel?: TtsModelId;
  cacheKey?: string;
}

export interface StudioDraftState {
  title: string;
  script: string;
  stylePrompt: string;
  voice: string;
  dialogueVoice: string;
  twoSpeaker: boolean;
  pace: NarrationPace;
  pauseSeconds: number;
  generationMode: 'single' | 'stitched';
  ttsModel: TtsModelId;
}

interface VoiceStudioProps {
  draft: StudioDraftState;
  onChangeDraft: (patch: Partial<StudioDraftState>) => void;
  generatedAudio: GeneratedAudioState | null;
  onGeneratedAudio: (audio: GeneratedAudioState | null) => void;
  isSignedIn: boolean;
  hasActiveSheet: boolean;
  onQuickSaveToSheet: () => void;
  onRequestOpenSheets: () => void;
  isSavingSheet: boolean;
}

interface LineClipState {
  url: string;
  filename: string;
  isLoading: boolean;
  error?: string;
}

function triggerDownload(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const VoiceStudio: React.FC<VoiceStudioProps> = ({
  draft,
  onChangeDraft,
  generatedAudio,
  onGeneratedAudio,
  isSignedIn,
  hasActiveSheet,
  onQuickSaveToSheet,
  onRequestOpenSheets,
  isSavingSheet,
}) => {
  const [activeView, setActiveView] = useState<'editor' | 'lines'>('editor');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [isSpeakingBrowser, setIsSpeakingBrowser] = useState(false);
  const [isRateLimitedError, setIsRateLimitedError] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [lineClips, setLineClips] = useState<Record<string, LineClipState>>({});
  const [playingLineId, setPlayingLineId] = useState<string | null>(null);
  const [lineAudioEl, setLineAudioEl] = useState<HTMLAudioElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const playerSectionRef = useRef<HTMLDivElement | null>(null);

  const lines = useMemo(
    () => parseStoryLines(draft.script, draft.pace),
    [draft.script, draft.pace]
  );

  const dialogueCount = useMemo(
    () => lines.filter((l) => l.kind === 'dialogue').length,
    [lines]
  );

  const estimatedTotal = useMemo(
    () => estimateTotalDurationSeconds(lines, draft.pauseSeconds),
    [lines, draft.pauseSeconds]
  );

  useEffect(() => {
    return () => {
      if (lineAudioEl) {
        lineAudioEl.pause();
      }
    };
  }, [lineAudioEl]);

  const handleApplyPreset = (presetId: (typeof NARRATION_PRESETS)[number]['id']) => {
    const preset = NARRATION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChangeDraft({
      stylePrompt: preset.stylePrompt,
      pauseSeconds: preset.defaultPauseSeconds,
      pace: preset.defaultPace,
    });
  };

  const handleResetDefaultStory = () => {
    onChangeDraft({
      title: DEFAULT_STORY_TITLE,
      script: DEFAULT_STORY_TEXT,
      stylePrompt: DEFAULT_STYLE_DIRECTION,
      pace: 'slow',
      pauseSeconds: 0.9,
      voice: 'Charon',
      dialogueVoice: 'Fenrir',
      twoSpeaker: false,
      generationMode: 'single',
    });
    setErrorMessage(null);
  };

  const handlePasteScript = async () => {
    setErrorMessage(null);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setErrorMessage('ক্লিপবোর্ডে কোনো লেখা পাওয়া যায়নি। প্রথমে গল্পটি কপি করুন অথবা নিচের ঘরে লিখুন।');
        textareaRef.current?.focus();
        return;
      }
      onChangeDraft({ script: text.trim() });
      textareaRef.current?.focus();
    } catch {
      setErrorMessage('ব্রাউজার থেকে সরাসরি পেস্ট করা যায়নি। নিচের ঘরে ক্লিক করে Ctrl+V অথবা চাপ দিয়ে পেস্ট করুন।');
      textareaRef.current?.focus();
    }
  };

  const handleClearScript = () => {
    onChangeDraft({ script: '', title: '' });
    setErrorMessage(null);
    textareaRef.current?.focus();
  };

  const buildDraftCacheKey = () =>
    JSON.stringify({
      text: draft.script.trim(),
      stylePrompt: draft.stylePrompt.trim(),
      voice: draft.voice,
      dialogueVoice: draft.dialogueVoice,
      twoSpeaker: draft.twoSpeaker,
      pace: draft.pace,
      pauseSeconds: draft.pauseSeconds,
      mode: draft.generationMode,
      model: draft.ttsModel,
    });

  const stopBrowserPreview = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeakingBrowser(false);
  };

  const handleBrowserPreview = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setErrorMessage('এই ব্রাউজারে বিনামূল্যে ভয়েস প্রিভিউ (Web Speech) সমর্থিত নয়।');
      return;
    }

    if (isSpeakingBrowser) {
      stopBrowserPreview();
      return;
    }

    const synth = window.speechSynthesis;
    synth.cancel();

    const voices = synth.getVoices();
    const bengaliVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('bn-bd')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('bn')) ||
      null;

    const utterance = new SpeechSynthesisUtterance(
      lines.map((l) => l.text).join('. ')
    );
    utterance.lang = bengaliVoice?.lang || 'bn-BD';
    if (bengaliVoice) {
      utterance.voice = bengaliVoice;
    }
    utterance.rate = draft.pace === 'slow' ? 0.85 : draft.pace === 'dramatic' ? 0.8 : 1.0;
    utterance.pitch = 0.95;
    utterance.onend = () => setIsSpeakingBrowser(false);
    utterance.onerror = () => setIsSpeakingBrowser(false);

    setIsSpeakingBrowser(true);
    synth.speak(utterance);
  };

  const handleGenerateFullAudio = async (autoDownload = false) => {
    if (lines.length === 0) {
      setErrorMessage('ভয়েস তৈরি করার আগে অন্তত একটি লাইন গল্প লিখুন।');
      return;
    }

    const currentKey = buildDraftCacheKey();
    // Reuse already-generated audio for identical inputs to protect Free Tier quota
    if (generatedAudio?.url && generatedAudio.cacheKey === currentKey) {
      if (autoDownload) {
        triggerDownload(generatedAudio.url, generatedAudio.filename);
      } else {
        playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    stopBrowserPreview();
    setIsGenerating(true);
    setErrorMessage(null);
    setFallbackNotice(null);
    setIsRateLimitedError(false);

    try {
      const response = await fetch('/api/tts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: draft.script,
          stylePrompt: draft.stylePrompt,
          voice: draft.voice,
          dialogueVoice: draft.dialogueVoice,
          twoSpeaker: draft.twoSpeaker,
          pace: draft.pace,
          pauseSeconds: draft.pauseSeconds,
          mode: draft.generationMode,
          model: draft.ttsModel,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.audioBase64) {
        if (response.status === 429) {
          setIsRateLimitedError(true);
        }
        throw new Error(
          payload?.error || `ভয়েস তৈরি করতে সমস্যা হয়েছে (${response.status})।`
        );
      }

      // Unary Gemini TTS returns a complete WAV file (RIFF header already present).
      // Stitched mode returns a single server-wrapped WAV file. Never add a WAV header here.
      const bytes = base64ToUint8Array(payload.audioBase64);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const filename = sanitizeFilename(draft.title || DEFAULT_STORY_TITLE, 'wav');

      if (generatedAudio?.url) {
        URL.revokeObjectURL(generatedAudio.url);
      }

      if (typeof payload.fallbackNotice === 'string' && payload.fallbackNotice) {
        setFallbackNotice(payload.fallbackNotice);
      }

      onGeneratedAudio({
        url,
        filename,
        sampleRate: Number(payload.sampleRate) || 24000,
        sizeBytes: bytes.byteLength,
        mode: draft.generationMode,
        title: draft.title || DEFAULT_STORY_TITLE,
        usedModel: payload.usedModel || draft.ttsModel,
        cacheKey: currentKey,
      });

      if (autoDownload) {
        triggerDownload(url, filename);
      } else {
        playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'ভয়েস তৈরি করতে অপ্রত্যাশিত সমস্যা হয়েছে।';
      setErrorMessage(msg);
      playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadAction = () => {
    if (generatedAudio?.url && generatedAudio.cacheKey === buildDraftCacheKey()) {
      triggerDownload(generatedAudio.url, generatedAudio.filename);
      return;
    }
    void handleGenerateFullAudio(true);
  };

  const handlePlayLine = async (line: StoryLine, autoDownload = false) => {
    const existing = lineClips[line.id];

    if (autoDownload && existing?.url) {
      triggerDownload(existing.url, existing.filename);
      return;
    }

    if (!autoDownload && playingLineId === line.id && lineAudioEl) {
      lineAudioEl.pause();
      setPlayingLineId(null);
      return;
    }

    if (existing?.url) {
      if (lineAudioEl) {
        lineAudioEl.pause();
      }
      const audio = new Audio(existing.url);
      setLineAudioEl(audio);
      setPlayingLineId(line.id);
      audio.onended = () => setPlayingLineId(null);
      audio.onerror = () => setPlayingLineId(null);
      await audio.play().catch(() => setPlayingLineId(null));
      return;
    }

    setLineClips((prev) => ({
      ...prev,
      [line.id]: { url: '', filename: '', isLoading: true },
    }));

    try {
      const lineVoice =
        draft.twoSpeaker && line.kind === 'dialogue'
          ? draft.dialogueVoice
          : draft.voice;

      const response = await fetch('/api/tts/line', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: line.text,
          stylePrompt: draft.stylePrompt,
          kind: line.kind,
          voice: lineVoice,
          model: draft.ttsModel,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.audioBase64) {
        throw new Error(payload?.error || 'লাইনটি তৈরি করা যায়নি।');
      }

      const bytes = base64ToUint8Array(payload.audioBase64);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const filename = sanitizeFilename(
        `${draft.title || 'story'}-line-${line.index}`,
        'wav'
      );

      setLineClips((prev) => ({
        ...prev,
        [line.id]: { url, filename, isLoading: false },
      }));

      if (autoDownload) {
        triggerDownload(url, filename);
        return;
      }

      if (lineAudioEl) {
        lineAudioEl.pause();
      }
      const audio = new Audio(url);
      setLineAudioEl(audio);
      setPlayingLineId(line.id);
      audio.onended = () => setPlayingLineId(null);
      await audio.play().catch(() => setPlayingLineId(null));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'অডিও তৈরি ব্যর্থ হয়েছে।';
      setLineClips((prev) => ({
        ...prev,
        [line.id]: { url: '', filename: '', isLoading: false, error: msg },
      }));
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] px-5 py-7 md:px-8 md:py-9">
      {/* Compact story summary strip */}
      <div className="mb-7 grid grid-cols-1 items-center gap-6 border-b border-[#DFE4DE] pb-7 lg:grid-cols-12">
        <div className="flex flex-col justify-center gap-4 lg:col-span-8">
          <div>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#56615B]">
              <span>গ্রাম্য গল্পকথন</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {formatBengaliNumber(lines.length)} লাইন
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {formatBengaliNumber(dialogueCount)}টি সংলাপ
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                আনুমানিক {formatDuration(estimatedTotal)}
              </span>
            </p>
            <label htmlFor="story-title-input" className="sr-only">
              গল্পের শিরোনাম
            </label>
            <input
              id="story-title-input"
              type="text"
              value={draft.title}
              onChange={(e) => onChangeDraft({ title: e.target.value })}
              placeholder="গল্পের শিরোনাম লিখুন"
              className="font-display mt-1.5 w-full border-0 bg-transparent p-0 text-[clamp(1.55rem,2.5vw,2.2rem)] font-bold leading-tight text-[#141816] placeholder:text-[#8E9992] focus:outline-none focus:ring-0"
            />
            <p className="mt-1.5 max-w-[60ch] text-sm leading-relaxed text-[#56615B]">
              বাংলাদেশের গ্রামের গল্প বলার ভঙ্গিতে ধীরে, স্পষ্ট করে ও টানটান আবেগসহ তৈরি করুন—এবং সরাসরি WAV হিসেবে ডাউনলোড করুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleGenerateFullAudio(false)}
              disabled={isGenerating || lines.length === 0}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3D25] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>ভয়েস তৈরি হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>পূর্ণ গল্পের ভয়েস তৈরি করুন</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadAction}
              disabled={isGenerating || lines.length === 0}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#0F5132] bg-white px-5 text-sm font-semibold text-[#0F5132] transition-colors hover:bg-[#0F5132]/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>
                {generatedAudio ? 'WAV ডাউনলোড করুন' : 'ভয়েস তৈরি ও ডাউনলোড (WAV)'}
              </span>
            </button>

            {isSignedIn && hasActiveSheet ? (
              <button
                type="button"
                onClick={onQuickSaveToSheet}
                disabled={isSavingSheet}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#DFE4DE] bg-white px-4 text-sm font-medium text-[#141816] transition-colors hover:bg-[#EFF2EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Save className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
                <span>{isSavingSheet ? 'সেভ হচ্ছে...' : 'Sheets-এ সেভ করুন'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestOpenSheets}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#DFE4DE] bg-white px-4 text-sm font-medium text-[#141816] transition-colors hover:bg-[#EFF2EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
                <span>Google Sheets-এ সংরক্ষণ</span>
              </button>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton className="h-10 text-xs font-semibold" />
              <button
                type="button"
                onClick={handleResetDefaultStory}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium text-[#56615B] transition-colors hover:bg-[#EFF2EE] hover:text-[#141816] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>মূল গল্পে ফিরুন</span>
              </button>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-[#DFE4DE] bg-[#1E1C17] lg:col-span-4">
          {!imgFailed ? (
            <img
              src={SILVER_BANGLE_IMG}
              alt="খেজুর পাটির ওপর পুরনো রূপার বালা ও উল্টানো কাঁসার থালা"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-44 w-full object-cover lg:h-[196px]"
            />
          ) : (
            <div className="flex h-44 w-full items-center justify-center bg-gradient-to-br from-[#2B241A] to-[#141816] text-white/80 lg:h-[196px]">
              <Volume2 className="h-8 w-8" aria-hidden="true" />
            </div>
          )}
        </div>
      </div>

      {/* Fallback notice when auto-switched to Flash Lite */}
      {fallbackNotice && (
        <div
          role="status"
          className="mb-5 rounded-xl border border-[#B7D5C4] bg-[#EFF7F2] px-4 py-3 text-sm text-[#0F5132]"
        >
          {fallbackNotice}
        </div>
      )}

      {/* Error banner + optional free browser speech preview on 429 quota limits */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-6 flex flex-col gap-3 rounded-xl border border-[#F0C8C5] bg-[#FEF3F2] px-4 py-3 text-sm text-[#912018] sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{errorMessage}</span>
          {isRateLimitedError && (
            <button
              type="button"
              onClick={handleBrowserPreview}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#912018]/30 bg-white px-3.5 text-xs font-semibold text-[#912018] transition-colors hover:bg-[#FEE4E2] whitespace-nowrap shrink-0"
            >
              {isSpeakingBrowser ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>প্রিভিউ থামান</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>বিনামূল্যে ব্রাউজারে শুনুন</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Always-visible audio player + direct WAV download section */}
      <div ref={playerSectionRef} className="mb-7">
        {generatedAudio ? (
          <AudioPlayerBar
            audioUrl={generatedAudio.url}
            filename={generatedAudio.filename}
            title={generatedAudio.title}
            sampleRate={generatedAudio.sampleRate}
            modeLabel={
              generatedAudio.mode === 'stitched'
                ? 'লাইন-বাই-লাইন নিখুঁত বিরতি'
                : generatedAudio.usedModel === EXPRESSIVE_TTS_MODEL
                ? 'সিঙ্গেল টেক · Flash TTS'
                : 'সিঙ্গেল টেক · Flash Lite TTS'
            }
            sizeBytes={generatedAudio.sizeBytes}
          />
        ) : (
          <section
            aria-label="অডিও প্লেয়ার ও সরাসরি ডাউনলোড"
            className="flex flex-col gap-4 rounded-xl border border-[#DFE4DE] bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F5132]/10 text-[#0F5132]">
                <Download className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[#141816]">
                  সরাসরি WAV ডাউনলোডের জন্য প্রস্তুত
                </h2>
                <p className="mt-0.5 text-sm text-[#56615B]">
                  “তৈরি ও WAV ডাউনলোড” বাটনে ক্লিক করলেই পুরো গল্পের ভয়েস তৈরি হবে এবং সাথে সাথে ২৪ kHz WAV ফাইল হিসেবে ডাউনলোড হবে।
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadAction}
              disabled={isGenerating || lines.length === 0}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#141816] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F5132] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>তৈরি হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>তৈরি ও WAV ডাউনলোড</span>
                </>
              )}
            </button>
          </section>
        )}
      </div>

      {/* Main 2-column studio grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Script editor / Line breakdown */}
        <section className="lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-[#141816]">
              গল্পের স্ক্রিপ্ট
            </h2>
            <div
              role="tablist"
              aria-label="স্ক্রিপ্ট দেখার ধরন"
              className="flex items-center gap-1 rounded-lg bg-[#EFF2EE] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'editor'}
                onClick={() => setActiveView('editor')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'editor'
                    ? 'bg-white text-[#141816] shadow-sm'
                    : 'text-[#56615B] hover:text-[#141816]'
                }`}
              >
                সম্পাদনা মোড
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'lines'}
                onClick={() => setActiveView('lines')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'lines'
                    ? 'bg-white text-[#141816] shadow-sm'
                    : 'text-[#56615B] hover:text-[#141816]'
                }`}
              >
                লাইনভিত্তিক তালিকা ({formatBengaliNumber(lines.length)})
              </button>
            </div>
          </div>

          {activeView === 'editor' ? (
            <div className="rounded-xl border border-[#DFE4DE] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="story-script-textarea"
                  className="text-xs font-medium text-[#56615B]"
                >
                  প্রতিটি লাইন আলাদা লাইনে রাখুন। উদ্ধৃতি (&quot;...&quot;) লাইনগুলো সংলাপ হিসেবে আলাদাভাবে শনাক্ত হবে।
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handlePasteScript()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#DFE4DE] bg-[#F6F7F5] px-2.5 text-xs font-semibold text-[#141816] transition-colors hover:bg-[#EFF2EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] whitespace-nowrap shrink-0"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5 text-[#0F5132]" aria-hidden="true" />
                    <span>পেস্ট করুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearScript}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#DFE4DE] bg-white px-2.5 text-xs font-medium text-[#56615B] transition-colors hover:bg-[#FEF3F2] hover:text-[#B42318] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>খালি করুন</span>
                  </button>
                </div>
              </div>

              <textarea
                ref={textareaRef}
                id="story-script-textarea"
                rows={12}
                value={draft.script}
                onChange={(e) => onChangeDraft({ script: e.target.value })}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleGenerateFullAudio(false);
                  }
                }}
                className="font-display mt-3 w-full resize-y rounded-lg border border-[#DFE4DE] bg-[#FBFDFB] p-4 text-[17px] leading-[1.9] text-[#141816] focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15"
                placeholder="এখানে আপনার বাংলা গল্প পেস্ট করুন বা লিখুন, তারপর নিচের এন্টার বাটনে চাপ দিন..."
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#56615B]">
                <span>
                  মোট {formatBengaliNumber(lines.length)} লাইন ·{' '}
                  {formatBengaliNumber(lines.reduce((s, l) => s + l.wordCount, 0))} শব্দ
                </span>
                <span className="font-mono-tabular">
                  বিরতিসহ আনুমানিক সময় {formatDuration(estimatedTotal)}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#DFE4DE] pt-4">
                <p className="text-xs text-[#56615B]">
                  কীবোর্ড শর্টকাট: <kbd className="rounded border border-[#DFE4DE] bg-[#F6F7F5] px-1.5 py-0.5 font-mono-tabular text-[11px] text-[#141816]">Ctrl</kbd> + <kbd className="rounded border border-[#DFE4DE] bg-[#F6F7F5] px-1.5 py-0.5 font-mono-tabular text-[11px] text-[#141816]">Enter</kbd>
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleGenerateFullAudio(false)}
                    disabled={isGenerating || lines.length === 0}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B3D25] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>তৈরি হচ্ছে...</span>
                      </>
                    ) : (
                      <>
                        <CornerDownLeft className="h-4 w-4" aria-hidden="true" />
                        <span>এন্টার ও ভয়েস তৈরি</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGenerateFullAudio(true)}
                    disabled={isGenerating || lines.length === 0}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#0F5132] bg-white px-4 text-sm font-semibold text-[#0F5132] transition-colors hover:bg-[#0F5132]/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>তৈরি ও WAV ডাউনলোড</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#DFE4DE] rounded-xl border border-[#DFE4DE] bg-white">
              {lines.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#56615B]">
                  এখনো কোনো লাইন নেই। সম্পাদনা মোডে ফিরে গল্প লিখুন।
                </div>
              ) : (
                lines.map((line) => {
                  const clip = lineClips[line.id];
                  const isPlayingThis = playingLineId === line.id;
                  return (
                    <div
                      key={line.id}
                      className="flex items-start gap-3 p-4 transition-colors hover:bg-[#F8FAF8]"
                    >
                      <span className="font-mono-tabular mt-1 w-6 shrink-0 text-xs font-medium text-[#56615B]">
                        {String(line.index).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-[16px] leading-relaxed text-[#141816]">
                          {line.text}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#56615B]">
                          <span>
                            {line.kind === 'dialogue' ? 'সংলাপ' : 'বর্ণনা'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            ~{line.estimatedSeconds.toFixed(1)}s
                          </span>
                          {line.index < lines.length && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                পরের বিরতি {draft.pauseSeconds.toFixed(1)}s
                              </span>
                            </>
                          )}
                        </p>
                        {clip?.error && (
                          <p className="mt-1.5 text-xs text-[#B42318]">
                            {clip.error}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handlePlayLine(line, false)}
                          disabled={clip?.isLoading}
                          aria-label={`লাইন ${line.index} শুনুন`}
                          title="শুনুন"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFE4DE] bg-white text-[#141816] transition-colors hover:bg-[#EFF2EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:opacity-60"
                        >
                          {clip?.isLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : isPlayingThis ? (
                            <Pause className="h-3.5 w-3.5 text-[#0F5132]" aria-hidden="true" />
                          ) : (
                            <Play className="ml-0.5 h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePlayLine(line, true)}
                          disabled={clip?.isLoading}
                          aria-label={`লাইন ${line.index} WAV ডাউনলোড করুন`}
                          title="এই লাইনের WAV ডাউনলোড করুন"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFE4DE] bg-white text-[#0F5132] transition-colors hover:bg-[#EFF2EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:opacity-60"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>

        {/* Right: Narration Direction Controls */}
        <aside className="lg:col-span-5">
          <h2 className="font-display mb-4 text-xl font-semibold text-[#141816]">
            কণ্ঠ ও বলার ভঙ্গি
          </h2>

          <div className="space-y-6 rounded-xl border border-[#DFE4DE] bg-white p-5">
            {/* Presets */}
            <div>
              <p className="mb-2 text-xs font-semibold text-[#313A35]">
                গল্প বলার ধরন বেছে নিন
              </p>
              <div className="grid grid-cols-1 gap-2">
                {NARRATION_PRESETS.map((preset) => {
                  const active = draft.stylePrompt.trim() === preset.stylePrompt.trim();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset.id)}
                      className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] ${
                        active
                          ? 'border-[#0F5132] bg-[#0F5132]/[0.05] text-[#141816]'
                          : 'border-[#DFE4DE] bg-white text-[#313A35] hover:bg-[#F6F7F5]'
                      }`}
                    >
                      <span className="block text-sm font-semibold">{preset.labelBn}</span>
                      <span className="mt-0.5 block text-xs text-[#56615B]">
                        {preset.descriptionBn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom style direction */}
            <div>
              <label
                htmlFor="style-direction-input"
                className="mb-1.5 block text-xs font-semibold text-[#313A35]"
              >
                বিস্তারিত কণ্ঠ নির্দেশনা
              </label>
              <textarea
                id="style-direction-input"
                rows={3}
                value={draft.stylePrompt}
                onChange={(e) => onChangeDraft({ stylePrompt: e.target.value })}
                className="w-full rounded-lg border border-[#DFE4DE] bg-[#FBFDFB] p-3 text-sm leading-relaxed text-[#141816] focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15"
              />
            </div>

            {/* Voice selector */}
            <div className="grid grid-cols-1 gap-4 border-t border-[#DFE4DE] pt-5">
              <div>
                <label
                  htmlFor="primary-voice-select"
                  className="mb-1.5 block text-xs font-semibold text-[#313A35]"
                >
                  মূল কথকের কণ্ঠ
                </label>
                <select
                  id="primary-voice-select"
                  value={draft.voice}
                  onChange={(e) => onChangeDraft({ voice: e.target.value })}
                  className="h-10 w-full rounded-lg border border-[#DFE4DE] bg-[#FBFDFB] px-3 text-sm text-[#141816] focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nameBn} — {v.toneBn}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-[#F6F7F5] px-3.5 py-2.5 text-sm">
                <span className="font-medium text-[#141816]">
                  সংলাপে আলাদা চরিত্রের কণ্ঠ ব্যবহার করুন
                </span>
                <input
                  type="checkbox"
                  checked={draft.twoSpeaker}
                  onChange={(e) => onChangeDraft({ twoSpeaker: e.target.checked })}
                  className="h-4 w-4 accent-[#0F5132]"
                />
              </label>

              {draft.twoSpeaker && (
                <div>
                  <label
                    htmlFor="dialogue-voice-select"
                    className="mb-1.5 block text-xs font-semibold text-[#313A35]"
                  >
                    সংলাপের চরিত্রের কণ্ঠ
                  </label>
                  <select
                    id="dialogue-voice-select"
                    value={draft.dialogueVoice}
                    onChange={(e) => onChangeDraft({ dialogueVoice: e.target.value })}
                    className="h-10 w-full rounded-lg border border-[#DFE4DE] bg-[#FBFDFB] px-3 text-sm text-[#141816] focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15"
                  >
                    {VOICE_OPTIONS.filter((v) => v.id !== draft.voice).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nameBn}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Pause + Pace + Mode */}
            <div className="space-y-4 border-t border-[#DFE4DE] pt-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="pause-range" className="font-semibold text-[#313A35]">
                    প্রতি লাইনের পর বিরতি
                  </label>
                  <span className="font-mono-tabular font-medium text-[#0F5132]">
                    {draft.pauseSeconds.toFixed(1)} সেকেন্ড
                  </span>
                </div>
                <input
                  id="pause-range"
                  type="range"
                  min={0.3}
                  max={2.4}
                  step={0.1}
                  value={draft.pauseSeconds}
                  onChange={(e) =>
                    onChangeDraft({ pauseSeconds: Number(e.target.value) })
                  }
                  className="h-2 w-full cursor-pointer accent-[#0F5132]"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#313A35]">
                  পড়ার গতি
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#EFF2EE] p-1">
                  {(
                    [
                      { id: 'slow', label: 'ধীর' },
                      { id: 'dramatic', label: 'নাটকীয়' },
                      { id: 'medium', label: 'মাঝারি' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeDraft({ pace: item.id })}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        draft.pace === item.id
                          ? 'bg-white text-[#141816] shadow-sm'
                          : 'text-[#56615B] hover:text-[#141816]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#313A35]">
                  অডিও তৈরির মোড
                </p>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#EFF2EE] p-1">
                  <button
                    type="button"
                    onClick={() => onChangeDraft({ generationMode: 'single' })}
                    className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      draft.generationMode === 'single'
                        ? 'bg-white text-[#141816] shadow-sm'
                        : 'text-[#56615B] hover:text-[#141816]'
                    }`}
                  >
                    সিঙ্গেল টেক (দ্রুত)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeDraft({ generationMode: 'stitched' })}
                    className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      draft.generationMode === 'stitched'
                        ? 'bg-white text-[#141816] shadow-sm'
                        : 'text-[#56615B] hover:text-[#141816]'
                    }`}
                  >
                    লাইন-বাই-লাইন বিরতি
                  </button>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#56615B]">
                  {draft.generationMode === 'single'
                    ? 'পুরো গল্পটি মাত্র ১টি রিকোয়েস্টে রেকর্ড করে সরাসরি WAV দেয় (ফ্রি কোটা বাঁচে)।'
                    : `প্রতিটি লাইন আলাদা রেকর্ড করে — সর্বোচ্চ ১০০ লাইন (${formatBengaliNumber(lines.length)}টি লাইনে ${formatBengaliNumber(lines.length)}টি API রিকোয়েস্ট লাগবে)।`}
                </p>
              </div>

              <div className="border-t border-[#DFE4DE] pt-4">
                <label
                  htmlFor="tts-model-select"
                  className="mb-1.5 block text-xs font-semibold text-[#313A35]"
                >
                  ভয়েস মডেল (কোটা নিয়ন্ত্রণ)
                </label>
                <select
                  id="tts-model-select"
                  value={draft.ttsModel}
                  onChange={(e) =>
                    onChangeDraft({ ttsModel: e.target.value as TtsModelId })
                  }
                  className="h-10 w-full rounded-lg border border-[#DFE4DE] bg-[#FBFDFB] px-3 text-xs font-medium text-[#141816] focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15"
                >
                  <option value={DEFAULT_TTS_MODEL}>
                    দ্রুত ও বেশি কোটা (Flash Lite — ফ্রি ব্যবহারের জন্য সেরা)
                  </option>
                  <option value={EXPRESSIVE_TTS_MODEL}>
                    এক্সপ্রেসিভ ও দ্বৈত কণ্ঠ (Flash — ফ্রি কোটা সীমিত)
                  </option>
                </select>
                <p className="mt-1.5 text-xs leading-relaxed text-[#56615B]">
                  Flash মডেলের দৈনিক কোটা পূর্ণ হলে অ্যাপ স্বয়ংক্রিয়ভাবে Flash Lite দিয়ে ভয়েস তৈরি করার চেষ্টা করবে।
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
};
