export type LineKind = 'narration' | 'dialogue';
export type NarrationPace = 'slow' | 'medium' | 'dramatic';

export interface StoryLine {
  id: string;
  index: number;
  text: string;
  kind: LineKind;
  wordCount: number;
  estimatedSeconds: number;
}

export interface VoiceDirection {
  stylePrompt: string;
  pace: NarrationPace;
  pauseSeconds: number;
  voice: string;
  twoSpeaker: boolean;
  dialogueVoice: string;
}

const PACE_WORDS_PER_SECOND: Record<NarrationPace, number> = {
  slow: 1.8,
  dramatic: 1.65,
  medium: 2.35,
};

export function isDialogueLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith('“') && trimmed.endsWith('”')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    trimmed.includes('"') ||
    trimmed.includes('“')
  );
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function estimateLineDurationSeconds(
  wordCount: number,
  pace: NarrationPace,
  kind: LineKind
): number {
  if (wordCount <= 0) return 0;
  const wps = PACE_WORDS_PER_SECOND[pace];
  const base = wordCount / wps;
  const dramaticFactor = kind === 'dialogue' ? 1.15 : 1.0;
  return Math.max(1.2, Math.round(base * dramaticFactor * 10) / 10);
}

export function parseStoryLines(
  rawText: string,
  pace: NarrationPace = 'slow'
): StoryLine[] {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return rawLines.map((text, idx) => {
    const kind: LineKind = isDialogueLine(text) ? 'dialogue' : 'narration';
    const wordCount = countWords(text);
    const estimatedSeconds = estimateLineDurationSeconds(wordCount, pace, kind);
    return {
      id: `line-${idx + 1}`,
      index: idx + 1,
      text,
      kind,
      wordCount,
      estimatedSeconds,
    };
  });
}

export function estimateTotalDurationSeconds(
  lines: StoryLine[],
  pauseSeconds: number
): number {
  if (lines.length === 0) return 0;
  const spoken = lines.reduce((sum, line) => sum + line.estimatedSeconds, 0);
  const pauses = Math.max(0, lines.length - 1) * Math.max(0, pauseSeconds);
  return Math.round((spoken + pauses) * 10) / 10;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function sanitizeFilename(title: string, extension = 'wav'): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 64);
  const base = cleaned || 'golpokothok-story';
  return `${base}.${extension.replace(/^\./, '')}`;
}

export function buildSingleTakeStyleHint(
  direction: Pick<VoiceDirection, 'stylePrompt' | 'pauseSeconds' | 'pace'>
): string {
  const paceCue =
    direction.pace === 'slow'
      ? 'Read slowly and deliberately with clear pauses.'
      : direction.pace === 'dramatic'
      ? 'Read with high suspense and dramatic pacing.'
      : 'Read at a natural storytelling pace.';
  return [
    direction.stylePrompt.trim(),
    `Target pause between each line: roughly ${direction.pauseSeconds.toFixed(1)} seconds.`,
    paceCue,
    'Deliver in authentic rural Bangladeshi colloquial Bengali storytelling tone, not formal news-anchor standard Bengali.',
    'Only speak the exact story lines provided.',
  ]
    .filter(Boolean)
    .join(' ');
}

export function buildLineStyleHint(
  line: StoryLine,
  baseStyle: string
): string {
  const lineCue =
    line.kind === 'dialogue'
      ? 'Deliver this quoted line as expressive rural Bangladeshi character dialogue with raw emotion.'
      : 'Deliver this narration line in an authentic Bangladeshi village storyteller voice, slow and suspenseful.';
  return [baseStyle.trim(), lineCue].filter(Boolean).join(' ');
}

export function formatBengaliNumber(value: number | string): string {
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(value).replace(/\d/g, (digit) => bnDigits[Number(digit)] ?? digit);
}
