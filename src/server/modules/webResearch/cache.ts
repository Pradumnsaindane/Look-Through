import type { NormalizedWebResearchResult } from './types.ts';

type Entry = { value: NormalizedWebResearchResult; expiresAt: number; storedAt: number };

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 100;

export class OrgScopedResearchCache {
  private readonly store = new Map<string, Entry>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(options?: { ttlMs?: number; maxEntries?: number }) {
    this.ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
    this.maxEntries = options?.maxEntries ?? MAX_ENTRIES;
  }

  private key(organizationId: string, configKey: string, url: string): string {
    return `${organizationId}::${configKey}::${url}`;
  }

  get(organizationId: string, configKey: string, url: string): NormalizedWebResearchResult | null {
    const k = this.key(organizationId, configKey, url);
    const entry = this.store.get(k);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(k);
      return null;
    }
    // mark as cache hit when returned
    return {
      ...entry.value,
      cache: { hit: true, ageMs: Math.max(0, Date.now() - entry.storedAt) },
    };
  }

  set(organizationId: string, configKey: string, url: string, value: NormalizedWebResearchResult): void {
    const k = this.key(organizationId, configKey, url);
    if (this.store.has(k)) this.store.delete(k);
    this.store.set(k, { value: { ...value, cache: { hit: false, ageMs: 0 } }, expiresAt: Date.now() + this.ttlMs, storedAt: Date.now() });
    this.evictIfNeeded();
  }

  private evictIfNeeded(): void {
    while (this.store.size > this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (!oldest) break;
      this.store.delete(oldest);
    }
  }

  clear(): void {
    this.store.clear();
  }
}

export const webResearchCache = new OrgScopedResearchCache();
