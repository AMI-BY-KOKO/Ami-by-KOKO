/**
 * Super admin access control.
 * Only amibykoko@gmail.com can access /super-admin routes.
 */

const SUPER_ADMIN_EMAIL = 'amibykoko@gmail.com'

export function isSuperAdmin(email?: string | null): boolean {
  return email === SUPER_ADMIN_EMAIL
}

export function getSuperAdminEmail(): string {
  return SUPER_ADMIN_EMAIL
}
