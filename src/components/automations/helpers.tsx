import React from 'react'
import { ModulePill, type ModuleTone } from '../ui/module'
import type { ExecutionStepRecord } from '../../shared/automations/types'

export function statusTone(status: string): ModuleTone {
  switch (status) {
    case 'active':
    case 'successful':
      return 'ok'
    case 'paused':
    case 'pending':
    case 'running':
      return 'warn'
    case 'failed':
      return 'bad'
    default:
      return 'neutral'
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'active':
      return 'Active'
    case 'paused':
      return 'Paused'
    case 'draft':
      return 'Draft'
    case 'archived':
      return 'Archived'
    case 'successful':
      return 'Successful'
    case 'failed':
      return 'Failed'
    case 'pending':
      return 'Pending'
    case 'running':
      return 'Running'
    case 'cancelled':
      return 'Cancelled'
    case 'skipped':
      return 'Skipped'
    default:
      return status
  }
}

export function triggerSourceLabel(source: string): string {
  const labels: Record<string, string> = {
    manual: 'Manual run',
    test: 'Safe test',
    schedule: 'Schedule',
    customer_created: 'New customer',
    invoice_overdue: 'Overdue invoice',
    task_overdue: 'Overdue task',
    manual_retry: 'Manual retry',
    test_retry: 'Test retry',
  }
  return labels[source] ?? source.replace(/_/g, ' ')
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—'
  if (ms < 1000) return `${ms} ms`
  const seconds = ms / 1000
  if (seconds < 60) return `${seconds.toFixed(seconds >= 10 ? 0 : 1)} s`
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  return `${minutes}m ${rest}s`
}

export function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 8)}…` : id
}

export function formatJson(value: unknown): string {
  if (value === null || value === undefined) return '—'
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export const AutomationStatusPill: React.FC<{ status: string }> = ({ status }) => (
  <ModulePill tone={statusTone(status)}>{statusLabel(status)}</ModulePill>
)

export const ExecutionModePill: React.FC<{ mode: string }> = ({ mode }) => (
  <ModulePill tone={mode === 'test' ? 'accent' : 'neutral'}>
    {mode === 'test' ? 'Safe test' : 'Live'}
  </ModulePill>
)

export const ExecutionSteps: React.FC<{ steps: ExecutionStepRecord[] }> = ({ steps }) => {
  if (steps.length === 0) {
    return <p className="lt-au-card-desc">No step details were recorded for this execution.</p>
  }
  return (
    <div className="lt-au-step-list">
      {steps.map((step) => (
        <article className="lt-au-step" key={step.id}>
          <div className="lt-au-step-head">
            <div className="lt-au-step-title">
              <span>{step.stepName}</span>
              <ModulePill tone={statusTone(step.status)}>{statusLabel(step.status)}</ModulePill>
            </div>
            <span className="lt-au-mono">
              attempt {step.attempt}
              {step.durationMs !== null ? ` · ${formatDuration(step.durationMs)}` : ''}
            </span>
          </div>
          <div className="lt-au-step-meta">
            <span>{step.stepType}</span>
            {step.actionKey && <span className="lt-au-mono">{step.actionKey}</span>}
          </div>
          {step.errorMessage && (
            <div className="lt-au-error-text" role="alert">
              <strong>{step.errorCode ?? 'Action failed'}:</strong> {step.errorMessage}
            </div>
          )}
          {step.input !== null && step.input !== undefined && (
            <div className="lt-au-detail-block">
              <span className="lt-au-detail-label">Input</span>
              <pre className="lt-au-code">{formatJson(step.input)}</pre>
            </div>
          )}
          {step.output !== null && step.output !== undefined && (
            <div className="lt-au-detail-block">
              <span className="lt-au-detail-label">Output</span>
              <pre className="lt-au-code">{formatJson(step.output)}</pre>
            </div>
          )}
        </article>
      ))}
    </div>
  )
}
