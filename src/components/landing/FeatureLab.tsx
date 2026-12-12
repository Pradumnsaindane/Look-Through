import React, { useState } from 'react';
import { CalendarPlus, FolderOpen, Users } from 'lucide-react';
import { useReveal } from './useReveal';

type TabId = 'meetings' | 'planning' | 'documents';

const TABS: { id: TabId; label: string; icon: typeof Users; title: string; body: string }[] = [
  {
    id: 'meetings', label: 'Meetings and Collaboration', icon: Users,
    title: 'Seamless Collaboration for Effective Meetings',
    body: 'Easily schedule and manage meetings, collaborate in real-time, and keep everyone aligned for successful team interactions and faster decision-making.',
  },
  {
    id: 'planning', label: 'Planning and Tracking', icon: CalendarPlus,
    title: 'Plan Every Sprint on One Clear Timeline',
    body: 'Line up milestones, owners, and deadlines in a single view. Progress is read from the work itself — what shipped, what is blocked, and which decision is holding the next step.',
  },
  {
    id: 'documents', label: 'Events and Document Sharing', icon: FolderOpen,
    title: 'Share Documents Without Losing the Thread',
    body: 'Attach briefs, decks, and links directly to the tasks and meetings they belong to, so files stay searchable and nobody digs through chat history for the latest version.',
  },
];

const MiniUi: React.FC<{ tab: TabId }> = ({ tab }) => {
  if (tab === 'meetings') {
    const people = [
      ['Lina Kenny', 'Online', '12:45'], ['Wesley Ray', 'Online', '12:11'], ['Eula Burton', 'Offline', '12:09'],
      ['Viola Terry', 'Online', '11:45'], ['Vincent Burns', 'Offline', '11:41'], ['Neil Sutton', 'Offline', '11:16'], ['Lydia Sutton', 'Online', '11:05'],
    ] as const;
    return (
      <div className="pr-mini-ui" role="img" aria-label="Illustrative meeting workspace with direct messages and a shared project channel">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: 16 }}>
          <div>
            <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: 10, letterSpacing: '.06em', color: '#8a8580' }}>DIRECT MESSAGES</p>
            {people.map(([n, s, t]) => (
              <p key={n} style={{ margin: '0 0 7px', display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ width: 20, height: 20, borderRadius: '50%', background: '#e9e5e0', display: 'grid', placeItems: 'center', fontSize: 8.5, fontWeight: 700 }}>{n.split(' ').map((w) => w[0]).join('')}</span>
                <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{n}</span>
                <span className={s === 'Online' ? 'on' : 'off'} style={{ marginLeft: 'auto' }}>{s} {t}</span>
              </p>
            ))}
          </div>
          <div>
            <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: 11 }}>🏆 Zeeker Project</p>
            <p style={{ margin: '0 0 8px', background: '#fff', border: '1px solid #ebe7e2', borderRadius: 8, padding: 9 }}>Sarah Miller · Web Designer · 12:45 PM<br /><span style={{ color: '#55524e' }}>New Product Design Guidelines.pdf · 760.90 KB</span><br />Downloading… 65%</p>
            <p style={{ margin: 0, background: '#fff', border: '1px solid #ebe7e2', borderRadius: 8, padding: 9 }}>Edward Goodwin · Web Designer · 12:45 PM<br /><span style={{ color: '#55524e' }}>Shared reference images for the homepage concept.</span></p>
          </div>
        </div>
      </div>
    );
  }
  if (tab === 'planning') {
    const rows = [['Design & Development', 'Jan 02 – Apr 04', '68%'], ['Prototyping & Microinteraction', 'May 01 – Aug 22', '42%'], ['Launch checklist', 'Sep 01 – Sep 18', 'Ready']] as const;
    return (
      <div className="pr-mini-ui" role="img" aria-label="Illustrative planning timeline with phases and progress">
        {rows.map(([t, d, p]) => (
          <div className="row" key={t}><span style={{ fontWeight: 650 }}>{t}</span><span style={{ color: '#8a8580' }}>{d}</span><span style={{ marginLeft: 'auto', fontWeight: 650 }}>{p}</span></div>
        ))}
        <p style={{ margin: '12px 0 0', color: '#8a8580' }}>Blocked items surface here with the decision they are waiting on.</p>
      </div>
    );
  }
  const rows = [['Brand-guidelines-v3.pdf', 'Attached to “Design system”', '2.4 MB'], ['Sprint brief — Q4 launch', 'Attached to “Q4 launch plan”', '890 KB'], ['Meeting notes — Oct 14', 'Attached to “Client review”', '120 KB']] as const;
  return (
    <div className="pr-mini-ui" role="img" aria-label="Illustrative document sharing list with files attached to tasks">
      {rows.map(([t, d, s]) => (
        <div className="row" key={t}><span aria-hidden="true">📄</span><span><b>{t}</b><br /><span style={{ color: '#8a8580' }}>{d}</span></span><span style={{ marginLeft: 'auto', color: '#8a8580' }}>{s}</span></div>
      ))}
      <p style={{ margin: '12px 0 0', color: '#8a8580' }}>The latest version stays pinned to the work it supports.</p>
    </div>
  );
};

export const FeatureLab: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  const [active, setActive] = useState<TabId>('meetings');
  const current = TABS.find((t) => t.id === active)!;

  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === active);
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); setActive(TABS[(i + 1) % TABS.length].id); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); setActive(TABS[(i - 1 + TABS.length) % TABS.length].id); }
  };

  return (
    <section id="unique" ref={ref} className="story-section" aria-labelledby="pr-unique-title">
      <div className="pr-center-head">
        <span className="lp-label lp-reveal">Unique Features</span>
        <h2 id="pr-unique-title" className="lp-h2 lp-reveal" style={{ marginTop: 22 }}>Unleash Look Through’s<br />Unique Potential for you</h2>
        <p className="lp-reveal" style={{ color: 'var(--pr-muted)', fontSize: 16.5, lineHeight: 1.6, marginTop: 14 }}>
          Discover Look Through’s powerful and unique tools that set it apart, offering unmatched efficiency, customization, and collaboration.
        </p>
      </div>

      <div className="pr-stack lp-reveal">
        {TABS.map((tab) => {
          const expanded = active === tab.id;
          return (
            <div className="pr-stack-tab" key={tab.id} aria-expanded={expanded}>
              <button
                type="button" role="tab" id={`pr-utab-${tab.id}`}
                aria-selected={expanded} aria-controls={`pr-upanel-${tab.id}`}
                tabIndex={expanded ? 0 : -1}
                onClick={() => setActive(tab.id)} onKeyDown={onKey}
              >
                <tab.icon size={19} style={{ color: tab.id === 'meetings' ? '#e11d48' : tab.id === 'planning' ? '#16a34a' : '#9333ea' }} aria-hidden="true" />
                {tab.label}
              </button>
              {expanded && (
                <div className="pr-stack-body" id={`pr-upanel-${tab.id}`} role="tabpanel" aria-labelledby={`pr-utab-${tab.id}`}>
                  <div><h3>{tab.title}</h3><p>{tab.body}</p></div>
                  <MiniUi tab={tab.id} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="lp-reveal" style={{ color: 'var(--pr-muted)', fontSize: 13.5, textAlign: 'center', marginTop: 6 }}>
        Showing: <b style={{ color: 'var(--pr-ink)' }}>{current.label}</b> — use ↑ / ↓ arrow keys while a tab is focused.
      </p>

      <div className="pr-bigquote lp-reveal">
        <div className="ph">
          <div className="box" role="img" aria-label="Portrait placeholder for Rachel Lewis — replace with an approved customer photograph">RL</div>
          <span className="badge" aria-hidden="true">logoipsum+</span>
        </div>
        <div>
          <blockquote>“Look Through has transformed how our team collaborates, tracks progress, and shares documents. It made our works more efficient”</blockquote>
          <cite>Rachel Lewis, Operations Manager, Velocity Tech</cite>
        </div>
      </div>
    </section>
  );
};
export default FeatureLab;
