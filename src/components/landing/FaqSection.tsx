import React, { useState } from 'react';
import { jumpTo } from './navigation';
import { useReveal } from './useReveal';

const FAQS: [string, string][] = [
  ['What is Look Through?', 'Look Through is the connected workspace for teams — meetings, tasks, projects, learning, and operations brought together in one clear view, with AI assistance that prepares the next step for your review.'],
  ['How can I track team progress?', 'Open any project timeline to see phases, owners, and completion at a glance — blocked items are flagged with the decision they are waiting on.'],
  ['How does Look Through improve productivity?', 'Work stays in one place: priorities, deadlines, comments, and files are attached to the task itself, so less time goes to chasing context across tools.'],
  ['Can I manage multiple projects at once?', 'Yes. Each project keeps its own board and timeline, and your teams view brings active work from every project together.'],
  ['Is Look Through easy to use?', 'Boards mirror the familiar in-progress, todo, and done columns, and custom fields let each team shape tasks to its own workflow.'],
  ['Does Look Through offer task automation?', 'Bulk actions and smart labels help you update many tasks at once. Automation capabilities shown in the product preview are illustrative — confirm the current feature set at signup.'],
  ['Can I integrate Look Through with other tools?', 'Enterprise plans list dedicated integrations; availability depends on your plan. Integrations appear in your workspace only once they are configured.'],
  ['Is there a mobile version of Look Through?', 'Look Through is built responsively, so boards and timelines remain usable on phones and tablets between meetings.'],
  ['Is Look Through suitable for small teams?', 'Yes — the Basic plan is designed for small teams and startups, and you can invite more people as you grow.'],
  ['How secure is Look Through?', 'Enterprise plans include SAML SSO and security enhancements. Data is scoped to your organization and protected operations are checked on the server.'],
];

export const FaqSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  const [open, setOpen] = useState<number | null>(0);
  const left = FAQS.map((f, i) => ({ ...{ q: f[0], a: f[1] }, i })).filter((_, idx) => idx % 2 === 0);
  const right = FAQS.map((f, i) => ({ q: f[0], a: f[1], i })).filter((_, idx) => idx % 2 === 1);

  const item = (q: string, a: string, i: number) => (
    <div className="pr-faq-item" key={q} aria-expanded={open === i}>
      <button type="button" onClick={() => setOpen(open === i ? null : i)}
        aria-expanded={open === i} aria-controls={`pr-faq-panel-${i}`} id={`pr-faq-btn-${i}`}>
        {q}<span className="pm" aria-hidden="true">+</span>
      </button>
      {open === i && <p className="ans" id={`pr-faq-panel-${i}`} role="region" aria-labelledby={`pr-faq-btn-${i}`}>{a}</p>}
    </div>
  );

  return (
    <section id="faq" ref={ref} className="story-section" aria-labelledby="pr-faq-title">
      <div className="pr-center-head">
        <span className="lp-label lp-reveal">FAQs</span>
        <h2 id="pr-faq-title" className="lp-h2 lp-reveal" style={{ marginTop: 22 }}>Frequently Asked Questions</h2>
      </div>
      <div className="pr-faq-grid lp-reveal">
        <div>{left.map(({ q, a, i }) => item(q, a, i))}</div>
        <div>{right.map(({ q, a, i }) => item(q, a, i))}</div>
      </div>
      <div className="yellow-help lp-reveal">
        <div>
          <b>Have Questions? We’re Here to Help!</b>
          <p>Reach out to our support team for any queries or assistance.</p>
        </div>
        <button type="button" className="lp-pill-btn" onClick={() => jumpTo('contact')}>Contact Us</button>
      </div>
    </section>
  );
};
export default FaqSection;
