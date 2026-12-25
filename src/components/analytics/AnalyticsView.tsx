import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { useDashboardData } from '../../dashboard/dashboardApi';

const money = (minor: string | null | undefined) =>
  minor === null || minor === undefined
    ? 'Unavailable'
    : `₹${(Number(minor) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const StatCard: React.FC<{ label: string; value: string; note?: string; warn?: boolean }> = ({ label, value, note, warn }) => (
  <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{label}</p>
    <p className={`mt-2 text-2xl font-semibold tracking-tight ${warn ? 'text-amber-400' : 'text-slate-100'}`}>{value}</p>
    {note && <p className="mt-1 text-xs text-slate-400">{note}</p>}
  </div>
);

const Panel: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-sm font-semibold text-slate-100">{title}</h2>
      {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
    </div>
    {children}
  </section>
);

export const AnalyticsView: React.FC = () => {
  const { analyticsSubTab, setAnalyticsSubTab } = useBusiness();
  const { data, error, isLoading, mutate, sessionState } = useDashboardData();

  const tabs = ['performance', 'sales', 'financial', 'customer'] as const;
  const pipeline = data?.pipeline ?? [];
  const chartData = pipeline.map((stage) => ({
    stage: stage.stage.replace(/_/g, ' '),
    deals: stage.count,
    value: Math.round(Number(stage.amount_minor) / 100),
  }));

  if (sessionState === 'initializing' || (sessionState === 'authenticated' && isLoading)) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 pb-12" role="status" aria-live="polite">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-800" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((key) => <div key={key} className="h-28 animate-pulse rounded-xl bg-slate-800" />)}
        </div>
        <div className="h-72 animate-pulse rounded-xl bg-slate-800" />
        <span className="sr-only">Loading analytics</span>
      </div>
    );
  }

  if (sessionState !== 'authenticated') {
    return (
      <div className="mx-auto max-w-7xl rounded-xl border border-dashed border-slate-700 bg-slate-900 p-10 text-center">
        <h1 className="text-lg font-semibold text-slate-100">Sign in to see analytics</h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
          Metrics are scoped to the organization you belong to and are not shown to guests.
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl rounded-xl border border-slate-800 bg-slate-900 p-10 text-center">
        <h1 className="text-lg font-semibold text-slate-100">Analytics could not be loaded</h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">{error.message}</p>
        <button type="button" onClick={() => mutate()} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200">
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  const counts = data?.counts;
  const financial = data?.financial;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Analytics</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">Business performance</h1>
          <p className="mt-1 text-sm text-slate-400">
            Aggregates from persisted records. Where a dataset does not exist, the panel says so instead of estimating.
          </p>
        </div>
        <div className="flex rounded-lg border border-slate-800 bg-slate-900 p-1" role="tablist" aria-label="Analytics views">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={analyticsSubTab === tab}
              onClick={() => setAnalyticsSubTab(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                analyticsSubTab === tab ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue this month" value={money(financial?.revenue_minor)} note="From persisted invoices" />
        <StatCard label="Customers" value={String(counts?.customers ?? 0)} note="Organization records" />
        <StatCard label="Open tasks" value={String(counts?.open_tasks ?? 0)} note="Not completed or cancelled" />
        <StatCard
          label="Overdue"
          value={money(counts?.overdue_minor)}
          note={`${counts?.overdue_invoices ?? 0} invoice${counts?.overdue_invoices === 1 ? '' : 's'} past due`}
          warn={(counts?.overdue_invoices ?? 0) > 0}
        />
      </div>

      {analyticsSubTab === 'sales' || analyticsSubTab === 'performance' ? (
        <Panel title="Pipeline by stage" hint="Deal counts from the database">
          {chartData.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
              No deals are recorded yet. Pipeline stages appear once deals exist.
            </p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="stage" tick={{ fill: 'var(--muted)', fontSize: 11 }} stroke="var(--line)" interval={0} angle={-18} textAnchor="end" height={56} />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} stroke="var(--line)" width={32} />
                  <Tooltip
                    cursor={{ fill: 'color-mix(in srgb, var(--ink) 6%, transparent)' }}
                    contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--ink)', fontSize: 12 }}
                  />
                  <Bar dataKey="deals" name="Deals" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      ) : null}

      {analyticsSubTab === 'financial' || analyticsSubTab === 'performance' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Financial summary" hint="Minor units converted for display">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-slate-800 p-3">
                <dt className="text-xs text-slate-400">Revenue</dt>
                <dd className="mt-1 font-semibold text-slate-100">{money(financial?.revenue_minor)}</dd>
              </div>
              <div className="rounded-lg border border-slate-800 p-3">
                <dt className="text-xs text-slate-400">Receivables</dt>
                <dd className="mt-1 font-semibold text-slate-100">{money(financial?.receivables_minor)}</dd>
              </div>
              <div className="rounded-lg border border-slate-800 p-3">
                <dt className="text-xs text-slate-400">Expenses</dt>
                <dd className="mt-1 font-semibold text-slate-100">{money(financial?.expenses_minor)}</dd>
              </div>
              <div className="rounded-lg border border-slate-800 p-3">
                <dt className="text-xs text-slate-400">Cash in / out</dt>
                <dd className="mt-1 font-semibold text-slate-100">{money(financial?.cash_in_minor)} / {money(financial?.cash_out_minor)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-slate-400">
              Cash-flow series are not stored, so no trend line is drawn here.
            </p>
          </Panel>

          <Panel title="Pipeline value" hint="Deal amounts by stage">
            {pipeline.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">No pipeline value yet.</p>
            ) : (
              <ul className="space-y-2">
                {pipeline.map((stage) => (
                  <li key={stage.stage} className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 px-3 py-2 text-sm">
                    <span className="capitalize text-slate-300">{stage.stage.replace(/_/g, ' ')}</span>
                    <span className="font-medium text-slate-100">{money(stage.amount_minor)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}

      {analyticsSubTab === 'customer' || analyticsSubTab === 'performance' ? (
        <Panel title="Customer activity" hint="Recent audit events">
          {data?.activity.length ? (
            <ul className="divide-y divide-slate-800">
              {data.activity.slice(0, 8).map((event) => (
                <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="text-slate-200">{event.action} {event.entity_type}</span>
                  <span className="text-xs text-slate-400">{new Date(event.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
              No activity has been recorded yet.
            </p>
          )}
        </Panel>
      ) : null}
    </div>
  );
};

export default AnalyticsView;
