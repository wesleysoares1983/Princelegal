import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cifrar, verificar } from '@/lib/server/token'
import { POST } from './route'

/** Troca obrigatoria de senha temporaria (§7) contra a API central simulada. */

const SEGREDO = process.env.SESSION_SECRET!
const fetchFalso = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchFalso.mockReset()
  vi.stubGlobal('fetch', fetchFalso)
})
afterEach(() => vi.unstubAllGlobals())

function central(status: number, corpo: unknown) {
  fetchFalso.mockResolvedValue(Response.json(corpo, { status }))
}

const pendente = (token = 'tok-central') =>
  cifrar({ token, lembrar: true, destino: '/alertas', exp: Math.floor(Date.now() / 1000) + 300 }, SEGREDO)

function trocar(corpo: unknown, cookie: string | null = pendente()) {
  return POST(
    new NextRequest('http://localhost:3400/api/auth/trocar-senha', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie: `cj_troca_senha=${cookie}` } : {}) },
      body: JSON.stringify(corpo),
    }),
  )
}

const USUARIO = { id: 42, login: 'ana', matricula: '100', cgc: null, nome: 'Ana', email: 'ana@empresa.com', perfil: 'Jurídico', cargo: 'FUNCIONARIO' }

describe('POST /api/auth/trocar-senha', () => {
  it('sucesso: manda o token do cookie, abre a sessão (lembrar + destino do login) e apaga o pendente', async () => {
    central(200, { sucesso: true, usuario: USUARIO })
    const res = await trocar({ senha: 'nova-senha', confirmar_senha: 'nova-senha' })

    const [url, init] = fetchFalso.mock.calls[0]
    expect(url).toBe('http://apps-princesa.teste/api/interno/usuarios/trocar-senha-temporaria')
    expect(JSON.parse(init!.body as string)).toEqual({ token: 'tok-central', senha: 'nova-senha', confirmar_senha: 'nova-senha' })

    expect(await res.json()).toEqual({ ok: true, destino: '/alertas' })
    const sessao = res.cookies.get('cj_sessao')!
    expect(sessao.maxAge).toBe(30 * 24 * 60 * 60)
    expect(verificar<{ u: { matricula: string; nivel: string }; exp: number }>(sessao.value, SEGREDO)?.u).toMatchObject({
      matricula: '100',
      nivel: 'funcionario',
    })
    expect(res.cookies.get('cj_troca_senha')?.maxAge).toBe(0)
  })

  it('sem o cookie pendente (expirou) -> troca_expirada, sem chamar a API', async () => {
    const res = await trocar({ senha: 'x', confirmar_senha: 'x' }, null)
    expect(res.status).toBe(400)
    expect((await res.json()).erro).toBe('troca_expirada')
    expect(fetchFalso).not.toHaveBeenCalled()
  })

  it('cookie forjado -> troca_expirada', async () => {
    const res = await trocar({ senha: 'x', confirmar_senha: 'x' }, 'nao.e.cifrado')
    expect((await res.json()).erro).toBe('troca_expirada')
  })

  it('senha curta: mensagem com o mínimo e o pendente continua (dá para corrigir)', async () => {
    central(400, { sucesso: false, erro: 'senha_curta', tamanho_minimo: 10 })
    const res = await trocar({ senha: 'curta', confirmar_senha: 'curta' })
    expect(res.status).toBe(400)
    const corpo = await res.json()
    expect(corpo).toMatchObject({ erro: 'senha_curta', tamanhoMinimo: 10 })
    expect(corpo.mensagem).toContain('10')
    expect(res.cookies.get('cj_troca_senha')).toBeUndefined()
  })

  it.each([
    ['token_expirado', 'troca_expirada'],
    ['token_invalido', 'troca_invalida'],
  ])('%s -> %s e apaga o pendente', async (erroCentral, esperado) => {
    central(400, { sucesso: false, erro: erroCentral })
    const res = await trocar({ senha: 'nova-senha', confirmar_senha: 'nova-senha' })
    expect((await res.json()).erro).toBe(esperado)
    expect(res.cookies.get('cj_troca_senha')?.maxAge).toBe(0)
  })

  it.each(['usuario_inativo', 'sem_acesso_app'])('%s -> 403, sem sessão', async (erro) => {
    central(403, { sucesso: false, erro, usuario: USUARIO })
    const res = await trocar({ senha: 'nova-senha', confirmar_senha: 'nova-senha' })
    expect(res.status).toBe(403)
    expect((await res.json()).erro).toBe(erro)
    expect(res.cookies.get('cj_sessao')).toBeUndefined()
  })

  it('trocou, mas o usuário não tem matrícula -> sem_matricula, sem sessão', async () => {
    central(200, { sucesso: true, usuario: { ...USUARIO, matricula: null } })
    const res = await trocar({ senha: 'nova-senha', confirmar_senha: 'nova-senha' })
    expect((await res.json()).erro).toBe('sem_matricula')
    expect(res.cookies.get('cj_sessao')).toBeUndefined()
  })
})
