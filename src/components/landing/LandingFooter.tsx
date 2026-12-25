import React from 'react';
import { ArrowRight } from 'lucide-react';
import { LookThroughMark } from '../brand/LookThroughMark';
import { useSessionUser } from '../immersive/hooks';
import { goTo, jumpTo } from './navigation';

type FooterLink = { label: string; kind: 'section'; id: string } | { label: string; kind: 'route'; path: string };

const currentYear = new Date().getFullYear();

const columns: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Features', kind: 'section', id: 'features' },
      { label: 'How it works', kind: 'section', id: 'how-it-works' },
      { label: 'Walkthrough', kind: 'section', id: 'walkthrough' },
      { label: 'Plans', kind: 'section', id: 'pricing' },
    ],
  },
  {
    title: 'Trust & Security',
    links: [
      { label: 'Security architecture', kind: 'section', id: 'security' },
      { label: 'Contact', kind: 'section', id: 'contact' },
    ],
  },
  {
    title: 'Workspace',
    links: [
      { label: 'FAQ', kind: 'section', id: 'faq' },
      { label: 'Log in', kind: 'route', path: '/login' },
      { label: 'Create account', kind: 'route', path: '/signup' },
      { label: 'Open dashboard', kind: 'route', path: '/dashboard' },
    ],
  },
];

export const CtaSection: React.FC = () => {
  const { state } = useSessionUser();
  const isAuthenticated = state === 'authenticated';

  return (
    <section className="story-section" aria-labelledby="lp-cta-title">
        <div className="lp-cta lp-reveal">
          <span className="lp-label">Your operating view</span>
          <h2 id="lp-cta-title">See what matters.<br />Act with clarity.</h2>
          <p>
            Create an organization workspace in seconds, or sign in to continue working with your existing records.
          </p>
          <div className="lp-hero-actions" style={{ marginTop: 4 }}>
            <button
              type="button"
              className="lp-pill-btn"
              onClick={() => goTo(isAuthenticated ? '/dashboard' : '/signup')}
            >
              {isAuthenticated ? 'Open dashboard' : 'Create your workspace'} <ArrowRight size={16} />
            </button>
            <button type="button" className="lp-pill-btn is-ghost" onClick={() => jumpTo('contact')}>
              Talk to the team
            </button>
          </div>
        </div>
      </section>
  );
};

export const LandingFooter: React.FC = () => {
  const handle = (link: FooterLink) => {
    if (link.kind === 'section') jumpTo(link.id);
    else goTo(link.path);
  };

  return (
    <footer className="lp-footer">
        <div className="lp-footer-brand">
          <LookThroughMark showWordmark />
          <p>The connected workspace for teams who run customers, tasks, and operations together.</p>
        </div>

        {columns.map((column) => (
          <div className="lp-footer-col" key={column.title}>
            <b>{column.title}</b>
            {column.links.map((link) => (
              <button type="button" key={link.label} onClick={() => handle(link)}>
                {link.label}
              </button>
            ))}
          </div>
        ))}

        <div className="lp-footer-base">
          <span>© {currentYear} Look Through. Built for clearer decisions.</span>
          <span>Organization-scoped data · Role-based permissions · Approval-gated AI</span>
        </div>
      </footer>
  );
};

export default LandingFooter;
