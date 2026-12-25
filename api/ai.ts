import { createAiRun, createBusinessTools, type PermissionLevel } from '../src/server/modules/ai/orchestrator.js'
import type { AuthenticatedPrincipal } from '../src/server/modules/authentication/index.js'
import { db } from '../src/server/persistence/drizzle.js'
import { aiRuns } from '../src/server/persistence/schema.js'
import { eq } from 'drizzle-orm'
import { toAppError } from '../src/shared/errors/AppError.js'
import { AuthError, authFailure, requireOrganizationContext, requirePermission } from '../src/server/modules/authentication/session.js'

type Request = { method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined> }
type Response = { status: (code: number) => Response; json: (body: unknown) => Response; setHeader?: (name: string, value: string) => void }

const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
export default async function handler(req: Request, res: Response) {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8')
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'POST is required.' } })
  const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
  const prompt = text(body.prompt)
  const toolName = text(body.tool)
  if (!prompt || !toolName) return res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'prompt and an approved tool are required.' } })
  try {
    const context = await requireOrganizationContext(req)
    requirePermission(context, text(body.mode).toUpperCase() === 'WRITE' ? 'ai.execute' : 'ai.read')
    const principal: AuthenticatedPrincipal = { userId: context.userId, organizationId: context.organizationId, roles: context.roles, permissions: context.permissions }
    const idempotencyKey = text(req.headers?.['idempotency-key']) || undefined
    const run = await createAiRun({ principal, organizationId: context.organizationId }, prompt, (text(body.mode) || 'READ') as PermissionLevel)
    run.idempotencyKey = idempotencyKey
    const tools = createBusinessTools(run)
    const selected = tools[toolName]
    if (!selected || typeof selected.execute !== 'function') return res.status(404).json({ ok: false, error: { code: 'TOOL_NOT_FOUND', message: 'The requested AI tool is not approved.' } })
    const result = await selected.execute(body.input ?? {}, { toolCallId: `api-${run.runId}` } as never)
    await db.update(aiRuns).set({ status: 'completed', output: result as Record<string, unknown>, completedAt: new Date(), updatedAt: new Date() }).where(eq(aiRuns.id, run.runId))
    return res.status(200).json({ ok: true, data: { runId: run.runId, tool: toolName, result, grounded: true } })
  } catch (error) {
    if (error instanceof AuthError) return authFailure(res, error)
    const appError = toAppError(error)
    if (appError.statusCode >= 400 && appError.statusCode < 500) return res.status(appError.statusCode).json({ ok: false, error: { code: appError.code, message: appError.message } })
    console.error('[ai] request failed', error)
    return res.status(500).json({ ok: false, error: { code: 'AI_ACTION_FAILED', message: 'The AI request could not be completed.' } })
  }
}
