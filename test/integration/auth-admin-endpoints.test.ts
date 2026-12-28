import { describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { GET as authGet, POST as authPost } from '@/app/api/auth/[...all]/route'
import { getAuth } from '@/lib/auth'
import { getDb } from '@/server/deps'
import { session, users } from '@/db/schema'
import { seedSessionHeaders } from '../helpers/users'

/**
 * Endpoints do plugin admin do Better Auth fechados por HTTP (hook `before` de `src/lib/auth.ts`): o app só usa o
 * `setRole` pela API de servidor. A 1.7 exige a coluna `session.impersonatedBy`, que tornaria a personificação
 * funcional; ela segue inalcançável. Exercita o catch-all real (porta HTTP).
 */

function post(path: string, body: unknown, headers: Headers): Promise<Response> {
  const h = new Headers(headers)
  h.set('content-type', 'application/json')
  return authPost(new Request(`http://localhost/api/auth${path}`, { method: 'POST', headers: h, body: JSON.stringify(body) }))
}

// Todas as rotas que a versão instalada registra sob /admin: uma nova numa próxima versão entra sozinha no teste.
function adminEndpoints(): { path: string; method: string }[] {
  return Object.values(getAuth().api as unknown as Record<string, { path?: string; options?: { method?: string | string[] } }>)
    .filter((e) => e.path?.startsWith('/admin/'))
    .map((e) => ({ path: e.path!, method: [e.options?.method ?? 'POST'].flat()[0] }))
}

describe('Better Auth — /api/auth/admin/* fechado por HTTP', () => {
  it('nem o admin alcança endpoint nenhum do plugin: 404 em todos', async () => {
    const admin = await seedSessionHeaders({ email: 'admin@auth-admin.test', role: 'admin' })
    const endpoints = adminEndpoints()
    expect(endpoints.map((e) => e.path)).toContain('/admin/impersonate-user')
    for (const { path, method } of endpoints) {
      const res =
        method === 'GET'
          ? await authGet(new Request(`http://localhost/api/auth${path}`, { headers: admin.headers }))
          : await post(path, {}, admin.headers)
      expect(res.status, `${method} ${path}`).toBe(404)
    }
  })

  it('personificar, trocar senha e remover não têm efeito', async () => {
    const admin = await seedSessionHeaders({ email: 'admin2@auth-admin.test', role: 'admin' })
    const alvo = await seedSessionHeaders({ email: 'alvo@auth-admin.test' })
    const antes = await getDb().select({ id: session.id }).from(session).where(eq(session.userId, alvo.userId))

    for (const [path, body] of [
      ['/admin/impersonate-user', { userId: alvo.userId }],
      ['/admin/set-user-password', { userId: alvo.userId, newPassword: 'senha-nova-super-secreta' }],
      ['/admin/remove-user', { userId: alvo.userId }],
    ] as const) {
      const res = await post(path, body, admin.headers)
      expect(res.status, path).toBe(404)
      expect(res.headers.get('set-cookie'), path).toBeNull()
    }

    expect(await getDb().select({ id: session.id }).from(session).where(eq(session.userId, alvo.userId))).toEqual(antes)
    expect(await getDb().select({ id: users.id }).from(users).where(eq(users.id, alvo.userId))).toHaveLength(1)
  })
})
