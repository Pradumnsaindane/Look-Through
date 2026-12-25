import React from 'react'
import { Boxes, CheckCircle2, Clock3, Lock, Plug, ShieldCheck } from 'lucide-react'
import { useAutomationIntegrations } from './automationsApi'
import { formatDateTime } from './helpers'
import {
  ModuleCard,
  ModuleEmpty,
  ModuleError,
  ModuleLoading,
  ModulePill,
} from '../ui/module'

export const AutomationIntegrations: React.FC = () => {
  const { data, error, isLoading, mutate } = useAutomationIntegrations()

  if (isLoading && !data) return <ModuleLoading label="Loading automation integrations" />
  if (error && !data) return <ModuleError message={error.message} onRetry={() => void mutate()} />
  if (!data) return null

  return (
    <div className="lt-au-section-stack">
      <div className="lt-au-grid-2">
        <div className="lt-au-notice">
          <CheckCircle2 size={15} aria-hidden="true" />
          <span>
            <strong>Native modules are live.</strong> Automations can read customers, invoices and tasks, and can create tasks,
            notifications and activity entries in this workspace today.
          </span>
        </div>
        <div className="lt-au-notice is-warn">
          <Clock3 size={15} aria-hidden="true" />
          <span>
            <strong>External providers are planned.</strong> Gmail, Google Calendar, Slack, Google Sheets and webhooks are not connected yet.
            No external messages, calendar events or spreadsheet rows are sent by Look Through.
          </span>
        </div>
      </div>

      <ModuleCard title="Native Look Through modules" meta={`${data.nativeModules.length} available`}>
        <div className="lt-au-grid-3">
          {data.nativeModules.map((provider) => (
            <article className="lt-au-provider" key={provider.key}>
              <div className="lt-au-provider-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Boxes size={15} color="var(--accent)" aria-hidden="true" />
                  <h3>{provider.name}</h3>
                </div>
                <ModulePill tone="ok">Ready</ModulePill>
              </div>
              <p className="lt-au-card-desc">{provider.description}</p>
              <ul className="lt-au-checklist">
                {provider.capabilities.map((capability) => (
                  <li key={capability}>
                    <CheckCircle2 size={12} color="var(--status-positive)" aria-hidden="true" />
                    {capability}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </ModuleCard>

      <ModuleCard
        title="External providers"
        meta="Architecture ready · not implemented yet"
      >
        <div className="lt-au-template-grid">
          {data.externalProviders.map((provider) => (
            <article className="lt-au-template" key={provider.key}>
              <div className="lt-au-provider-head">
                <h3>{provider.name}</h3>
                <ModulePill tone="neutral">Planned</ModulePill>
              </div>
              <p className="lt-au-card-desc">{provider.description}</p>
              <div className="lt-au-row-meta">
                {provider.capabilities.map((capability) => (
                  <span key={capability}>{capability}</span>
                ))}
              </div>
              {provider.note && (
                <div className="lt-au-notice" style={{ marginTop: 2 }}>
                  <Plug size={14} aria-hidden="true" />
                  <span>{provider.note}</span>
                </div>
              )}
              <div className="lt-au-template-foot">
                <span className="lt-au-mono">Connection unavailable</span>
                <button type="button" className="lt-mu-btn is-sm" disabled>
                  Connect
                </button>
              </div>
            </article>
          ))}
        </div>
      </ModuleCard>

      <ModuleCard title="Connection records" meta={`${data.connections.length} stored connection${data.connections.length === 1 ? '' : 's'}`}>
        {data.connections.length === 0 ? (
          <ModuleEmpty
            icon={<Plug />}
            title="No connections stored"
            body="Native modules work without a connection. When external providers are implemented, their OAuth connections will be stored as workspace-scoped records here."
          />
        ) : (
          <div className="lt-au-list">
            {data.connections.map((connection) => (
              <div className="lt-au-row" key={connection.id}>
                <div className="lt-au-row-main">
                  <div className="lt-au-row-title">
                    <span>{connection.displayName}</span>
                    <ModulePill tone={connection.status === 'connected' ? 'ok' : connection.status === 'error' ? 'bad' : 'neutral'}>
                      {connection.status}
                    </ModulePill>
                  </div>
                  <div className="lt-au-row-meta">
                    <span>{connection.provider}</span>
                    <span>
                      {connection.lastConnectedAt
                        ? `Last connected ${formatDateTime(connection.lastConnectedAt)}`
                        : 'Never connected'}
                    </span>
                    <span>Updated {formatDateTime(connection.updatedAt)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </ModuleCard>

      <ModuleCard title="Credential security" meta="Server-side only">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="lt-au-notice">
            <Lock size={15} aria-hidden="true" />
            <span>
              Automation providers must keep credentials and OAuth tokens on the server, scoped to the workspace that owns them. Look Through
              never exposes provider secrets to the browser or writes them into workflow definitions, execution history or frontend
              environment variables.
            </span>
          </div>
          <div className="lt-au-notice">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>
              Every automation run resolves the caller or automation owner's current workspace permissions on the server. Revoking a role
              permission takes effect on the next run; missing permission fails the step safely instead of executing it.
            </span>
          </div>
        </div>
      </ModuleCard>
    </div>
  )
}
