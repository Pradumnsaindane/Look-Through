import useSWR, { mutate as globalMutate } from 'swr'
import { safeFetchJson } from '../../shared/http/safeFetch'
import type {
  AutomationCapabilities,
  AutomationDetail,
  AutomationIntegrationsResponse,
  AutomationOverview,
  AutomationRunResponse,
  AutomationRunSample,
  AutomationSummary,
  AutomationTemplatesResponse,
  AutomationTestResultResponse,
  ExecutionDetail,
  ExecutionListResponse,
  TestDataResponse,
  TriggerProcessSummary,
} from '../../shared/automations/types'

export class AutomationApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'AutomationApiError'
    this.status = status
    this.code = code
  }
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const result = await safeFetchJson<T>(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  })
  if (!result.ok || result.data === undefined) {
    throw new AutomationApiError(
      result.status,
      result.error?.code ?? 'REQUEST_FAILED',
      result.error?.message ?? 'The automation request could not be completed.'
    )
  }
  return result.data
}

const jsonBody = (body: unknown): RequestInit => ({ body: JSON.stringify(body) })

export const automationKeys = {
  overview: '/api/automations?view=overview',
  list: '/api/automations',
  testData: '/api/automations?view=test-data',
  templates: '/api/automations?view=templates',
  integrations: '/api/automations?view=integrations',
  executions: '/api/automation-executions',
  detail: (id: string) => `/api/automations?id=${encodeURIComponent(id)}`,
  executionDetail: (id: string) => `/api/automation-executions?id=${encodeURIComponent(id)}`,
}

export async function revalidateAutomations(): Promise<void> {
  // One-argument mutate revalidates every matching cache key in place. Passing
  // `undefined` data would clear cached detail/overview values first, which can
  // unmount an open run dialog (and discard its just-rendered result) while the
  // refreshed data loads.
  await globalMutate(
    (key) =>
      typeof key === 'string' &&
      (key.startsWith('/api/automations') || key.startsWith('/api/automation-executions'))
  )
}

export function useAutomationOverview() {
  return useSWR<AutomationOverview>(automationKeys.overview, (url) => apiRequest<AutomationOverview>(url), {
    revalidateOnFocus: false,
    errorRetryCount: 1,
  })
}

export interface AutomationListResponse {
  rows: AutomationSummary[]
  capabilities: AutomationCapabilities
}

export function useAutomationList(filters: { status?: string; category?: string; q?: string } = {}) {
  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  if (filters.category) params.set('category', filters.category)
  if (filters.q) params.set('q', filters.q)
  const key = params.toString() ? `/api/automations?${params.toString()}` : automationKeys.list
  return useSWR<AutomationListResponse>(key, (url) => apiRequest<AutomationListResponse>(url), {
    revalidateOnFocus: false,
    keepPreviousData: true,
  })
}

export function useAutomationDetail(id: string | null) {
  return useSWR<AutomationDetail>(
    id ? automationKeys.detail(id) : null,
    (url) => apiRequest<AutomationDetail>(url),
    { revalidateOnFocus: false, keepPreviousData: false }
  )
}

export function useAutomationTestData(enabled: boolean) {
  return useSWR<TestDataResponse>(
    enabled ? automationKeys.testData : null,
    (url) => apiRequest<TestDataResponse>(url),
    { revalidateOnFocus: false }
  )
}

export function useAutomationTemplates() {
  return useSWR<AutomationTemplatesResponse>(
    automationKeys.templates,
    (url) => apiRequest<AutomationTemplatesResponse>(url),
    { revalidateOnFocus: false }
  )
}

export function useAutomationIntegrations() {
  return useSWR<AutomationIntegrationsResponse>(
    automationKeys.integrations,
    (url) => apiRequest<AutomationIntegrationsResponse>(url),
    { revalidateOnFocus: false }
  )
}

export function useExecutionHistory(filters: {
  automationId?: string
  status?: string
  mode?: string
  page?: number
  pageSize?: number
}) {
  const params = new URLSearchParams()
  if (filters.automationId) params.set('automationId', filters.automationId)
  if (filters.status) params.set('status', filters.status)
  if (filters.mode) params.set('mode', filters.mode)
  if (filters.page) params.set('page', String(filters.page))
  if (filters.pageSize) params.set('pageSize', String(filters.pageSize))
  const key = params.toString() ? `/api/automation-executions?${params.toString()}` : automationKeys.executions
  return useSWR<ExecutionListResponse>(key, (url) => apiRequest<ExecutionListResponse>(url), {
    revalidateOnFocus: false,
    keepPreviousData: true,
  })
}

export function useExecutionDetail(id: string | null) {
  return useSWR<ExecutionDetail>(
    id ? automationKeys.executionDetail(id) : null,
    (url) => apiRequest<ExecutionDetail>(url),
    { revalidateOnFocus: false, keepPreviousData: false }
  )
}

export function createAutomation(payload: {
  name?: string
  description?: string
  category?: string
  templateId?: string
  definition?: unknown
}): Promise<AutomationDetail> {
  return apiRequest<AutomationDetail>('/api/automations', { method: 'POST', ...jsonBody(payload) })
}

export function saveAutomationDraft(payload: {
  id: string
  name?: string
  description?: string
  category?: string
  definition?: unknown
}): Promise<AutomationDetail> {
  return apiRequest<AutomationDetail>('/api/automations', { method: 'PATCH', ...jsonBody(payload) })
}

export function activateAutomation(id: string): Promise<AutomationDetail> {
  return apiRequest<AutomationDetail>('/api/automations', {
    method: 'POST',
    ...jsonBody({ action: 'activate', id }),
  })
}

export function deactivateAutomation(id: string): Promise<AutomationDetail> {
  return apiRequest<AutomationDetail>('/api/automations', {
    method: 'POST',
    ...jsonBody({ action: 'deactivate', id }),
  })
}

export function deleteAutomation(id: string): Promise<{ id: string }> {
  return apiRequest<{ id: string }>(`/api/automations?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function testAutomation(
  automationId: string,
  sample: AutomationRunSample = {}
): Promise<AutomationTestResultResponse> {
  return apiRequest<AutomationTestResultResponse>('/api/automation-executions', {
    method: 'POST',
    ...jsonBody({ action: 'test', automationId, sample }),
  })
}

export function runAutomationLive(
  automationId: string,
  sample: AutomationRunSample = {},
  approval = false
): Promise<AutomationRunResponse> {
  return apiRequest<AutomationRunResponse>('/api/automation-executions', {
    method: 'POST',
    ...jsonBody({ action: 'run', automationId, sample, approval }),
  })
}

export function retryAutomationExecution(
  executionId: string,
  approval = false
): Promise<AutomationRunResponse> {
  return apiRequest<AutomationRunResponse>('/api/automation-executions', {
    method: 'POST',
    ...jsonBody({ action: 'retry', executionId, approval }),
  })
}

export function runDueAutomationTriggers(): Promise<TriggerProcessSummary> {
  return apiRequest<TriggerProcessSummary>('/api/automation-triggers', {
    method: 'POST',
    ...jsonBody({}),
  })
}
