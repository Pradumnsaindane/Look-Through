import React, { useState } from 'react';
import { useReveal } from './useReveal';

const industries = [
  { id: 'enterprise', label: 'Enterprise', color: 'prisma-accent-peach' },
  { id: 'education', label: 'Education', color: 'prisma-accent-pink' },
  { id: 'nonprofit', label: 'Nonprofit', color: 'prisma-accent-lavender' },
];

const enterpriseContent = [
  'Cross-functional teams coordinate projects, meetings, and learning in one workspace.',
  'AI prioritization surfaces the most critical decisions across departments.',
  'Role-based permissions and SSO keep sensitive data isolated.',
];

const educationContent = [
  'Learning paths are attached to projects and meetings for continuous skill development.',
  'AI suggests relevant resources based on team goals and deadlines.',
  'Easy export for compliance and reporting requirements.',
];

const nonprofitContent = [
  'Volunteer coordination and task tracking in a single interface.',
  'AI helps prioritize impact-maximizing activities with limited resources.',
  'Stakeholder reports are generated automatically from workspace data.',
];

export const IndustrySection: React.FC = () => {
  const [selected, setSelected] = useState(industries[0].id);
  const ref = useReveal<HTMLElement>();

  const contentMap: Record<string, string[]> = {
    enterprise: enterpriseContent,
    education: educationContent,
    nonprofit: nonprofitContent,
  };

  return (
    <section id="industries" ref={ref} className="story-section" aria-labelledby="lp-industry-title">
      <div className="lp-label">Industry use cases</div>
      <div className="story-split-heading">
        <h2 id="lp-industry-title" className="lp-h2">Prisma for<br /><em>your industry.</em></h2>
        <p className="lp-reveal">
          See how teams in your field use Prisma to unify work and eliminate context switching.
        </p>
      </div>

      <div className="lp-industry-tabs">
        {industries.map(({ id, label, color }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`lp-industry-tab-${id}`}
            aria-selected={selected === id}
            aria-controls={`lp-industry-panel-${id}`}
            className={selected === id ? 'lp-industry-tab-active' : 'lp-industry-tab'}
            onClick={() => setSelected(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="lp-industry-panel" id={`lp-industry-panel-${selected}`} role="tabpanel" aria-labelledby={`lp-industry-tab-${selected}`}>
        {contentMap[selected].map((line, i) => (
          <p key={i} className="lp-industry-point">
            {line}
          </p>
        ))}
      </div>
    </section>
  );
};
export default IndustrySection;
