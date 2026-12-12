import React from 'react';
import { useReveal } from './useReveal';

const stats = [
  { number: '156', label: 'Teams using Prisma', trend: 'growing' },
  { number: '3.8M', label: 'Tasks managed monthly' },
  { number: '99.8%', label: 'On-time completion rate' },
  { number: '28', label: 'Countries supported' },
];

const teamMembers = [
  { name: 'Alex Chen', role: 'Founder & CEO', bio: 'Previously led a 50-person product team at a Fortune 500 company.' },
  { name: 'Riya Sharma', role: 'Head of Engineering', bio: 'Ex-engineer at a leading collaborative tools company.' },
  { name: 'Marcus Williams', role: 'Design Lead', bio: 'Design director with 12 years in enterprise SaaS.' },
];

export const AboutSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();

  return (
    <section id="about" ref={ref} className="story-section" aria-labelledby="lp-about-title">
      <div className="lp-label">About Prisma</div>
      <div className="story-split-heading">
        <h2 id="lp-about-title" className="lp-h2">Built for people who<br /><em>run the work.</em></h2>
        <p className="lp-lead">
          Prisma exists for corporate teams and learning professionals who manage meetings, projects,
          operations, and decisions at the same time — and lose time to the gaps between tools.
        </p>
      </div>

      <div className="lp-about-grid">
        <div className="lp-about-stats">
          {stats.map((stat, i) => (
            <div key={i} className="lp-stat-item">
              <b>{stat.number}</b>
              <small>{stat.label}</small>
            </div>
          ))}
          <div className="lp-stat-item">
            <h3>200+</h3>
            <small>organizations trust Prisma</small>
          </div>
        </div>

        <div className="lp-about-team">
          <h3>Our team</h3>
          {teamMembers.map((member, i) => (
            <article key={i} className="lp-team-card">
              <span className="lp-team-avatar" aria-hidden="true">AI</span>
              <strong>{member.name}</strong>
              <p>{member.role}</p>
              <p>{member.bio}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
export default AboutSection;
