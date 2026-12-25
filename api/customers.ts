import { and, desc, eq, ilike, or, sql } from 'drizzle-orm'
import { db } from '../src/server/persistence/drizzle.js'
import { auditLogs, customers, deals, invoices } from '../src/server/persistence/schema.js'
import { AuthError, authFailure, requireOrganizationContext, requirePermission } from '../src/server/modules/authentication/session.js'
import { dispatchCustomerCreated } from '../src/server/modules/automations/triggers.js'

type Request = { method?: string; query: Record<string, string | string[] | undefined>; body?: unknown; headers?: Record<string, string | string[] | undefined> }
type Response = { status: (code: number) => Response; json: (body: unknown) => Response; setHeader?: (name: string, value: string) => void }
type Input = { id?: string; q?: string; status?: string; page?: number; pageSize?: number; name?: string; email?: string; phone?: string }

const fail = (res: Response, code: number, error: string, message: string) => res.status(code).json({ ok: false, error: { code: error, message } })
const value = (input: unknown) => typeof input === 'string' ? input.trim() : ''
const inputFrom = (req: Request): Input => {
  const query = req.query ?? {}
  const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
  return {
    id: value(body.id) || value(query.id),
    q: value(body.q) || value(query.q), status: value(body.status) || value(query.status),
    page: Math.max(1, Number(body.page || query.page || 1)), pageSize: Math.min(100, Math.max(1, Number(body.pageSize || query.pageSize || 20))),
    name: value(body.name), email: value(body.email), phone: value(body.phone),
  }
}
const audit = (organizationId: string, actorId: string, action: string, entityId: string) => db.insert(auditLogs).values({ organizationId, actorId: actorId || null, action, entityType: 'customer', entityId, requestId: crypto.randomUUID() })

export default async function handler(req: Request, res: Response) {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8')
  const input = inputFrom(req)
  try {
    const context = await requireOrganizationContext(req)
    const organizationId = context.organizationId
    const actorId = context.userId
    if (req.method === 'GET') {
      if (input.id) {
        const [customer] = await db.select().from(customers).where(and(eq(customers.organizationId, organizationId), eq(customers.id, input.id))).limit(1)
        if (!customer) return fail(res, 404, 'NOT_FOUND', 'Customer not found.')
        const [customerDeals, customerInvoices, customerContacts, customerActivity] = await Promise.all([
          db.select().from(deals).where(and(eq(deals.organizationId, organizationId), eq(deals.customerId, input.id))).orderBy(desc(deals.updatedAt)),
          db.select().from(invoices).where(and(eq(invoices.organizationId, organizationId), eq(invoices.customerId, input.id))).orderBy(desc(invoices.updatedAt)),
          db.execute(sql`select id, name, email, phone, is_primary, created_at from customer_contacts where organization_id = ${organizationId} and customer_id = ${input.id} order by is_primary desc, name asc`),
          db.execute(sql`select id, action, entity_type, entity_id, created_at from activities where organization_id = ${organizationId} and entity_id = ${input.id} order by created_at desc limit 50`),
        ])
        return res.status(200).json({ ok: true, data: { customer, deals: customerDeals, invoices: customerInvoices, contacts: customerContacts.rows, activity: customerActivity.rows } })
      }
      const page = input.page || 1, pageSize = input.pageSize || 20
      const filters = [eq(customers.organizationId, organizationId)]
      if (input.status && input.status !== 'all') filters.push(eq(customers.status, input.status.toLowerCase() === 'new' ? 'prospect' : input.status.toLowerCase() === 'at risk' ? 'inactive' : input.status.toLowerCase()))
      if (input.q) filters.push(or(ilike(customers.name, `%${input.q}%`), ilike(customers.email, `%${input.q}%`), ilike(customers.phone, `%${input.q}%`))!)
      const [rows, total] = await Promise.all([
        db.select().from(customers).where(and(...filters)).orderBy(customers.name).limit(pageSize).offset((page - 1) * pageSize),
        db.select({ count: sql<number>`count(*)::int` }).from(customers).where(and(...filters)),
      ])
      return res.status(200).json({ ok: true, data: { rows, total: total[0]?.count || 0, page, pageSize } })
    }
    if (req.method === 'POST') {
      requirePermission(context, 'customers.create')
      if (!input.name || input.name.length > 160) return fail(res, 422, 'VALIDATION_ERROR', 'A customer name is required.')
      const [created] = await db.insert(customers).values({ organizationId, name: input.name, email: input.email || null, phone: input.phone || null }).returning()
      await audit(organizationId, actorId, 'customer.created', created.id)
      try {
        await dispatchCustomerCreated({
          organizationId,
          customer: { id: created.id, name: created.name, email: created.email, phone: created.phone, status: created.status },
        })
      } catch {
        console.error('[customers] automation trigger dispatch failed')
      }
      return res.status(201).json({ ok: true, data: created })
    }
    if (!input.id) return fail(res, 422, 'VALIDATION_ERROR', 'Customer id is required.')
    const [existing] = await db.select().from(customers).where(and(eq(customers.organizationId, organizationId), eq(customers.id, input.id))).limit(1)
    if (!existing) return fail(res, 404, 'NOT_FOUND', 'Customer not found.')
    if (req.method === 'PATCH') {
      requirePermission(context, 'customers.update')
      if (!input.name || input.name.length > 160) return fail(res, 422, 'VALIDATION_ERROR', 'A customer name is required.')
      const [updated] = await db.update(customers).set({ name: input.name, email: input.email || null, phone: input.phone || null, updatedAt: new Date() }).where(and(eq(customers.organizationId, organizationId), eq(customers.id, input.id))).returning()
      await audit(organizationId, actorId, 'customer.updated', updated.id)
      return res.status(200).json({ ok: true, data: updated })
    }
    if (req.method === 'DELETE') {
      requirePermission(context, 'customers.delete')
      const [archived] = await db.update(customers).set({ status: 'inactive', updatedAt: new Date() }).where(and(eq(customers.organizationId, organizationId), eq(customers.id, input.id))).returning()
      await audit(organizationId, actorId, 'customer.archived', archived.id)
      return res.status(200).json({ ok: true, data: archived })
    }
    return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Unsupported customer operation.')
  } catch (error) {
    if (error instanceof AuthError) return authFailure(res, error)
    console.error('[customers] request failed:', error)
    const errMessage = error instanceof Error ? error.message : String(error)
    const isDbConfig = errMessage.includes('DATABASE_URL') || errMessage.includes('database client')
    const statusCode = isDbConfig ? 503 : 500
    const errorCode = isDbConfig ? 'DATABASE_NOT_CONFIGURED' : 'CUSTOMER_OPERATION_FAILED'
    const userMessage = isDbConfig ? 'Database service is currently unavailable.' : 'Customer data could not be saved.'
    return fail(res, statusCode, errorCode, userMessage)
  }
}
