import React from 'react';
import { CheckCircle2, Layers } from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { ModuleCard, ModuleHeader, ModulePage, ModulePill } from '../ui/module';

const PIPELINE = [
  { step: 1, title: 'External system', desc: 'SaaS / bank / CRM' },
  { step: 2, title: 'Connector & auth', desc: 'OAuth 2.0 / API key' },
  { step: 3, title: 'Raw ingestion', desc: 'Webhooks & pollers' },
  { step: 4, title: 'Validate & dedupe', desc: 'Schema checks' },
  { step: 5, title: 'Canonical model', desc: 'Unified entity graph' },
  { step: 6, title: 'Business OS', desc: 'Intelligence layer' },
];

export const IntegrationsView: React.FC = () => {
  const { integrations } = useBusiness();

  return (
    <ModulePage>
      <ModuleHeader
        eyebrow="System"
        title="Integrations"
        description="Connectors that would feed finance, CRM and calendar data into one normalized graph. None are configured in this workspace."
      />

      <ModuleCard
        title="Ingestion & normalization pipeline"
        meta={<ModulePill tone="warn">Not configured</ModulePill>}
      >
        <p className="mb-4 text-xs leading-relaxed text-slate-400">
          This diagram shows the intended data flow. No connector is configured and no external data is syncing.
        </p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {PIPELINE.map((stage) => (
            <div key={stage.step} className="rounded-xl border border-slate-800 p-3 text-center">
              <div className="mb-1 font-mono text-[10px] font-bold text-blue-400">Step 0{stage.step}</div>
              <div className="text-xs font-semibold text-slate-100">{stage.title}</div>
              <div className="mt-0.5 text-[10px] text-slate-400">{stage.desc}</div>
            </div>
          ))}
        </div>
      </ModuleCard>

      <ModuleCard title="Available connectors" meta={`${integrations.length} listed`}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {integrations.map((integration) => {
            const connected = integration.status === 'connected';
            return (
              <article
                key={integration.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {integration.category}
                      </span>
                      <h3 className="mt-0.5 text-sm font-semibold text-slate-100">{integration.name}</h3>
                    </div>
                    <ModulePill tone={connected ? 'ok' : 'neutral'}>
                      {connected ? 'Connected' : 'Not configured'}
                    </ModulePill>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-400">{integration.description}</p>

                  <ul className="space-y-1">
                    {integration.features.map((feature) => (
                      <li key={feature} className="flex items-center gap-1.5 text-[11px] text-slate-300">
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-blue-400" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 border-t border-slate-800 pt-3 text-[10px] font-mono text-slate-400">
                  {connected && integration.lastSynced ? `Synced: ${integration.lastSynced}` : 'Setup unavailable'}
                </div>
              </article>
            );
          })}
        </div>
      </ModuleCard>

      <p className="flex items-center gap-2 text-xs text-slate-400">
        <Layers size={13} /> No OAuth flow, credential form or connection action is available on this page.
      </p>
    </ModulePage>
  );
};
