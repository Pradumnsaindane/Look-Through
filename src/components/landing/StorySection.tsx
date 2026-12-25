import React from 'react';
import { useReveal } from './useReveal';
import { ContainerScroll } from '../ui/container-scroll-animation';
import { StoryTabletMockup } from './StoryTabletMockup';

const steps = [
  {
    n: '01',
    title: 'Everything lands in one place',
    body: 'Customer records, tasks, dashboard metrics, and finance entries arrive in the same workspace instead of scattered across tools.',
  },
  {
    n: '02',
    title: 'Context connects automatically',
    body: 'A customer profile shows the invoices, deals, and activity the database actually holds — so nobody rebuilds the story by hand.',
  },
  {
    n: '03',
    title: 'The next action is visible',
    body: 'Tasks are ordered by due date, and the assistant answers from records you can access — preparing a draft you review before anything changes.',
  },
];

export const StorySection: React.FC = () => {
  const ref = useReveal<HTMLElement>();

  return (
    <section id="how-it-works" ref={ref} className="story-section" aria-labelledby="lp-story-title">
      <div className="lp-label">How Look Through works</div>
      <div className="story-split-heading">
        <h2 id="lp-story-title" className="lp-h2 lp-reveal">Stop stitching the story<br /><em>together yourself.</em></h2>
        <p className="lp-reveal">
          Every signal already exists somewhere in your business. Look Through brings it forward at the moment
          someone has to decide — with the evidence attached.
        </p>
      </div>

      <ContainerScroll>
        <StoryTabletMockup />
      </ContainerScroll>
      <p className="lp-note" style={{ display: 'block', textAlign: 'center', marginTop: 14 }}>
        Illustrative product view — the numbers shown are placeholders, not live workspace data.
      </p>

      <p className="story-center-copy">One context. Fewer blind spots. Better next actions.</p>

      <div className="lp-story-grid">
        {steps.map((step, index) => (
          <article className="lp-story-card lp-reveal" key={step.n} style={{ transitionDelay: `${index * 90}ms` }}>
            <b>{step.n}</b>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
};

export default StorySection;
