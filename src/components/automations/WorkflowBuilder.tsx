import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock3,
  GitBranch,
  Info,
  ListChecks,
  Pause,
  Play,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Workflow,
  Zap,
} from 'lucide-react'
import {
  ACTION_DEFINITIONS,
  AUTOMATION_CATEGORIES,
  CONDITION_OPERATORS,
  TRIGGER_DEFINITIONS,
  defaultInputsForAction,
  getActionDefinition,
  getTriggerDefinition,
  getTriggerFields,
  getTriggerTokens,
} from '../../shared/automations/catalog'
import {
  formatValidationErrors,
  normalizeDefinitionIds,
  validateWorkflowDefinition,
} from '../../shared/automations/validation'
import type {
  ActionBranch,
  ActionInputValue,
  ActionKey,
  AutomationCapabilities,
  AutomationCategory,
  AutomationCondition,
  AutomationDetail,
  ConditionOperator,
  TriggerType,
  WorkflowAction,
  WorkflowDefinition,
} from '../../shared/automations/types'
import { useBusiness } from '../../context/BusinessContext'
import {
  activateAutomation,
  createAutomation,
  deactivateAutomation,
  deleteAutomation,
  revalidateAutomations,
  saveAutomationDraft,
  useAutomationDetail,
} from './automationsApi'
import { AutomationStatusPill, formatDateTime } from './helpers'
import { RunDialog } from './RunDialog'
import {
  ModuleEmpty,
  ModuleError,
  ModuleLoading,
  ModulePill,
} from '../ui/module'

interface Props {
  automationId: string | null
  capabilities: AutomationCapabilities
  onBack: () => void
  onAutomationCreated: (id: string) => void
  onDeleted: () => void
  onOpenExecution: (executionId: string) => void
  onOpenHistory: (automationId: string) => void
}

interface BuilderDraft {
  name: string
  description: string
  category: AutomationCategory
  definition: WorkflowDefinition
}

type Selection = 'trigger' | 'conditions' | string

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

function cloneDefinition(definition: WorkflowDefinition): WorkflowDefinition {
  return JSON.parse(JSON.stringify(definition)) as WorkflowDefinition
}

function blankDefinition(): WorkflowDefinition {
  return {
    version: 1,
    trigger: { type: 'manual', config: {} },
    conditionMatch: 'all',
    conditions: [],
    actions: [
      {
        id: newId('act'),
        actionKey: 'create_task',
        label: 'Create follow-up task',
        branch: 'always',
        inputs: defaultInputsForAction('create_task'),
        onError: 'stop',
        retry: { maxAttempts: 1 },
      },
    ],
    settings: { maxRetries: 1, timeoutMs: 5000 },
  }
}

function blankDraft(): BuilderDraft {
  return {
    name: '',
    description: '',
    category: 'general',
    definition: blankDefinition(),
  }
}

function draftFromDetail(detail: AutomationDetail): BuilderDraft {
  const version = detail.draftVersion ?? detail.publishedVersion ?? detail.versions[0] ?? null
  return {
    name: detail.automation.name,
    description: detail.automation.description,
    category: detail.automation.category,
    definition: version ? cloneDefinition(version.definition) : blankDefinition(),
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

const BRANCH_LABEL: Record<ActionBranch, string> = {
  always: 'Always runs',
  when_met: 'Runs when conditions match',
  when_unmet: 'Runs when conditions do not match',
}

function actionSummary(action: WorkflowAction): string {
  const firstInput = action.inputs.title ?? action.inputs.note ?? action.inputs.taskId ?? action.inputs.customerId ?? ''
  return typeof firstInput === 'string' && firstInput.trim()
    ? firstInput.trim()
    : getActionDefinition(action.actionKey).description
}

function actionIcon(key: ActionKey): React.ReactNode {
  if (key === 'create_notification') return <Bell />
  if (key === 'log_activity') return <ListChecks />
  if (key === 'update_task_status' || key === 'update_customer_status') return <ShieldAlert />
  return <CheckCircle2 />
}

export const WorkflowBuilder: React.FC<Props> = ({
  automationId,
  capabilities,
  onBack,
  onAutomationCreated,
  onDeleted,
  onOpenExecution,
  onOpenHistory,
}) => {
  const { addToast } = useBusiness()
  const [currentId, setCurrentId] = useState<string | null>(automationId)
  const { data: detail, error: loadError, isLoading: loadingDetail, mutate: mutateDetail } = useAutomationDetail(currentId)
  const hydratedRef = useRef<string | null>(null)
  const [draft, setDraft] = useState<BuilderDraft>(() => blankDraft())
  const [dirty, setDirty] = useState(false)
  const [selected, setSelected] = useState<Selection>('trigger')
  const [saving, setSaving] = useState(false)
  const [activating, setActivating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const [runMode, setRunMode] = useState<'test' | 'live' | null>(null)
  const [dialogAutomation, setDialogAutomation] = useState<AutomationDetail | null>(null)
  const [preparingRun, setPreparingRun] = useState<'test' | 'live' | null>(null)
  const [lastFocusedField, setLastFocusedField] = useState<string | null>(null)
  const fieldRefs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>>({})

  useEffect(() => {
    if (!detail) return
    if (hydratedRef.current === detail.automation.id) return
    hydratedRef.current = detail.automation.id
    setDraft(draftFromDetail(detail))
    setDirty(false)
    setSelected('trigger')
  }, [detail])

  useEffect(() => {
    if (!currentId) {
      hydratedRef.current = null
      setDraft(blankDraft())
      setDirty(false)
      setSelected('trigger')
      setLastFocusedField(null)
    }
  }, [currentId])

  const definition = draft.definition
  const triggerDef = getTriggerDefinition(definition.trigger.type)
  const triggerFields = getTriggerFields(definition.trigger.type)
  const triggerTokens = getTriggerTokens(definition.trigger.type)
  const validation = useMemo(
    () => validateWorkflowDefinition(normalizeDefinitionIds(definition)),
    [definition]
  )

  const approvalActions = useMemo(
    () =>
      definition.actions
        .map((action) => ({ action, def: getActionDefinition(action.actionKey) }))
        .filter((item) => item.def.requiresApproval || item.def.destructive),
    [definition.actions]
  )

  const patchDraft = useCallback((updater: (prev: BuilderDraft) => BuilderDraft) => {
    setDraft(updater)
    setDirty(true)
    setSaveError(null)
  }, [])

  const patchDefinition = useCallback(
    (updater: (def: WorkflowDefinition) => WorkflowDefinition) => {
      patchDraft((prev) => ({ ...prev, definition: updater(prev.definition) }))
    },
    [patchDraft]
  )

  const selectedAction =
    selected !== 'trigger' && selected !== 'conditions'
      ? definition.actions.find((action) => action.id === selected) ?? null
      : null

  useEffect(() => {
    if (selected !== 'trigger' && selected !== 'conditions' && !selectedAction) {
      setSelected(definition.actions[0]?.id ?? 'trigger')
    }
  }, [definition.actions, selected, selectedAction])

  const changeTriggerType = (type: TriggerType) => {
    patchDefinition((def) => {
      const nextDef = getTriggerDefinition(type)
      const allowedFields = new Set(nextDef.fields.map((field) => field.key))
      const conditions = def.conditions.filter((condition) => allowedFields.has(condition.field))
      return {
        ...def,
        trigger: {
          type,
          config:
            type === 'schedule'
              ? {
                  frequency: def.trigger.config.frequency ?? 'daily',
                  time: def.trigger.config.time ?? '09:00',
                  weekday: def.trigger.config.weekday ?? 1,
                }
              : {},
        },
        conditions,
        actions: def.actions.map((action) =>
          conditions.length === 0 ? { ...action, branch: 'always' as ActionBranch } : action
        ),
      }
    })
    setSelected('trigger')
  }

  const updateTriggerConfig = (patch: Partial<WorkflowDefinition['trigger']['config']>) => {
    patchDefinition((def) => ({
      ...def,
      trigger: { ...def.trigger, config: { ...def.trigger.config, ...patch } },
    }))
  }

  const addCondition = () => {
    const firstField = triggerFields[0]
    if (!firstField) return
    const id = newId('cond')
    patchDefinition((def) => ({
      ...def,
      conditions: [
        ...def.conditions,
        { id, field: firstField.key, operator: 'equals', value: '' },
      ],
    }))
    setSelected('conditions')
  }

  const updateCondition = (id: string, patch: Partial<AutomationCondition>) => {
    patchDefinition((def) => ({
      ...def,
      conditions: def.conditions.map((condition) =>
        condition.id === id ? { ...condition, ...patch } : condition
      ),
    }))
  }

  const removeCondition = (id: string) => {
    patchDefinition((def) => {
      const conditions = def.conditions.filter((condition) => condition.id !== id)
      return {
        ...def,
        conditions,
        actions: conditions.length === 0 ? def.actions.map((action) => ({ ...action, branch: 'always' as ActionBranch })) : def.actions,
      }
    })
  }

  const addAction = () => {
    const id = newId('act')
    patchDefinition((def) => ({
      ...def,
      actions: [
        ...def.actions,
        {
          id,
          actionKey: 'create_task',
          label: '',
          branch: 'always',
          inputs: defaultInputsForAction('create_task'),
          onError: 'stop',
          retry: { maxAttempts: 1 },
        },
      ],
    }))
    setSelected(id)
    setLastFocusedField(null)
  }

  const updateAction = (id: string, patch: Partial<WorkflowAction>) => {
    patchDefinition((def) => ({
      ...def,
      actions: def.actions.map((action) => (action.id === id ? { ...action, ...patch } : action)),
    }))
  }

  const changeActionKey = (id: string, actionKey: ActionKey) => {
    updateAction(id, {
      actionKey,
      label: '',
      inputs: defaultInputsForAction(actionKey),
    })
    setLastFocusedField(null)
  }

  const updateActionInput = (action: WorkflowAction, key: string, value: ActionInputValue) => {
    updateAction(action.id, { inputs: { ...action.inputs, [key]: value } })
  }

  const removeAction = (id: string) => {
    patchDefinition((def) => {
      const actions = def.actions.filter((action) => action.id !== id)
      return { ...def, actions: actions.length > 0 ? actions : def.actions }
    })
  }

  const updateSettings = (patch: Partial<WorkflowDefinition['settings']>) => {
    patchDefinition((def) => {
      const settings = { ...def.settings, ...patch }
      return {
        ...def,
        settings,
        actions: def.actions.map((action) => ({
          ...action,
          retry: {
            maxAttempts: Math.min(action.retry.maxAttempts, settings.maxRetries + 1),
          },
        })),
      }
    })
  }

  const insertToken = (token: string) => {
    if (!selectedAction) return
    const actionDef = getActionDefinition(selectedAction.actionKey)
    const fields = actionDef.fields.filter((field) => field.supportsVariables)
    if (fields.length === 0) return
    const targetKey =
      lastFocusedField && fields.some((field) => field.key === lastFocusedField)
        ? lastFocusedField
        : fields[0].key
    const currentRaw = selectedAction.inputs[targetKey]
    const current = typeof currentRaw === 'string' ? currentRaw : currentRaw === undefined ? '' : String(currentRaw)
    const element = fieldRefs.current[targetKey]
    const hasSelection = element && 'selectionStart' in element
    const start = hasSelection && typeof element.selectionStart === 'number' ? element.selectionStart : current.length
    const end = hasSelection && typeof element.selectionEnd === 'number' ? element.selectionEnd : current.length
    const nextValue = `${current.slice(0, start)}${token}${current.slice(end)}`
    updateActionInput(selectedAction, targetKey, nextValue)
    window.requestAnimationFrame(() => {
      const nextElement = fieldRefs.current[targetKey]
      if (nextElement && 'setSelectionRange' in nextElement) {
        const cursor = start + token.length
        nextElement.focus()
        nextElement.setSelectionRange(cursor, cursor)
      }
    })
  }

  const persistDraft = useCallback(async (): Promise<AutomationDetail | null> => {
    const candidate = normalizeDefinitionIds(draft.definition)
    const result = validateWorkflowDefinition(candidate)
    setShowErrors(true)
    if (!result.ok) {
      setSaveError(formatValidationErrors(result.errors))
      return null
    }
    if (!draft.name.trim()) {
      setSaveError('Give this automation a name before saving.')
      return null
    }
    setSaving(true)
    setSaveError(null)
    try {
      let saved: AutomationDetail
      if (currentId) {
        saved = await saveAutomationDraft({
          id: currentId,
          name: draft.name.trim(),
          description: draft.description.trim(),
          category: draft.category,
          definition: result.definition,
        })
      } else {
        saved = await createAutomation({
          name: draft.name.trim(),
          description: draft.description.trim(),
          category: draft.category,
          definition: result.definition,
        })
        hydratedRef.current = saved.automation.id
        setCurrentId(saved.automation.id)
        onAutomationCreated(saved.automation.id)
      }
      setDraft(draftFromDetail(saved))
      setDirty(false)
      setShowErrors(false)
      await revalidateAutomations()
      return saved
    } catch (error) {
      setSaveError(errorMessage(error))
      return null
    } finally {
      setSaving(false)
    }
  }, [currentId, draft, onAutomationCreated])

  const handleSave = async () => {
    const saved = await persistDraft()
    if (saved) {
      addToast({
        type: 'success',
        title: saved.automation.hasDraft && saved.automation.status === 'active' ? 'Draft saved' : 'Draft saved',
        description:
          saved.automation.status === 'active'
            ? 'Changes are saved as a draft. Publish them to update the active workflow.'
            : 'Your workflow draft is saved. Test it safely before activating.',
      })
    }
  }

  const applyDetailUpdate = async (updated: AutomationDetail) => {
    hydratedRef.current = updated.automation.id
    setDraft(draftFromDetail(updated))
    setDirty(false)
    await revalidateAutomations()
    await mutateDetail(updated, { revalidate: false }).catch(() => undefined)
  }

  const handleActivate = async () => {
    setActivating(true)
    try {
      let detailForActivation = detail ?? null
      if (!currentId || dirty || !detailForActivation) {
        const saved = await persistDraft()
        if (!saved) return
        detailForActivation = saved
      }
      const targetId = detailForActivation.automation.id
      const updated = await activateAutomation(targetId)
      if (targetId === currentId) await applyDetailUpdate(updated)
      else await revalidateAutomations()
      addToast({
        type: 'success',
        title: 'Automation activated',
        description: `${updated.automation.name} is active and ready to process its trigger.`,
      })
    } catch (error) {
      addToast({ type: 'error', title: 'Automation was not activated', description: errorMessage(error) })
    } finally {
      setActivating(false)
    }
  }

  const handleDeactivate = async () => {
    if (!currentId) return
    setActivating(true)
    try {
      const updated = await deactivateAutomation(currentId)
      await applyDetailUpdate(updated)
      addToast({
        type: 'success',
        title: 'Automation paused',
        description: `${updated.automation.name} will not process triggers until it is activated again.`,
      })
    } catch (error) {
      addToast({ type: 'error', title: 'Automation was not paused', description: errorMessage(error) })
    } finally {
      setActivating(false)
    }
  }

  const handleDelete = async () => {
    if (!currentId) return
    setDeleting(true)
    try {
      await deleteAutomation(currentId)
      await revalidateAutomations()
      addToast({ type: 'success', title: 'Automation deleted', description: 'The automation and its history were removed.' })
      onDeleted()
    } catch (error) {
      addToast({ type: 'error', title: 'Automation was not deleted', description: errorMessage(error) })
      setDeleting(false)
    }
  }

  const openRunDialog = async (mode: 'test' | 'live') => {
    setPreparingRun(mode)
    try {
      let readyDetail = detail ?? null
      if (!currentId || (mode === 'test' && (dirty || !readyDetail))) {
        const saved = await persistDraft()
        if (!saved) return
        readyDetail = saved
      }
      if (!readyDetail) {
        addToast({ type: 'error', title: 'Save the workflow first', description: 'Save a draft before testing or running this automation.' })
        return
      }
      if (mode === 'live') {
        if (dirty) {
          addToast({
            type: 'error',
            title: 'Save your changes first',
            description: 'Live runs use the saved published workflow. Save, publish, then run live.',
          })
          return
        }
        if (readyDetail.automation.status !== 'active') {
          addToast({
            type: 'error',
            title: 'Activate the automation first',
            description: 'Only active automations can run live.',
          })
          return
        }
      }
      setDialogAutomation(readyDetail)
      setRunMode(mode)
    } finally {
      setPreparingRun(null)
    }
  }

  const canSave = capabilities.create || capabilities.update
  const status = detail?.automation.status ?? 'draft'
  const isActive = status === 'active'
  const hasUnpublishedChanges =
    Boolean(draft) && (dirty || Boolean(detail?.draftVersion)) && isActive
  const visibleErrors = showErrors && !validation.ok ? validation.errors : []

  if (currentId && loadingDetail && !detail) {
    return <ModuleLoading label="Loading workflow" />
  }
  if (currentId && loadError && !detail) {
    return (
      <div className="lt-au-section-stack">
        <button type="button" className="lt-mu-btn is-ghost" onClick={onBack}>
          <ArrowLeft size={14} /> Back to automations
        </button>
        <ModuleError message={loadError.message} onRetry={() => void mutateDetail()} />
      </div>
    )
  }

  return (
    <div className="lt-au-builder">
      <div className="lt-au-builder-actions">
        <button type="button" className="lt-mu-btn is-ghost" onClick={onBack}>
          <ArrowLeft size={14} /> All automations
        </button>
        <div className="lt-au-builder-actions-group">
          {dirty && <ModulePill tone="warn">Unsaved changes</ModulePill>}
          {currentId && <AutomationStatusPill status={status} />}
          {hasUnpublishedChanges && <ModulePill tone="accent">Unpublished changes</ModulePill>}
        </div>
      </div>

      <div className="lt-au-builder-top">
        <div className="lt-au-builder-top-row">
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">
              Automation name <span className="lt-au-required">*</span>
            </span>
            <input
              type="text"
              value={draft.name}
              maxLength={120}
              placeholder="e.g. Follow up on new customers"
              onChange={(event) => patchDraft((prev) => ({ ...prev, name: event.target.value }))}
              disabled={!canSave}
            />
          </label>
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">Category</span>
            <select
              value={draft.category}
              onChange={(event) =>
                patchDraft((prev) => ({ ...prev, category: event.target.value as AutomationCategory }))
              }
              disabled={!canSave}
            >
              {AUTOMATION_CATEGORIES.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </label>
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">Description</span>
            <input
              type="text"
              value={draft.description}
              maxLength={2000}
              placeholder="What is this workflow for?"
              onChange={(event) => patchDraft((prev) => ({ ...prev, description: event.target.value }))}
              disabled={!canSave}
            />
          </label>
        </div>

        <div className="lt-au-builder-actions">
          <div className="lt-au-builder-actions-group">
            {currentId && (
              <button
                type="button"
                className="lt-mu-btn is-ghost is-sm"
                onClick={() => onOpenHistory(currentId)}
              >
                <Clock3 size={13} /> View history
              </button>
            )}
            {detail?.automation.lastRunAt && (
              <span className="lt-au-mono">Last run {formatDateTime(detail.automation.lastRunAt)}</span>
            )}
          </div>
          <div className="lt-au-builder-actions-group">
            {canSave && (
              <button
                type="button"
                className="lt-mu-btn"
                onClick={() => void handleSave()}
                disabled={saving || activating || preparingRun !== null}
              >
                <Save size={14} /> {saving ? 'Saving…' : 'Save draft'}
              </button>
            )}
            {capabilities.execute && canSave && (
              <button
                type="button"
                className="lt-mu-btn"
                onClick={() => void openRunDialog('test')}
                disabled={saving || activating || preparingRun !== null}
              >
                <Sparkles size={14} /> {preparingRun === 'test' ? 'Preparing…' : 'Test safely'}
              </button>
            )}
            {capabilities.execute && isActive && detail && (
              <button
                type="button"
                className="lt-mu-btn"
                onClick={() => void openRunDialog('live')}
                disabled={saving || activating || preparingRun !== null}
              >
                <Play size={14} /> {preparingRun === 'live' ? 'Preparing…' : 'Run live'}
              </button>
            )}
            {capabilities.activate && (
              <>
                {isActive && !hasUnpublishedChanges && (
                  <button
                    type="button"
                    className="lt-mu-btn"
                    onClick={() => void handleDeactivate()}
                    disabled={saving || activating || preparingRun !== null}
                  >
                    <Pause size={14} /> Pause
                  </button>
                )}
                {(!isActive || hasUnpublishedChanges) && (
                  <button
                    type="button"
                    className="lt-mu-btn is-primary"
                    onClick={() => void handleActivate()}
                    disabled={saving || activating || preparingRun !== null}
                  >
                    <Zap size={14} />
                    {activating
                      ? 'Activating…'
                      : isActive && hasUnpublishedChanges
                        ? 'Publish changes'
                        : 'Activate automation'}
                  </button>
                )}
              </>
            )}
            {capabilities.delete && currentId && (
              <button
                type="button"
                className="lt-mu-btn is-ghost"
                onClick={() => setConfirmDelete(true)}
                disabled={saving || activating || deleting}
                aria-label="Delete automation"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        {saveError && (
          <div className="lt-au-form-error" role="alert">
            {saveError}
          </div>
        )}
        {visibleErrors.length > 0 && !saveError && (
          <div className="lt-au-form-error" role="alert">
            {formatValidationErrors(visibleErrors)}
          </div>
        )}
        {hasUnpublishedChanges && (
          <div className="lt-au-notice is-warn">
            <Info size={15} aria-hidden="true" />
            <span>
              This automation is active. Your edits are saved as a draft and won't run until you choose{' '}
              <strong>Publish changes</strong>. Live runs still use the published version.
            </span>
          </div>
        )}
      </div>

      <div className="lt-au-builder-grid">
        <div className="lt-au-flow-card">
          <div className="lt-au-flow-head">
            <h2>Workflow</h2>
            <span className="lt-au-mono">{definition.actions.length} action{definition.actions.length === 1 ? '' : 's'}</span>
          </div>
          <div className="lt-au-flow">
            <button
              type="button"
              className={`lt-au-node is-trigger ${selected === 'trigger' ? 'is-selected' : ''}`}
              onClick={() => setSelected('trigger')}
              aria-pressed={selected === 'trigger'}
            >
              <span className="lt-au-node-icon" aria-hidden="true">
                <Zap />
              </span>
              <span className="lt-au-node-copy">
                <span className="lt-au-node-kind">Trigger</span>
                <span className="lt-au-node-title">{triggerDef.label}</span>
                <span className="lt-au-node-desc">
                  {definition.trigger.type === 'schedule'
                    ? `Runs ${definition.trigger.config.frequency ?? 'daily'}${
                        definition.trigger.config.time ? ` at ${definition.trigger.config.time} UTC` : ''
                      }`
                    : triggerDef.description}
                </span>
              </span>
            </button>

            <div className="lt-au-connector" aria-hidden="true" />

            {definition.conditions.length > 0 ? (
              <>
                <button
                  type="button"
                  className={`lt-au-node ${selected === 'conditions' ? 'is-selected' : ''}`}
                  onClick={() => setSelected('conditions')}
                  aria-pressed={selected === 'conditions'}
                >
                  <span className="lt-au-node-icon" aria-hidden="true">
                    <GitBranch />
                  </span>
                  <span className="lt-au-node-copy">
                    <span className="lt-au-node-kind">Conditions</span>
                    <span className="lt-au-node-title">
                      {definition.conditions.length} condition{definition.conditions.length === 1 ? '' : 's'} · match{' '}
                      {definition.conditionMatch === 'all' ? 'all' : 'any'}
                    </span>
                    <span className="lt-au-node-desc">
                      {definition.conditions
                        .map((condition) => {
                          const label = triggerFields.find((field) => field.key === condition.field)?.label ?? condition.field
                          const operator = CONDITION_OPERATORS.find((item) => item.value === condition.operator)?.label ?? condition.operator
                          const value =
                            condition.value === undefined || condition.value === ''
                              ? ''
                              : ` "${String(condition.value)}"`
                          return `${label} ${operator}${value}`
                        })
                        .join(definition.conditionMatch === 'all' ? ' and ' : ' or ')}
                    </span>
                  </span>
                </button>
                <div className="lt-au-connector" aria-hidden="true">
                  <span className="lt-au-connector-label">Then</span>
                </div>
              </>
            ) : (
              <div className="lt-au-connector" aria-hidden="true" />
            )}

            {definition.actions.map((action, index) => {
              const def = getActionDefinition(action.actionKey)
              const isSelected = selected === action.id
              const branchLabel = definition.conditions.length > 0 ? BRANCH_LABEL[action.branch] : null
              return (
                <div key={action.id} className="lt-au-branch-group">
                  {branchLabel && (
                    <div className="lt-au-connector" aria-hidden="true">
                      <span className="lt-au-connector-label">{branchLabel}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    className={`lt-au-node ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => {
                      setSelected(action.id)
                      setLastFocusedField(null)
                    }}
                    aria-pressed={isSelected}
                  >
                    <span className="lt-au-node-icon" aria-hidden="true">
                      {actionIcon(action.actionKey)}
                    </span>
                    <span className="lt-au-node-copy">
                      <span className="lt-au-node-kind">
                        Action {index + 1}
                        {def.requiresApproval ? ' · approval required' : ''}
                      </span>
                      <span className="lt-au-node-title">{action.label || def.label}</span>
                      <span className="lt-au-node-desc">{actionSummary(action)}</span>
                    </span>
                  </button>
                </div>
              )
            })}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            <button type="button" className="lt-mu-btn is-sm" onClick={addAction} disabled={!canSave || definition.actions.length >= 10}>
              <Plus size={13} /> Add action
            </button>
            <button
              type="button"
              className="lt-mu-btn is-sm"
              onClick={addCondition}
              disabled={!canSave || definition.conditions.length >= 20}
            >
              <GitBranch size={13} /> Add condition
            </button>
          </div>
          {definition.conditions.length > 0 && (
            <p className="lt-au-card-desc" style={{ marginTop: 10 }}>
              Choose each action's branch in the inspector to control what runs when conditions match or don't match.
            </p>
          )}
        </div>

        <aside className="lt-au-inspector" aria-label="Node inspector">
          {selected === 'trigger' && (
            <>
              <div className="lt-au-inspector-head">
                <h2>Trigger</h2>
                <ModulePill tone="accent">{triggerDef.shortLabel}</ModulePill>
              </div>
              <label className="lt-mu-field">
                <span className="lt-mu-field-label">When should this automation run?</span>
                <select
                  value={definition.trigger.type}
                  onChange={(event) => changeTriggerType(event.target.value as TriggerType)}
                  disabled={!canSave}
                >
                  {TRIGGER_DEFINITIONS.map((trigger) => (
                    <option key={trigger.type} value={trigger.type}>
                      {trigger.label}
                    </option>
                  ))}
                </select>
                <span className="lt-mu-field-hint">{triggerDef.description}</span>
              </label>

              {definition.trigger.type === 'schedule' && (
                <div className="lt-au-field-grid">
                  <label className="lt-mu-field">
                    <span className="lt-mu-field-label">Frequency</span>
                    <select
                      value={definition.trigger.config.frequency ?? 'daily'}
                      onChange={(event) =>
                        updateTriggerConfig({
                          frequency: event.target.value as 'hourly' | 'daily' | 'weekly',
                        })
                      }
                      disabled={!canSave}
                    >
                      <option value="hourly">Hourly</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </label>
                  {(definition.trigger.config.frequency ?? 'daily') !== 'hourly' && (
                    <label className="lt-mu-field">
                      <span className="lt-mu-field-label">Time (UTC)</span>
                      <input
                        type="time"
                        value={definition.trigger.config.time ?? '09:00'}
                        onChange={(event) => updateTriggerConfig({ time: event.target.value })}
                        disabled={!canSave}
                      />
                    </label>
                  )}
                  {definition.trigger.config.frequency === 'weekly' && (
                    <label className="lt-mu-field">
                      <span className="lt-mu-field-label">Weekday</span>
                      <select
                        value={definition.trigger.config.weekday ?? 1}
                        onChange={(event) => updateTriggerConfig({ weekday: Number(event.target.value) })}
                        disabled={!canSave}
                      >
                        {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, index) => (
                          <option key={day} value={index}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}

              <div className="lt-au-detail-block">
                <span className="lt-au-detail-label">Available data from this trigger</span>
                <div className="lt-au-token-row">
                  {triggerTokens.map((token) => (
                    <code className="lt-au-token" key={token} style={{ cursor: 'default' }}>
                      {token}
                    </code>
                  ))}
                </div>
                <span className="lt-mu-field-hint">
                  Use these placeholders in action fields. They are replaced with real record data at run time.
                </span>
              </div>

              <details className="lt-au-advanced">
                <summary>Run settings</summary>
                <div className="lt-au-field-grid">
                  <label className="lt-mu-field">
                    <span className="lt-mu-field-label">Workflow retries</span>
                    <select
                      value={definition.settings.maxRetries}
                      onChange={(event) => updateSettings({ maxRetries: Number(event.target.value) })}
                      disabled={!canSave}
                    >
                      <option value={0}>No retries</option>
                      <option value={1}>Retry once</option>
                      <option value={2}>Retry up to 2 times</option>
                      <option value={3}>Retry up to 3 times</option>
                    </select>
                    <span className="lt-mu-field-hint">Used for manual/API retries of failed executions.</span>
                  </label>
                  <label className="lt-mu-field">
                    <span className="lt-mu-field-label">Time budget (ms)</span>
                    <input
                      type="number"
                      min={500}
                      max={8000}
                      step={500}
                      value={definition.settings.timeoutMs}
                      onChange={(event) => {
                        const parsed = Number(event.target.value)
                        if (Number.isFinite(parsed)) updateSettings({ timeoutMs: Math.max(500, Math.min(8000, parsed)) })
                      }}
                      disabled={!canSave}
                    />
                  </label>
                </div>
              </details>

              {approvalActions.length > 0 && (
                <div className="lt-au-notice is-warn">
                  <ShieldAlert size={15} aria-hidden="true" />
                  <span>
                    This workflow contains privileged action{approvalActions.length === 1 ? '' : 's'} (
                    {approvalActions.map((item) => item.def.label).join(', ')}). Live runs require an explicit approval and the matching
                    workspace permission. Safe tests simulate them without changes.
                  </span>
                </div>
              )}
              <div className="lt-au-notice">
                <Info size={15} aria-hidden="true" />
                <span>
                  Trigger placeholders are read-only for this trigger. Switch triggers to see which customer, invoice, task or time fields
                  become available.
                </span>
              </div>
            </>
          )}

          {selected === 'conditions' && (
            <>
              <div className="lt-au-inspector-head">
                <h2>Conditions</h2>
                <ModulePill tone="accent">{definition.conditions.length} rule{definition.conditions.length === 1 ? '' : 's'}</ModulePill>
              </div>
              {definition.conditions.length === 0 ? (
                <ModuleEmpty
                  title="No conditions yet"
                  body="Add a condition to branch your actions. Without conditions, every action runs in order."
                  action={
                    <button type="button" className="lt-mu-btn is-sm" onClick={addCondition} disabled={!canSave}>
                      <Plus size={13} /> Add condition
                    </button>
                  }
                />
              ) : (
                <>
                  <label className="lt-mu-field">
                    <span className="lt-mu-field-label">Run actions when</span>
                    <select
                      value={definition.conditionMatch}
                      onChange={(event) =>
                        patchDefinition((def) => ({
                          ...def,
                          conditionMatch: event.target.value as 'all' | 'any',
                        }))
                      }
                      disabled={!canSave}
                    >
                      <option value="all">All conditions match</option>
                      <option value="any">Any condition matches</option>
                    </select>
                  </label>
                  {definition.conditions.map((condition, index) => {
                    const fieldDef = triggerFields.find((field) => field.key === condition.field)
                    const operatorDef = CONDITION_OPERATORS.find((item) => item.value === condition.operator)
                    const valueRequired = operatorDef?.valueRequired ?? true
                    return (
                      <div className="lt-au-condition" key={condition.id}>
                        <div className="lt-au-condition-head">
                          <span>Condition {index + 1}</span>
                          <button
                            type="button"
                            className="lt-mu-btn is-ghost is-sm"
                            onClick={() => removeCondition(condition.id)}
                            disabled={!canSave}
                            aria-label={`Remove condition ${index + 1}`}
                          >
                            <Trash2 size={12} /> Remove
                          </button>
                        </div>
                        <label className="lt-mu-field">
                          <span className="lt-mu-field-label">Field</span>
                          <select
                            value={condition.field}
                            disabled={!canSave}
                            onChange={(event) => {
                              const nextField = triggerFields.find((field) => field.key === event.target.value)
                              updateCondition(condition.id, {
                                field: event.target.value,
                                value: nextField?.type === 'number' ? 0 : '',
                              })
                            }}
                          >
                            {triggerFields.map((field) => (
                              <option key={field.key} value={field.key}>
                                {field.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="lt-mu-field">
                          <span className="lt-mu-field-label">Operator</span>
                          <select
                            value={condition.operator}
                            disabled={!canSave}
                            onChange={(event) =>
                              updateCondition(condition.id, {
                                operator: event.target.value as ConditionOperator,
                                ...(CONDITION_OPERATORS.find((item) => item.value === event.target.value)?.valueRequired === false
                                  ? { value: undefined }
                                  : {}),
                              })
                            }
                          >
                            {CONDITION_OPERATORS.map((operator) => (
                              <option key={operator.value} value={operator.value}>
                                {operator.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        {valueRequired && (
                          <label className="lt-mu-field">
                            <span className="lt-mu-field-label">Value</span>
                            {fieldDef?.type === 'select' && fieldDef.options ? (
                              <select
                                value={typeof condition.value === 'string' ? condition.value : ''}
                                disabled={!canSave}
                                onChange={(event) => updateCondition(condition.id, { value: event.target.value })}
                              >
                                <option value="">Choose a value…</option>
                                {fieldDef.options.map((option) => (
                                  <option key={option} value={option}>
                                    {option}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={operatorDef?.numeric || fieldDef?.type === 'number' ? 'number' : 'text'}
                                value={condition.value === undefined ? '' : String(condition.value)}
                                onChange={(event) =>
                                  updateCondition(condition.id, {
                                    value: operatorDef?.numeric || fieldDef?.type === 'number'
                                      ? event.target.value === '' ? '' : Number(event.target.value)
                                      : event.target.value,
                                  })
                                }
                                placeholder={fieldDef?.type === 'number' ? '0' : 'Compare with…'}
                                disabled={!canSave}
                              />
                            )}
                          </label>
                        )}
                      </div>
                    )
                  })}
                  <button
                    type="button"
                    className="lt-mu-btn is-sm"
                    onClick={addCondition}
                    disabled={!canSave || definition.conditions.length >= 20}
                  >
                    <Plus size={13} /> Add another condition
                  </button>
                </>
              )}
            </>
          )}

          {selectedAction && (
            <ActionInspector
              action={selectedAction}
              canEdit={canSave}
              hasConditions={definition.conditions.length > 0}
              tokens={triggerTokens}
              maxRetryAttempts={definition.settings.maxRetries + 1}
              lastFocusedField={lastFocusedField}
              fieldRefs={fieldRefs}
              onFocusField={setLastFocusedField}
              onInsertToken={insertToken}
              onChangeKey={(key) => changeActionKey(selectedAction.id, key)}
              onChange={updateAction}
              onChangeInput={updateActionInput}
              onRemove={() => removeAction(selectedAction.id)}
              canRemove={definition.actions.length > 1}
            />
          )}
        </aside>
      </div>

      {runMode && dialogAutomation && (
        <RunDialog
          mode={runMode}
          detail={dialogAutomation}
          definition={definition}
          onClose={() => setRunMode(null)}
          onOpenExecution={(executionId) => {
            setRunMode(null)
            onOpenExecution(executionId)
          }}
          onCompleted={() => {
            void revalidateAutomations()
          }}
        />
      )}

      {confirmDelete && (
        <div className="lt-au-modal-backdrop" role="presentation" onClick={() => !deleting && setConfirmDelete(false)}>
          <div
            className="lt-au-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lt-au-delete-title"
            onClick={(event) => event.stopPropagation()}
            style={{ maxWidth: 480 }}
          >
            <div className="lt-au-modal-head">
              <div>
                <h2 id="lt-au-delete-title">Delete this automation?</h2>
                <p>This permanently removes the workflow, its versions and all execution history for it. This cannot be undone.</p>
              </div>
            </div>
            <div className="lt-au-modal-body">
              <div className="lt-au-modal-foot">
                <button
                  type="button"
                  className="lt-mu-btn"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="lt-mu-btn is-danger"
                  onClick={() => void handleDelete()}
                  disabled={deleting}
                >
                  <Trash2 size={14} /> {deleting ? 'Deleting…' : 'Delete automation'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

interface ActionInspectorProps {
  action: WorkflowAction
  canEdit: boolean
  hasConditions: boolean
  tokens: string[]
  maxRetryAttempts: number
  lastFocusedField: string | null
  fieldRefs: React.MutableRefObject<Record<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>>
  onFocusField: (key: string) => void
  onInsertToken: (token: string) => void
  onChangeKey: (key: ActionKey) => void
  onChange: (id: string, patch: Partial<WorkflowAction>) => void
  onChangeInput: (action: WorkflowAction, key: string, value: ActionInputValue) => void
  onRemove: () => void
  canRemove: boolean
}

const ActionInspector: React.FC<ActionInspectorProps> = ({
  action,
  canEdit,
  hasConditions,
  tokens,
  maxRetryAttempts,
  lastFocusedField,
  fieldRefs,
  onFocusField,
  onInsertToken,
  onChangeKey,
  onChange,
  onChangeInput,
  onRemove,
  canRemove,
}) => {
  const def = getActionDefinition(action.actionKey)
  const variableFields = def.fields.filter((field) => field.supportsVariables)
  const activeVariableField =
    lastFocusedField && variableFields.some((field) => field.key === lastFocusedField)
      ? lastFocusedField
      : variableFields[0]?.key ?? null

  return (
    <>
      <div className="lt-au-inspector-head">
        <h2>Configure action</h2>
        <button
          type="button"
          className="lt-mu-btn is-ghost is-sm"
          onClick={onRemove}
          disabled={!canEdit || !canRemove}
          aria-label="Remove action"
        >
          <Trash2 size={12} /> Remove
        </button>
      </div>

      <label className="lt-mu-field">
        <span className="lt-mu-field-label">Action type</span>
        <select
          value={action.actionKey}
          onChange={(event) => onChangeKey(event.target.value as ActionKey)}
          disabled={!canEdit}
        >
          {ACTION_DEFINITIONS.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>
        <span className="lt-mu-field-hint">{def.description}</span>
      </label>

      <label className="lt-mu-field">
        <span className="lt-mu-field-label">Step name (optional)</span>
        <input
          type="text"
          value={action.label ?? ''}
          maxLength={120}
          placeholder={def.label}
          onChange={(event) => onChange(action.id, { label: event.target.value })}
          disabled={!canEdit}
        />
      </label>

      {hasConditions && (
        <label className="lt-mu-field">
          <span className="lt-mu-field-label">When should this action run?</span>
          <select
            value={action.branch}
            onChange={(event) => onChange(action.id, { branch: event.target.value as ActionBranch })}
            disabled={!canEdit}
          >
            <option value="always">Always run</option>
            <option value="when_met">Only when conditions match</option>
            <option value="when_unmet">Only when conditions do not match</option>
          </select>
        </label>
      )}

      {def.requiresApproval || def.destructive ? (
        <div className="lt-au-notice is-warn">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            Privileged action. Requires the <code>{def.requiredPermission}</code> permission and an explicit approval for every live run
            or retry. It can never run automatically from a trigger without approval, and safe tests only simulate it.
          </span>
        </div>
      ) : (
        <div className="lt-au-notice">
          <Workflow size={15} aria-hidden="true" />
          <span>
            Requires the <code>{def.requiredPermission}</code> permission at run time. Safe tests simulate this action without writing
            records.
          </span>
        </div>
      )}

      <div className="lt-au-detail-block">
        <span className="lt-au-detail-label">Action inputs</span>
        <div className="lt-au-token-row" style={{ marginBottom: 4 }}>
          {tokens.map((token) => (
            <button
              key={token}
              type="button"
              className="lt-au-token"
              onClick={() => onInsertToken(token)}
              disabled={!canEdit || !activeVariableField}
              title={`Insert ${token} into ${activeVariableField ?? 'the selected field'}`}
            >
              {token}
            </button>
          ))}
        </div>
        <span className="lt-mu-field-hint">
          Click a placeholder to insert it into the last focused text field. Click a field first to choose where it goes.
        </span>
      </div>

      <div className="lt-au-field-grid">
        {def.fields.map((field) => {
          const raw = action.inputs[field.key]
          const value = raw === undefined || raw === null ? '' : String(raw)
          const inputId = `action-${action.id}-${field.key}`
          const setRef = (element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null) => {
            fieldRefs.current[field.key] = element
          }
          return (
            <label
              key={field.key}
              className="lt-mu-field"
              style={field.type === 'textarea' || field.type === 'text' ? { gridColumn: '1 / -1' } : undefined}
            >
              <span className="lt-mu-field-label">
                {field.label}
                {field.required && <span className="lt-au-required"> *</span>}
              </span>
              {field.type === 'textarea' ? (
                <textarea
                  id={inputId}
                  ref={setRef}
                  value={value}
                  rows={3}
                  placeholder={field.placeholder}
                  onFocus={() => onFocusField(field.key)}
                  onChange={(event) => onChangeInput(action, field.key, event.target.value)}
                  disabled={!canEdit}
                />
              ) : field.type === 'select' ? (
                <select
                  id={inputId}
                  ref={setRef}
                  value={value}
                  onChange={(event) => onChangeInput(action, field.key, event.target.value)}
                  disabled={!canEdit}
                >
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : field.type === 'number' ? (
                <input
                  id={inputId}
                  ref={setRef}
                  type="number"
                  value={value}
                  min={field.min}
                  max={field.max}
                  placeholder={field.placeholder}
                  onChange={(event) =>
                    onChangeInput(
                      action,
                      field.key,
                      event.target.value === '' ? '' : Number(event.target.value)
                    )
                  }
                  disabled={!canEdit}
                />
              ) : (
                <input
                  id={inputId}
                  ref={setRef}
                  type="text"
                  value={value}
                  placeholder={field.placeholder}
                  onFocus={() => onFocusField(field.key)}
                  onChange={(event) => onChangeInput(action, field.key, event.target.value)}
                  disabled={!canEdit}
                />
              )}
              {field.hint && <span className="lt-mu-field-hint">{field.hint}</span>}
            </label>
          )
        })}
      </div>

      <details className="lt-au-advanced">
        <summary>Error handling</summary>
        <div className="lt-au-field-grid">
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">If this action fails</span>
            <select
              value={action.onError}
              onChange={(event) => onChange(action.id, { onError: event.target.value as 'stop' | 'continue' })}
              disabled={!canEdit}
            >
              <option value="stop">Stop the workflow</option>
              <option value="continue">Continue to the next action</option>
            </select>
          </label>
          <label className="lt-mu-field">
            <span className="lt-mu-field-label">Action attempts</span>
            <select
              value={Math.min(action.retry.maxAttempts, maxRetryAttempts)}
              onChange={(event) => onChange(action.id, { retry: { maxAttempts: Number(event.target.value) } })}
              disabled={!canEdit}
            >
              {Array.from({ length: maxRetryAttempts }, (_, index) => index + 1).map((attempt) => (
                <option key={attempt} value={attempt}>
                  {attempt === 1 ? '1 attempt (no retry)' : `${attempt} attempts`}
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>
    </>
  )
}
