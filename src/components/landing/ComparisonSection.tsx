import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { jumpTo } from './navigation';
import { useReveal } from './useReveal';
import { CheckSq } from './shared';
import { LookThroughLogo } from '../brand/LookThroughLogo';

const THEIRS = [
  'Limited Task Customization', 'Slow Progress Tracking', 'Complex User Interface',
  'Manual Data Entry Required', 'Lack of Seamless Integration', 'No Bulk Actions Support',
  'Inconsistent Document Management', 'Limited Reporting Features',
];
const OURS = [
  'Everything in Basic +', 'Real-Time Progress Updates', 'Intuitive User Experience',
  'Automated Data Entry', 'Seamless Integrations Across Tools', 'Powerful Bulk Action Support',
  'Efficient Document Organization', 'Comprehensive Reporting Insights',
];

export const ComparisonSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  return (
    <section id="comparison" ref={ref} className="story-section" aria-labelledby="pr-vs-title">
      <div className="pr-center-head">
        <span className="lp-label lp-reveal">Comparison</span>
        <h2 id="pr-vs-title" className="lp-h2 lp-reveal" style={{ marginTop: 22 }}>What Sets Look Through Apart</h2>
        <p className="lp-reveal" style={{ color: 'var(--pr-muted)', fontSize: 16.5, lineHeight: 1.6, marginTop: 14 }}>
          Discover how Look Through outperforms other platforms with superior features, better performance, and unmatched ease of use.
        </p>
      </div>

      <div className="pr-vs lp-reveal">
        <article className="pr-vs-card">
          <h3>OTHER PLATFORMS</h3>
          <ul>
            {THEIRS.map((t) => <li key={t}><ShieldAlert size={18} color="#8a8580" aria-hidden="true" /> {t}</li>)}
          </ul>
        </article>
        <span className="pr-vs-badge" aria-hidden="true">V/S</span>
        <article className="pr-vs-card pr">
          <div className="in">
            <h3 style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9 }}><LookThroughLogo variant="symbol" style={{ height: 24, width: 'auto' }} /> Look Through</h3>
            <ul>
              {OURS.map((t) => <li key={t}><CheckSq /> {t}</li>)}
            </ul>
          </div>
        </article>
      </div>

      <div style={{ textAlign: 'center', marginTop: 44 }}>
        <button type="button" className="lp-pill-btn" onClick={() => jumpTo('trial')}>Start 7-day free trial</button>
      </div>
    </section>
  );
};
export default ComparisonSection;
