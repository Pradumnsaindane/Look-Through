import { assertSafePublicUrl, validatePublicHttpUrl, SsrfBlockedError } from './ssrf.ts';
import { webResearchCache } from './cache.ts';
import type { ContextScrapeRequest, ContextScrapeResponse, NormalizedWebResearchResult } from './types.ts';
import { isIP } from 'node:net';

export const CONTEXT_DEV_BASE_URL = 'https://api.context.dev/v1';
export const DEFAULT_FIRELIES_URL = 'https://fireflies.ai/?&utm_source=google&utm_medium=cpc&utm_campaign=T3_Search_Competitors&utm_campaign_id=22446254537&utm_ad_group_id=182335700541&utm_ad_id=774082026204&utm_term=cluely%20ai&utm_match_type=p&utm_network=g&gad_source=1&gad_campaignid=22446254537&gbraid=0AAAAA-Os34rtfQ7J8GnUOv9R1PqYVqQW4&gclid=Cj0KCQiAz9nYBhDbARIsAHKZyotVpAYfi4aF6xsHSFAI8-ii5XMurhRyjndc9uXj7yjjfLgoFqVkra0aAhDmEALw_wcB';

// NOTE: vercel.json does not set maxDuration and there is no repo runtime config.
// Vercel defaults are plan/runtime dependent (commonly 10s Hobby / 60s Pro). We keep
// a strict 55s total deadline (<= 60s) and never schedule a retry that would exceed it.
// 408 is treated as transient (timeout) and may be retried only when deadline allows.
const REQUEST_TIMEOUT_MS = 60_000;
const TOTAL_DEADLINE_MS = 55_000;
const DEADLINE_BUFFER_MS = 1_500;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_RETRIES = 1; // total retries for transient failures
const MAX_RESPONSE_BYTES = 2_000_000; // 2 MB upstream JSON body cap
const MAX_MARKDOWN_CHARS = 200_000; // prevent oversized markdown in memory/cache/UI

export const FIXED_SHARED_PARAMS = {
  theme: 'light',
  dismissPopups: true,
  settleAnimations: true,
  mainContentOnly: true,
  includeFrames: true,
} as const;

export class WebResearchError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;
  constructor(code: string, message: string, status = 500, details?: unknown) {
    super(message);
    this.name = 'WebResearchError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function getContextDevApiKey(env: NodeJS.ProcessEnv = process.env): string {
  const key = env.CONTEXT_DEV_API_KEY;
  if (!key || !key.trim()) {
    throw new WebResearchError('CONTEXT_DEV_NOT_CONFIGURED', 'Web research is not configured. Add the CONTEXT_DEV_API_KEY on the server.', 503);
  }
  return key.trim();
}

function buildRequest(url: string): ContextScrapeRequest {
  return {
    url,
    formats: { markdown: true },
    sharedParams: { ...FIXED_SHARED_PARAMS },
    zdr: 'enabled',
    maxAgeMs: MAX_AGE_MS,
    timeoutOpts: { milliseconds: REQUEST_TIMEOUT_MS, behavior: 'fail' },
  };
}

function configKey(request: ContextScrapeRequest): string {
  return JSON.stringify({
    f: request.formats,
    s: request.sharedParams,
    z: request.zdr,
    m: request.maxAgeMs,
    t: request.timeoutOpts,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(value: string | null, nowMs = Date.now()): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 10_000);
  const date = Date.parse(value);
  if (!Number.isNaN(date)) return Math.min(Math.max(0, date - nowMs), 10_000);
  return null;
}

type Deadline = { startedAt: number; totalMs: number };

function remainingMs(deadline: Deadline, now = Date.now()): number {
  return deadline.totalMs - (now - deadline.startedAt);
}

function ensureDeadline(deadline: Deadline, nowMs = Date.now(), message = 'The capture timed out before it completed.'): void {
  if (remainingMs(deadline, nowMs) <= DEADLINE_BUFFER_MS) {
    throw new WebResearchError('CONTEXT_DEV_TIMEOUT', message, 504);
  }
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  // Enforce size while reading; do not buffer an unbounded body.
  if (typeof response.body?.getReader === 'function') {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    let text = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          try { await reader.cancel(); } catch { /* ignore */ }
          throw new WebResearchError('CONTEXT_DEV_RESPONSE_TOO_LARGE', 'The capture response was too large to process safely.', 502);
        }
        text += decoder.decode(value, { stream: true });
      }
    }
    text += decoder.decode();
    return text;
  }
  // Fallback (no stream): still enforce via content-length and final size.
  const len = Number(response.headers.get('content-length'));
  if (Number.isFinite(len) && len > maxBytes) {
    throw new WebResearchError('CONTEXT_DEV_RESPONSE_TOO_LARGE', 'The capture response was too large to process safely.', 502);
  }
  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new WebResearchError('CONTEXT_DEV_RESPONSE_TOO_LARGE', 'The capture response was too large to process safely.', 502);
  }
  return text;
}

function isTransientStatus(status: number): boolean {
  // 408 is a timeout; treat consistently as transient when enough deadline remains.
  return status === 408 || status === 429 || status >= 500;
}

function normalizeSuccess(url: string, requestedAt: string, payload: ContextScrapeResponse): NormalizedWebResearchResult {
  const markdown = payload.markdown;
  const requested = markdown?.requested === true;
  const success = markdown?.success === true;
  const data = typeof markdown?.data === 'string' && markdown.data.trim() ? markdown.data : null;
  const errorCode = typeof markdown?.error_code === 'string' ? markdown.error_code : null;
  const message = typeof markdown?.message === 'string' ? markdown.message : null;
  const hasUsableMarkdown = requested && success && !!data;

  let status: NormalizedWebResearchResult['status'] = 'failed';
  if (hasUsableMarkdown) status = 'complete';
  else if (requested && (data || success)) status = 'partial';

  const warnings: string[] = [];
  if (requested && !success && (errorCode || message)) {
    warnings.push(message || 'The markdown output could not be completed.');
  }
  if (requested && success && !data) {
    warnings.push('The capture completed, but no readable markdown content was returned.');
  }

  return {
    ok: hasUsableMarkdown,
    sourceUrl: url,
    finalUrl: typeof payload.url === 'string' ? payload.url : null,
    requestedAt,
    status,
    markdown: {
      requested,
      success,
      data,
      errorCode,
      message,
    },
    metadata: {
      title: typeof payload.metadata?.title === 'string' && payload.metadata.title.trim() ? payload.metadata.title : null,
    },
    cache: { hit: false, ageMs: typeof payload.cache_metadata?.age_ms === 'number' ? payload.cache_metadata.age_ms : null },
    warnings,
  };
}

function mapContextError(status: number, body: unknown): WebResearchError {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  const code = typeof record?.error_code === 'string' ? record.error_code : `HTTP_${status}`;
  const message = typeof record?.message === 'string' ? record.message : 'The web capture request failed.';
  const details = record?.error_data;

  if (status === 401 && (code === 'KEYLESS_OPTION_REQUIRES_KEY' || code === 'KEYLESS_UNAVAILABLE')) {
    return new WebResearchError('CONTEXT_DEV_AUTH_FAILED', 'Web research could not authenticate with Context.dev.', 502, { code });
  }
  if (status === 401) {
    return new WebResearchError('CONTEXT_DEV_AUTH_FAILED', 'Web research could not authenticate with Context.dev.', 502, { code });
  }
  if (status === 403 && code === 'ZDR_NOT_ENABLED') {
    return new WebResearchError('ZDR_UNAVAILABLE', 'Zero Data Retention was requested, but it is not enabled for this Context.dev account. No capture was completed.', 409, { code });
  }
  if (status === 403 && code === 'INSUFFICIENT_PERMISSIONS') {
    return new WebResearchError('CONTEXT_DEV_FORBIDDEN', 'The Context.dev key does not have permission for this capture.', 502, { code });
  }
  if (status === 402) {
    return new WebResearchError('CONTEXT_DEV_QUOTA', 'The web capture could not run because Context.dev credits are unavailable.', 502, { code });
  }
  if (status === 429) {
    return new WebResearchError('CONTEXT_DEV_RATE_LIMITED', 'Web capture is temporarily rate limited. Try again shortly.', 429, { code });
  }
  if (status === 400) {
    return new WebResearchError('CONTEXT_DEV_BAD_REQUEST', `The capture request was rejected: ${message}`, 502, { code });
  }
  if (status === 408) {
    return new WebResearchError('CONTEXT_DEV_TIMEOUT', 'The capture took too long to complete.', 504, { code });
  }
  if (status >= 500) {
    return new WebResearchError('CONTEXT_DEV_UPSTREAM', 'The capture service is temporarily unavailable.', 502, { code });
  }
  return new WebResearchError('CONTEXT_DEV_ERROR', 'The web capture request failed.', 502, { code, details });
}

async function readJsonSafe(response: Response): Promise<unknown> {
  const text = await readLimitedText(response, MAX_RESPONSE_BYTES);
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { __nonJson: true, text: text.slice(0, 500) };
  }
}

type ScrapeInput = {
  url: string;
  organizationId: string;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  cache?: typeof webResearchCache;
  sleepImpl?: (ms: number) => Promise<void>;
  now?: () => number;
  maxTotalMs?: number;
};

const inFlight = new Map<string, Promise<NormalizedWebResearchResult>>();

export async function scrapeWebResearch(input: ScrapeInput): Promise<NormalizedWebResearchResult> {
  let safe: { url: URL; normalized: string };
  try {
    safe = await assertSafePublicUrl(input.url);
  } catch (error) {
    if (error instanceof SsrfBlockedError) throw new WebResearchError(error.code, error.message, 400);
    throw error;
  }
  const request = buildRequest(safe.normalized);
  const cache = input.cache ?? webResearchCache;
  const key = configKey(request);
  const dedupeKey = `${input.organizationId}::${key}::${safe.normalized}`;
  const cached = cache.get(input.organizationId, key, safe.normalized);
  if (cached) return cached;

  const existing = inFlight.get(dedupeKey);
  if (existing) return existing;

  const promise = scrapeWebResearchUncached({ ...input, safe, request, key, cache }).finally(() => {
    if (inFlight.get(dedupeKey) === promise) inFlight.delete(dedupeKey);
  });
  inFlight.set(dedupeKey, promise);
  return promise;
}

async function scrapeWebResearchUncached(input: ScrapeInput & {
  safe: { url: URL; normalized: string };
  request: ContextScrapeRequest;
  key: string;
  cache: typeof webResearchCache;
}): Promise<NormalizedWebResearchResult> {
  const { safe, request, key, cache } = input;
  const now = input.now ?? Date.now;
  const deadline: Deadline = { startedAt: now(), totalMs: input.maxTotalMs ?? TOTAL_DEADLINE_MS };

  const apiKey = getContextDevApiKey(input.env ?? process.env);
  const fetchImpl = input.fetchImpl ?? fetch;
  const sleepFn = input.sleepImpl ?? sleep;
  const requestedAt = new Date(now()).toISOString();
  let lastError: WebResearchError | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    ensureDeadline(deadline, now());
    const remaining = remainingMs(deadline, now());
    const attemptTimeoutMs = Math.max(1, Math.min(REQUEST_TIMEOUT_MS, remaining - DEADLINE_BUFFER_MS));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), attemptTimeoutMs);
    try {
      const response = await fetchImpl(`${CONTEXT_DEV_BASE_URL}/web/scrape`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      const body = await readJsonSafe(response);
      clearTimeout(timeout);
      ensureDeadline(deadline, now());

      if (!response.ok) {
        const err = mapContextError(response.status, body);
        // ZDR incompatibility/unavailable must not be silently disabled or retried without ZDR.
        if (err.code === 'ZDR_UNAVAILABLE') throw err;
        if (attempt < MAX_RETRIES && isTransientStatus(response.status)) {
          const retryAfter = parseRetryAfterMs(response.headers.get('retry-after'), now());
          const backoff = retryAfter ?? 500 * Math.pow(2, attempt);
          if (remainingMs(deadline, now()) > backoff + DEADLINE_BUFFER_MS) {
            await sleepFn(backoff);
            lastError = err;
            continue;
          }
        }
        throw err;
      }

      if (!body || typeof body !== 'object' || Array.isArray(body) || (body as Record<string, unknown>).__nonJson) {
        throw new WebResearchError('CONTEXT_DEV_INVALID_RESPONSE', 'The capture service returned an invalid response.', 502);
      }

      const normalized = normalizeSuccess(safe.normalized, requestedAt, body as ContextScrapeResponse);
      // detect ZDR-incompatible signal in success payload if surfaced as output error (defensive)
      const mdErr = `${normalized.markdown.errorCode || ''} ${normalized.markdown.message || ''}`.toLowerCase();
      if (mdErr.includes('zdr') && (mdErr.includes('not enabled') || mdErr.includes('incompatible') || mdErr.includes('not supported'))) {
        throw new WebResearchError('ZDR_UNAVAILABLE', 'Zero Data Retention was requested, but it is not available or compatible for this capture. No capture was completed.', 409);
      }

      if (typeof normalized.markdown.data === 'string' && normalized.markdown.data.length > MAX_MARKDOWN_CHARS) {
        throw new WebResearchError('CONTEXT_DEV_RESPONSE_TOO_LARGE', 'The captured markdown was too large to process safely.', 502);
      }

      // Cache only complete, successful results with usable markdown (H2).
      if (normalized.status === 'complete' && normalized.ok && normalized.markdown.success && typeof normalized.markdown.data === 'string' && normalized.markdown.data.trim()) {
        cache.set(input.organizationId, key, safe.normalized, normalized);
      }
      return normalized;
    } catch (error) {
      clearTimeout(timeout);
      if (error instanceof WebResearchError) {
        if (error.code === 'ZDR_UNAVAILABLE') throw error;
        const retryable = error.code === 'CONTEXT_DEV_UPSTREAM' || error.code === 'CONTEXT_DEV_RATE_LIMITED' || error.code === 'CONTEXT_DEV_TIMEOUT' || error.code === 'CONTEXT_DEV_NETWORK';
        if (attempt < MAX_RETRIES && retryable) {
          const backoff = 500 * Math.pow(2, attempt);
          if (remainingMs(deadline, now()) > backoff + DEADLINE_BUFFER_MS) {
            lastError = error;
            await sleepFn(backoff);
            continue;
          }
        }
        throw error;
      }
      if (error instanceof SsrfBlockedError) {
        throw new WebResearchError(error.code, error.message, 400);
      }
      const isAbort = error instanceof Error && (error.name === 'AbortError' || error.message.toLowerCase().includes('aborted'));
      if (isAbort) {
        const err = new WebResearchError('CONTEXT_DEV_TIMEOUT', 'The capture timed out before it completed.', 504);
        const backoff = 500 * Math.pow(2, attempt);
        if (attempt < MAX_RETRIES && remainingMs(deadline, now()) > backoff + DEADLINE_BUFFER_MS) {
          lastError = err;
          await sleepFn(backoff);
          continue;
        }
        throw err;
      }
      const err = new WebResearchError('CONTEXT_DEV_NETWORK', 'The capture service could not be reached.', 502);
      const backoff = 500 * Math.pow(2, attempt);
      if (attempt < MAX_RETRIES && remainingMs(deadline, now()) > backoff + DEADLINE_BUFFER_MS) { lastError = err; await sleepFn(backoff); continue; }
      throw lastError ?? err;
    }
  }

  throw lastError ?? new WebResearchError('CONTEXT_DEV_UPSTREAM', 'The capture service is temporarily unavailable.', 502);
}

export function _clearWebResearchInFlightForTests(): void {
  inFlight.clear();
}

export function getWebResearchCachedResult(input: { url: string; organizationId: string; cache?: typeof webResearchCache }): NormalizedWebResearchResult | null {
  // Syntax-level validation only (no DNS). Full SSRF validation runs on miss/scrape path.
  // Prevents cache-key pollution and keeps lookup aligned with allowed URL shape.
  const base = validatePublicHttpUrl(input.url);
  if (!base.ok) return null;
  const request = buildRequest(base.normalized);
  const cache = input.cache ?? webResearchCache;
  return cache.get(input.organizationId, configKey(request), base.normalized);
}
