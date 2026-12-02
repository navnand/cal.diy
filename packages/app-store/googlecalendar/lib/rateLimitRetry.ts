const RATE_LIMIT_REASONS = new Set(["rateLimitExceeded", "userRateLimitExceeded"]);

/** Waits used between retries of a rate-limited Google call, in milliseconds. */
export const GOOGLE_RETRY_DELAYS_MS = [1000, 2000, 4000];

type GoogleErrorShape = {
  code?: number | string;
  status?: number;
  message?: string;
  errors?: { reason?: string }[];
  response?: { status?: number; data?: { error?: { errors?: { reason?: string }[] } } };
};

/** True when Google refused a call for going over a rate limit (429, or 403 with a rate-limit reason). */
export function isGoogleRateLimit(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as GoogleErrorShape;
  const status = Number(err.code ?? err.status ?? err.response?.status);
  if (status === 429) return true;
  if (status !== 403) return false;
  const reasons = [...(err.errors ?? []), ...(err.response?.data?.error?.errors ?? [])].map((e) => e?.reason);
  return (
    reasons.some((reason) => !!reason && RATE_LIMIT_REASONS.has(reason)) ||
    /rate limit exceeded/i.test(err.message ?? "")
  );
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs a Google call, retrying with growing waits while Google answers with a rate limit. */
export async function withGoogleRateLimitRetry<T>(
  call: () => Promise<T>,
  {
    delaysMs = GOOGLE_RETRY_DELAYS_MS,
    sleep = wait,
  }: { delaysMs?: number[]; sleep?: (ms: number) => Promise<void> } = {}
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      if (attempt >= delaysMs.length || !isGoogleRateLimit(error)) throw error;
      await sleep(delaysMs[attempt] + Math.floor(Math.random() * 250));
    }
  }
}
