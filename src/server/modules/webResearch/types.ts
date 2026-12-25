export type ContextScrapeRequest = {
  url: string;
  formats: { markdown: true };
  sharedParams: {
    theme: 'light';
    dismissPopups: true;
    settleAnimations: true;
    mainContentOnly: true;
    includeFrames: true;
  };
  zdr: 'enabled';
  maxAgeMs: number;
  timeoutOpts: { milliseconds: number; behavior: 'fail' };
};

export type ContextOutput<T> = {
  requested: boolean;
  success: boolean | null;
  data: T | null;
  error_code?: string;
  message?: string;
};

export type ContextScrapeResponse = {
  url?: string;
  markdown?: ContextOutput<string>;
  metadata?: { title?: string | null; [k: string]: unknown };
  request_id?: string;
  cache_metadata?: { status?: string; age_ms?: number };
  [k: string]: unknown;
};

export type WebResearchStatus = 'complete' | 'partial' | 'failed';

export type NormalizedWebResearchResult = {
  ok: boolean;
  sourceUrl: string;
  finalUrl: string | null;
  requestedAt: string;
  status: WebResearchStatus;
  markdown: {
    requested: boolean;
    success: boolean;
    data: string | null;
    errorCode: string | null;
    message: string | null;
  };
  metadata: { title: string | null };
  cache: { hit: boolean; ageMs: number | null };
  warnings: string[];
};
