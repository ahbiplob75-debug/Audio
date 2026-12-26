export type TtsModelId = 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';

export const DEFAULT_TTS_MODEL: TtsModelId = 'gemini-3.8-flash-lite-tts';
export const EXPRESSIVE_TTS_MODEL: TtsModelId = 'gemini-3.8-flash-tts';

export function isRateLimitError(error: unknown): boolean {
  const err = error as {
    status?: number;
    code?: number;
    name?: string;
    message?: string;
    body?: string;
  };
  if (err?.status === 429 || err?.code === 429) return true;
  if (err?.name && /RateLimitError/i.test(err.name)) return true;
  const combined = `${err?.message ?? ''} ${err?.body ?? ''}`;
  return /429|rate limit|too_many_requests|RESOURCE_EXHAUSTED|quota/i.test(combined);
}

export function extractRetryWindow(error: unknown): string | null {
  const err = error as { message?: string; body?: string };
  const combined = `${err?.message ?? ''} ${err?.body ?? ''}`;
  const match = combined.match(/retry in\s+([0-9]+h[0-9]+m[0-9]+s|[0-9]+m[0-9]+s|[0-9]+s)/i);
  return match?.[1] ?? null;
}

export function formatTtsError(error: unknown): { status: number; message: string } {
  const err = error as { status?: number; code?: number; message?: string; body?: string };
  const status =
    typeof err?.status === 'number'
      ? err.status
      : typeof err?.code === 'number' && err.code >= 400 && err.code < 600
      ? err.code
      : 500;
  const raw = err?.message || 'ভয়েস তৈরি করতে সমস্যা হয়েছে।';

  if (/API_KEY_INVALID|API key not valid/i.test(raw) || status === 403) {
    return {
      status: status === 403 ? 403 : 400,
      message: 'সার্ভারে Gemini API কী সঠিক নয় বা অনুমতি নেই। Settings > Secrets প্যানেল যাচাই করুন।',
    };
  }

  if (isRateLimitError(error)) {
    const retryIn = extractRetryWindow(error);
    const retryHint = retryIn ? ` (${retryIn} পরে আবার চেষ্টা করুন)` : '';
    return {
      status: 429,
      message: `আজকের ফ্রি ভয়েস কোটা পূর্ণ হয়ে গেছে${retryHint}। অনুগ্রহ করে "দ্রুত ও বেশি কোটা (Flash Lite)" মডেল ব্যবহার করুন অথবা Settings > Secrets প্যানেলে বিলিং সক্রিয় API কী যুক্ত করুন।`,
    };
  }

  return { status, message: raw };
}
