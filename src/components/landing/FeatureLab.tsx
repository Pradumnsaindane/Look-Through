import React, { useState } from 'react';
import { ArrowRight, Check, CheckSquare, Globe, IndianRupee, Sparkles, Users, Workflow } from 'lucide-react';

type FeatureId = 'customers' | 'tasks' | 'finance' | 'ai' | 'research' | 'operations';

const features: { id: FeatureId; label: string; hint: string; icon: typeof Users }[] = [
  { id: 'customers', label: 'Customers & Deals', hint: 'Profiles, pipeline, activity', icon: Users },
  { id: 'tasks', label: 'Projects & Tasks', hint: 'Due dates, owners, status', icon: CheckSquare },
  { id: 'finance', label: 'Finance & Invoices', hint: 'Invoices, expenses, cashflow', icon: IndianRupee },
  { id: 'ai', label: 'AI & Analytics', hint: 'Grounded, approval-gated', icon: Sparkles },
  { id: 'research', label: 'Web research', hint: 'Capture with citations', icon: Globe },
  { id: 'operations', label: 'Meetings & Ops', hint: 'Collaboration & integrations', icon: Workflow },
];

const taskItems = [
  { id: 't1', title: 'Send the revised statement of work', meta: 'Customer · Northwind Studio' },
  { id: 't2', title: 'Follow up on the onboarding checklist', meta: 'Due today · Owner assigned' },
  { id: 't3', title: 'Prepare the weekly customer summary', meta: 'Due today · Operations' },
];

const customerRows = [
  { name: 'Northwind Studio', status: 'Active', note: 'Invoices, deals, and activity attached' },
  { name: 'Harbour & Co.', status: 'Prospect', note: 'Added this month' },
  { name: 'Meridian Labs', status: 'On hold', note: 'Follow-up task open' },
];

const financeRows = [
  { label: 'Invoice INV-014', value: 'Overdue · 6 days' },
  { label: 'Invoice INV-016', value: 'Sent · due Friday' },
  { label: 'Expense · travel', value: 'Awaiting review' },
];

const operationKpis = [
  { label: 'Connected systems', value: 'None configured yet' },
  { label: 'Records synced', value: 'Shown only after connection' },
  { label: 'Open approvals', value: 'Prepared drafts stay local' },
];

const CustomersArt: React.FC = () => (
  <div className="lp-art">
    {customerRows.map((row) => (
      <div className="lp-art-row" key={row.name}>
        <span className="lp-note">{row.status}</span>
        <div><strong>{row.name}</strong><p>{row.note}</p></div>
      </div>
    ))}
    <div className="lp-chip-row" style={{ marginTop: 14 }}>
      <span className="lp-chip is-live">Search and filter</span>
      <span className="lp-chip">Create and edit</span>
      <span className="lp-chip">Saved to the organization</span>
    </div>
  </div>
);

const TasksArt: React.FC<{ done: Set<string>; onToggle: (id: string) => void }> = ({ done, onToggle }) => (
  <div className="lp-art">
    {taskItems.map((task) => {
      const checked = done.has(task.id);
      return (
        <div className="lp-art-row" key={task.id}>
          <button
            type="button"
            className="lp-check"
            aria-pressed={checked}
            aria-label={`${checked ? 'Mark incomplete' : 'Mark complete'}: ${task.title}`}
            onClick={() => onToggle(task.id)}
          >
            <Check size={13} strokeWidth={3} />
          </button>
          <div>
            <strong style={{ textDecoration: checked ? 'line-through' : 'none', opacity: checked ? 0.6 : 1 }}>{task.title}</strong>
            <p>{task.meta}</p>
          </div>
        </div>
      );
    })}
    <div className="lp-chip-row" style={{ marginTop: 14 }}>
      <span className="lp-chip is-live">{done.size} of {taskItems.length} cleared</span>
      <span className="lp-chip">Ordered by due date</span>
      <span className="lp-chip">Saved when signed in</span>
    </div>
  </div>
);

const FinanceArt: React.FC = () => (
  <div className="lp-art">
    <div className="lp-mini-rows">
      {financeRows.map((row) => (
        <div key={row.label}><b style={{ fontWeight: 600 }}>{row.label}</b><span>{row.value}</span></div>
      ))}
    </div>
    <p className="lp-note" style={{ marginTop: 14, display: 'block' }}>
      Invoices and expenses are recorded in this browser until a finance connection is configured.
    </p>
  </div>
);

const AiArt: React.FC<{ status: 'idle' | 'approved' | 'edited'; onAction: (status: 'approved' | 'edited') => void }> = ({ status, onAction }) => (
  <div className="lp-art">
    <div className="lp-ai-ladder">
      {['READ', 'SUGGEST', 'PREPARE', 'APPROVE', 'EXECUTE'].map((level, index) => (
        <div key={level} className={index === 1 ? 'is-active' : undefined}>{level}</div>
      ))}
    </div>
    <div className="lp-suggest">
      <span className="lp-label">Suggestion · receivables</span>
      <p>Two invoices are past their due date. A reminder draft can be prepared for each account, with the record it came from attached.</p>
      <div className="lp-suggest-actions">
        <button type="button" className="is-primary" disabled={status !== 'idle'} onClick={() => onAction('approved')}>
          {status === 'approved' ? 'Approved' : 'Approve draft'}
        </button>
        <button type="button" disabled={status !== 'idle'} onClick={() => onAction('edited')}>
          {status === 'edited' ? 'Opened for editing' : 'Edit before sending'}
        </button>
      </div>
      {status !== 'idle' && (
        <p className="lp-status-line">
          <Check size={14} aria-hidden="true" />
          {status === 'approved'
            ? 'Queued for your review before anything leaves the workspace.'
            : 'Draft opened for editing — nothing is sent automatically.'}
        </p>
      )}
    </div>
  </div>
);

const ResearchArt: React.FC = () => (
  <div className="lp-art">
    <div className="lp-art-row" style={{ display: 'block' }}>
      <strong style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>https://example.com/research-note</strong>
      <p style={{ marginTop: 6 }}>Server-side capture · organization-scoped · 24h cache</p>
    </div>
    <div className="lp-mini-rows" style={{ marginTop: 12 }}>
      <div><b style={{ fontWeight: 600 }}>Safe Markdown</b><span>Rendered, not executed</span></div>
      <div><b style={{ fontWeight: 600 }}>Source links</b><span>Validated http/https</span></div>
      <div><b style={{ fontWeight: 600 }}>Access</b><span>Requires ai.read</span></div>
    </div>
    <p className="lp-note" style={{ marginTop: 14, display: 'block' }}>
      Captures stay in the current session; no history is stored.
    </p>
  </div>
);

const OperationsArt: React.FC = () => (
  <div className="lp-art">
    <div className="lp-flow">
      <span className="lp-flow-node">External system</span>
      <ArrowRight size={15} aria-hidden="true" />
      <span className="lp-flow-node">Connector</span>
      <ArrowRight size={15} aria-hidden="true" />
      <span className="lp-flow-node">Validation</span>
      <ArrowRight size={15} aria-hidden="true" />
      <span className="lp-flow-node">Look Through</span>
    </div>
    <div className="lp-mini-rows" style={{ marginTop: 16 }}>
      {operationKpis.map((kpi) => (
        <div key={kpi.label}><b style={{ fontWeight: 600 }}>{kpi.label}</b><span>{kpi.value}</span></div>
      ))}
    </div>
    <p className="lp-note" style={{ marginTop: 14, display: 'block' }}>
      Integrations appear only when they are actually configured
    </p>
  </div>
);

export const FeatureLab: React.FC = () => {
  const [active, setActive] = useState<FeatureId>('customers');
  const [done, setDone] = useState<Set<string>>(new Set());
  const [aiStatus, setAiStatus] = useState<'idle' | 'approved' | 'edited'>('idle');

  const select = (id: FeatureId) => {
    setActive(id);
    if (id !== 'ai') setAiStatus('idle');
  };

  const toggleTask = (id: string) =>
    setDone((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const activeFeature = features.find((item) => item.id === active)!;

  const copy: Record<FeatureId, string> = {
    customers: 'Customer records and deals are scoped to your organization. Search by name, filter by status, track pipeline stages, and open any profile to inspect linked invoices and activity.',
    tasks: 'Projects and tasks persist to your organization workspace with due dates, priorities, owners, and status—keeping daily execution aligned with customer work.',
    finance: 'Track invoices, expenses, and receivables in one place. Customer profiles surface only verified invoice records from the connected PostgreSQL database.',
    ai: 'Analytics and AI Intelligence read only records your role is permitted to access. Consequential write actions always stop at an auditable draft for human approval.',
    research: 'Capture a public page through the SSRF-protected server-side research endpoint. Results render as safe Markdown with sources attached.',
    operations: 'Meetings, comments, team members, and integrations live inside the same operating shell—with integrations shown as planned until credentials are configured.',
  };

  const art: Record<FeatureId, React.ReactNode> = {
    customers: <CustomersArt />,
    tasks: <TasksArt done={done} onToggle={toggleTask} />,
    finance: <FinanceArt />,
    ai: <AiArt status={aiStatus} onAction={setAiStatus} />,
    research: <ResearchArt />,
    operations: <OperationsArt />,
  };

  return (
    <section id="features" className="story-section" aria-labelledby="lp-features-title">
      <div className="lp-label">Inside the workspace</div>
      <div className="story-split-heading">
        <div>
          <h2 id="lp-features-title" className="lp-h2">Built for the moments<br /><em>that need clarity.</em></h2>
        </div>
        <p className="lp-lead">
          Six working surfaces, one context. Choose an area to see how it behaves — the panels below are
          interactive illustrations of the product, not screenshots.
        </p>
      </div>

      <div className="lp-lab">
        <div className="lp-lab-tabs" role="tablist" aria-label="Workspace areas" aria-orientation="vertical">
          {features.map(({ id, label, hint, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`lp-lab-tab-${id}`}
              aria-selected={active === id}
              aria-controls="lp-lab-panel"
              tabIndex={active === id ? 0 : -1}
              className="lp-lab-tab"
              onClick={() => select(id)}
              onKeyDown={(event) => {
                const index = features.findIndex((item) => item.id === active);
                if (event.key === 'ArrowDown' || event.key === 'ArrowRight') select(features[(index + 1) % features.length].id);
                if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') select(features[(index - 1 + features.length) % features.length].id);
              }}
            >
              <Icon size={18} />
              <span>
                {label}
                <small>{hint}</small>
              </span>
            </button>
          ))}
        </div>

        <div className="lp-lab-panel" id="lp-lab-panel" role="tabpanel" aria-labelledby={`lp-lab-tab-${active}`} tabIndex={0}>
          <div className="lp-lab-panel-head">
            <span className="lp-label">{activeFeature.label}</span>
            <span className="lp-placeholder-tag">Interactive preview</span>
          </div>
          <h3>{activeFeature.label} with the context attached.</h3>
          <p>{copy[active]}</p>
          {art[active]}
        </div>
      </div>
    </section>
  );
};

export default FeatureLab;
