import React from 'react';
import { Briefcase, Users, ShieldCheck, Zap } from 'lucide-react';
import { useReveal } from './useReveal';

const METRICS = [
  { icon: Users, value: '300K+', label: 'Team Collaborations' },
  { icon: ShieldCheck, value: '500K+', label: 'Tasks Completed' },
  { icon: Briefcase, value: '15M+', label: 'Projects Managed' },
  { icon: Zap, value: '150K+', label: 'Successful Integrations' },
];

export const PainPointSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  return (
    <section id="why-prismo" ref={ref} className="story-section pr-pain" aria-labelledby="pr-pain-title">
      <h2 id="pr-pain-title" className="pr-pain-grid lp-reveal">
        <span className="pr-pain-left">
          Wave goodbye to
          <svg width="84" height="30" viewBox="0 0 92 30" aria-hidden="true" style={{ display: 'block', marginLeft: 'auto', marginTop: 2 }}>
            <defs><linearGradient id="pr-arrow" x1="0" x2="1"><stop offset="0" stopColor="#ff4b2e" /><stop offset="1" stopColor="#9333ea" /></linearGradient></defs>
            <path d="M4 22 C 26 5, 44 5, 74 14 M66 5 l11 9 -13 5" fill="none" stroke="url(#pr-arrow)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="pr-pain-right">
          <span className="w1">missed deadlines</span>
          <span className="w2">disorganized workflows</span>
          <span className="pr-grad-text">unnecessary complexity</span>
          <span className="w3">slow progress</span>
          <span className="w4">wasted time</span>
        </span>
      </h2>

      <div className="pr-metrics" role="group" aria-label="Platform statistics from the reference design (verify before publishing)">
        {METRICS.map((m) => (
          <div className="pr-metric lp-reveal" key={m.label}>
            <span className="ic"><m.icon size={21} aria-hidden="true" /></span>
            <b>{m.value}</b><span>{m.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
};
export default PainPointSection;
