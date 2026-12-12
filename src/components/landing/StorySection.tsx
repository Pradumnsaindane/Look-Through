import React from 'react';
import { Bell, CalendarRange, ChevronDown, Star, Users } from 'lucide-react';
import { useReveal } from './useReveal';
import { CheckSq } from './shared';

const FEATS = [
  { icon: CalendarRange, color: '#e11d48', title: 'Timeline View', body: 'Visualize tasks and deadlines at a glance.' },
  { icon: Star, color: '#9333ea', title: 'Project Management', body: 'Manage projects with priorities and due dates.' },
  { icon: Users, color: '#16a34a', title: 'Collaboration', body: 'Connect through task comments and updates.' },
  { icon: Bell, color: '#f97316', title: 'Notifications', body: 'Stay updated with alerts for key changes.' },
];

const CHECKS: [string, string][] = [
  ['Interactive Timeline', 'Track and organize tasks visually.'],
  ['Custom Fields', 'Tailor tasks to your workflow.'],
  ['Real-Time Sync', 'Stay updated instantly.'],
  ['Team Comments', 'Collaborate directly on tasks.'],
];

const AVATARS = [
  { init: 'JM', bg: '#db2777' }, { init: 'AS', bg: '#2563eb' }, { init: 'RK', bg: '#16a34a' }, { init: 'TP', bg: '#9333ea' },
];

const LayeredTasks: React.FC = () => (
  <div className="pr-layer" role="img" aria-label="Illustrative Look Through interface showing a day-planning board, a task detail card, and an appointment task panel">
    <div className="back" aria-hidden="true">
      <p style={{ margin: '0 0 10px', fontWeight: 650, fontSize: 13 }}>◉ Day Planning</p>
      <p style={{ margin: 0, color: '#a39d97', fontSize: 11 }}>Overview · List · Board · <b style={{ color: '#262626' }}>Timeline</b> · Calendar</p>
      <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
        {[62, 40, 74].map((w, i) => <span key={i} style={{ display: 'block', height: 22, width: `${w}%`, borderRadius: 6, background: '#fff', border: '1px solid #ebe7e2' }} />)}
      </div>
    </div>
    <div className="front" aria-hidden="true">
      <p style={{ margin: '0 0 4px', fontSize: 12, fontWeight: 700 }}>Aviro — Branding</p>
      <p style={{ margin: 0, color: '#a39d97', fontSize: 10.5 }}>Healthcare · Product—Design ‘Aviro’</p>
      <p style={{ margin: '10px 0 0', fontSize: 11 }}>Deadline <b>24 October 2024</b></p>
      <p style={{ margin: '6px 0 0', fontSize: 11, color: '#55524e' }}>Labels <span style={{ background: '#ede9fe', borderRadius: 5, padding: '1px 7px' }}>Design</span> <span style={{ background: '#fef3c7', borderRadius: 5, padding: '1px 7px' }}>High</span></p>
      <p style={{ margin: '12px 0 0', fontSize: 11, color: '#55524e', borderTop: '1px solid #f0eeeb', paddingTop: 10 }}>💬 Jimmy Anderson · 2 hours ago<br />Hey guys, I have updated the wireframe!</p>
    </div>
    <div className="side" aria-hidden="true">
      <p style={{ margin: '0 0 10px', fontSize: 12.5, fontWeight: 700 }}>Schedule me an appointment with my endocrinologist</p>
      <div style={{ display: 'grid', gap: 8, fontSize: 11, color: '#55524e' }}>
        <span>Assignee <b style={{ color: '#262626' }}>Jennifer Anniston</b></span>
        <span>Due Date <b style={{ color: '#262626' }}>Jul 14 – 24</b></span>
        <span>Projects <span style={{ background: '#fce7f3', borderRadius: 5, padding: '1px 7px' }}>Event Planning</span></span>
        <span>Status <span style={{ background: '#ede9fe', borderRadius: 5, padding: '1px 7px' }}>In Progress</span> · Priority <span style={{ background: '#dcfce7', borderRadius: 5, padding: '1px 7px' }}>Low</span></span>
      </div>
      <p style={{ margin: '12px 0 0', fontSize: 11, color: '#55524e', borderTop: '1px solid #f0eeeb', paddingTop: 10 }}>✓comments &nbsp; Updates<br />John Smith · 17th Nov, 2024<br />“Hi 👋 I’ll do that task now, you can start working on another task!”</p>
    </div>
  </div>
);

const TimelinePanel: React.FC = () => (
  <div className="pr-card-panel" role="img" aria-label="Illustrative project timeline from January to September with design, prototyping, and maintenance phases, and an assign-task control">
    <div className="pr-tl-head">▦ Project Timeline <span style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}><Bell size={14} aria-hidden="true" /><span aria-hidden="true">▢</span></span></div>
    <div className="pr-tl-months" aria-hidden="true">{['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP'].map((m) => <span key={m}>{m}</span>)}</div>
    <div className="pr-tl-row"><span className="pr-tl-bar" style={{ left: '2%', width: '34%' }}>Design &amp; Development<small>Jan 02 to Apr 04</small></span></div>
    <div className="pr-tl-row"><span className="pr-tl-bar" style={{ left: '38%', width: '42%' }}>Prototyping &amp; Microinteraction<small>May 01 to Aug 22</small></span></div>
    <div className="pr-tl-row"><span className="pr-tl-bar" style={{ left: '2%', width: '30%' }}>Web Maintenance<small>Jan 02 to Jun 01</small></span></div>
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 10 }}>
      <span style={{ background: '#17141a', color: '#fff', borderRadius: 999, padding: '7px 16px', fontSize: 12.5, fontWeight: 650, boxShadow: '0 0 0 2px rgba(217,70,239,.5)' }}>Assign Task <ChevronDown size={13} aria-hidden="true" style={{ verticalAlign: -2 }} /></span>
      <span style={{ width: 1, height: 18, background: '#e879f9' }} aria-hidden="true" />
      <span className="pr-avatars">{AVATARS.map((a) => <i key={a.init} style={{ background: a.bg }}>{a.init}</i>)}</span>
      <span style={{ marginTop: 8, fontSize: 11, color: '#a39d97' }}>Deployment &amp; Hosting · Jan 02 to Apr 04</span>
    </div>
  </div>
);

export const StorySection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  return (
    <>
      <section id="features" ref={ref} className="story-section" aria-labelledby="pr-feat1-title">
        <div className="pr-split">
          <div>
            <span className="lp-label">Task Management</span>
            <h2 id="pr-feat1-title" className="lp-h2 lp-reveal" style={{ marginTop: 20 }}>All Your Tasks,<br />Organized<br />Effortlessly</h2>
            <div className="pr-feat-grid">
              {FEATS.map((f) => (
                <div className="cell lp-reveal" key={f.title}>
                  <f.icon size={22} style={{ color: f.color }} aria-hidden="true" />
                  <h3>{f.title}</h3><p>{f.body}</p>
                </div>
              ))}
            </div>
          </div>
          <LayeredTasks />
        </div>
      </section>

      <section className="story-section" style={{ paddingTop: 0 }} aria-labelledby="pr-feat2-title">
        <div className="pr-split">
          <TimelinePanel />
          <div>
            <span className="lp-label">Powerful Features</span>
            <h2 id="pr-feat2-title" className="lp-h2 lp-reveal" style={{ marginTop: 20 }}>Work Smarter with<br />Powerful Features</h2>
            <p className="lp-reveal" style={{ color: 'var(--pr-muted)', fontSize: 16.5, lineHeight: 1.6, marginTop: 16, maxWidth: '46ch' }}>
              Effortlessly manage tasks, collaborate with teams, and meet deadlines with precision and clarity.
            </p>
            <ul className="pr-checklist lp-reveal">
              {CHECKS.map(([b, rest]) => <li key={b}><CheckSq /> <span><b>{b}</b> — {rest}</span></li>)}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
};
export default StorySection;
