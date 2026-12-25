import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, Clock, Copy, FileText, Globe, Link2, Loader2, RotateCcw, AlertTriangle } from 'lucide-react';
import { captureWebResearch, DEFAULT_RESEARCH_URL, type WebResearchResult } from './webResearchApi';
import { MarkdownDocument } from './markdown';
import { extractHeadings } from './markdownUtils';

type Phase = 'idle' | 'running' | 'done' | 'error';

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatAge(ageMs: number | null): string {
  if (ageMs === null || !Number.isFinite(ageMs) || ageMs < 0) return 'Unavailable';
  if (ageMs < 1000) return 'just now';
  const mins = Math.round(ageMs / 60000);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  return `${hours} hr ago`;
}

function wordCount(text: string | null): number {
  if (!text) return 0;
  const words = text.trim().match(/\S+/g);
  return words ? words.length : 0;
}

function statusLabel(result: WebResearchResult | null, phase: Phase): { label: string; tone: 'neutral' | 'ok' | 'warn' | 'bad' } {
  if (phase === 'running') return { label: 'Capturing', tone: 'warn' };
  if (phase === 'error') return { label: 'Failed', tone: 'bad' };
  if (!result) return { label: 'Ready', tone: 'neutral' };
  if (result.status === 'complete') return { label: 'Complete', tone: 'ok' };
  if (result.status === 'partial') return { label: 'Partial', tone: 'warn' };
  return { label: 'Failed', tone: 'bad' };
}

export const WebResearchView: React.FC = () => {
  const [url, setUrl] = useState(DEFAULT_RESEARCH_URL);
  const [phase, setPhase] = useState<Phase>('idle');
  const [statusText, setStatusText] = useState('Ready to capture a page.');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [result, setResult] = useState<WebResearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => { if (timerRef.current) window.clearInterval(timerRef.current); };
  }, []);

  const headings = useMemo(() => extractHeadings(result?.markdown.data || ''), [result?.markdown.data]);
  const status = statusLabel(result, phase);

  const stopTimer = () => {
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
  };

  const startTimer = () => {
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    stopTimer();
    timerRef.current = window.setInterval(() => {
      if (startedAtRef.current) setElapsedMs(Date.now() - startedAtRef.current);
    }, 200);
  };

  const runCapture = async () => {
    const trimmed = url.trim();
    if (!trimmed) { setError('Enter a URL to capture.'); setPhase('error'); return; }
    setError(null);
    setResult(null);
    setCopied(false);
    setPhase('running');
    setStatusText('Requesting capture…');
    startTimer();
    window.setTimeout(() => { setStatusText((current) => current === 'Requesting capture…' ? 'Waiting for Context.dev response…' : current); }, 700);

    try {
      const data = await captureWebResearch(trimmed);
      stopTimer();
      setResult(data);
      setPhase('done');
      setStatusText(data.status === 'complete' ? 'Capture complete.' : data.status === 'partial' ? 'Capture finished with partial output.' : 'Capture finished without readable content.');
    } catch (err) {
      stopTimer();
      setPhase('error');
      setError(err instanceof Error ? err.message : 'The web capture could not be completed.');
      setStatusText('Capture could not be completed.');
    }
  };

  const onSubmit = (e: React.FormEvent) => { e.preventDefault(); void runCapture(); };

  const copyMarkdown = async () => {
    const text = result?.markdown.data;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const pasteUrl = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) setUrl(text.trim());
    } catch {
      // clipboard permission may be unavailable; ignore silently
    }
  };

  const markdown = result?.markdown.data || null;
  const hasMarkdown = !!markdown && markdown.trim().length > 0;
  const rawDisplayUrl = result?.sourceUrl || url.trim() || DEFAULT_RESEARCH_URL;
  const safeDisplayUrl = (() => {
    try {
      const u = new URL(rawDisplayUrl);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
    } catch {
      return null;
    }
  })();
  const displayUrl = safeDisplayUrl || 'Unavailable';
  const elapsedSeconds = Math.floor(elapsedMs / 1000);

  return (
    <div className="wr-root">
      <header className="wr-hero">
        <div className="wr-hero-copy">
          <p className="wr-eyebrow">WEB RESEARCH / CAPTURE</p>
          <h1 className="wr-title">Capture a page for research.</h1>
          <p className="wr-lead">Bring a live web page into your workspace as clean, readable markdown. Source, status, and capture details stay visible.</p>
        </div>
      </header>

      <section className="wr-capture" aria-label="Capture a page">
        <form className="wr-capture-bar" onSubmit={onSubmit}>
          <div className="wr-url-field">
            <span className="wr-url-icon" aria-hidden="true"><Globe size={16} /></span>
            <label className="wr-sr" htmlFor="wr-url">Website URL</label>
            <input
              id="wr-url"
              className="wr-url-input"
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={phase === 'running'}
            />
          </div>
          <div className="wr-capture-actions">
            <button type="button" className="wr-btn wr-btn-ghost" onClick={pasteUrl} disabled={phase === 'running'}>
              <Link2 size={15} />Paste URL
            </button>
            <button type="submit" className="wr-btn wr-btn-primary" disabled={phase === 'running'}>
              {phase === 'running' ? <><Loader2 size={15} className="wr-spin" />Capturing…</> : <>Capture page</>}
            </button>
          </div>
        </form>

        <div className="wr-meta-row" aria-label="Capture settings">
          <span className="wr-meta-item"><span className="wr-meta-key">Format</span><span className="wr-meta-val">Markdown</span></span>
          <span className="wr-meta-sep" aria-hidden="true">/</span>
          <span className="wr-meta-item"><span className="wr-meta-key">Content</span><span className="wr-meta-val">Main content only</span></span>
          <span className="wr-meta-sep" aria-hidden="true">/</span>
          <span className="wr-meta-item"><span className="wr-meta-key">Popups</span><span className="wr-meta-val">Dismissed</span></span>
          <span className="wr-meta-sep" aria-hidden="true">/</span>
          <span className="wr-meta-item"><span className="wr-meta-key">Animations</span><span className="wr-meta-val">Settled</span></span>
          <span className="wr-meta-sep" aria-hidden="true">/</span>
          <span className="wr-meta-item"><span className="wr-meta-key">Theme</span><span className="wr-meta-val">Light</span></span>
          <span className="wr-meta-sep" aria-hidden="true">/</span>
          <span className="wr-meta-item"><span className="wr-meta-key">Retention</span><span className="wr-meta-val">ZDR requested</span></span>
        </div>
      </section>

      <div className="wr-status-line" role="status" aria-live="polite">
        <span className={`wr-status-dot wr-tone-${status.tone}`} aria-hidden="true" />
        <span className="wr-status-text">{phase === 'running' ? `${statusText} ${elapsedSeconds}s` : statusText}</span>
        {phase === 'running' && <span className="wr-progress" aria-hidden="true"><span className="wr-progress-bar" /></span>}
      </div>

      {phase === 'error' && error && (
        <div className="wr-notice wr-notice-error" role="alert">
          <AlertTriangle size={16} />
          <div>
            <p className="wr-notice-title">Capture not completed</p>
            <p className="wr-notice-body">{error}</p>
          </div>
          <button type="button" className="wr-btn wr-btn-ghost" onClick={() => void runCapture()}><RotateCcw size={14} />Try again</button>
        </div>
      )}

      {phase !== 'idle' && (result || phase === 'running') && (
        <div className="wr-workspace">
          <div className="wr-reading">
            <div className="wr-reading-head">
              <div>
                <p className="wr-reading-eyebrow">EXTRACTED CONTENT</p>
                <h2 className="wr-reading-title">{result?.metadata.title || (phase === 'running' ? 'Capturing page…' : 'Captured page')}</h2>
                <p className="wr-reading-source">
                  <span className="wr-source-domain">{(() => { try { return new URL(displayUrl).hostname; } catch { return displayUrl; } })()}</span>
                  <span className="wr-source-path">{(() => { try { const u = new URL(displayUrl); const p = u.pathname + (u.search ? '…' : ''); return p === '/' ? '' : p; } catch { return ''; } })()}</span>
                </p>
              </div>
              <button type="button" className="wr-index-toggle" onClick={() => setIndexOpen(v => !v)} aria-expanded={indexOpen} aria-controls="wr-index">
                <FileText size={14} />On this page
              </button>
            </div>

            {headings.length > 0 && (
              <nav id="wr-index" className={`wr-index ${indexOpen ? 'is-open' : ''}`} aria-label="On this page">
                <p className="wr-index-label">On this page</p>
                <ul>
                  {headings.map((h) => (
                    <li key={h.id} className={h.level === 3 ? 'is-sub' : ''}>
                      <button type="button" onClick={() => { document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setIndexOpen(false); }}>
                        {h.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            )}

            <div className="wr-reading-surface">
              {phase === 'running' && (
                <div className="wr-skeleton" aria-hidden="true">
                  <div className="wr-skel-line wr-skel-title" />
                  <div className="wr-skel-line" /><div className="wr-skel-line" /><div className="wr-skel-line wr-skel-short" />
                  <div className="wr-skel-gap" />
                  <div className="wr-skel-line" /><div className="wr-skel-line" /><div className="wr-skel-line wr-skel-mid" />
                </div>
              )}

              {phase !== 'running' && hasMarkdown && <MarkdownDocument markdown={markdown as string} />}

              {phase !== 'running' && result && !hasMarkdown && (
                <div className="wr-empty-reading">
                  <p className="wr-empty-title">No readable content was returned.</p>
                  <p className="wr-empty-body">
                    {result.markdown.message || 'The capture completed, but no readable markdown content was available for this page.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <aside className="wr-record" aria-label="Capture record">
            <button type="button" className="wr-record-toggle" onClick={() => setDetailsOpen(v => !v)} aria-expanded={detailsOpen}>
              <span>Capture details</span>
              <span className={`wr-status-pill wr-tone-${status.tone}`}>{status.label}</span>
            </button>

            <div className={`wr-record-body ${detailsOpen ? 'is-open' : ''}`}>
              <p className="wr-record-eyebrow">CAPTURE RECORD</p>
              <div className="wr-record-block">
                <p className="wr-record-label">Source</p>
                {safeDisplayUrl ? (
                  <a className="wr-source-link" href={safeDisplayUrl} target="_blank" rel="noopener noreferrer">
                    <span className="wr-source-link-text">{safeDisplayUrl}</span>
                    <ArrowUpRight size={14} />
                  </a>
                ) : (
                  <p className="wr-record-value wr-record-muted">{displayUrl}</p>
                )}
              </div>

              <div className="wr-record-grid">
                <div className="wr-record-block">
                  <p className="wr-record-label">Status</p>
                  <p className="wr-record-value"><span className={`wr-status-pill wr-tone-${status.tone}`}>{status.label}</span></p>
                </div>
                <div className="wr-record-block">
                  <p className="wr-record-label">Format</p>
                  <p className="wr-record-value">Markdown</p>
                </div>
                <div className="wr-record-block">
                  <p className="wr-record-label">Captured</p>
                  <p className="wr-record-value">{result ? formatTimestamp(result.requestedAt) : 'In progress'}</p>
                </div>
                <div className="wr-record-block">
                  <p className="wr-record-label">Content</p>
                  <p className="wr-record-value">{hasMarkdown ? `${wordCount(markdown)} words` : phase === 'running' ? '—' : 'No content'}</p>
                </div>
                <div className="wr-record-block">
                  <p className="wr-record-label">Cache</p>
                  <p className="wr-record-value">{result?.cache.hit ? `Reused (${formatAge(result.cache.ageMs)})` : result ? 'Fresh capture' : '—'}</p>
                </div>
                <div className="wr-record-block">
                  <p className="wr-record-label">Output</p>
                  <p className="wr-record-value">{result ? (result.markdown.success ? 'Markdown available' : 'Markdown unavailable') : 'Pending'}</p>
                </div>
              </div>

              {result?.warnings && result.warnings.length > 0 && (
                <div className="wr-record-block wr-record-warning">
                  <p className="wr-record-label">Notes</p>
                  <ul className="wr-warning-list">
                    {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                </div>
              )}

              {result?.markdown.errorCode && !result.markdown.success && (
                <div className="wr-record-block">
                  <p className="wr-record-label">Detail</p>
                  <p className="wr-record-value wr-record-muted">{result.markdown.message || result.markdown.errorCode}</p>
                </div>
              )}

              <div className="wr-record-actions">
                <button type="button" className="wr-btn wr-btn-secondary" onClick={copyMarkdown} disabled={!hasMarkdown}>
                  {copied ? <><Check size={14} />Copied</> : <><Copy size={14} />Copy markdown</>}
                </button>
                <button type="button" className="wr-btn wr-btn-ghost" onClick={() => void runCapture()} disabled={phase === 'running'}>
                  <RotateCcw size={14} />Run again
                </button>
              </div>

              <p className="wr-record-foot"><Clock size={12} />Capture settings are fixed for this workspace. Results are shown for this session only.</p>
            </div>
          </aside>
        </div>
      )}

      {phase === 'idle' && (
        <div className="wr-idle">
          <div className="wr-idle-inner">
            <p className="wr-idle-label">READY</p>
            <p className="wr-idle-title">No capture yet.</p>
            <p className="wr-idle-body">Enter a public URL and capture it to read the page as structured markdown. Captures are not saved to your database.</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default WebResearchView;
