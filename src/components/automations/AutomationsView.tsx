import React, { useCallback, useState } from 'react'
import {
  History,
  LayoutGrid,
  LayoutTemplate,
  PlayCircle,
  Plug,
  Plus,
  RefreshCw,
  SquarePen,
  Workflow,
} from 'lucide-react'
import type { AutomationCapabilities } from '../../shared/automations/types'
import { useBusiness } from '../../context/BusinessContext'
import {
  revalidateAutomations,
  runDueAutomationTriggers,
  useAutomationOverview,
} from './automationsApi'
import { AutomationIntegrations } from './AutomationIntegrations'
import { AutomationList } from './AutomationList'
import { AutomationOverview } from './AutomationOverview'
import { AutomationTemplates } from './AutomationTemplates'
import { ExecutionHistory } from './ExecutionHistory'
import { WorkflowBuilder } from './WorkflowBuilder'
import { ModuleHeader, ModuleTabs, type ModuleTabItem } from '../ui/module'
import './automation-ui.css'

type AutomationTab = 'overview' | 'list' | 'builder' | 'history' | 'integrations' | 'templates'

const EMPTY_CAPABILITIES: AutomationCapabilities = {
  read: false,
  create: false,
  update: false,
  activate: false,
  execute: false,
  delete: false,
}

const TAB_ITEMS: ReadonlyArray<ModuleTabItem<AutomationTab>> = [
  { id: 'overview', label: 'Overview', icon: <LayoutGrid /> },
  { id: 'list', label: 'My Automations', icon: <Workflow /> },
  { id: 'builder', label: 'Workflow Builder', icon: <SquarePen /> },
  { id: 'history', label: 'Execution History', icon: <History /> },
  { id: 'integrations', label: 'Integrations', icon: <Plug /> },
  { id: 'templates', label: 'Templates', icon: <LayoutTemplate /> },
]

interface HistoryFocus {
  executionId: string | null
  automationId: string | null
}

export const AutomationsView: React.FC = () => {
  const { addToast } = useBusiness()
  const overview = useAutomationOverview()
  const [tab, setTab] = useState<AutomationTab>('overview')
  const [builderId, setBuilderId] = useState<string | null>(null)
  const [historyFocus, setHistoryFocus] = useState<HistoryFocus>({ executionId: null, automationId: null })
  const [checkingTriggers, setCheckingTriggers] = useState(false)

  const capabilities = overview.data?.capabilities ?? EMPTY_CAPABILITIES

  const openBuilder = useCallback((id: string) => {
    setBuilderId(id)
    setTab('builder')
  }, [])

  const startNew = useCallback(() => {
    setBuilderId(null)
    setTab('builder')
  }, [])

  const openHistory = useCallback((executionId?: string, automationId?: string) => {
    setHistoryFocus({ executionId: executionId ?? null, automationId: automationId ?? null })
    setTab('history')
  }, [])

  const openTemplates = useCallback(() => {
    setTab('templates')
  }, [])

  const handleCheckTriggers = async () => {
    setCheckingTriggers(true)
    try {
      const summary = await runDueAutomationTriggers()
      await revalidateAutomations()
      await overview.mutate()
      const executed = summary.executions.filter((item) => !item.deduplicated && item.executionId)
      addToast({
        type: executed.some((item) => item.status === 'failed') ? 'error' : 'success',
        title: executed.length > 0 ? 'Due triggers processed' : 'No due triggers right now',
        description:
          executed.length > 0
            ? `${executed.length} execution${executed.length === 1 ? '' : 's'} started (${summary.processed} trigger event${
                summary.processed === 1 ? '' : 's'
              } checked). Open Execution history for details.`
            : 'No active schedules, overdue invoices or overdue tasks are waiting for this workspace.',
      })
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Could not check due triggers',
        description: error instanceof Error ? error.message : 'The request could not be completed.',
      })
    } finally {
      setCheckingTriggers(false)
    }
  }

  const handleTab = (next: AutomationTab) => {
    if (next === 'builder' && tab !== 'builder') {
      // Opening the builder tab directly keeps the last automation, or starts a blank workflow.
      setTab('builder')
      return
    }
    setTab(next)
  }

  return (
    <div className="lt-mu-page">
      <ModuleHeader
        eyebrow="AUTOMATIONS"
        title="Automations"
        description="Build, test and monitor no-code workflows for customer follow-ups, project checks, tasks, invoices and meetings. Every run is recorded with its steps and safe errors."
        actions={
          <>
            {capabilities.execute && (
              <button
                type="button"
                className="lt-mu-btn"
                onClick={() => void handleCheckTriggers()}
                disabled={checkingTriggers}
                title="Process due schedules and overdue invoice/task triggers for this workspace now."
              >
                {checkingTriggers ? <RefreshCw size={14} className="lt-au-spin" /> : <PlayCircle size={14} />}
                {checkingTriggers ? 'Checking…' : 'Check due triggers'}
              </button>
            )}
            {capabilities.create && tab !== 'builder' && (
              <button type="button" className="lt-mu-btn is-primary" onClick={startNew}>
                <Plus size={14} /> New automation
              </button>
            )}
          </>
        }
      />

      <ModuleTabs items={TAB_ITEMS} value={tab} onChange={handleTab} label="Automation workspace sections" />

      <div style={{ marginTop: 18 }}>
        {tab === 'overview' && (
          <AutomationOverview
            data={overview.data}
            isLoading={overview.isLoading}
            error={overview.error}
            onRetry={() => void overview.mutate()}
            onCreate={startNew}
            onEdit={openBuilder}
            onOpenHistory={openHistory}
            onOpenTemplates={openTemplates}
          />
        )}

        {tab === 'list' && (
          <AutomationList
            capabilities={capabilities}
            onEdit={openBuilder}
            onCreate={startNew}
            onOpenHistory={openHistory}
            onOpenTemplates={openTemplates}
          />
        )}

        {tab === 'builder' && (
          <WorkflowBuilder
            automationId={builderId}
            capabilities={capabilities}
            onBack={() => setTab('list')}
            onAutomationCreated={(id) => setBuilderId(id)}
            onDeleted={() => {
              setBuilderId(null)
              setTab('list')
            }}
            onOpenExecution={(executionId) => openHistory(executionId)}
            onOpenHistory={(automationId) => openHistory(undefined, automationId)}
          />
        )}

        {tab === 'history' && (
          <ExecutionHistory
            capabilities={capabilities}
            initialExecutionId={historyFocus.executionId}
            initialAutomationId={historyFocus.automationId}
          />
        )}

        {tab === 'integrations' && <AutomationIntegrations />}

        {tab === 'templates' && (
          <AutomationTemplates capabilities={capabilities} onCreated={openBuilder} />
        )}
      </div>
    </div>
  )
}

export default AutomationsView
