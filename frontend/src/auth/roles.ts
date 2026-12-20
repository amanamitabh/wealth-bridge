import type { MeResponse } from './AuthContext'

export type Role = 'Customer' | 'Agent' | 'Reviewer' | 'Admin'

export function hasAnyRole(user: MeResponse | null, roles: readonly Role[]) {
  return !!user && user.roles.some((role) => (roles as readonly string[]).includes(role))
}

/** Landing route for a signed-in user, based on their role. */
export function homePathFor(user: MeResponse | null) {
  if (!user) return '/login'
  if (hasAnyRole(user, ['Reviewer'])) return '/review'
  if (hasAnyRole(user, ['Agent'])) return '/agent'
  if (hasAnyRole(user, ['Customer'])) return '/applications'
  return '/unauthorized'
}
