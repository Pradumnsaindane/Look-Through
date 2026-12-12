import React from 'react';
import { useReveal } from './useReveal';

const metrics = [
  { label: '0', labelClassName: 'text-4xl font-bold', detail: 'tasks synced daily' },
  { label: '99.8%', labelClassName: 'text-xl font-medium', detail: 'on-time task completion' },
  { label: '40%', labelClassName: 'text-xl font-medium', detail: 'time saved per week' },
];

export const PainPointSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();

  return (
    <section id="pain-points" ref={ref} className="story-section" aria-labelledby="lp-painpoint-title">
      <div className="lp-label">Pain points</div>
      <div className="story-split-heading">
        <h2 id="lp-painpoint-title" className="lp-h2 lp-reveal">
          Working across tools is costing you more than you think
        </h2>
        <p className="lp-reveal">
          Teams juggle an average of 4.2 tools to manage work, leading to context switching,
          delayed decisions, and lost context. Below are the real costs of fragmented work.
        </p>
      </div>

      <div className="lp-metrics-row">
        {metrics.map((metric, index) => (
          <div key={index} className="lp-metric-item">
            <div className={metric.labelClassName}>{metric.label}</div>
            <div className="lp-metric-detail">{metric.detail}</div>
          </div>
        ))}
      </div>
    </section>
  );
};
export default PainPointSection;
