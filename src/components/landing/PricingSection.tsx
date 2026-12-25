import React, { useState } from 'react';
import { Calendar, Check, CreditCard, Database } from 'lucide-react';
import { goTo, jumpTo } from './navigation';
import { useReveal } from './useReveal';

type Plan = {
  id: string; name: string; desc: string; monthly: number; cta: string; pro?: boolean;
  icon: React.ReactNode; feats: string[];
};

const PLANS: Plan[] = [
  {
    id: 'basic', name: 'Basic', desc: 'Perfect for small teams and startups.', monthly: 10, cta: 'Get Started',
    icon: (<svg className="pr-plan-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M10 8l14 16L10 40V8Z" fill="#fda4af" /><path d="M38 8L24 24l14 16V8Z" fill="#f43f5e" opacity=".75" /></svg>),
    feats: ['Task Management', 'AI Summary', 'Progress Tracking', 'Smart Labels'],
  },
  {
    id: 'pro', name: 'Pro', desc: 'Ideal for growing teams and projects.', monthly: 25, cta: 'Start 7-day free trial', pro: true,
    icon: (<svg className="pr-plan-icon" viewBox="0 0 48 48" aria-hidden="true"><circle cx="17" cy="17" r="9" fill="#fed7aa" /><circle cx="32" cy="17" r="9" fill="#fdba74" /><circle cx="17" cy="32" r="9" fill="#fb923c" /><circle cx="32" cy="32" r="9" fill="#f97316" /></svg>),
    feats: ['Everything in Basic +', 'Team Collaboration', 'Bulk Actions', '2-way Translation', 'Advanced Reporting', 'Customizable Dashboards', 'Priority Support'],
  },
  {
    id: 'enterprise', name: 'Enterprise', desc: 'Built for large organizations needs.', monthly: 39, cta: 'Start 7-day free trial',
    icon: (<svg className="pr-plan-icon" viewBox="0 0 48 48" aria-hidden="true">{[0, 45, 90, 135, 180, 225, 270, 315].map((d) => (<ellipse key={d} cx="24" cy="13" rx="5" ry="9" fill="#c084fc" opacity=".8" transform={`rotate(${d} 24 24)`} />))}</svg>),
    feats: ['Everything in Basic +', 'SAML sso', 'Dedicated Account Manager', 'Enterprise Integrations', 'Data Analytics', 'Security Enhancements', 'Custom Workflows'],
  },
];

export const PricingSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  const [yearly, setYearly] = useState(false);

  return (
    <section id="pricing" ref={ref} className="story-section" aria-labelledby="pr-pricing-title">
      <div className="pr-center-head">
        <span className="lp-label lp-reveal">Pricing &amp; Plans</span>
        <h2 id="pr-pricing-title" className="lp-h2 lp-reveal" style={{ marginTop: 22 }}>Affordable Pricing Plans</h2>
        <p className="lp-reveal" style={{ color: 'var(--pr-muted)', fontSize: 17, lineHeight: 1.6, marginTop: 14 }}>
          Flexible, transparent pricing to support your team&apos;s productivity and growth at every stage.
        </p>
      </div>

      <div className="pr-billing lp-reveal">
        <span className={yearly ? 'off' : undefined} id="pr-billed-monthly">Billed Monthly</span>
        <span className="pr-switch-wrap">
          <button
            type="button" role="switch" aria-checked={yearly} className="pr-switch"
            aria-labelledby="pr-billed-monthly pr-billed-yearly"
            onClick={() => setYearly((v) => !v)}
          />
        </span>
        <span className={!yearly ? 'off' : undefined} id="pr-billed-yearly">Billed yearly</span>
      </div>
      <p className="lp-reveal" role="status" style={{ textAlign: 'center', color: 'var(--pr-muted)', fontSize: 13.5, marginTop: 10 }}>
        {yearly
          ? 'Yearly billing selected — the per-member monthly rate is unchanged in this preview; your yearly total is confirmed before any payment.'
          : 'Monthly billing selected. Prices shown per member / month.'}
      </p>

      <div className="pr-price-grid">
        {PLANS.map((plan) => (
          <article className={`pr-plan lp-reveal${plan.pro ? ' is-pro' : ''}`} key={plan.id}>
            <div className="pr-plan-inner">
              {plan.icon}
              <h3>{plan.name}</h3>
              <p className="desc">{plan.desc}</p>
              <p className="amt"><b>{`$${plan.monthly}`}</b><span>per member / month</span></p>
              <button type="button" className="lp-pill-btn cta" onClick={() => goTo('/dashboard')}>{plan.cta}</button>
            </div>
            <div className="feats">
              <ul>
                {plan.feats.map((f) => <li key={f}><Check size={16} strokeWidth={2.6} aria-hidden="true" /> {f}</li>)}
              </ul>
            </div>
          </article>
        ))}
      </div>

      <div className="pr-banner lp-reveal">
        <span>We just launched our startup program - <span className="pr-grad-text">Get 50% off</span></span>
        <button type="button" className="lp-pill-btn" onClick={() => jumpTo('contact')}>Apply Now</button>
      </div>

      <div className="pr-trust lp-reveal">
        <span><Calendar size={17} aria-hidden="true" /> Free 7 days trial</span>
        <span><CreditCard size={17} aria-hidden="true" /> No credit card required</span>
        <span><Database size={17} aria-hidden="true" /> Data migration</span>
      </div>
    </section>
  );
};
export default PricingSection;
