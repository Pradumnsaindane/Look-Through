import React, { useState } from 'react';
import { ArrowRight, BellOff, CheckCheck, CircleAlert } from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { AlertItem } from '../../types';
import { ModuleEmpty, ModuleHeader, ModulePage, ModulePill, ModuleTabs } from '../ui/module';

const CATEGORIES = ['All', 'Financial', 'Customer', 'Operations', 'System'] as const;
type Category = (typeof CATEGORIES)[number];

const toneFor = (severity: string): 'bad' | 'warn' | 'accent' => {
  if (severity === 'critical') return 'bad';
  if (severity === 'attention' || severity === 'warning') return 'warn';
  return 'accent';
};

export const AlertsView: React.FC = () => {
  const { alerts, markAlertRead, setActiveTab, setFinanceSubTab } = useBusiness();
  const [selectedCategory, setSelectedCategory] = useState<Category>('All');

  const filteredAlerts = alerts.filter((alert) => selectedCategory === 'All' || alert.category === selectedCategory);

  const handleExecuteAlert = (alert: AlertItem) => {
    markAlertRead(alert.id);
    if (alert.category === 'Financial') {
      setActiveTab('finance');
      setFinanceSubTab('receivables');
    } else if (alert.category === 'Customer') {
      setActiveTab('customers');
    } else {
      setActiveTab('today');
    }
  };

  return (
    <ModulePage narrow>
      <ModuleHeader
        eyebrow="System"
        title="Notifications"
        description="Signals derived from records in this browser. Each alert explains what happened, why it matters and what you can do next."
      />

      <ModuleTabs
        label="Notification categories"
        value={selectedCategory}
        onChange={setSelectedCategory}
        items={CATEGORIES.map((category) => ({ id: category, label: category }))}
      />

      {filteredAlerts.length === 0 ? (
        <ModuleEmpty
          icon={<BellOff />}
          title={selectedCategory === 'All' ? 'Nothing needs attention' : `No ${selectedCategory.toLowerCase()} alerts`}
          body={
            selectedCategory === 'All'
              ? 'Alerts appear when a local record needs a decision, such as an overdue invoice or a critical task.'
              : 'Try another category or return to all notifications.'
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredAlerts.map((alert) => (
            <article key={alert.id} className={`lt-mu-card ${alert.isRead ? 'opacity-75' : ''}`}>
              <div className="lt-mu-card-head">
                <div className="flex flex-wrap items-center gap-2">
                  <ModulePill tone={toneFor(alert.severity)}>
                    <CircleAlert size={11} /> {alert.severity} · {alert.category}
                  </ModulePill>
                  <span className="text-xs text-slate-500">{alert.timestamp}</span>
                </div>
                {!alert.isRead && (
                  <button
                    type="button"
                    onClick={() => markAlertRead(alert.id)}
                    className="lt-mu-btn is-sm is-ghost"
                  >
                    <CheckCheck size={13} /> Mark as read
                  </button>
                )}
              </div>

              <div className="lt-mu-card-body space-y-4">
                <h2 className="text-base font-semibold text-slate-100">{alert.title}</h2>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-slate-800 p-3.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">What happened</span>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{alert.whatHappened}</p>
                  </div>
                  <div className="rounded-xl border border-slate-800 p-3.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Why it matters</span>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{alert.whyItMatters}</p>
                  </div>
                  <div className="rounded-xl border border-slate-800 p-3.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">What you can do</span>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{alert.whatCanIDo}</p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button type="button" onClick={() => handleExecuteAlert(alert)} className="lt-mu-btn is-primary">
                    {alert.actionButtonText}
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </ModulePage>
  );
};
