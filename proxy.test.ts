import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { decifrar } from '@/lib/server/token'

// As telas de senha nao dependem da revalidacao contra o cadastro central.
vi.mock('@/lib/server/usuariosApp', () => ({ revalidarSessao: vi.fn() }))

const { proxy } = await import('./proxy')
const SEGREDO = process.env.SESSION_SECRET!

describe('proxy: telas de senha', () => {
  it('/redefinir-senha?token=: guarda o token em cookie cifrado e tira ele da URL', async () => {
    const res = await proxy(new NextRequest('http://localhost:3400/redefinir-senha?token=tok-do-email'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('http://localhost:3400/redefinir-senha')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
    const cookie = res.cookies.get('cj_redefinicao')!
    expect(cookie.httpOnly).toBe(true)
    expect(cookie.value).not.toContain('tok-do-email')
    expect(decifrar<{ token: string; exp: number }>(cookie.value, SEGREDO)?.token).toBe('tok-do-email')
  })

  it.each(['/redefinir-senha', '/esqueci-senha', '/trocar-senha'])('%s abre sem sessão', async (caminho) => {
    const res = await proxy(new NextRequest(`http://localhost:3400${caminho}`))
    expect(res.headers.get('location')).toBeNull()
  })

  it.each(['/api/auth/esqueci-senha', '/api/auth/redefinir-senha', '/api/auth/trocar-senha'])('%s é rota pública', async (caminho) => {
    const res = await proxy(new NextRequest(`http://localhost:3400${caminho}`, { method: 'POST' }))
    expect(res.status).not.toBe(401)
  })

  it('/api/auth/alterar-senha exige sessão', async () => {
    const res = await proxy(new NextRequest('http://localhost:3400/api/auth/alterar-senha', { method: 'POST' }))
    expect(res.status).toBe(401)
  })
})
