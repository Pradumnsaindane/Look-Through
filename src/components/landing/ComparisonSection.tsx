import React from 'react';
import { useReveal } from './useReveal';

const comparison = [
  { title: 'Prisma', description: 'One workspace for tasks, projects, meetings, and learning — with AI that prepares recommendations for your review. Built on verified context.', accent: 'prisma-accent-peach' },
  { title: 'Traditional tools', description: 'Scattered tabs, disconnected data, manual status updates, and no unified view of what needs attention next.', accent: 'gray' },
];

export const ComparisonSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();

  return (
    <section id="comparison" ref={ref} className="story-section" aria-labelledby="lp-comparison-title">
      <div className="lp-label">Compare options</div>
      <div className="story-split-heading">
        <h2 id="lp-comparison-title" className="lp-h2 lp-reveal">Prisma vs. traditional tools</h2>
        <p className="lp-reveal">
          See how a connected workspace eliminates the friction of switching between tools and losing context.
        </p>
      </div>

      <div className="lp-comparison-grid">
        {comparison.map((item, index) => (
          <article key={index} className="lp-comparison-card">
            <div className="lp-accent-bar" style={{ background: item.accent === 'prisma-accent-peach' ? 'var(--prisma-accent-peach)' : 'var(--story-line)' }} />
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
};
export default ComparisonSection;
