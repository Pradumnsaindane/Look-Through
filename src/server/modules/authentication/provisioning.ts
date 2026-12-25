import { and, eq, isNull } from 'drizzle-orm'
import { withTransaction } from '../../persistence/drizzle.js'
import { memberships, organizations, permissions, rolePermissions, roles, users } from '../../persistence/schema.js'
import { rolePermissions as policyRolePermissions } from '../authorization/policy.js'

export interface SessionIdentity {
  id: string
  email: string
  name?: string | null
}

export interface ProvisionedWorkspace {
  userId: string
  organizationId: string
  role: string
  provisioned: boolean
}

function normalizeDisplayName(identity: SessionIdentity, email: string): string {
  const raw = typeof identity.name === 'string' ? identity.name.trim() : ''
  if (raw) return raw.slice(0, 120)
  const localPart = email.split('@')[0]?.trim() || 'User'
  return localPart.slice(0, 120)
}

/**
 * Idempotently ensures the authenticated Neon Auth user has an application
 * user record, an organization, and an Owner membership.
 */
export async function provisionUserWorkspace(
  identity: SessionIdentity,
  options?: { organizationName?: string }
): Promise<ProvisionedWorkspace> {
  const email = identity.email.trim().toLowerCase()
  const displayName = normalizeDisplayName(identity, email)

  return withTransaction(async (tx) => {
    await tx
      .insert(users)
      .values({ id: identity.id, email, displayName })
      .onConflictDoUpdate({
        target: users.id,
        set: { email, displayName, updatedAt: new Date() },
      })

    const existing = await tx
      .select({
        organizationId: memberships.organizationId,
        roleName: roles.name,
      })
      .from(memberships)
      .leftJoin(roles, eq(memberships.roleId, roles.id))
      .where(eq(memberships.userId, identity.id))
      .limit(1)

    if (existing.length > 0) {
      return {
        userId: identity.id,
        organizationId: existing[0].organizationId,
        role: existing[0].roleName ?? 'Owner',
        provisioned: false,
      }
    }

    const requestedOrgName = options?.organizationName?.trim()
    const orgName = (requestedOrgName || `${displayName}'s Workspace`).slice(0, 120)
    const [organization] = await tx
      .insert(organizations)
      .values({ name: orgName })
      .returning({ id: organizations.id })

    let [ownerRole] = await tx
      .select({ id: roles.id, name: roles.name })
      .from(roles)
      .where(and(isNull(roles.organizationId), eq(roles.name, 'Owner')))
      .limit(1)

    if (!ownerRole) {
      ;[ownerRole] = await tx
        .insert(roles)
        .values({ organizationId: null, name: 'Owner' })
        .returning({ id: roles.id, name: roles.name })

      const permissionRows = await tx
        .select({ id: permissions.id, key: permissions.key })
        .from(permissions)

      const ownerAllowed = new Set<string>(policyRolePermissions.Owner)
      const toInsert = permissionRows
        .filter((row) => ownerAllowed.has(row.key))
        .map((row) => ({ roleId: ownerRole.id, permissionId: row.id }))

      if (toInsert.length > 0) {
        await tx.insert(rolePermissions).values(toInsert).onConflictDoNothing()
      }
    }

    await tx.insert(memberships).values({
      organizationId: organization.id,
      userId: identity.id,
      roleId: ownerRole.id,
    })

    return {
      userId: identity.id,
      organizationId: organization.id,
      role: ownerRole.name,
      provisioned: true,
    }
  })
}
