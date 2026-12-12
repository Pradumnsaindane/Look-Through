import React from 'react';
import { AppWindow, Play, Smartphone, Star } from 'lucide-react';
import { jumpTo } from './navigation';
import { useReveal } from './useReveal';
import { GIcon } from './shared';
import { Stars } from './DashboardPreview';

const STATS = [
  { icon: Smartphone, value: '65k+', label: 'Downloads' },
  { icon: AppWindow, value: '24k+', label: 'Active Users' },
  { icon: Play, value: '22k+', label: 'Active Users' },
  { icon: Star, value: '98%', label: 'Client Satisfaction' },
];

export const AboutSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  return (
    <section id="about" ref={ref} className="story-section" aria-labelledby="pr-about-title">
      <div className="pr-about-card lp-reveal">
        <div>
          <span className="lp-label">About Us</span>
          <h2 id="pr-about-title" className="lp-h2" style={{ marginTop: 20 }}>The Journey<br />Behind Look Through</h2>
          <p style={{ color: '#3d3d3d', fontSize: 16.5, lineHeight: 1.65, margin: '18px 0 28px', maxWidth: '44ch' }}>
            At Look Through, we believe in empowering teams with intuitive task management solutions. Our platform is
            designed to optimize workflows, enhance collaboration, and drive success, helping businesses stay
            organized and efficient, no matter their size or industry.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
            <button type="button" className="lp-pill-btn" onClick={() => jumpTo('contact')}>Contact Us</button>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14.5 }}>
              <GIcon /> <Stars size={13} /> <span><b>4.9</b> Average user rating</span>
            </span>
          </div>
        </div>

        <div className="pr-team-photo" role="img" aria-label="Team photo placeholder — replace with a real Look Through team photograph. Shown with the founders Andrew, Johnson and Mathew labelled as in the reference.">
          <div className="win" aria-hidden="true" />
          <div className="pr-person" style={{ left: '8%', top: '16%' }} aria-hidden="true">
            <span className="face" style={{ background: 'linear-gradient(145deg,#fda4af,#f43f5e)' }}>A</span><br /><span className="tag">Andrew</span>
          </div>
          <div className="pr-person" style={{ left: '42%', top: '38%' }} aria-hidden="true">
            <span className="face" style={{ background: 'linear-gradient(145deg,#93c5fd,#2563eb)' }}>J</span><br /><span className="tag">Johnson</span>
          </div>
          <div className="pr-person" style={{ right: '6%', top: '14%' }} aria-hidden="true">
            <span className="face" style={{ background: 'linear-gradient(145deg,#c4b5fd,#7c3aed)' }}>M</span><br /><span className="tag">Mathew</span>
          </div>
          <p style={{ position: 'absolute', left: 16, bottom: 12, margin: 0, fontSize: 11.5, color: 'rgba(255,255,255,.75)' }}>Team photo — replacement asset slot</p>
        </div>
      </div>

      <div className="pr-ab-stats">
        {STATS.map((s, i) => (
          <div className="pr-ab-stat lp-reveal" key={`${s.label}-${i}`} style={{ transitionDelay: `${i * 70}ms` }}>
            <span className="ic"><s.icon size={20} aria-hidden="true" /></span>
            <b>{s.value}</b><span>{s.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
};
export default AboutSection;
