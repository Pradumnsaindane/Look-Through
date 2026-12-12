import React from 'react';
import { ArrowRight } from 'lucide-react';
import { goTo, jumpTo } from './navigation';
import { useReveal } from './useReveal';

export const TrialCtaSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();

  return (
    <section id="trial-cta" ref={ref} className="story-section story-dark" aria-labelledby="lp-trial-cta-title">
      <div className="lp-label">Start your free trial</div>
      <div className="story-split-heading">
        <h2 id="lp-trial-cta-title" className="lp-h2">Start your <em>30-day free trial</em></h2>
        <p className="lp-reveal">
          No credit card required. Connect your workspace and see how Prisma transforms how your team works.
        </p>
      </div>

      <div className="lp-cta-card">
        <div className="lp-cta-header">
          <h3>Join the waitlist for early access</h3>
          <p>Be among the first to experience Prisma's task management powered by AI.</p>
        </div>

        <div className="lp-cta-actions">
          <button type="button" className="lp-pill-btn lp-primary" onClick={() => goTo('/dashboard')}>
            Join Waitlist <ArrowRight size={14} />
          </button>
          <button type="button" className="lp-pill-btn is-ghost" onClick={() => jumpTo('contact')}>
            Contact Us
          </button>
        </div>

        <div className="lp-cta-small-print">
          * No credit card required * 30-day trial * Cancel anytime
        </div>
      </div>
    </section>
  );
};
export default TrialCtaSection;
