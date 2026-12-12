import React from 'react';
import { FolderDown, RefreshCw, Search, Tag, Timer } from 'lucide-react';
import { jumpTo } from './navigation';
import { useReveal } from './useReveal';
import { DashboardPreview } from './DashboardPreview';

const COLS = [
  { icon: FolderDown, title: 'File Sharing', body: 'Easily upload and share project files securely.' },
  { icon: RefreshCw, title: 'Team Sync', body: 'Keep your team aligned with real-time updates.' },
  { icon: Timer, title: 'Time Tracker', body: 'Log work hours directly within the platform.' },
  { icon: Tag, title: 'Task Tags', body: 'Organize tasks with editable tags for quick filtering.' },
];

const CHIPS: { label: string; color: string }[] = [
  { label: 'Resource Allocation', color: '#3f6212' },
  { label: 'Advanced Analytics', color: '#ef4444' },
  { label: 'Real-time Collaboration', color: '#6366f1' },
  { label: 'Task Management', color: '#f5b301' },
  { label: 'Security Measures', color: '#a855f7' },
];

const PEOPLE = [
  { init: 'AS', name: 'Angela Smith', note: '16 task in progress', bg: '#db2777' },
  { init: 'SW', name: 'Samantha William', note: '25 task in progress', bg: '#2563eb' },
  { init: 'SW', name: 'Samantha William', note: '35 task in progress', bg: '#9333ea' },
  { init: 'AH', name: 'Andy Hope', note: '12 task in progress', bg: '#16a34a' },
];

export const DarkProductSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  return (
    <section id="product-overview" ref={ref} className="story-section story-dark" aria-labelledby="pr-dark-title">
      <div className="pr-center-head pr-wide-head">
        <span className="lp-label lp-reveal">Product Overview</span>
        <h2 id="pr-dark-title" className="lp-h2 lp-reveal" style={{ marginTop: 24, fontSize: 'clamp(32px, 4vw, 50px)' }}>Simplify Task Management<br />with Powerful Features</h2>
        <p className="lp-reveal" style={{ color: '#b7b0a6', fontSize: 16.5, lineHeight: 1.6, marginTop: 16 }}>
          Discover features designed to simplify workflows, boost productivity, and improve team collaboration seamlessly.
        </p>
        <div className="lp-reveal" style={{ marginTop: 26 }}>
          <button type="button" className="lp-pill-btn is-ghost" onClick={() => jumpTo('trial')}>Get Started</button>
        </div>
      </div>

      <div className="pr-dark-wrap lp-reveal" style={{ marginTop: 56 }}>
        <div className="pr-grad-frame">
          <div className="pr-frame-inner"><DashboardPreview url="lander.studio" /></div>
        </div>
        <div className="pr-float pr-float-l" aria-hidden="true">
          <p style={{ margin: '0 0 10px', fontWeight: 650, fontSize: 12.5 }}>Assign task to</p>
          <p style={{ display: 'flex', gap: 7, alignItems: 'center', margin: '0 0 10px', background: '#f6f4f1', borderRadius: 8, padding: '7px 10px', color: '#8a8580' }}><Search size={12} /> Search</p>
          {PEOPLE.map((p) => (
            <p key={`${p.name}-${p.note}`} style={{ display: 'flex', alignItems: 'center', gap: 9, margin: '0 0 9px' }}>
              <span style={{ width: 26, height: 26, borderRadius: '50%', background: p.bg, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 9.5, fontWeight: 700 }}>{p.init}</span>
              <span style={{ fontWeight: 600 }}>{p.name}</span>
              <span style={{ marginLeft: 'auto', color: '#1f9d66', fontSize: 10.5 }}>＋ {p.note}</span>
            </p>
          ))}
        </div>
        <div className="pr-float pr-float-r" aria-hidden="true">
          <p style={{ margin: '0 0 8px' }}><span style={{ border: '1px solid #e9b8d6', color: '#a21caf', borderRadius: 999, padding: '2px 10px', fontSize: 10.5, fontWeight: 650 }}>Copywriting</span><span style={{ float: 'right', color: '#a39d97' }}>•••</span></p>
          <p style={{ margin: '0 0 10px', lineHeight: 1.5 }}>Sint ex excepteur proident adipisicing occaecat pariatur.</p>
          <p style={{ margin: 0, color: '#8a8580', fontSize: 11 }}>▦ Mar 14 &nbsp; ♡ 2 &nbsp; 💬 4</p>
        </div>
      </div>

      <div className="pr-dark-feats">
        {COLS.map((c) => (
          <div className="c lp-reveal" key={c.title}>
            <c.icon size={22} aria-hidden="true" />
            <h3>{c.title}</h3><p>{c.body}</p>
          </div>
        ))}
      </div>

      <div className="pr-other lp-reveal"><span>Other Interesting Features</span></div>
      <div className="pr-chips lp-reveal">
        {CHIPS.map((c) => (
          <a key={c.label} href="#unique" onClick={(e) => { e.preventDefault(); jumpTo('unique'); }}>
            <i style={{ background: c.color }} aria-hidden="true" />{c.label}
          </a>
        ))}
      </div>
    </section>
  );
};
export default DarkProductSection;
