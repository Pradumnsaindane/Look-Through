import React, { useState } from 'react'
import { ArrowRight, LayoutTemplate, Sparkles } from 'lucide-react'
import { categoryLabel } from '../../shared/automations/catalog'
import type { AutomationCapabilities } from '../../shared/automations/types'
import { useBusiness } from '../../context/BusinessContext'
import {
  createAutomation,
  revalidateAutomations,
  useAutomationTemplates,
} from './automationsApi'
import {
  ModuleCard,
  ModuleError,
  ModuleLoading,
  ModulePill,
} from '../ui/module'

interface Props {
  capabilities: AutomationCapabilities
  onCreated: (automationId: string) => void
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The workflow could not be created from this template.'
}

export const AutomationTemplates: React.FC<Props> = ({ capabilities, onCreated }) => {
  const { addToast } = useBusiness()
  const { data, error, isLoading, mutate } = useAutomationTemplates()
  const [creatingId, setCreatingId] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)

  if (isLoading && !data) return <ModuleLoading label="Loading automation templates" />
  if (error && !data) return <ModuleError message={error.message} onRetry={() => void mutate()} />
  if (!data) return null

  const effectiveCapabilities = data.capabilities ?? capabilities

  const handleUseTemplate = async (templateId: string, templateName: string) => {
    setCreatingId(templateId)
    setCreateError(null)
    try {
      const created = await createAutomation({ templateId })
      await revalidateAutomations()
      addToast({
        type: 'success',
        title: 'Workflow created from template',
        description: `${templateName} is ready to review and edit. It stays a draft until you activate it.`,
      })
      onCreated(created.automation.id)
    } catch (error) {
      const message = errorMessage(error)
      setCreateError(message)
      addToast({ type: 'error', title: 'Template was not applied', description: message })
    } finally {
      setCreatingId(null)
    }
  }

  return (
    <div className="lt-au-section-stack">
      <div className="lt-au-notice">
        <Sparkles size={15} aria-hidden="true" />
        <span>
          Templates create a real, editable workflow draft in your workspace — including its trigger, conditions, branching actions and
          placeholder text. You can rename it, change every step, test it safely and activate it when ready.
        </span>
      </div>
      {createError && (
        <div className="lt-au-form-error" role="alert">
          {createError}
        </div>
      )}
      {!effectiveCapabilities.create && (
        <div className="lt-au-notice is-warn">
          <LayoutTemplate size={15} aria-hidden="true" />
          <span>Your role can view templates but needs the automations.create permission to turn one into a workflow.</span>
        </div>
      )}
      <ModuleCard title="Templates" meta={`${data.templates.length} starter workflows`} flush>
        <div style={{ padding: 16 }}>
          <div className="lt-au-template-grid">
            {data.templates.map((template) => {
              const busy = creatingId === template.id
              return (
                <article className="lt-au-template" key={template.id}>
                  <div className="lt-au-provider-head">
                    <ModulePill tone="accent">{categoryLabel(template.category)}</ModulePill>
                  </div>
                  <h3>{template.name}</h3>
                  <p className="lt-au-card-desc">{template.description}</p>
                  <div className="lt-au-detail-block">
                    <span className="lt-au-detail-label">Trigger</span>
                    <span style={{ fontSize: 12, color: 'var(--ink)' }}>{template.triggerSummary}</span>
                  </div>
                  <div className="lt-au-detail-block">
                    <span className="lt-au-detail-label">What it does</span>
                    <ul>
                      {template.actionSummary.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="lt-au-template-foot">
                    <span className="lt-au-mono">
                      {template.definition.actions.length} action{template.definition.actions.length === 1 ? '' : 's'}
                    </span>
                    {effectiveCapabilities.create ? (
                      <button
                        type="button"
                        className="lt-mu-btn is-primary is-sm"
                        onClick={() => void handleUseTemplate(template.id, template.name)}
                        disabled={creatingId !== null}
                      >
                        {busy ? 'Creating draft…' : 'Use template'} {!busy && <ArrowRight size={13} />}
                      </button>
                    ) : (
                      <span className="lt-au-mono">View only</span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </ModuleCard>
    </div>
  )
}
