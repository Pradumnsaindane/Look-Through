import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Loader2, Mail } from 'lucide-react';

const LinkedinIcon: React.FC = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3zM9 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.5c0-1.3-.02-3-1.83-3-1.83 0-2.1 1.43-2.1 2.9V21H9z" /></svg>
);
const InstagramIcon: React.FC = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.6" cy="6.4" r="1.1" fill="currentColor" stroke="none" /></svg>
);
import { safeFetchJson } from '../../shared/http/safeFetch';
import { jumpTo } from './navigation';
import { useReveal } from './useReveal';
import { LookThroughLogo } from '../brand/LookThroughLogo';
import { Stars } from './DashboardPreview';

type Status = { kind: 'idle' } | { kind: 'submitting' } | { kind: 'success'; message: string } | { kind: 'error'; message: string };
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const XIcon: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L2.8 2h6.4l4.4 5.9L18.9 2Zm-1.1 18h1.7L7.1 3.9H5.3L17.8 20Z" /></svg>
);

export const TrialAndFooter: React.FC = () => {
  const ref = useReveal<HTMLDivElement>();
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const year = new Date().getFullYear();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (website.trim()) {
      setStatus({ kind: 'error', message: 'This submission was rejected as automated. Nothing was sent.' });
      return;
    }
    if (!emailPattern.test(email.trim())) {
      setStatus({ kind: 'error', message: 'Please enter a valid email address to join the waitlist.' });
      return;
    }
    setStatus({ kind: 'submitting' });
    const local = email.trim().split('@')[0].replace(/[^a-zA-Z0-9 _-]/g, ' ').trim();
    try {
      const result = await safeFetchJson<{ reference?: string }>('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: local.length >= 2 ? local : `Waitlist ${local}`,
          email: email.trim(),
          company: '',
          topic: 'waitlist',
          message: 'Please add me to the Look Through waitlist for early access to Look Through task management.',
          website,
        }),
      });
      if (result.ok) {
        setStatus({
          kind: 'success',
          message: result.data?.reference
            ? `You’re on the waitlist. Your reference is ${result.data.reference}.`
            : 'You’re on the waitlist — we’ll email you when early access opens.',
        });
        setEmail('');
        return;
      }
      setStatus({ kind: 'error', message: result.error?.message || 'We couldn’t add you right now. Nothing was sent — please try again shortly.' });
    } catch {
      setStatus({ kind: 'error', message: 'The waitlist service could not be reached, so nothing was sent. Please try again shortly.' });
    }
  };

  const homeLinks: [string, string][] = [
    ['Features', 'features'], ['Pricing', 'pricing'], ['About', 'about'],
    ['Comparison', 'comparison'], ['Testimonials', 'testimonials'], ['FAQ’s', 'faq'],
  ];

  return (
    <div className="story-dark" ref={ref}>
      <section id="trial" className="story-section" style={{ paddingBottom: 0, borderTop: 'none' }} aria-labelledby="pr-trial-title">
        <div className="pr-center-head">
          <h2 id="pr-trial-title" className="lp-h2 lp-reveal">Start your 7-day <span className="pr-grad-text">free trial</span></h2>
          <p className="lp-reveal" style={{ color: '#b7b0a6', fontSize: 16.5, lineHeight: 1.6, marginTop: 16 }}>
            Start your free trial now to experience seamless project management without any commitment!
          </p>
        </div>

        <form className="pr-trial-form lp-reveal" onSubmit={submit} noValidate aria-label="Join the Look Through waitlist">
          <label className="lp-honeypot" aria-hidden="true"><span>Leave this field empty</span>
            <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} aria-hidden="true" />
          </label>
          <input
            type="email" value={email} placeholder="Enter your email" aria-label="Email address for the waitlist"
            autoComplete="email" onChange={(e) => setEmail(e.target.value)} disabled={status.kind === 'submitting'}
          />
          <button type="submit" className="lp-pill-btn is-ghost" disabled={status.kind === 'submitting'}>
            {status.kind === 'submitting' ? <Loader2 size={15} className="lp-spin" aria-hidden="true" /> : null}
            {status.kind === 'submitting' ? 'Joining…' : 'Get Started'}
          </button>
        </form>
        {status.kind === 'success' && <p className="pr-trial-status is-ok" role="status">{status.message}</p>}
        {status.kind === 'error' && (
          <p className="pr-trial-status is-error" role="alert"><AlertCircle size={14} aria-hidden="true" style={{ verticalAlign: -2 }} /> {status.message}</p>
        )}

        <div className="pr-rating lp-reveal" style={{ color: '#e8e4de', marginTop: 26 }}>
          <Stars /> <span className="sep" aria-hidden="true" style={{ background: 'rgba(255,255,255,.25)' }} />
          <span><b>4.9 rating</b> <span style={{ color: '#a39d97' }}>Based on 300k Users</span></span>
        </div>
      </section>

      <footer className="story-section pr-footer" style={{ paddingTop: 0 }} aria-label="Site footer">
        <div className="pr-footer-grid">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <span className="ring" aria-hidden="true"><span className="in"><LookThroughLogo variant="symbol" tone="light" style={{ height: 26, width: 'auto' }} /></span></span>
              <p style={{ margin: 0, fontWeight: 650, fontSize: 17, lineHeight: 1.35 }}>Simplifying Projects and<br />Achieving Goals.</p>
            </div>
            <a href="mailto:hello@lookthrough.com?subject=Look Through%20enquiry"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginTop: 34, border: '1px solid rgba(255,255,255,.3)', borderRadius: 10, padding: '11px 16px', color: '#e8e4de', textDecoration: 'none', fontSize: 14.5 }}>
              <Mail size={16} aria-hidden="true" /> hello@lookthrough.com <ArrowRight size={15} aria-hidden="true" />
            </a>
          </div>

          <nav className="col" aria-label="Home">
            <h4>Home</h4>
            {homeLinks.map(([label, id]) => (
              <button key={id} type="button" onClick={() => jumpTo(id)}>{label}</button>
            ))}
          </nav>

          <nav className="col" aria-label="Pages">
            <h4>Pages</h4>
            <button type="button" onClick={() => jumpTo('top')}>Home</button>
            <button type="button" onClick={() => jumpTo('trial')}>Waitlist</button>
            <a href="/privacy-policy">Privacy Policy</a>
            <a href="/404">404</a>
          </nav>

          <div className="col" aria-label="Social">
            <h4>Social</h4>
            <a className="soc" href="https://www.linkedin.com/" target="_blank" rel="noreferrer" aria-label="Look Through on LinkedIn (company profile URL to be configured)"><LinkedinIcon /> Linkedin</a>
            <a className="soc" href="https://x.com/" target="_blank" rel="noreferrer" aria-label="Look Through on Twitter / X (company profile URL to be configured)"><XIcon /> Twitter / X</a>
            <a className="soc" href="https://www.instagram.com/" target="_blank" rel="noreferrer" aria-label="Look Through on Instagram (company profile URL to be configured)"><InstagramIcon /> Instagram</a>
          </div>
        </div>

        <div className="pr-footer-base">
          <span>© {year} Look Through. All rights reserved.</span>
          <span className="pr-status-pill"><i aria-hidden="true" /> All Systems Operational</span>
          <a href="/privacy-policy" style={{ color: '#a39d97', textDecoration: 'none' }}>Privacy Policy</a>
        </div>
      </footer>
    </div>
  );
};
export default TrialAndFooter;
