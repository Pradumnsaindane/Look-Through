import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { authClient } from '../../auth/neonAuthClient';
import { useBusiness } from '../../context/BusinessContext';
import { ModuleHeader, ModulePage, ModuleStat, ModuleTabs } from '../ui/module';
import { OperationalTodayItem } from '../../types';

export const TodayView: React.FC = () => {
  const session = authClient
    ? (authClient.useSession() as { isPending: boolean; data?: { user?: { name?: string | null; email?: string | null } } | null })
    : { isPending: false, data: null };
  const userName = session.data?.user?.name || session.data?.user?.email?.split('@')[0];

  const { 
    todayItems, 
    openAIActionModal, 
    setActiveTab, 
    addToast,
    invoices,
    expenses,
    approveExpense,
    rejectExpense
  } = useBusiness();

  const [activeFilter, setActiveFilter] = useState<'All' | 'Critical' | 'High Priority' | 'Upcoming' | 'Decision'>('All');
  const [expandedExpenseItemId, setExpandedExpenseItemId] = useState<string | null>(null);

  const totalCount = todayItems.length;

  const filteredItems = todayItems.filter(item => {
    if (activeFilter === 'All') return true;
    return item.category === activeFilter;
  });

  const handleActionClick = (item: OperationalTodayItem) => {
    if (item.actionPayload.type === 'follow_up_customer') {
      const invoice = invoices.find(({ id }) => id === item.actionPayload.targetId);
      if (!invoice) {
        addToast({
          type: 'error',
          title: 'Invoice is no longer available',
          description: 'Refresh the workspace and try again.',
        });
        return;
      }
      openAIActionModal({
        title: `Review reminder draft for ${invoice.invoiceNumber}`,
        level: 4,
        source: 'Browser-local invoice record',
        description: `This reminder draft refers to ${invoice.customerName} and ${invoice.invoiceNumber} (${invoice.formattedAmount}). No email or payment link will be sent.`,
        actionDraft: {
          recipient: invoice.customerName,
          subject: `Reminder draft: ${invoice.invoiceNumber}`,
          content: `Reminder draft for ${invoice.invoiceNumber}, due ${invoice.dueDate}, for ${invoice.formattedAmount}. No email or payment link has been sent.`,
          payloadType: 'payment_reminder',
          targetId: invoice.id,
          amount: invoice.formattedAmount
        }
      });
    } else if (item.actionPayload.type === 'review_expenses') {
      setExpandedExpenseItemId(value => value === item.id ? null : item.id);
    } else if (item.actionPayload.type === 'custom') {
      setActiveTab('work');
    }
  };

  const pendingExpenses = expenses.filter(e => e.status === 'pending_approval');
  const pendingExpenseTotal = pendingExpenses.reduce((total, expense) => total + expense.amount, 0);
  const overdueInvoices = invoices.filter(invoice => invoice.status === 'overdue').length;

  return (
    <ModulePage>
      <ModuleHeader
        eyebrow="Workspace"
        title={userName ? `Today, ${userName}` : 'Today'}
        description="Review tasks, invoices and expense records that need attention."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <ModuleStat label="Items to review" value={totalCount} note="Browser-local records" tone={totalCount > 0 ? 'warn' : 'neutral'} />
        <ModuleStat label="Pending expenses" value={pendingExpenses.length} note={pendingExpenses.length ? `₹${pendingExpenseTotal.toLocaleString('en-IN')} awaiting review` : 'Nothing awaiting review'} />
        <ModuleStat label="Overdue invoices" value={overdueInvoices} note={overdueInvoices ? 'Past their due date' : 'Nothing overdue'} tone={overdueInvoices ? 'bad' : 'neutral'} />
      </div>

      <p className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs text-slate-400" role="note">
        Records here are stored in this browser. Status changes do not process payments, send reminders or notify requesters.
      </p>

      <ModuleTabs
        label="Today filters"
        value={activeFilter}
        onChange={setActiveFilter}
        items={[
          { id: 'All', label: 'All' },
          { id: 'Critical', label: 'Critical' },
          { id: 'High Priority', label: 'High priority' },
          { id: 'Upcoming', label: 'Upcoming' },
          { id: 'Decision', label: 'Decision' },
        ]}
      />

      {/* Action Items List */}
      <div className="grid grid-cols-1 gap-4">
        {filteredItems.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
            {totalCount === 0 ? 'No browser-local records need review.' : 'No items match this filter.'}
          </div>
        )}
        {filteredItems.map(item => {
          const badgeClass =
            item.category === 'Critical' ? 'bg-rose-500/20 text-rose-300 border-rose-500/30' :
            item.category === 'High Priority' ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' :
            item.category === 'Decision' ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' :
            'bg-blue-500/20 text-blue-300 border-blue-500/30';

          return (
            <div
              key={item.id}
              className="rounded-2xl border bg-slate-900/90 border-slate-800 shadow-lg hover:border-slate-700 transition-all"
            >
              <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border ${badgeClass}`}>
                        {item.category}
                      </span>
                      {item.badgeText && (
                        <span className="text-[11px] text-slate-400 font-medium">
                          · {item.badgeText}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-100">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                {/* Action Trigger Button */}
                <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                  <button
                    onClick={() => handleActionClick(item)}
                    className="px-4 py-2 rounded-xl bg-blue-600/90 hover:bg-blue-500 text-white font-semibold text-xs flex items-center gap-2 shadow-lg shadow-blue-600/20 transition-all active:scale-95"
                  >
                    <span>{item.actionText}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Inlined Pending Expenses View */}
              {item.actionPayload.type === 'review_expenses' && expandedExpenseItemId === item.id && (
                <div className="p-5 border-t border-slate-800 bg-slate-950/80 rounded-b-2xl space-y-3 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                      Expenses awaiting review ({pendingExpenses.length})
                    </h4>
                    <span className="text-xs text-amber-400 font-mono font-bold">₹{pendingExpenseTotal.toLocaleString('en-IN')}</span>
                  </div>

                  <div className="space-y-2">
                    {pendingExpenses.map(exp => (
                      <div key={exp.id} className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-200">{exp.title}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">{exp.category} · Requested by {exp.requestedBy || 'Not specified'}</div>
                        </div>
                        <div className="flex items-center gap-2 self-end sm:self-center">
                          <span className="font-mono font-bold text-sm text-slate-100 mr-2">{exp.formattedAmount}</span>
                          <button
                            onClick={() => rejectExpense(exp.id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium"
                          >
                            Mark rejected locally
                          </button>
                          <button
                            onClick={() => approveExpense(exp.id)}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md"
                          >
                            Mark approved locally
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          );
        })}
      </div>
    </ModulePage>
  );
};
