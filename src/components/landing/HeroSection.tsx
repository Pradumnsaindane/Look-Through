import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Command, IndianRupee, Layers3, Play, Sparkles, Users } from 'lucide-react';

import { useSessionUser } from '../immersive/hooks';
import { goTo, jumpTo } from './navigation';
import { Boxes } from '../ui/background-boxes';

type PreviewTab = 'overview' | 'today' | 'customers' | 'finance' | 'ai';

const tabs: { id: PreviewTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'today', label: 'Tasks' },
  { id: 'customers', label: 'Customers' },
  { id: 'finance', label: 'Finance' },
  { id: 'ai', label: 'AI' },
];

const railIcons: Record<PreviewTab, typeof Layers3> = {
  overview: Layers3,
  today: Layers3,
  customers: Users,
  finance: IndianRupee,
  ai: Sparkles,
};

const bars = [38, 54, 44, 70, 58, 80, 66, 92, 74, 86];

const OverviewPanel: React.FC = () => (
  <>
    <div className="lp-stat-row">
      <div className="lp-stat">
        <small>Open tasks</small>
        <strong>07</strong>
        <em className="is-warn">2 due today</em>
      </div>
      <div className="lp-stat">
        <small>Customers</small>
        <strong>12</strong>
        <em className="is-up">3 added this month</em>
      </div>
      <div className="lp-stat">
        <small>Research captures</small>
        <strong>04</strong>
        <em>Cited sources attached</em>
      </div>
    </div>
    <div className="lp-preview-lower">
      <div className="lp-mini-card lp-chart">
        <small>Task activity this month</small>
        <div className="lp-bars" aria-hidden="true">
          {bars.map((height, index) => (
            <span key={index} style={{ height: `${height}%`, animationDelay: `${index * 60}ms` }} />
          ))}
        </div>
      </div>
      <div className="lp-mini-card lp-next">
        <small>Next best action</small>
        <strong>Review the task queue</strong>
        <p>Open tasks are ordered by due date. Each record keeps its owner and status attached.</p>
        <button type="button" onClick={() => goTo('/dashboard#work')}>
          Review tasks <ArrowRight size={13} />
        </button>
      </div>
    </div>
  </>
);

const TodayPanel: React.FC = () => (
  <div className="lp-list">
    <div className="lp-list-item"><span className="lp-dot crit" /><b>Send the revised statement of work</b><span>OVERDUE</span></div>
    <div className="lp-list-item"><span className="lp-dot info" /><b>Follow up on the onboarding checklist</b><span>DUE TODAY</span></div>
    <div className="lp-list-item"><span className="lp-dot info" /><b>Prepare the weekly customer summary</b><span>DUE TODAY</span></div>
    <div className="lp-list-item"><span className="lp-dot ok" /><b>Archive the resolved support thread</b><span>DONE</span></div>
    <div className="lp-list-item"><span className="lp-dot" /><b>Create the renewal task for next month</b><span>UPCOMING</span></div>
  </div>
);

const CustomersPanel: React.FC = () => (
  <>
    <div className="lp-list">
      <div className="lp-list-item"><span className="lp-dot ok" /><b>Northwind Studio</b><span>ACTIVE</span></div>
      <div className="lp-list-item"><span className="lp-dot info" /><b>Harbour &amp; Co.</b><span>PROSPECT</span></div>
      <div className="lp-list-item"><span className="lp-dot" /><b>Meridian Labs</b><span>ON HOLD</span></div>
      <div className="lp-list-item"><span className="lp-dot ok" /><b>Fieldstone Group</b><span>ACTIVE</span></div>
    </div>
    <div className="lp-preview-lower">
      <div className="lp-mini-card">
        <small>Search and filter</small>
        <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: 'var(--story-muted)' }}>
          Find a customer by name, filter by status, then open the profile for its real invoices, deals, and activity.
        </p>
      </div>
      <div className="lp-mini-card">
        <small>Saved to the organization</small>
        <div className="lp-chip-row" style={{ marginTop: 4 }}>
          <span className="lp-chip is-live">Create</span>
          <span className="lp-chip">Edit</span>
          <span className="lp-chip">Archive</span>
        </div>
      </div>
    </div>
  </>
);

const FinancePanel: React.FC = () => (
  <>
    <div className="lp-stat-row">
      <div className="lp-stat"><small>Invoices</small><strong>06</strong><em className="is-warn">2 overdue</em></div>
      <div className="lp-stat"><small>Expenses</small><strong>09</strong><em>3 awaiting review</em></div>
      <div className="lp-stat"><small>Receivables</small><strong>₹1.24L</strong><em className="is-up">Recorded locally</em></div>
    </div>
    <div className="lp-mini-card" style={{ marginTop: 12 }}>
      <small>How finance records work here</small>
      <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--story-muted)' }}>
        Invoices and expenses are recorded in this browser until a finance connector is configured. Customer
        profiles only show invoice data that exists in the connected database.
      </p>
    </div>
  </>
);

const AiPanel: React.FC = () => (
  <>
    <div className="lp-ai-ladder">
      {['READ', 'SUGGEST', 'PREPARE', 'APPROVE', 'EXECUTE'].map((level, index) => (
        <div key={level} className={index === 1 ? 'is-active' : undefined}>{level}</div>
      ))}
    </div>
    <div className="lp-suggest">
      <span className="lp-label">Grounded answer · read only</span>
      <p>
        Ask about a customer, the pipeline, overdue invoices, or open tasks. The assistant reads only the records
        your account is allowed to see and shows the tool result it used.
      </p>
      <div className="lp-suggest-actions">
        <button type="button" className="is-primary" onClick={() => goTo('/dashboard#ai')}>Open AI intelligence</button>
      </div>
    </div>
    <div className="lp-mini-card" style={{ marginTop: 12 }}>
      <small>Prepared, not executed</small>
      <div className="lp-chip-row" style={{ marginTop: 4 }}>
        <span className="lp-chip is-live">Draft a task</span>
        <span className="lp-chip">Draft a customer message</span>
        <span className="lp-chip">Requires your approval</span>
      </div>
    </div>
  </>
);

const panels: Record<PreviewTab, React.ReactNode> = {
  overview: <OverviewPanel />,
  today: <TodayPanel />,
  customers: <CustomersPanel />,
  finance: <FinancePanel />,
  ai: <AiPanel />,
};

const headings: Record<PreviewTab, { eyebrow: string; title: string }> = {
  overview: { eyebrow: 'Workspace overview', title: 'What matters right now.' },
  today: { eyebrow: 'Tasks · Operational triage', title: 'Your attention queue.' },
  customers: { eyebrow: 'Customers · One record', title: 'The full account in view.' },
  finance: { eyebrow: 'Finance · Clearly labelled', title: 'Know what is recorded.' },
  ai: { eyebrow: 'AI · Grounded and reviewable', title: 'Answers you can check.' },
};

const HeroPreview: React.FC = () => {
  const [active, setActive] = useState<PreviewTab>('overview');
  const heading = headings[active];

  return (
    <div className="lp-preview">
      <div className="lp-preview-bar">
        <span /><span /><span />
        <b>Look Through / Workspace preview</b>
        <i>ILLUSTRATIVE</i>
      </div>
      <div className="lp-preview-body">
        <aside className="lp-preview-rail" aria-label="Preview sections">
          <strong><span className="lp-rail-logo">=</span> Look Through</strong>
          <small>WORKSPACE</small>
          {tabs.map(({ id, label }) => {
            const RailIcon = railIcons[id];
            return (
              <button key={id} type="button" className="lp-rail-btn" aria-pressed={active === id} onClick={() => setActive(id)}>
                <RailIcon size={14} /> {label}
              </button>
            );
          })}
        </aside>

        <div className="lp-preview-main">
          <div className="lp-preview-tabs" role="tablist" aria-label="Workspace preview">
            {tabs.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`lp-tab-${id}`}
                aria-selected={active === id}
                aria-controls="lp-preview-panel"
                tabIndex={active === id ? 0 : -1}
                onClick={() => setActive(id)}
                onKeyDown={(event) => {
                  const index = tabs.findIndex((tab) => tab.id === active);
                  if (event.key === 'ArrowRight') setActive(tabs[(index + 1) % tabs.length].id);
                  if (event.key === 'ArrowLeft') setActive(tabs[(index - 1 + tabs.length) % tabs.length].id);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="lp-preview-head">
            <div>
              <small>{heading.eyebrow}</small>
              <h2>{heading.title}</h2>
            </div>
            <span className="lp-preview-avatar" aria-hidden="true">LT</span>
          </div>

          <div id="lp-preview-panel" role="tabpanel" aria-labelledby={`lp-tab-${active}`} style={{ marginTop: 18 }}>
            {panels[active]}
          </div>
        </div>
      </div>
    </div>
  );
};

export const HeroSection: React.FC = () => {
  const reduce = useReducedMotion();
  const { state } = useSessionUser();
  const isAuthenticated = state === 'authenticated';
  const fade = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 26, filter: 'blur(14px)' },
          animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
          transition: { duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <section className="lp-hero" id="preview" aria-labelledby="lp-hero-title">
      <div className="lp-hero-bg">
        <Boxes />
      </div>

      <div className="lp-hero-inner">
        <motion.p className="lp-kicker" {...fade(0.05)}>
          <i aria-hidden="true" /> LOOK THROUGH / BUSINESS OPERATING SYSTEM
        </motion.p>

        <motion.h1 id="lp-hero-title" {...fade(0.16)}>
          See your business clearly.<br /><em>Move it forward.</em>
        </motion.h1>

        <motion.p className="lp-hero-sub" {...fade(0.28)}>
          Look Through connects customers, deals, tasks, finance and grounded AI intelligence in one focused
          workspace—with server-verified organization isolation.
        </motion.p>

        <motion.div className="lp-hero-actions" {...fade(0.38)}>
          {isAuthenticated ? (
            <button type="button" className="lp-pill-btn" onClick={() => goTo('/dashboard')}>
              Open dashboard <ArrowRight size={16} />
            </button>
          ) : (
            <button type="button" className="lp-pill-btn" onClick={() => goTo('/dashboard')}>
              Get Started <ArrowRight size={16} />
            </button>
          )}
          <button type="button" className="lp-pill-btn is-ghost" onClick={() => jumpTo('features')}>
            <Play size={15} /> Explore product
          </button>
        </motion.div>

        <motion.p className="lp-hero-meta" {...fade(0.48)}>
          <span>Illustrative preview — live data appears after sign in</span>
          <span>Customers · Tasks · Finance records · AI answers · Web research</span>
        </motion.p>

        <motion.div {...(reduce ? {} : { initial: { opacity: 0, y: 40 }, animate: { opacity: 1, y: 0 }, transition: { duration: 1, delay: 0.5, ease: [0.16, 1, 0.3, 1] as const } })}>
          <HeroPreview />
        </motion.div>

        <div className="lp-hero-meta" style={{ marginTop: 26 }}>
          <span><Command size={12} style={{ verticalAlign: -2 }} /> Command palette on every screen</span>
          <span><Sparkles size={12} style={{ verticalAlign: -2 }} /> AI suggestions with approval steps</span>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
