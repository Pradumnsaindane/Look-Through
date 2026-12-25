import React, { useState } from 'react';
import { Code2, Flame, PenTool, TrendingUp, Users } from 'lucide-react';
import { jumpTo } from './navigation';
import { useReveal } from './useReveal';
import { CheckSq } from './shared';

type Industry = {
  id: string; label: string; icon: typeof Flame; color: string;
  title: string; stats: [string, string][];
};

const INDUSTRIES: Industry[] = [
  {
    id: 'marketing', label: 'Marketing', icon: Flame, color: '#f43f5e',
    title: 'Marketing Insights for Better Results',
    stats: [
      ['70% Increase in Engagement', 'Marketing strategies utilizing data-driven insights lead to 70% boost in audience engagement.'],
      ['50% Higher ROI', 'Businesses leveraging advanced marketing tools report a 50% higher return on investment.'],
    ],
  },
  {
    id: 'management', label: 'Management', icon: Users, color: '#9333ea',
    title: 'Clear Priorities for Every Team',
    stats: [
      ['One View of Every Project', 'Managers see deadlines, owners, and blockers across teams without chasing status updates in chat.'],
      ['Faster Decisions', 'Tasks stay linked to the meetings and documents behind them, so approvals happen in context.'],
    ],
  },
  {
    id: 'sales', label: 'Sales', icon: TrendingUp, color: '#16a34a',
    title: 'Keep Every Deal Moving',
    stats: [
      ['Pipeline Without the Busywork', 'Follow-ups and next steps sit beside each deal, with reminders before anything goes quiet.'],
      ['Notes Stay Attached', 'Call notes and shared files travel with the opportunity instead of living in separate threads.'],
    ],
  },
  {
    id: 'design', label: 'Design', icon: PenTool, color: '#d946ef',
    title: 'Design Work, Organized Visually',
    stats: [
      ['Timelines Your Team Can Read', 'Phases, reviews, and handoffs are laid out on one timeline from first sketch to launch.'],
      ['Feedback on the Task', 'Comments and reference files stay on the work itself, ready when the next round starts.'],
    ],
  },
  {
    id: 'development', label: 'Development', icon: Code2, color: '#f97316',
    title: 'Shipping Boards Engineers Actually Use',
    stats: [
      ['Status at a Glance', 'In progress, todo, backlog, and done columns mirror the board your team already thinks in.'],
      ['Blocked Means Visible', 'A task waiting on a decision is flagged with its context attached — no lost threads.'],
    ],
  },
];

export const IndustrySection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  const [active, setActive] = useState('marketing');
  const current = INDUSTRIES.find((i) => i.id === active)!;

  const onKey = (e: React.KeyboardEvent) => {
    const i = INDUSTRIES.findIndex((x) => x.id === active);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setActive(INDUSTRIES[(i + 1) % INDUSTRIES.length].id); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setActive(INDUSTRIES[(i - 1 + INDUSTRIES.length) % INDUSTRIES.length].id); }
  };

  return (
    <section id="industries" ref={ref} className="story-section" aria-labelledby="pr-ind-title">
      <div className="pr-center-head pr-wide-head">
        <span className="lp-label lp-reveal">Industry Insights</span>
        <h2 id="pr-ind-title" className="lp-h2 lp-reveal" style={{ marginTop: 22, fontSize: 'clamp(30px, 4vw, 50px)' }}>How Look Through will help you in<br />different sectors</h2>
      </div>

      <div className="pr-ind-tabs lp-reveal" role="tablist" aria-label="Industries">
        {INDUSTRIES.map((ind) => (
          <button
            key={ind.id} type="button" role="tab"
            id={`pr-ind-tab-${ind.id}`} aria-selected={active === ind.id}
            aria-controls="pr-ind-panel" tabIndex={active === ind.id ? 0 : -1}
            className="pr-ind-tab" onClick={() => setActive(ind.id)} onKeyDown={onKey}
          >
            <ind.icon size={18} style={{ color: active === ind.id ? ind.color : '#a39d97' }} aria-hidden="true" />
            {ind.label}
          </button>
        ))}
      </div>

      <div className="pr-ind-panel lp-reveal" id="pr-ind-panel" role="tabpanel" aria-labelledby={`pr-ind-tab-${active}`}>
        <div>
          <h3>{current.title}</h3>
          <button type="button" className="lp-pill-btn is-ghost" onClick={() => jumpTo('trial')}>Start 7-day free trial</button>
        </div>
        <div>
          {current.stats.map(([head, body]) => (
            <div className="pr-ind-stat" key={head}><b>{head}</b><p>{body}</p></div>
          ))}
        </div>
      </div>

      <div className="pr-ind-checks lp-reveal">
        {['Agile Workflow', 'Communication', 'Document Sharing', 'Security Measures'].map((t) => (
          <span key={t}><CheckSq /> {t}</span>
        ))}
      </div>
    </section>
  );
};
export default IndustrySection;
