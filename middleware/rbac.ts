/**
 * RBAC Middleware — Task 2.6
 * Role-Based Access Control. Roles are kept in the users table.
 * Roles: viewer, creator, moderator, admin, super_admin
 */

import { getRole, isBootstrapAdmin } from '../db/store';

type Role = 'viewer' | 'creator' | 'moderator' | 'admin' | 'super_admin';

const ROLE_HIERARCHY: Record<Role, number> = {
    viewer: 0,
    creator: 1,
    moderator: 2,
    admin: 3,
    super_admin: 4,
};

/**
 * Check if a user's role meets the minimum required level.
 */
export function hasRole(userRole: string | undefined, requiredRole: Role): boolean {
    if (!userRole) return false;
    const userLevel = ROLE_HIERARCHY[userRole as Role] ?? -1;
    const requiredLevel = ROLE_HIERARCHY[requiredRole] ?? 999;
    return userLevel >= requiredLevel;
}

/**
 * Express middleware that enforces minimum role requirement.
 * Reads the role from the users table.
 * Must run AFTER requireAdmin, which sets req.adminEmail from a verified session.
 * Usage: app.get("/api/admin/users", requireAdmin, requireRole("moderator"), handler)
 */
export function requireRole(minimumRole: Role) {
    return async (req: any, res: any, next: any) => {
        // Only trust identity set by verified auth (requireAdmin). Never read it from headers/query.
        const email = req.adminEmail;
        if (!email) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        try {
            const userRole = isBootstrapAdmin(email) ? 'super_admin' : await getRole(email);
            if (!userRole) return res.status(403).json({ error: 'User not found' });

            if (!hasRole(userRole, minimumRole)) {
                return res.status(403).json({ 
                    error: `Insufficient permissions. Required: ${minimumRole}, your role: ${userRole}` 
                });
            }

            req.userRole = userRole;
            next();
        } catch (err: any) {
            console.error('[RBAC] Role check failed:', err.message);
            return res.status(500).json({ error: 'Permission check failed' });
        }
    };
}

/**
 * Middleware that requires exact role match (not hierarchical).
 * Usage: app.post('/api/admin/settings', requireExactRole('super_admin'), handler)
 */
export function requireExactRole(exactRole: Role) {
    return async (req: any, res: any, next: any) => {
        // Only trust identity set by verified auth (requireAdmin). Never read it from headers/query.
        const email = req.adminEmail;
        if (!email) return res.status(401).json({ error: 'Authentication required' });

        try {
            const userRole = await getRole(email);
            if (!userRole) return res.status(403).json({ error: 'User not found' });
            if (userRole !== exactRole) {
                return res.status(403).json({ error: `Requires exact role: ${exactRole}` });
            }

            req.userRole = userRole;
            next();
        } catch (err: any) {
            return res.status(500).json({ error: 'Permission check failed' });
        }
    };
}
