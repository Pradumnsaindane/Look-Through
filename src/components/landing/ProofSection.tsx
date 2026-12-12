import React from 'react';
import { useReveal } from './useReveal';

type Card =
  | { kind: 'stat'; cls: string; big: string; cap: string; logo: string }
  | { kind: 'quote'; text: string; name: string; role: string; init: string; bg: string };

const CARDS: Card[] = [
  { kind: 'stat', cls: 'pr-t10', big: '10X', cap: 'Revenue Boost', logo: 'LOGO' },
  { kind: 'stat', cls: 'pr-t05', big: '2X', cap: 'Increase Efficiency', logo: 'logoipsum+' },
  {
    kind: 'quote',
    text: '"Look Through has completely transformed how our team manages tasks. The platform has made our workflow seamless and boosted overall productivity."',
    name: 'John Matthews', role: 'Project Manager', init: 'JM', bg: '#2563eb',
  },
  {
    kind: 'quote',
    text: '"With Look Through, we\'ve streamlined our project management, reducing time spent on administrative tasks. It\'s user-friendly, and our team is now more efficient than ever."',
    name: 'Sarah Collins', role: 'Operations Lead', init: 'SC', bg: '#db2777',
  },
  {
    kind: 'quote',
    text: '"We saw a massive improvement in our team\'s collaboration and communication. Look Through helped us organize tasks efficiently, leading to better outcomes across all projects."',
    name: 'David Chen', role: 'Team Lead', init: 'DC', bg: '#9333ea',
  },
  { kind: 'stat', cls: 'pr-t5x', big: '5X', cap: 'Team Growth', logo: 'LOGO' },
  {
    kind: 'quote',
    text: '"We\'ve increased our efficiency by at least 40% since implementing Look Through. It\'s helped our team stay aligned and deliver exceptional results."',
    name: 'Olivia Turner', role: 'Operations Director', init: 'OT', bg: '#f59e0b',
  },
  { kind: 'stat', cls: 'pr-t3x', big: '3X', cap: 'Increased Productivity', logo: 'LOGOIPSUM' },
];

const XIcon: React.FC = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L2.8 2h6.4l4.4 5.9L18.9 2Zm-1.1 18h1.7L7.1 3.9H5.3L17.8 20Z" /></svg>
);

export const ProofSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  return (
    <section id="testimonials" ref={ref} className="story-section" aria-labelledby="pr-testi-title">
      <div className="pr-center-head">
        <span className="lp-label lp-reveal">Testimonials</span>
        <h2 id="pr-testi-title" className="lp-h2 lp-reveal" style={{ marginTop: 22 }}>What Our Users Are<br />Saying About Us</h2>
      </div>
      {([[CARDS[0], CARDS[1], CARDS[2]], [CARDS[3], CARDS[4]], [CARDS[5], CARDS[6], CARDS[7]]] as const).map((row, ri) => (
        <div className={ri === 1 ? 'pr-trow2' : 'pr-trow3'} key={ri} style={{ marginTop: ri === 0 ? 52 : undefined }}>
          {row.map((c) => c.kind === 'stat' ? (
            <article className={`pr-tcard stat ${c.cls} lp-reveal`} key={c.big}>
              <span className="big">{c.big}</span><span className="cap">{c.cap}</span>
              <span className="lg" aria-hidden="true">{c.logo}</span>
            </article>
          ) : (
            <article className="pr-tcard quote lp-reveal" key={c.name}>
              <p>{c.text}</p>
              <div className="who">
                <span className="av" style={{ background: c.bg }} aria-hidden="true">{c.init}</span>
                <span><b>{c.name}</b><small>{c.role}</small></span>
                <span className="x" aria-hidden="true"><XIcon /></span>
              </div>
            </article>
          ))}
        </div>
      ))}
      <p className="pr-illustrative">Testimonials and figures reproduced from the reference design — replace with verified customer quotes and metrics before launch.</p>
    </section>
  );
};
export default ProofSection;
