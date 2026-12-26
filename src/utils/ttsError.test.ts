import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractRetryWindow,
  formatTtsError,
  isRateLimitError,
} from './ttsError';

test('isRateLimitError detects 429 status, name, and body payloads', () => {
  const sdkError = {
    name: 'RateLimitError',
    status: 429,
    message: '429 Rate limit exceeded for model gemini-3.8-flash-tts',
    body: '{"error":{"code":"too_many_requests"}}',
  };
  assert.equal(isRateLimitError(sdkError), true);
  assert.equal(isRateLimitError({ status: 400, message: 'Bad request' }), false);
});

test('extractRetryWindow extracts duration string from Google rate limit error', () => {
  const err = {
    message:
      'Rate limit exceeded for model gemini-3.8-flash-tts (limit: 10 requests per day on Free Tier). Please retry in 19h10m38s or upgrade your tier.',
  };
  assert.equal(extractRetryWindow(err), '19h10m38s');
  assert.equal(extractRetryWindow({ message: 'Unknown error' }), null);
});

test('formatTtsError returns clear Bengali 429 guidance with retry time', () => {
  const formatted = formatTtsError({
    status: 429,
    message:
      'Rate limit exceeded for model gemini-3.8-flash-tts. Please retry in 19h10m38s.',
  });
  assert.equal(formatted.status, 429);
  assert.match(formatted.message, /19h10m38s/);
  assert.match(formatted.message, /Flash Lite/);
  assert.match(formatted.message, /Settings > Secrets/);
});
