import React, { useState } from 'react';
import { BarChart3, Bell, Check, ChevronDown, Flame, FolderKanban, Inbox, LayoutGrid, Lock, Plus, RotateCw, Search } from 'lucide-react';
import { LookThroughLogo } from '../brand/LookThroughLogo';

type Row = { id: string; title: string; state: 'progress' | 'todo' | 'done' | 'cancelled'; project: string; date: string };
type Group = { name: string; icon: React.ReactNode; rows: Row[] };

const GROUPS: Group[] = [
  {
    name: 'In Progress', icon: <Flame size={12} className="pr-state-progress" aria-hidden="true" />,
    rows: [
      { id: 'PER-08', title: "Making Look Through's design system", state: 'progress', project: 'Project (Build In Public)', date: 'Apr 10' },
      { id: 'PER-07', title: 'Create a working prototype', state: 'progress', project: 'Project (Build In Public)', date: 'Apr 11' },
    ],
  },
  {
    name: 'Todo', icon: <span className="pr-group-o" aria-hidden="true" />,
    rows: [
      { id: 'PER-06', title: 'Add a landing page for the design system on framer', state: 'todo', project: 'Project (Build In Public)', date: 'Apr 11' },
      { id: 'PER-05', title: 'Add a live preview page on framer', state: 'todo', project: 'Framer Projects', date: 'Apr 11' },
    ],
  },
  {
    name: 'Backlog', icon: <span className="pr-group-o" aria-hidden="true" />,
    rows: [
      { id: 'PER-04', title: 'Make a code version of the project', state: 'done', project: 'Project (Build In Public)', date: 'Apr 8' },
      { id: 'PER-03', title: 'Make a framer template', state: 'done', project: 'Framer Projects', date: 'Apr 8' },
    ],
  },
  {
    name: 'Done', icon: <span className="pr-group-check" aria-hidden="true"><Check size={11} strokeWidth={3.5} /></span>,
    rows: [
      { id: 'PER-02', title: 'Make cool a space themed portfolio', state: 'done', project: 'Framer Projects', date: 'Apr 8' },
      { id: 'PER-01', title: 'Add all work related projects on the website', state: 'done', project: 'Framer Template', date: 'Apr 8' },
    ],
  },
  {
    name: 'Canceled', icon: <span className="pr-group-x" aria-hidden="true">×</span>,
    rows: [
      { id: 'PER-02', title: 'Make a simple notion portfolio', state: 'cancelled', project: 'Project (Build In Public)', date: 'Apr 8' },
      { id: 'PER-01', title: 'Learn Wordpress development', state: 'cancelled', project: 'Framer Template', date: 'Apr 8' },
    ],
  },
];

const SIDE_TOP = [
  { icon: Inbox, label: 'Inbox', count: '22' },
  { icon: LayoutGrid, label: 'My issues' },
  { icon: Inbox, label: 'Inbox' },
];
const SIDE_WS = [
  { icon: Search, label: 'Views' },
  { icon: BarChart3, label: 'Roadmaps' },
  { icon: FolderKanban, label: 'Teams' },
];
const SIDE_FAV = ['Build In Public', 'Framer Portfolio'];
const SIDE_TEAMS = [
  { label: 'Personal', subs: ['Issues', 'Active', 'Backlog'] },
  { label: 'Projects', subs: ['Views'] },
  { label: 'Templates', subs: ['Issues', 'Active', 'Backlog'] },
  { label: 'Projects', subs: ['Views'] },
];

function RowIcon({ state }: { state: Row['state'] }) {
  if (state === 'done') return <span className="pr-toggle" data-state="done" aria-hidden="true"><Check size={10} strokeWidth={3.5} /></span>;
  if (state === 'progress') return <span className="pr-toggle" data-state="progress" aria-hidden="true"><span className="pr-toggle-dot" /></span>;
  if (state === 'cancelled') return <span className="pr-toggle is-cancel" aria-hidden="true">×</span>;
  return <span className="pr-toggle" aria-hidden="true" />;
}

export const DashboardPreview: React.FC<{ interactiveTheme?: boolean; url?: string }> = ({ interactiveTheme = false, url = 'lookthrough.framer.website' }) => {
  const [theme, setTheme] = useState<'dark' | 'light' | 'blue'>('light');
  return (
    <div className="pr-dash" data-theme={theme}>
      <div className="pr-dash-bar">
        <span className="dots" aria-hidden="true">
          <i style={{ background: '#ff5f57' }} /><i style={{ background: '#febc2e' }} /><i style={{ background: '#28c840' }} />
        </span>
        <span className="pr-dash-url"><Lock size={10} aria-hidden="true" /> {url}</span>
        <RotateCw size={13} color="#a39d97" aria-hidden="true" />
        <Plus size={14} color="#a39d97" aria-hidden="true" style={{ marginLeft: 'auto' }} />
      </div>
      <div className="pr-dash-body">
        <aside className="pr-dash-side" aria-label="Illustrative Look Through workspace navigation">
          <span className="ws"><LookThroughLogo variant="symbol" style={{ height: 15, width: 'auto' }} /> Look Through <ChevronDown size={12} aria-hidden="true" /></span>
          {SIDE_TOP.map((it, i) => (
            <span className="pr-side-item" key={`${it.label}-${i}`}><it.icon size={14} aria-hidden="true" /> {it.label}{it.count && <span className="cnt">{it.count}</span>}</span>
          ))}
          <p className="pr-side-h">Workspace <ChevronDown size={11} aria-hidden="true" /></p>
          {SIDE_WS.map((it) => (
            <span className="pr-side-item" key={it.label}><it.icon size={14} aria-hidden="true" /> {it.label}</span>
          ))}
          <p className="pr-side-h">Favorites <ChevronDown size={11} aria-hidden="true" /></p>
          {SIDE_FAV.map((label) => <span className="pr-side-item" key={label}><LayoutGrid size={14} aria-hidden="true" /> {label}</span>)}
          <p className="pr-side-h">Your teams <ChevronDown size={11} aria-hidden="true" /></p>
          {SIDE_TEAMS.map((t, i) => (
            <React.Fragment key={`${t.label}-${i}`}>
              <span className="pr-side-item" style={{ fontWeight: 600 }}><span className="pr-team-dot" aria-hidden="true" /> {t.label} <ChevronDown size={11} aria-hidden="true" /></span>
              {t.subs.map((s) => <span className="pr-side-item" style={{ paddingLeft: 30 }} key={s}>{s}</span>)}
            </React.Fragment>
          ))}
          <span className="pr-side-item" style={{ marginTop: 'auto' }}><Plus size={14} aria-hidden="true" /> Invite people</span>
        </aside>

        <div className="pr-dash-main">
          <div className="pr-dash-main-head">
            <span className="t"><span className="pr-personal-chip" aria-hidden="true" /> Personal</span>
            <span className="f"><Bell size={13} aria-hidden="true" /> <span className="pr-display-chip">Display</span></span>
          </div>
          <span className="pr-filter">Filter <ChevronDown size={11} aria-hidden="true" /></span>
          {GROUPS.map((g) => (
            <div className="pr-group" key={g.name}>
              <div className="pr-group-h">{g.icon} {g.name} <span className="n">{g.rows.length}</span><span className="plus"><Plus size={13} aria-hidden="true" /></span></div>
              {g.rows.map((r) => (
                <div className={`pr-row${r.state === 'done' || r.state === 'cancelled' ? ' is-done' : ''}`} key={`${r.id}-${r.title}`}>
                  <span className="id"><BarChart3 size={11} aria-hidden="true" />{r.id}</span>
                  <RowIcon state={r.state} />
                  <span className="ttl">{r.title}</span>
                  <span className="proj"><LayoutGrid size={10} aria-hidden="true" />{r.project}</span>
                  <span className="date">{r.date}</span>
                </div>
              ))}
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
            <span className="pr-seg" role="group" aria-label="Preview colour scheme">
              {(['dark', 'light', 'blue'] as const).map((t) => (
                <button key={t} type="button" aria-pressed={interactiveTheme ? theme === t : t === 'light'}
                  disabled={!interactiveTheme}
                  onClick={() => setTheme(t)} aria-label={interactiveTheme ? `Preview in ${t} scheme` : `${t} scheme (illustrative)`}>
                  {t === 'dark' ? 'Dark' : t === 'light' ? 'Light' : 'Blue'}
                </button>
              ))}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const Stars: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <span className="pr-stars" role="img" aria-label="Rated 4.9 out of 5">
    {[0, 1, 2, 3].map((i) => (
      <svg key={i} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
    ))}
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="pr-half" x1="0" x2="1"><stop offset="50%" stopColor="currentColor" /><stop offset="50%" stopColor="transparent" /></linearGradient></defs><path fill="url(#pr-half)" stroke="currentColor" d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
  </span>
);
