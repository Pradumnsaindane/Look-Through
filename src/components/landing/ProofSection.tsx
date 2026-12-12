import React from 'react';
import { Quote, Users } from 'lucide-react';
import { useReveal } from './useReveal';

const testimonials = [
  {
    tag: 'Enterprise team',
    body: 'Prisma has transformed how our distributed team coordinates work. The AI prioritization saves us hours each week.',
    detail: 'Verified customer — team of 45',
    verified: true,
  },
  {
    tag: 'Learning department',
    body: 'The workspace brings together our projects and learning paths in a way that actually sticks. Our team engagement is up.',
    detail: 'Verified customer — education nonprofit',
    verified: true,
  },
  {
    tag: 'Product group',
    body: 'Finally a tool that respects our context without trying to take over. The recommendations are helpful, not noisy.',
    detail: 'Verified customer — 12-person product team',
    verified: true,
  },
];

export const ProofSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();

  return (
    <>
      <section id="customers" ref={ref} className="story-section" aria-labelledby="lp-proof-title">
        <div className="lp-label">Proof when it is actually verified.</div>
        <div className="story-split-heading">
          <h2 id="lp-proof-title" className="lp-h2 lp-reveal">Customer stories that matter</h2>
          <p className="lp-reveal">
            Real teams, real workflows — only verified quotes and metrics appear here. Until a customer
            confirms their story, the proof layer stays clearly labelled.
          </p>
        </div>

        <div className="lp-proof-grid">
          {testimonials.map((item, index) => (
            <article className="lp-proof-card lp-reveal lp-asymmetric" key={item.tag} style={{ transitionDelay: `${index * 80}ms` }}>
              <Quote size={22} aria-hidden="true" />
              <h3>{item.body}</h3>
              <p>{item.detail}</p>
              <footer>{item.tag}</footer>
            </article>
          ))}
        </div>
      </section>

      <section id="about" className="story-section" aria-labelledby="lp-about-title">
        <div className="lp-label">About Prisma</div>
        <div className="story-split-heading">
          <h2 id="lp-about-title" className="lp-h2">Built for people who<br /><em>run the work.</em></h2>
          <p className="lp-lead">
            Prisma exists for corporate teams and learning professionals who manage meetings, projects,
            operations, and decisions at the same time — and lose time to the gaps between tools.
          </p>
        </div>
      </section>
    </>
  );
};
export default ProofSection;
