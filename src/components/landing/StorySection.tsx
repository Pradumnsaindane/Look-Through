import React from 'react';
import { useReveal } from './useReveal';

const steps = [
  {
    n: '01',
    title: 'Organize tasks in one place',
    body: 'All your tasks, projects, and subtasks live in a single workspace — no more switching between apps.',
  },
  {
    n: '02',
    title: 'Context connects automatically',
    body: 'A task points to the project it moves forward, the meeting it came from, and the decision it depends on — so nobody rebuilds the story by hand.',
  },
  {
    n: '03',
    title: 'The next action is visible',
    body: 'Signals are ranked by what needs attention, and the assistant prepares a recommendation you can review, edit, or approve.',
  },
];

export const StorySection: React.FC = () => {
  const ref = useReveal<HTMLElement>();

  return (
    <section id="how-it-works" ref={ref} className="story-section" aria-labelledby="lp-story-title">
      <div className="lp-label">How Prisma works</div>
      <div className="story-split-heading">
        <h2 id="lp-story-title" className="lp-h2 lp-reveal">Stop stitching the story<br /><em>together yourself.</em></h2>
        <p className="lp-reveal">
          Every signal already exists somewhere in your business. Prisma brings it forward at the moment
          someone has to decide — with the evidence attached.
        </p>
      </div>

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
