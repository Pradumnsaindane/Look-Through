import React from 'react'
import { ArrowRight, CalendarClock, CheckCircle2, Clock3, History, Info, PauseCircle, Workflow, XCircle } from 'lucide-react'
import type { AutomationOverview as AutomationOverviewData, ExecutionSummary } from '../../shared/automations/types'
import {
  AutomationStatusPill,
  ExecutionModePill,
  formatDateTime,
  formatDuration,
  shortId,
  statusTone,
  triggerSourceLabel,
} from './helpers'
import {
  ModuleCard,
  ModuleEmpty,
  ModuleError,
  ModuleLoading,
  ModulePill,
  ModuleStat,
} from '../ui/module'

interface Props {
  data: AutomationOverviewData | undefined
  isLoading: boolean
  error: Error | undefined
  onRetry: () => void
  onCreate: () => void
  onEdit: (id: string) => void
  onOpenHistory: (executionId?: string, automationId?: string) => void
  onOpenTemplates: () => void
}

const ExecutionRow: React.FC<{ execution: ExecutionSummary; onOpenHistory: () => void }> = ({ execution, onOpenHistory }) => (
  <li className="lt-au-row">
    <div className="lt-au-row-main">
      <div className="lt-au-row-title">
        <span>{execution.automationName}</span>
        <ModulePill tone={statusTone(execution.status)}>{execution.status}</ModulePill>
        <ExecutionModePill mode={execution.mode} />
      </div>
      <div className="lt-au-row-meta">
        <span>{triggerSourceLabel(execution.triggerSource)}</span>
        <span>{formatDateTime(execution.createdAt)}</span>
        <span>{formatDuration(execution.durationMs)}</span>
        <span className="lt-au-mono">{shortId(execution.id)}</span>
      </div>
      {execution.errorMessage && <span className="lt-au-error-text">{execution.errorMessage}</span>}
    </div>
    <button type="button" className="lt-mu-btn is-sm is-ghost" onClick={onOpenHistory}>
      Inspect <ArrowRight size={13} />
    </button>
  </li>
)

export const AutomationOverview: React.FC<Props> = ({
  data,
  isLoading,
  error,
  onRetry,
  onCreate,
  onEdit,
  onOpenHistory,
  onOpenTemplates,
}) => {
  if (isLoading && !data) return <ModuleLoading label="Loading automation overview" />
  if (error && !data) return <ModuleError message={error.message} onRetry={onRetry} />
  if (!data) return null

  const { stats, activeAutomations, recentExecutions, capabilities } = data
  const hasAutomations = stats.total > 0 || recentExecutions.length > 0

  return (
    <div className="lt-au-section-stack">
      <div className="lt-au-stats">
        <ModuleStat
          label="Automations"
          value={stats.total}
          note={`${stats.drafts} draft · ${stats.paused} paused`}
        />
        <ModuleStat
          label="Active"
          value={stats.active}
          note={stats.active > 0 ? 'Listening for triggers' : 'Nothing is running yet'}
          tone={stats.active > 0 ? 'ok' : 'neutral'}
        />
        <ModuleStat
          label="Live runs · 30 days"
          value={stats.executions30d}
          note={`${stats.successful30d} successful · ${stats.failed30d} failed`}
        />
        <ModuleStat
          label="Success rate · 30 days"
          value={stats.successRate === null ? '—' : `${stats.successRate}%`}
          note={stats.successRate === null ? 'No completed live runs in 30 days' : 'Completed live runs only'}
          tone={stats.successRate === null ? 'neutral' : stats.successRate >= 90 ? 'ok' : stats.successRate >= 70 ? 'warn' : 'bad'}
        />
      </div>

      {!hasAutomations && (
        <ModuleCard>
          <ModuleEmpty
            icon={<Workflow />}
            title="No automations yet"
            body="Create a workflow from a template or start from scratch. You can test it safely before activating it."
            action={
              <>
                {capabilities.create && (
                  <button type="button" className="lt-mu-btn is-primary" onClick={onCreate}>
                    New automation
                  </button>
                )}
                <button type="button" className="lt-mu-btn" onClick={onOpenTemplates}>
                  Browse templates
                </button>
              </>
            }
          />
        </ModuleCard>
      )}

      {hasAutomations && (
        <div className="lt-au-grid-2">
          <ModuleCard
            title="Active automations"
            meta={`${activeAutomations.length} active`}
            actions={
              <button type="button" className="lt-mu-btn is-sm is-ghost" onClick={() => onOpenHistory()}>
                All history
              </button>
            }
          >
            {activeAutomations.length === 0 ? (
              <ModuleEmpty
                icon={<PauseCircle />}
                title="No active automations"
                body="Activate a saved workflow to start processing customer, task, invoice or schedule triggers."
                action={
                  <button type="button" className="lt-mu-btn" onClick={onOpenTemplates}>
                    Start from a template
                  </button>
                }
              />
            ) : (
              <div className="lt-au-list">
                {activeAutomations.map((automation) => (
                  <div className="lt-au-row" key={automation.id}>
                    <div className="lt-au-row-main">
                      <div className="lt-au-row-title">
                        <span>{automation.name}</span>
                        <AutomationStatusPill status={automation.status} />
                        {automation.hasDraft && <ModulePill tone="accent">Draft changes</ModulePill>}
                      </div>
                      <div className="lt-au-row-meta">
                        <span>{automation.triggerLabel}</span>
                        <span>{automation.executionCount} live run{automation.executionCount === 1 ? '' : 's'}</span>
                        <span>
                          Last run: {automation.lastRunAt ? formatDateTime(automation.lastRunAt) : 'Never'}
                        </span>
                      </div>
                    </div>
                    <button type="button" className="lt-mu-btn is-sm" onClick={() => onEdit(automation.id)}>
                      Open builder
                    </button>
                  </div>
                ))}
              </div>
            )}
          </ModuleCard>

          <ModuleCard
            title="Recent executions"
            meta="Latest 8 runs across this workspace"
            actions={
              <button type="button" className="lt-mu-btn is-sm is-ghost" onClick={() => onOpenHistory()}>
                <History size={13} /> Execution history
              </button>
            }
          >
            {recentExecutions.length === 0 ? (
              <ModuleEmpty
                icon={<Clock3 />}
                title="No executions yet"
                body="Run a safe test from the builder or activate a workflow to see real execution records here."
              />
            ) : (
              <ul className="lt-au-list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {recentExecutions.map((execution) => (
                  <ExecutionRow
                    key={execution.id}
                    execution={execution}
                    onOpenHistory={() => onOpenHistory(execution.id)}
                  />
                ))}
              </ul>
            )}
          </ModuleCard>
        </div>
      )}

      <div className="lt-au-grid-2">
        <div className="lt-au-notice">
          <Info size={15} aria-hidden="true" />
          <span>
            <strong>How runs happen:</strong> new-customer triggers fire when a customer is added. Schedule, overdue invoice and overdue task
            triggers are processed when a trigger check runs — use <em>Check due triggers</em> above or configure the server scheduler endpoint.
          </span>
        </div>
        <div className="lt-au-notice">
          <CalendarClock size={15} aria-hidden="true" />
          <span>
            <strong>Safe by design:</strong> safe tests simulate actions without writing records. Privileged actions require an explicit approval and
            the matching workspace permission before running live.
          </span>
        </div>
      </div>

      {recentExecutions.length > 0 && (
        <div className="lt-au-notice">
          <CheckCircle2 size={15} aria-hidden="true" />
          <span>
            {stats.failed30d > 0 ? (
              <>
                {stats.failed30d} live run{stats.failed30d === 1 ? '' : 's'} failed in the last 30 days. Open execution history to inspect failed
                steps and retry when the retry policy allows it.
              </>
            ) : (
              <>
                No live runs failed in the last 30 days. Every execution records its step inputs, outputs and any safe error message.
              </>
            )}
          </span>
        </div>
      )}
      {stats.failed30d > 0 && (
        <div className="lt-au-notice is-bad" role="status">
          <XCircle size={15} aria-hidden="true" />
          <span>Failed executions are kept for review. Open a failed run in Execution history to see the failing step and retry it.</span>
        </div>
      )}
    </div>
  )
}
