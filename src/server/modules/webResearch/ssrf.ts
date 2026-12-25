import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export type LookupFn = (hostname: string, options: { all: true; verbatim: true }) => Promise<Array<{ address: string; family: number }>>;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // multicast/reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fe80:')) return true; // link-local
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (normalized.startsWith('ff')) return true; // multicast
  // IPv4-mapped ::ffff:x.x.x.x
  const v4Mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Mapped) return isPrivateIpv4(v4Mapped[1]);
  // IPv4-mapped ::ffff:7f00:1 (hex form)
  const v4MappedHex = normalized.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v4MappedHex) {
    const hi = parseInt(v4MappedHex[1], 16);
    const lo = parseInt(v4MappedHex[2], 16);
    const a = (hi >> 8) & 0xff;
    const b = hi & 0xff;
    const c = (lo >> 8) & 0xff;
    const d = lo & 0xff;
    return isPrivateIpv4(`${a}.${b}.${c}.${d}`);
  }
  return false;
}

export function isPrivateIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isPrivateIpv4(ip);
  if (kind === 6) return isPrivateIpv6(ip);
  return true;
}

export type SafeUrlResult = { ok: true; url: URL; normalized: string } | { ok: false; message: string };

export function validatePublicHttpUrl(raw: string): SafeUrlResult {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, message: 'A URL is required.' };
  const trimmed = raw.trim();
  if (trimmed.length > 2048) return { ok: false, message: 'The URL is too long.' };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, message: 'Enter a valid URL.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, message: 'Only http and https URLs are supported.' };
  }
  if (url.username || url.password) {
    return { ok: false, message: 'URLs with embedded credentials are not allowed.' };
  }
  const hostname = url.hostname.toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.localhost') || hostname.endsWith('.local') || !hostname.includes('.')) {
    // allow single-label? no - block to reduce SSRF/internal names; public sites have dots.
    // but still allow valid public single labels? rare; safer to block.
  }
  if (!hostname) return { ok: false, message: 'A valid hostname is required.' };
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { ok: false, message: 'This URL host is not allowed.' };
  }
  // URL.hostname keeps brackets around IPv6 literals; strip them for IP checks.
  const bareHost = hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
  const ipKind = isIP(bareHost);
  if (ipKind) {
    if (isPrivateIp(bareHost)) return { ok: false, message: 'This URL host is not allowed.' };
    return { ok: true, url, normalized: url.toString() };
  }
  // require a dot for domain names (blocks single-label internal names).
  if (!hostname.includes('.')) {
    return { ok: false, message: 'Enter a public website URL.' };
  }
  return { ok: true, url, normalized: url.toString() };
}

export async function assertSafePublicUrl(raw: string, lookupFn: LookupFn = dnsLookup as LookupFn): Promise<{ url: URL; normalized: string }> {
  const validated = validatePublicHttpUrl(raw);
  if (!validated.ok) throw new SsrfBlockedError(validated.message);
  const { url, normalized } = validated;
  const hostname = url.hostname;
  const bareHost = hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
  const ipKind = isIP(bareHost);
  if (ipKind) {
    if (isPrivateIp(bareHost)) throw new SsrfBlockedError('This URL host is not allowed.');
    return { url, normalized };
  }
  let records: Array<{ address: string }>;
  try {
    records = await lookupFn(hostname, { all: true, verbatim: true });
  } catch {
    throw new SsrfBlockedError('The URL hostname could not be resolved.');
  }
  if (!records.length) throw new SsrfBlockedError('The URL hostname could not be resolved.');
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new SsrfBlockedError('This URL host is not allowed.');
    }
  }
  return { url, normalized };
}

export class SsrfBlockedError extends Error {
  readonly code = 'URL_NOT_ALLOWED';
  constructor(message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}
