import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, FlaskConical, Info, Play, ShieldAlert, X, XCircle } from 'lucide-react'
import { getActionDefinition, getTriggerDefinition } from '../../shared/automations/catalog'
import type {
  AutomationDetail,
  AutomationRunSample,
  AutomationRunResponse,
  AutomationTestResultResponse,
  ExecutionStepRecord,
  WorkflowDefinition,
} from '../../shared/automations/types'
import {
  retryAutomationExecution,
  runAutomationLive,
  testAutomation,
  useAutomationTestData,
} from './automationsApi'
import { AutomationStatusPill, ExecutionModePill, ExecutionSteps, formatDateTime, formatDuration } from './helpers'
import { ModulePill } from '../ui/module'

interface Props {
  mode: 'test' | 'live'
  detail: AutomationDetail
  definition: WorkflowDefinition
  onClose: () => void
  onOpenExecution: (executionId: string) => void
  onCompleted: () => void
}

interface RunOutcome {
  execution: AutomationTestResultResponse['execution'] | AutomationRunResponse['execution']
  steps: ExecutionStepRecord[]
  simulated: boolean
  conditionsMet: boolean | null
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The run could not be completed.'
}

export const RunDialog: React.FC<Props> = ({
  mode,
  detail,
  definition,
  onClose,
  onOpenExecution,
  onCompleted,
}) => {
  const effectiveDefinition = useMemo(() => {
    if (mode === 'live') {
      const published = detail.publishedVersion?.definition
      if (published) return published
    }
    return detail.draftVersion?.definition ?? definition
  }, [definition, detail.draftVersion, detail.publishedVersion, mode])

  const triggerDef = getTriggerDefinition(effectiveDefinition.trigger.type)
  const needsSample = triggerDef.needsSample
  const testData = useAutomationTestData(needsSample !== 'none' || mode === 'live')
  const [customerId, setCustomerId] = useState('')
  const [invoiceId, setInvoiceId] = useState('')
  const [taskId, setTaskId] = useState('')
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [approval, setApproval] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [outcome, setOutcome] = useState<RunOutcome | null>(null)
  const [retrying, setRetrying] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !running) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, running])

  const approvalActions = useMemo(
    () =>
      effectiveDefinition.actions
        .map((action) => ({ action, def: getActionDefinition(action.actionKey) }))
        .filter((item) => item.def.requiresApproval || item.def.destructive),
    [effectiveDefinition.actions]
  )
  const approvalRequired = approvalActions.length > 0

  const sampleOptions = testData.data
  const missingRecords =
    needsSample === 'customer'
      ? sampleOptions && sampleOptions.customers.length === 0
      : needsSample === 'invoice'
        ? sampleOptions && sampleOptions.invoices.length === 0
        : needsSample === 'task'
          ? sampleOptions && sampleOptions.tasks.length === 0
          : false

  const buildSample = (): AutomationRunSample | null => {
    if (needsSample === 'customer') {
      if (!customerId) {
        if (mode === 'live') {
          setFormError('Choose a customer to run this workflow with.')
          return null
        }
        return {}
      }
      return { customerId }
    }
    if (needsSample === 'invoice') {
      if (!invoiceId) {
        if (mode === 'live') {
          setFormError('Choose an invoice to run this workflow with.')
          return null
        }
        return {}
      }
      return { invoiceId }
    }
    if (needsSample === 'task') {
      if (!taskId) {
        if (mode === 'live') {
          setFormError('Choose a task to run this workflow with.')
          return null
        }
        return {}
      }
      return { taskId }
    }
    if (effectiveDefinition.trigger.type === 'manual') {
      if (!title.trim()) {
        setFormError('Enter an input title for this run.')
        return null
      }
      return { values: { 'input.title': title.trim(), 'input.notes': notes.trim() } }
    }
    return {}
  }

  const handleRun = async () => {
    setFormError(null)
    if (missingRecords) {
      setFormError(
        needsSample === 'customer'
          ? 'Add a customer to this workspace before running this trigger.'
          : needsSample === 'invoice'
            ? 'Add an unpaid invoice to this workspace before running this trigger.'
            : 'Add an open task to this workspace before running this trigger.'
      )
      return
    }
    if (mode === 'live' && approvalRequired && !approval) {
      setFormError('Confirm explicit approval for the privileged actions in this workflow.')
      return
    }
    const sample = buildSample()
    if (!sample) return

    setRunning(true)
    try {
      if (mode === 'test') {
        const result = await testAutomation(detail.automation.id, sample)
        setOutcome({
          execution: result.execution,
          steps: result.steps,
          simulated: result.simulated,
          conditionsMet: result.conditionsMet,
        })
      } else {
        const result = await runAutomationLive(detail.automation.id, sample, approval)
        setOutcome({
          execution: result.execution,
          steps: result.steps ?? [],
          simulated: false,
          conditionsMet: null,
        })
      }
      onCompleted()
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setRunning(false)
    }
  }

  const handleRetry = async () => {
    if (!outcome) return
    setRetrying(true)
    setFormError(null)
    try {
      const result = await retryAutomationExecution(outcome.execution.id, approval)
      setOutcome({
        execution: result.execution,
        steps: result.steps ?? [],
        simulated: mode === 'test',
        conditionsMet: null,
      })
      onCompleted()
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setRetrying(false)
    }
  }

  const isTest = mode === 'test'
  const canRetry =
    outcome?.execution.status === 'failed' &&
    outcome.execution.attempt < outcome.execution.maxAttempts

  return (
    <div
      className="lt-au-modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!running) onClose()
      }}
    >
      <div
        className="lt-au-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lt-au-run-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="lt-au-modal-head">
          <div>
            <h2 id="lt-au-run-title">
              {isTest ? 'Test this workflow safely' : 'Run this workflow live'}
            </h2>
            <p>
              {detail.automation.name} · {triggerDef.label}
            </p>
          </div>
          <button
            type="button"
            className="lt-mu-btn is-ghost is-sm"
            onClick={onClose}
            disabled={running}
            aria-label="Close run dialog"
          >
            <X size={14} />
          </button>
        </div>

        <div className="lt-au-modal-body">
          {isTest ? (
            <div className="lt-au-notice">
              <FlaskConical size={15} aria-hidden="true" />
              <span>
                Safe test mode reads real workspace records for the sample you choose, evaluates conditions and renders action inputs, but
                <strong> simulates actions without creating or changing records</strong>. Placeholder values are shown in the step output.
              </span>
            </div>
          ) : (
            <div className="lt-au-notice is-warn">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>
                Live runs use the currently published workflow and <strong>write real records</strong> to this workspace. Actions run
                with your current permissions and are recorded in execution history.
              </span>
            </div>
          )}

          {!outcome && (
            <>
              {needsSample === 'customer' && (
                <label className="lt-mu-field">
                  <span className="lt-mu-field-label">Sample customer</span>
                  <select
                    value={customerId}
                    onChange={(event) => setCustomerId(event.target.value)}
                    disabled={running || testData.isLoading}
                  >
                    <option value="">
                      {isTest ? 'Most recently updated customer (auto)' : 'Choose a customer…'}
                    </option>
                    {sampleOptions?.customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name} · {customer.status}
                      </option>
                    ))}
                  </select>
                  {testData.error && (
                    <span className="lt-mu-field-hint" style={{ color: 'var(--status-danger)' }}>
                      {testData.error.message}
                    </span>
                  )}
                </label>
              )}

              {needsSample === 'invoice' && (
                <label className="lt-mu-field">
                  <span className="lt-mu-field-label">Sample invoice</span>
                  <select
                    value={invoiceId}
                    onChange={(event) => setInvoiceId(event.target.value)}
                    disabled={running || testData.isLoading}
                  >
                    <option value="">
                      {isTest ? 'Earliest unpaid invoice (auto)' : 'Choose an invoice…'}
                    </option>
                    {sampleOptions?.invoices.map((invoice) => (
                      <option key={invoice.id} value={invoice.id}>
                        {invoice.number}
                        {invoice.customerName ? ` · ${invoice.customerName}` : ''} · {invoice.status}
                        {invoice.daysOverdue > 0 ? ` · ${invoice.daysOverdue}d overdue` : ''}
                      </option>
                    ))}
                  </select>
                  {testData.error && (
                    <span className="lt-mu-field-hint" style={{ color: 'var(--status-danger)' }}>
                      {testData.error.message}
                    </span>
                  )}
                </label>
              )}

              {needsSample === 'task' && (
                <label className="lt-mu-field">
                  <span className="lt-mu-field-label">Sample task</span>
                  <select
                    value={taskId}
                    onChange={(event) => setTaskId(event.target.value)}
                    disabled={running || testData.isLoading}
                  >
                    <option value="">
                      {isTest ? 'Earliest open task (auto)' : 'Choose a task…'}
                    </option>
                    {sampleOptions?.tasks.map((task) => (
                      <option key={task.id} value={task.id}>
                        {task.title} · {task.status} · {task.priority}
                        {task.daysOverdue > 0 ? ` · ${task.daysOverdue}d overdue` : ''}
                      </option>
                    ))}
                  </select>
                  {testData.error && (
                    <span className="lt-mu-field-hint" style={{ color: 'var(--status-danger)' }}>
                      {testData.error.message}
                    </span>
                  )}
                </label>
              )}

              {needsSample === 'none' && effectiveDefinition.trigger.type === 'manual' && (
                <>
                  <label className="lt-mu-field">
                    <span className="lt-mu-field-label">Input title</span>
                    <input
                      type="text"
                      value={title}
                      maxLength={300}
                      placeholder="e.g. Weekly planning meeting"
                      onChange={(event) => setTitle(event.target.value)}
                      disabled={running}
                    />
                    <span className="lt-mu-field-hint">Available as {'{{input.title}}'} in action fields.</span>
                  </label>
                  <label className="lt-mu-field">
                    <span className="lt-mu-field-label">Input notes</span>
                    <textarea
                      rows={3}
                      value={notes}
                      maxLength={2000}
                      placeholder="Outcomes, owners and next steps from the meeting."
                      onChange={(event) => setNotes(event.target.value)}
                      disabled={running}
                    />
                    <span className="lt-mu-field-hint">Available as {'{{input.notes}}'} in action fields.</span>
                  </label>
                </>
              )}

              {needsSample === 'none' && effectiveDefinition.trigger.type === 'schedule' && (
                <div className="lt-au-notice">
                  <Info size={15} aria-hidden="true" />
                  <span>
                    This schedule trigger supplies current date and time placeholders. Inspect the resolved values in the step output
                    below.
                  </span>
                </div>
              )}

              {missingRecords && (
                <div className="lt-au-form-error" role="alert">
                  {needsSample === 'customer'
                    ? 'This workspace has no customers yet. Create a customer first, then return to test this trigger.'
                    : needsSample === 'invoice'
                      ? 'This workspace has no unpaid invoices. Create or send an invoice first, then return to test this trigger.'
                      : 'This workspace has no open tasks. Create a task first, then return to test this trigger.'}
                </div>
              )}

              {!isTest && approvalRequired && (
                <label className="lt-au-check">
                  <input
                    type="checkbox"
                    checked={approval}
                    onChange={(event) => setApproval(event.target.checked)}
                    disabled={running}
                  />
                  <span>
                    <strong>Explicit approval:</strong> I approve executing these privileged actions for this live run:{' '}
                    {approvalActions.map((item) => item.def.label).join(', ')}.
                  </span>
                </label>
              )}

              {!isTest && approvalRequired && (
                <div className="lt-au-notice is-warn">
                  <ShieldAlert size={15} aria-hidden="true" />
                  <span>
                    These actions also need the matching workspace permission on your account. If permission is missing the run will fail
                    safely and the step will show the reason.
                  </span>
                </div>
              )}
            </>
          )}

          {formError && (
            <div className="lt-au-form-error" role="alert">
              {formError}
            </div>
          )}

          {outcome && (
            <div className="lt-au-test-result" role="status" aria-live="polite">
              <div className="lt-au-step-head">
                <div className="lt-au-step-title">
                  {outcome.execution.status === 'successful' ? (
                    <CheckCircle2 size={15} color="var(--status-positive)" aria-hidden="true" />
                  ) : (
                    <XCircle size={15} color="var(--status-danger)" aria-hidden="true" />
                  )}
                  <span>{isTest ? 'Test result' : 'Live run result'}</span>
                  <AutomationStatusPill status={outcome.execution.status} />
                  <ExecutionModePill mode={outcome.execution.mode} />
                  {outcome.simulated && <ModulePill tone="accent">Simulated — no records changed</ModulePill>}
                </div>
                <span className="lt-au-mono">
                  {formatDateTime(outcome.execution.startedAt)} · {formatDuration(outcome.execution.durationMs)}
                </span>
              </div>

              {outcome.conditionsMet !== null && (
                <div className="lt-au-step-meta">
                  <span>
                    Conditions {outcome.conditionsMet ? 'matched — actions for "when conditions match" ran' : 'did not match — actions for "when conditions do not match" ran'}.
                  </span>
                </div>
              )}

              {outcome.execution.errorMessage && (
                <div className="lt-au-error-text" role="alert">
                  <strong>{outcome.execution.errorCode ?? 'Execution failed'}:</strong>{' '}
                  {outcome.execution.errorMessage}
                </div>
              )}

              <div className="lt-au-detail-block">
                <span className="lt-au-detail-label">Step inspector</span>
                <ExecutionSteps steps={outcome.steps} />
              </div>
            </div>
          )}

          <div className="lt-au-modal-foot">
            {outcome ? (
              <>
                {canRetry && (
                  <button
                    type="button"
                    className="lt-mu-btn"
                    onClick={() => void handleRetry()}
                    disabled={retrying || running}
                  >
                    {retrying ? 'Retrying…' : `Retry (attempt ${outcome.execution.attempt + 1} of ${outcome.execution.maxAttempts})`}
                  </button>
                )}
                <button
                  type="button"
                  className="lt-mu-btn"
                  onClick={() => {
                    setOutcome(null)
                    setFormError(null)
                    if (isTest) setApproval(false)
                  }}
                  disabled={running || retrying}
                >
                  {isTest ? 'Run another test' : 'Run again'}
                </button>
                <button
                  type="button"
                  className="lt-mu-btn"
                  onClick={() => onOpenExecution(outcome.execution.id)}
                  disabled={running || retrying}
                >
                  View execution details
                </button>
                <button type="button" className="lt-mu-btn is-primary" onClick={onClose} disabled={running || retrying}>
                  Close
                </button>
              </>
            ) : (
              <>
                <button type="button" className="lt-mu-btn" onClick={onClose} disabled={running}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="lt-mu-btn is-primary"
                  onClick={() => void handleRun()}
                  disabled={running || missingRecords || (mode === 'live' && approvalRequired && !approval)}
                >
                  {isTest ? <FlaskConical size={14} /> : <Play size={14} />}
                  {running ? (isTest ? 'Testing…' : 'Running…') : isTest ? 'Run safe test' : 'Run live now'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default RunDialog
