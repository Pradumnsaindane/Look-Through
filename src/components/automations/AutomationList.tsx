import React, { useEffect, useState } from 'react'
import { Edit3, History, Pause, Play, Plus, Search, Trash2 } from 'lucide-react'
import { AUTOMATION_CATEGORIES, categoryLabel } from '../../shared/automations/catalog'
import type { AutomationCapabilities, AutomationSummary } from '../../shared/automations/types'
import { useBusiness } from '../../context/BusinessContext'
import {
  activateAutomation,
  deactivateAutomation,
  deleteAutomation,
  revalidateAutomations,
  useAutomationList,
} from './automationsApi'
import { AutomationStatusPill, formatDateTime } from './helpers'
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
  onEdit: (id: string) => void
  onCreate: () => void
  onOpenHistory: (executionId?: string, automationId?: string) => void
  onOpenTemplates: () => void
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

export const AutomationList: React.FC<Props> = ({ capabilities, onEdit, onCreate, onOpenHistory, onOpenTemplates }) => {
  const { addToast } = useBusiness()
  const [status, setStatus] = useState('all')
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const list = useAutomationList({
    status: status === 'all' ? undefined : status,
    category: category === 'all' ? undefined : category,
    q: query || undefined,
  })
  const effectiveCapabilities = list.data?.capabilities ?? capabilities
  const rows: AutomationSummary[] = list.data?.rows ?? []

  const handleActivate = async (automation: AutomationSummary) => {
    setBusyId(automation.id)
    try {
      await activateAutomation(automation.id)
      await revalidateAutomations()
      addToast({
        type: 'success',
        title: automation.status === 'active' ? 'Changes published' : 'Automation activated',
        description: `${automation.name} is now active and listening for its trigger.`,
      })
    } catch (error) {
      addToast({ type: 'error', title: 'Automation was not activated', description: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  const handleDeactivate = async (automation: AutomationSummary) => {
    setBusyId(automation.id)
    try {
      await deactivateAutomation(automation.id)
      await revalidateAutomations()
      addToast({
        type: 'success',
        title: 'Automation paused',
        description: `${automation.name} will not process triggers until it is activated again.`,
      })
    } catch (error) {
      addToast({ type: 'error', title: 'Automation was not paused', description: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (automation: AutomationSummary) => {
    setBusyId(automation.id)
    try {
      await deleteAutomation(automation.id)
      setConfirmDeleteId(null)
      await revalidateAutomations()
      addToast({
        type: 'success',
        title: 'Automation deleted',
        description: `${automation.name} and its execution history were deleted.`,
      })
    } catch (error) {
      addToast({ type: 'error', title: 'Automation was not deleted', description: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  const hasFilters = status !== 'all' || category !== 'all' || query.length > 0
  const clearFilters = () => {
    setStatus('all')
    setCategory('all')
    setSearch('')
    setQuery('')
  }

  return (
    <div className="lt-au-section-stack">
      <ModuleToolbar>
        <div className="lt-au-filter-row" style={{ flex: 1 }}>
          <label className="lt-mu-field" style={{ flex: '1 1 200px', maxWidth: 320 }}>
            <span className="lt-mu-field-label">Search automations</span>
            <span style={{ position: 'relative', display: 'block' }}>
              <Search
                size={14}
                aria-hidden="true"
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name or description"
                style={{ paddingLeft: 30 }}
              />
            </span>
          </label>
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">Status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">Category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">All categories</option>
              {AUTOMATION_CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="lt-au-builder-actions-group">
          {hasFilters && (
            <button type="button" className="lt-mu-btn is-ghost" onClick={clearFilters}>
              Clear filters
            </button>
          )}
          {effectiveCapabilities.create && (
            <button type="button" className="lt-mu-btn is-primary" onClick={onCreate}>
              <Plus size={14} /> New automation
            </button>
          )}
        </div>
      </ModuleToolbar>

      {list.error && !list.data && <ModuleError message={list.error.message} onRetry={() => void list.mutate()} />}
      {list.isLoading && !list.data && <ModuleLoading label="Loading automations" />}

      {list.data && (
        <ModuleCard flush title="My automations" meta={`${rows.length} shown`}>
          {rows.length === 0 ? (
            <div style={{ padding: 16 }}>
              {hasFilters ? (
                <ModuleEmpty
                  title="No automations match these filters"
                  body="Try another status, category or search term."
                  action={
                    <button type="button" className="lt-mu-btn" onClick={clearFilters}>
                      Clear filters
                    </button>
                  }
                />
              ) : (
                <ModuleEmpty
                  icon={<Play />}
                  title="No automations yet"
                  body="Start with a template for a common follow-up, or build a workflow from scratch."
                  action={
                    <>
                      {effectiveCapabilities.create && (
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
              )}
            </div>
          ) : (
            <div className="lt-au-table-wrap">
              <table className="lt-mu-table">
                <caption className="lt-sr">Automations in this workspace</caption>
                <thead>
                  <tr>
                    <th scope="col">Automation</th>
                    <th scope="col">Trigger</th>
                    <th scope="col">Status</th>
                    <th scope="col">Live runs</th>
                    <th scope="col">Last run</th>
                    <th scope="col">Updated</th>
                    <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((automation) => {
                    const busy = busyId === automation.id
                    const confirming = confirmDeleteId === automation.id
                    return (
                      <tr key={automation.id}>
                        <td>
                          <div className="lt-au-name-cell">
                            <strong>{automation.name}</strong>
                            <span>
                              {categoryLabel(automation.category)} · {automation.description || 'No description'}
                            </span>
                          </div>
                        </td>
                        <td>
                          <ModulePill tone="accent">{automation.triggerLabel}</ModulePill>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            <AutomationStatusPill status={automation.status} />
                            {automation.hasDraft && <ModulePill tone="warn">Draft changes</ModulePill>}
                          </div>
                        </td>
                        <td>{automation.executionCount}</td>
                        <td>{automation.lastRunAt ? formatDateTime(automation.lastRunAt) : 'Never'}</td>
                        <td>{formatDateTime(automation.updatedAt)}</td>
                        <td>
                          <div className="lt-au-table-actions">
                            <button
                              type="button"
                              className="lt-mu-btn is-sm"
                              onClick={() => onEdit(automation.id)}
                              disabled={busy}
                            >
                              <Edit3 size={13} /> {effectiveCapabilities.update ? 'Edit' : 'View'}
                            </button>
                            <button
                              type="button"
                              className="lt-mu-btn is-sm is-ghost"
                              onClick={() => onOpenHistory(undefined, automation.id)}
                              disabled={busy}
                            >
                              <History size={13} /> History
                            </button>
                            {effectiveCapabilities.activate && automation.status === 'active' && (
                              <button
                                type="button"
                                className="lt-mu-btn is-sm"
                                onClick={() => (automation.hasDraft ? handleActivate(automation) : handleDeactivate(automation))}
                                disabled={busy}
                              >
                                {automation.hasDraft ? <><Play size={13} /> Publish</> : <><Pause size={13} /> Pause</>}
                              </button>
                            )}
                            {effectiveCapabilities.activate && automation.status !== 'active' && automation.status !== 'archived' && (
                              <button
                                type="button"
                                className="lt-mu-btn is-sm"
                                onClick={() => void handleActivate(automation)}
                                disabled={busy}
                              >
                                <Play size={13} /> Activate
                              </button>
                            )}
                            {automation.status === 'active' && automation.hasDraft && (
                              <button
                                type="button"
                                className="lt-mu-btn is-sm is-ghost"
                                onClick={() => void handleDeactivate(automation)}
                                disabled={busy}
                              >
                                <Pause size={13} /> Pause
                              </button>
                            )}
                            {effectiveCapabilities.delete && !confirming && (
                              <button
                                type="button"
                                className="lt-mu-btn is-sm is-ghost"
                                onClick={() => setConfirmDeleteId(automation.id)}
                                disabled={busy}
                                aria-label={`Delete ${automation.name}`}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                            {confirming && (
                              <>
                                <button
                                  type="button"
                                  className="lt-mu-btn is-sm is-danger"
                                  onClick={() => void handleDelete(automation)}
                                  disabled={busy}
                                >
                                  {busy ? 'Deleting…' : 'Confirm delete'}
                                </button>
                                <button
                                  type="button"
                                  className="lt-mu-btn is-sm is-ghost"
                                  onClick={() => setConfirmDeleteId(null)}
                                  disabled={busy}
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </ModuleCard>
      )}
    </div>
  )
}
