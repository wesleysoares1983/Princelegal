import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** "Esqueci minha senha" (§5) contra a API central simulada. */

const fetchFalso = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchFalso.mockReset()
  vi.stubGlobal('fetch', fetchFalso)
  // Os limites guardam contagem em memoria: modulo novo a cada teste.
  vi.resetModules()
})
afterEach(() => vi.unstubAllGlobals())

function central(status: number, corpo: unknown) {
  fetchFalso.mockImplementation(async () => Response.json(corpo, { status }))
}

async function pedir(corpo: unknown, ip = '10.0.0.1') {
  const { POST } = await import('./route')
  return POST(
    new NextRequest('http://localhost:3400/api/auth/esqueci-senha', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(corpo),
    }),
  )
}

const ACEITO = { sucesso: true, mensagem: 'Se o usuário informado estiver cadastrado...' }

describe('POST /api/auth/esqueci-senha', () => {
  it('repassa identificador, APP_ID e a URL desta instância; responde a mensagem genérica', async () => {
    central(200, ACEITO)
    const res = await pedir({ usuario: ' ana ' })
    const [url, init] = fetchFalso.mock.calls[0]
    expect(url).toBe('http://apps-princesa.teste/api/interno/usuarios/esqueci-senha')
    expect(JSON.parse(init!.body as string)).toEqual({ usuario: 'ana', app_id: 10, url: 'http://localhost:3400/redefinir-senha' })
    const corpo = await res.json()
    expect(corpo.ok).toBe(true)
    expect(corpo.mensagem).toMatch(/Se o usuário informado estiver cadastrado/)
  })

  it('URL recusada (host diferente do cadastrado) -> repete sem ela, link padrão do app', async () => {
    fetchFalso
      .mockResolvedValueOnce(Response.json({ sucesso: false, erro: 'url_invalida' }, { status: 400 }))
      .mockResolvedValueOnce(Response.json(ACEITO))
    const res = await pedir({ usuario: 'ana' })
    expect(res.status).toBe(200)
    expect(JSON.parse(fetchFalso.mock.calls[1][1]!.body as string)).toEqual({ usuario: 'ana', app_id: 10 })
  })

  it('usuário vazio -> 400 sem chamar a API', async () => {
    const res = await pedir({ usuario: '  ' })
    expect(res.status).toBe(400)
    expect(fetchFalso).not.toHaveBeenCalled()
  })

  it('limita pedidos para o mesmo usuário (3 a cada 15 min)', async () => {
    central(200, ACEITO)
    const { POST } = await import('./route')
    const req = (ip: string) =>
      new NextRequest('http://localhost:3400/api/auth/esqueci-senha', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
        body: JSON.stringify({ usuario: 'Ana' }),
      })
    for (const ip of ['10.0.0.1', '10.0.0.2', '10.0.0.3']) expect((await POST(req(ip))).status).toBe(200)
    const barrado = await POST(req('10.0.0.4'))
    expect(barrado.status).toBe(429)
    expect((await barrado.json()).erro).toBe('muitas_tentativas')
    expect(fetchFalso).toHaveBeenCalledTimes(3)
  })

  it('API fora do ar -> 503 (não é resposta que dependa do usuário)', async () => {
    fetchFalso.mockRejectedValue(new TypeError('fetch failed'))
    expect((await pedir({ usuario: 'ana' })).status).toBe(503)
  })
})
