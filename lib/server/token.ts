import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Token assinado (HMAC-SHA256): `<dados em base64url>.<assinatura>`.
 *
 * Assinado, nao cifrado -- quem tem o cookie consegue ler o conteudo (nome,
 * e-mail, matricula do proprio usuario), mas nao consegue altera-lo sem o
 * segredo. Todo token carrega `exp` (segundos) e e recusado depois dele.
 */

function hmac(corpo: string, segredo: string): string {
  return createHmac('sha256', segredo).update(corpo).digest('base64url')
}

export function assinar(dados: { exp: number } & Record<string, unknown>, segredo: string): string {
  const corpo = Buffer.from(JSON.stringify(dados)).toString('base64url')
  return `${corpo}.${hmac(corpo, segredo)}`
}

export function verificar<T extends { exp: number }>(token: string | undefined, segredo: string): T | null {
  if (!token) return null
  const partes = token.split('.')
  if (partes.length !== 2) return null
  const [corpo, assinatura] = partes

  const esperada = Buffer.from(hmac(corpo, segredo))
  const recebida = Buffer.from(assinatura)
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return null

  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'))
    if (typeof dados?.exp !== 'number' || dados.exp * 1000 <= Date.now()) return null
    return dados as T
  } catch {
    return null
  }
}

/**
 * Token cifrado (AES-256-GCM): `<iv>.<dados cifrados>.<tag>`, em base64url.
 *
 * Para o que o navegador guarda mas nao pode ler -- os tokens de senha dos
 * Apps Princesa (docs/INTEGRACAO_USUARIOS.md §6-7 pedem que eles fiquem no
 * backend; aqui o cookie e so o envelope opaco). O GCM tambem autentica:
 * conteudo alterado e recusado. Mesma regra de `exp` do token assinado.
 */

const chaveCifra = (segredo: string) => createHash('sha256').update(`cifra:${segredo}`).digest()

export function cifrar(dados: { exp: number } & Record<string, unknown>, segredo: string): string {
  const iv = randomBytes(12)
  const cifra = createCipheriv('aes-256-gcm', chaveCifra(segredo), iv)
  const corpo = Buffer.concat([cifra.update(JSON.stringify(dados), 'utf8'), cifra.final()])
  return [iv, corpo, cifra.getAuthTag()].map((b) => b.toString('base64url')).join('.')
}

export function decifrar<T extends { exp: number }>(token: string | undefined, segredo: string): T | null {
  if (!token) return null
  const partes = token.split('.')
  if (partes.length !== 3) return null
  try {
    const [iv, corpo, tag] = partes.map((p) => Buffer.from(p, 'base64url'))
    // Tag curta enfraquece a autenticacao (o Node aceitaria): so a de 16 bytes.
    if (tag.length !== 16) return null
    const decifra = createDecipheriv('aes-256-gcm', chaveCifra(segredo), iv)
    decifra.setAuthTag(tag)
    const dados = JSON.parse(Buffer.concat([decifra.update(corpo), decifra.final()]).toString('utf8'))
    if (typeof dados?.exp !== 'number' || dados.exp * 1000 <= Date.now()) return null
    return dados as T
  } catch {
    return null
  }
}

export const agoraEmSegundos = () => Math.floor(Date.now() / 1000)
