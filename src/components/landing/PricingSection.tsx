import React, { useState } from 'react';
import { ArrowRight, Check, Calendar, Users, Clock, Sparkles, Folder, Settings } from 'lucide-react';
import { goTo, jumpTo } from './navigation';
import { useReveal } from './useReveal';

const plans = [
  {
    id: 'free',
    name: 'Free',
    price: '$10',
    billing: '/month',
    featured: false,
    bullets: [
      'Up to 10 active tasks',
      'Basic project boards',
      'Email notifications',
    ],
    cta: 'Join Waitlist' as const,
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '$25',
    billing: '/month',
    featured: true,
    bullets: [
      'Unlimited tasks and projects',
      'AI prioritization',
      'Meeting integration',
      'Export reports',
    ],
    cta: 'Join Waitlist' as const,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: '$39',
    billing: '/month',
    featured: false,
    bullets: [
      'Everything in Pro',
      'Role-based permissions',
      'SSO and SCIM',
      'Dedicated support',
      'API access',
    ],
    cta: 'Contact Us' as const,
  },
];

export const PricingSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  const [audience, setAudience] = useState<'individuals' | 'teams'>('teams');

  return (
    <section id="pricing" ref={ref} className="story-section" aria-labelledby="lp-pricing-title">
      <div className="lp-label">Pricing</div>
      <div className="story-split-heading">
        <h2 id="lp-pricing-title" className="lp-h2 lp-reveal">Plans without<br /><em>made-up numbers.</em></h2>
        <div className="lp-reveal">
          <p className="lp-lead">
            Choose who you are shopping for to see what each plan includes. Prices and billing details are
            published only when the commercial model is connected.
          </p>
          <div className="lp-price-switch" role="group" aria-label="Show plans for">
            <button type="button" aria-pressed={audience === 'individuals'} onClick={() => setAudience('individuals')}>
              Individuals
            </button>
            <button type="button" aria-pressed={audience === 'teams'} onClick={() => setAudience('teams')}>
              Teams
            </button>
          </div>
        </div>
      </div>

      <div className="lp-price-grid">
        {plans.map((plan, index) => (
          <article
            className={`lp-price-card${plan.featured ? ' is-featured' : ''}${audience === 'individuals' && plan.id !== 'free' ? ' is-muted' : ''}`}
            key={plan.id}
            style={{ transitionDelay: `${index * 70}ms` }}
          >
            <div className="lp-price-header">
              <h3>{plan.name}</h3>
              <div className="lp-price-amount">
                {plan.price}{plan.billing}
              </div>
            </div>
            <p>{plan.name}</p>
            <ul>
              {plan.bullets.map((bullet, bindex) => (
                <li key={bindex}>
                  <Check size={15} aria-hidden="true" /> {bullet}
                </li>
              ))}
            </ul>
            <button type="button" className="lp-price-cta" onClick={() => goTo(plan.cta === 'Contact Us' ? '/contact' : '/dashboard')}>
              {plan.cta} <ArrowRight size={14} style={{ verticalAlign: -2 }} />
            </button>
          </article>
        ))}
      </div>

      <p className="lp-note" style={{ display: 'block', marginTop: 26 }}>
        No billing, trial, or discount claims are made until the commercial terms are confirmed.
      </p>
    </section>
  );
};
export default PricingSection;
