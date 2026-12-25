import React, { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Clock3, History, RefreshCw, RotateCcw, ShieldAlert, X } from 'lucide-react'
import type {
  AutomationCapabilities,
  ExecutionSummary,
} from '../../shared/automations/types'
import { useBusiness } from '../../context/BusinessContext'
import {
  revalidateAutomations,
  retryAutomationExecution,
  useAutomationList,
  useExecutionDetail,
  useExecutionHistory,
} from './automationsApi'
import {
  AutomationStatusPill,
  ExecutionModePill,
  ExecutionSteps,
  formatDateTime,
  formatDuration,
  formatJson,
  shortId,
  triggerSourceLabel,
} from './helpers'
import {
  ModuleCard,
  ModuleEmpty,
  ModuleError,
  ModuleLoading,
  ModulePill,
  ModuleToolbar,
} from '../ui/module'

interface Props {
  capabilities: AutomationCapabilities
  initialExecutionId?: string | null
  initialAutomationId?: string | null
}

const PAGE_SIZE = 20

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

export const ExecutionHistory: React.FC<Props> = ({
  capabilities,
  initialExecutionId = null,
  initialAutomationId = null,
}) => {
  const { addToast } = useBusiness()
  const [automationFilter, setAutomationFilter] = useState(initialAutomationId ?? '')
  const [statusFilter, setStatusFilter] = useState('')
  const [modeFilter, setModeFilter] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(initialExecutionId)

  const automations = useAutomationList()
  const history = useExecutionHistory({
    automationId: automationFilter || undefined,
    status: statusFilter || undefined,
    mode: modeFilter || undefined,
    page,
    pageSize: PAGE_SIZE,
  })
  const effectiveCapabilities = history.data?.capabilities ?? capabilities
  const detail = useExecutionDetail(selectedId)

  const [approval, setApproval] = useState(false)
  const [retrying, setRetrying] = useState(false)

  useEffect(() => {
    if (!initialExecutionId) return
    setSelectedId(initialExecutionId)
    setApproval(false)
  }, [initialExecutionId])

  useEffect(() => {
    if (!initialAutomationId) return
    setAutomationFilter(initialAutomationId)
    setPage(1)
  }, [initialAutomationId])

  const rows = history.data?.rows ?? []
  const total = history.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const hasFilters = Boolean(automationFilter || statusFilter || modeFilter)

  const automationOptions = useMemo(() => automations.data?.rows ?? [], [automations.data])

  const selectExecution = (id: string) => {
    setSelectedId(id)
    setApproval(false)
  }

  const clearFilters = () => {
    setAutomationFilter('')
    setStatusFilter('')
    setModeFilter('')
    setPage(1)
  }

  const handleRetry = async () => {
    if (!selectedId) return
    setRetrying(true)
    try {
      const result = await retryAutomationExecution(selectedId, approval)
      await revalidateAutomations()
      setSelectedId(result.execution.id)
      setApproval(false)
      addToast({
        type: result.execution.status === 'successful' ? 'success' : 'error',
        title: result.execution.status === 'successful' ? 'Retry completed' : 'Retry did not succeed',
        description:
          result.execution.status === 'successful'
            ? `Execution ${shortId(result.execution.id)} completed successfully.`
            : result.execution.errorMessage ?? 'The retried execution failed. Inspect the steps for details.',
      })
    } catch (error) {
      addToast({ type: 'error', title: 'Execution was not retried', description: errorMessage(error) })
    } finally {
      setRetrying(false)
    }
  }

  const selectedSummary = detail.data?.execution ?? rows.find((row) => row.id === selectedId) ?? null
  const selectedFromList: ExecutionSummary | null = selectedSummary

  return (
    <div className="lt-au-section-stack">
      <ModuleToolbar>
        <div className="lt-au-filter-row" style={{ flex: 1 }}>
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">Automation</span>
            <select
              value={automationFilter}
              onChange={(event) => {
                setAutomationFilter(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All automations</option>
              {automationOptions.map((automation) => (
                <option key={automation.id} value={automation.id}>
                  {automation.name}
                </option>
              ))}
            </select>
          </label>
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">Status</span>
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All statuses</option>
              <option value="successful">Successful</option>
              <option value="failed">Failed</option>
              <option value="pending">Pending</option>
              <option value="running">Running</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">Mode</span>
            <select
              value={modeFilter}
              onChange={(event) => {
                setModeFilter(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All modes</option>
              <option value="live">Live</option>
              <option value="test">Safe test</option>
            </select>
          </label>
        </div>
        <div className="lt-au-builder-actions-group">
          {hasFilters && (
            <button type="button" className="lt-mu-btn is-ghost" onClick={clearFilters}>
              Clear filters
            </button>
          )}
          <button
            type="button"
            className="lt-mu-btn"
            onClick={() => void history.mutate()}
            disabled={history.isValidating}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </ModuleToolbar>

      {history.error && !history.data && (
        <ModuleError message={history.error.message} onRetry={() => void history.mutate()} />
      )}
      {history.isLoading && !history.data && <ModuleLoading label="Loading execution history" />}

      {history.data && (
        <div className={`lt-au-history-grid ${selectedId ? '' : 'is-single'}`}>
          <ModuleCard flush title="Execution history" meta={`${total} execution${total === 1 ? '' : 's'}`}>
            {rows.length === 0 ? (
              <div style={{ padding: 16 }}>
                {hasFilters ? (
                  <ModuleEmpty
                    icon={<History />}
                    title="No executions match these filters"
                    body="Try another automation, status or mode."
                    action={
                      <button type="button" className="lt-mu-btn" onClick={clearFilters}>
                        Clear filters
                      </button>
                    }
                  />
                ) : (
                  <ModuleEmpty
                    icon={<Clock3 />}
                    title="No executions yet"
                    body="Safe tests, live runs and triggered executions will appear here with their full step history."
                  />
                )}
              </div>
            ) : (
              <>
                <div className="lt-au-table-wrap">
                  <table className="lt-mu-table">
                    <caption className="lt-sr">Automation execution history</caption>
                    <thead>
                      <tr>
                        <th scope="col">Workflow</th>
                        <th scope="col">Execution ID</th>
                        <th scope="col">Trigger</th>
                        <th scope="col">Mode</th>
                        <th scope="col">Started</th>
                        <th scope="col">Duration</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((execution) => {
                        const selected = execution.id === selectedId
                        return (
                          <tr
                            key={execution.id}
                            className={`lt-au-table-row-click ${selected ? 'is-selected' : ''}`}
                            tabIndex={0}
                            aria-label={`Inspect execution ${shortId(execution.id)} of ${execution.automationName}`}
                            aria-current={selected ? 'true' : undefined}
                            onClick={() => selectExecution(execution.id)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                selectExecution(execution.id)
                              }
                            }}
                          >
                            <td>
                              <div className="lt-au-name-cell">
                                <strong>{execution.automationName}</strong>
                                {execution.errorMessage && <span>{execution.errorMessage}</span>}
                              </div>
                            </td>
                            <td>
                              <span className="lt-au-mono" title={execution.id}>
                                {shortId(execution.id)}
                              </span>
                            </td>
                            <td>{triggerSourceLabel(execution.triggerSource)}</td>
                            <td>
                              <ExecutionModePill mode={execution.mode} />
                            </td>
                            <td>{formatDateTime(execution.startedAt ?? execution.createdAt)}</td>
                            <td>{formatDuration(execution.durationMs)}</td>
                            <td>
                              <AutomationStatusPill status={execution.status} />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="lt-au-pagination" style={{ padding: '10px 14px' }}>
                  <span>
                    Page {page} of {totalPages} · {total} total
                  </span>
                  <div className="lt-au-builder-actions-group">
                    <button
                      type="button"
                      className="lt-mu-btn is-sm"
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                      disabled={page <= 1}
                    >
                      <ChevronLeft size={13} /> Previous
                    </button>
                    <button
                      type="button"
                      className="lt-mu-btn is-sm"
                      onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                      disabled={page >= totalPages}
                    >
                      Next <ChevronRight size={13} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </ModuleCard>

          {selectedId && (
            <section className="lt-au-inspector" aria-label="Execution inspector">
              <div className="lt-au-inspector-head">
                <h2>Execution details</h2>
                <button
                  type="button"
                  className="lt-mu-btn is-ghost is-sm"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close execution details"
                >
                  <X size={14} />
                </button>
              </div>

              {detail.error && !detail.data && (
                <ModuleError message={detail.error.message} onRetry={() => void detail.mutate()} />
              )}
              {detail.isLoading && !detail.data && <ModuleLoading label="Loading execution details" />}

              {selectedFromList && (
                <>
                  <div className="lt-au-row-title" style={{ alignItems: 'center' }}>
                    <span>{selectedFromList.automationName}</span>
                    <AutomationStatusPill status={selectedFromList.status} />
                    <ExecutionModePill mode={selectedFromList.mode} />
                    {detail.data && <ModulePill tone="neutral">v{detail.data.execution.versionNumber ?? 1}</ModulePill>}
                  </div>

                  <dl className="lt-au-detail-list">
                    <div className="lt-au-detail-pair">
                      <dt>Execution ID</dt>
                      <dd className="lt-au-mono" style={{ overflowWrap: 'anywhere' }}>
                        {selectedFromList.id}
                      </dd>
                    </div>
                    <div className="lt-au-detail-pair">
                      <dt>Trigger source</dt>
                      <dd>{triggerSourceLabel(selectedFromList.triggerSource)}</dd>
                    </div>
                    <div className="lt-au-detail-pair">
                      <dt>Started</dt>
                      <dd>{formatDateTime(selectedFromList.startedAt ?? selectedFromList.createdAt)}</dd>
                    </div>
                    <div className="lt-au-detail-pair">
                      <dt>Completed</dt>
                      <dd>{formatDateTime(selectedFromList.completedAt)}</dd>
                    </div>
                    <div className="lt-au-detail-pair">
                      <dt>Duration</dt>
                      <dd>{formatDuration(selectedFromList.durationMs)}</dd>
                    </div>
                    <div className="lt-au-detail-pair">
                      <dt>Attempt</dt>
                      <dd>
                        {selectedFromList.attempt} of {selectedFromList.maxAttempts}
                      </dd>
                    </div>
                    {selectedFromList.retryOf && (
                      <div className="lt-au-detail-pair">
                        <dt>Retry of</dt>
                        <dd className="lt-au-mono">{shortId(selectedFromList.retryOf)}</dd>
                      </div>
                    )}
                  </dl>

                  {selectedFromList.errorMessage && (
                    <div className="lt-au-form-error" role="alert">
                      <strong>{selectedFromList.errorCode ?? 'Execution failed'}:</strong>{' '}
                      {selectedFromList.errorMessage}
                    </div>
                  )}

                  {detail.data?.approvalRequired && selectedFromList.mode === 'live' && (
                    <div className="lt-au-notice is-warn">
                      <ShieldAlert size={15} aria-hidden="true" />
                      <span>
                        This workflow includes privileged actions. Live runs and retries of this workflow require explicit approval from
                        the person who runs them.
                      </span>
                    </div>
                  )}

                  {selectedFromList.status === 'failed' && effectiveCapabilities.execute && (
                    <div className="lt-au-detail-block">
                      <span className="lt-au-detail-label">Retry</span>
                      {selectedFromList.attempt >= selectedFromList.maxAttempts ? (
                        <span className="lt-mu-field-hint">
                          This execution reached its retry limit ({selectedFromList.attempt} of {selectedFromList.maxAttempts} attempts).
                          Fix the workflow, run a new test, or trigger it again after a successful run.
                        </span>
                      ) : (
                        <>
                          {selectedFromList.mode === 'live' && detail.data?.approvalRequired && (
                            <label className="lt-au-check">
                              <input
                                type="checkbox"
                                checked={approval}
                                onChange={(event) => setApproval(event.target.checked)}
                                disabled={retrying}
                              />
                              <span>
                                I approve executing the privileged actions in this workflow for this live retry.
                              </span>
                            </label>
                          )}
                          <div>
                            <button
                              type="button"
                              className="lt-mu-btn is-primary is-sm"
                              onClick={() => void handleRetry()}
                              disabled={
                                retrying ||
                                (selectedFromList.mode === 'live' &&
                                  Boolean(detail.data?.approvalRequired) &&
                                  !approval)
                              }
                            >
                              <RotateCcw size={13} />
                              {retrying
                                ? 'Retrying…'
                                : `Retry execution (attempt ${selectedFromList.attempt + 1} of ${selectedFromList.maxAttempts})`}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <div className="lt-au-detail-block">
                    <span className="lt-au-detail-label">Step inspector</span>
                    {detail.data ? (
                      <ExecutionSteps steps={detail.data.steps} />
                    ) : (
                      <ModuleLoading label="Loading steps" />
                    )}
                  </div>

                  {detail.data && (
                    <details className="lt-au-advanced">
                      <summary>Execution input &amp; output</summary>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div className="lt-au-detail-block">
                          <span className="lt-au-detail-label">Input</span>
                          <pre className="lt-au-code">{formatJson(detail.data.input)}</pre>
                        </div>
                        <div className="lt-au-detail-block">
                          <span className="lt-au-detail-label">Output</span>
                          <pre className="lt-au-code">{formatJson(detail.data.output)}</pre>
                        </div>
                      </div>
                    </details>
                  )}

                  <div className="lt-au-notice">
                    <ShieldAlert size={15} aria-hidden="true" />
                    <span>
                      History stores workflow data and action results only. Credentials and secrets are never written to execution
                      records or shown here.
                    </span>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}
