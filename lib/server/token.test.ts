import { afterEach, describe, expect, it, vi } from 'vitest'
import { assinar, cifrar, decifrar, verificar } from './token'

const SEGREDO = 'segredo-de-teste-com-pelo-menos-32-caracteres!'
const daquiA = (s: number) => Math.floor(Date.now() / 1000) + s

afterEach(() => vi.useRealTimers())

describe('token assinado', () => {
  it('ida e volta preserva os dados', () => {
    const token = assinar({ u: { nome: 'Ana' }, exp: daquiA(60) }, SEGREDO)
    expect(verificar<{ u: { nome: string }; exp: number }>(token, SEGREDO)?.u.nome).toBe('Ana')
  })

  it('recusa dados alterados (troca de nivel no conteudo)', () => {
    const token = assinar({ nivel: 'leitura', exp: daquiA(60) }, SEGREDO)
    const [, assinatura] = token.split('.')
    const forjado = Buffer.from(JSON.stringify({ nivel: 'admin', exp: daquiA(60) })).toString('base64url')
    expect(verificar(`${forjado}.${assinatura}`, SEGREDO)).toBeNull()
  })

  it('recusa assinatura de outro segredo', () => {
    const token = assinar({ exp: daquiA(60) }, 'outro-segredo-qualquer-com-32-caracteres-ou-mais')
    expect(verificar(token, SEGREDO)).toBeNull()
  })

  it('recusa token vencido', () => {
    vi.useFakeTimers()
    const token = assinar({ exp: daquiA(60) }, SEGREDO)
    vi.advanceTimersByTime(61_000)
    expect(verificar(token, SEGREDO)).toBeNull()
  })

  it.each([undefined, '', 'sem-ponto', 'a.b.c', 'lixo.lixo'])('recusa formato inválido: %s', (valor) => {
    expect(verificar(valor, SEGREDO)).toBeNull()
  })

  it('recusa token sem exp', () => {
    const corpo = Buffer.from(JSON.stringify({ u: 1 })).toString('base64url')
    // Assinatura valida para um corpo sem exp: precisa ser recusado mesmo assim.
    const assinado = assinar({ exp: 0 } as { exp: number }, SEGREDO)
    expect(verificar(`${corpo}.${assinado.split('.')[1]}`, SEGREDO)).toBeNull()
  })
})

describe('token cifrado', () => {
  it('ida e volta preserva os dados, que não aparecem em claro', () => {
    const token = cifrar({ token: 'segredo-central', exp: daquiA(60) }, SEGREDO)
    expect(token).not.toContain('segredo-central')
    expect(decifrar<{ token: string; exp: number }>(token, SEGREDO)?.token).toBe('segredo-central')
  })

  it('recusa conteúdo alterado, tag truncada, outro segredo e token vencido', () => {
    const token = cifrar({ token: 'x', exp: daquiA(60) }, SEGREDO)
    const [iv, corpo, tag] = token.split('.')
    const alterado = Buffer.from(corpo, 'base64url')
    alterado[0] ^= 1
    expect(decifrar(`${iv}.${alterado.toString('base64url')}.${tag}`, SEGREDO)).toBeNull()
    expect(decifrar(`${iv}.${corpo}.${tag.slice(0, 8)}`, SEGREDO)).toBeNull()
    expect(decifrar(token, `${SEGREDO}-outro`)).toBeNull()
    expect(decifrar(cifrar({ token: 'x', exp: daquiA(-1) }, SEGREDO), SEGREDO)).toBeNull()
  })

  it('não aceita um token assinado (só assinado, não cifrado)', () => {
    expect(decifrar(assinar({ token: 'x', exp: daquiA(60) }, SEGREDO), SEGREDO)).toBeNull()
  })
})
