import { describe, expect, it } from 'vitest'
import {
  capFromConfig,
  parseImageGenConfig,
  isImageGenModel,
  DEFAULT_IMAGE_GEN_CONFIG,
  DEFAULT_IMAGE_GEN_CAP_BY_ROLE,
  DEFAULT_IMAGE_MODEL,
  NANO_BANANA_2_MODEL,
  IMAGE_GEN_MODELS,
  IMAGE_MODEL_CAPABILITIES,
  parseImageGenByModel,
  readImageGenByModel,
  resolveImageModelSettings,
  type ImageGenByModel,
  type ImageGenCapByRole,
} from '@/domain/image-gen-config'

/**
 * Config da geração de imagem (#134) — PURO. `capFromConfig` resolve o teto por papel (null=∞,
 * fail-closed) e `parseImageGenConfig` valida a entrada do PUT do admin. Migrou de capForRole (#132).
 */

describe('capFromConfig — teto por papel a partir da config', () => {
  const caps: ImageGenCapByRole = { usuario: 3, curador: 5, admin: null }

  it('papel com número ⇒ o número; null ⇒ Infinity (ilimitado)', () => {
    expect(capFromConfig(caps, 'usuario')).toBe(3)
    expect(capFromConfig(caps, 'curador')).toBe(5)
    expect(capFromConfig(caps, 'admin')).toBe(Infinity)
  })

  it('papel null/desconhecido ⇒ fail-closed no teto de usuario', () => {
    expect(capFromConfig(caps, null)).toBe(3)
  })

  it('teto 0 (papel zerado) é repassado como 0 (decideImageQuota o lê como bloqueado)', () => {
    expect(capFromConfig({ usuario: 0, curador: 5, admin: null }, 'usuario')).toBe(0)
  })

  it('defaults espelham os fixos da #132 (usuario 3, curador 5, admin ∞)', () => {
    expect(capFromConfig(DEFAULT_IMAGE_GEN_CAP_BY_ROLE, 'usuario')).toBe(3)
    expect(capFromConfig(DEFAULT_IMAGE_GEN_CAP_BY_ROLE, 'curador')).toBe(5)
    expect(capFromConfig(DEFAULT_IMAGE_GEN_CAP_BY_ROLE, 'admin')).toBe(Infinity)
  })
})

describe('capFromConfig — eixo plan (#466, scaffold flag-off)', () => {
  const caps: ImageGenCapByRole = { usuario: 3, curador: 5, admin: null }
  const proCaps: ImageGenCapByRole = { usuario: 30, curador: 50, admin: null }

  it('PARIDADE: sem plano (default free) ⇒ BYTE-IDÊNTICO à resolução por papel de hoje', () => {
    expect(capFromConfig(caps, 'usuario')).toBe(capFromConfig(caps, 'usuario', 'free'))
    expect(capFromConfig(caps, 'curador', 'free')).toBe(5)
    expect(capFromConfig(caps, 'admin', 'free')).toBe(Infinity)
    expect(capFromConfig(caps, null, 'free')).toBe(3)
  })

  it('plan=pro SEM proCaps ⇒ cai no teto free (não muda nada agora)', () => {
    expect(capFromConfig(caps, 'usuario', 'pro')).toBe(3)
  })

  it('plan=pro COM proCaps ⇒ pega o teto pro (Fase 2 configura)', () => {
    expect(capFromConfig(caps, 'usuario', 'pro', proCaps)).toBe(30)
    expect(capFromConfig(caps, 'curador', 'pro', proCaps)).toBe(50)
    expect(capFromConfig(caps, 'admin', 'pro', proCaps)).toBe(Infinity)
  })

  it('plan=free IGNORA proCaps mesmo se passado', () => {
    expect(capFromConfig(caps, 'usuario', 'free', proCaps)).toBe(3)
  })
})

describe('isImageGenModel — allowlist', () => {
  it('aceita o default; rejeita desconhecido/não-string', () => {
    expect(isImageGenModel(DEFAULT_IMAGE_MODEL)).toBe(true)
    expect(DEFAULT_IMAGE_MODEL).toBe('gemini-nano-banana-3') // ADR-0065
    expect(isImageGenModel(NANO_BANANA_2_MODEL)).toBe(true) // segue selecionável
    expect(isImageGenModel('gpt-image-1')).toBe(false)
    expect(isImageGenModel(123)).toBe(false)
    expect(isImageGenModel(null)).toBe(false)
  })
})

describe('parseImageGenConfig — validação do PUT', () => {
  const valid = {
    enabled: true,
    model: DEFAULT_IMAGE_MODEL,
    dailyCapByRole: { usuario: 2, curador: 4, admin: null },
  }

  it('objeto válido ⇒ ok com o valor normalizado', () => {
    const r = parseImageGenConfig(valid)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value).toEqual({
        enabled: true,
        model: DEFAULT_IMAGE_MODEL,
        dailyCapByRole: { usuario: 2, curador: 4, admin: null },
      })
    }
  })

  it('default config passa a própria validação (round-trip)', () => {
    const r = parseImageGenConfig(DEFAULT_IMAGE_GEN_CONFIG)
    expect(r.ok).toBe(true)
  })

  it('teto 0 é válido (zera o papel)', () => {
    expect(parseImageGenConfig({ ...valid, dailyCapByRole: { usuario: 0, curador: 4, admin: null } }).ok).toBe(true)
  })

  it('rejeita enabled não-boolean', () => {
    expect(parseImageGenConfig({ ...valid, enabled: 'sim' }).ok).toBe(false)
  })

  it('rejeita modelo fora da allowlist', () => {
    expect(parseImageGenConfig({ ...valid, model: 'gpt-image-1' }).ok).toBe(false)
  })

  it('rejeita teto negativo / float / NaN / string', () => {
    expect(parseImageGenConfig({ ...valid, dailyCapByRole: { usuario: -1, curador: 4, admin: null } }).ok).toBe(false)
    expect(parseImageGenConfig({ ...valid, dailyCapByRole: { usuario: 2.5, curador: 4, admin: null } }).ok).toBe(false)
    expect(parseImageGenConfig({ ...valid, dailyCapByRole: { usuario: '3', curador: 4, admin: null } }).ok).toBe(false)
  })

  it('rejeita papel faltante ou chave estranha', () => {
    expect(parseImageGenConfig({ ...valid, dailyCapByRole: { usuario: 2, curador: 4 } }).ok).toBe(false)
    expect(parseImageGenConfig({ ...valid, dailyCapByRole: { usuario: 2, curador: 4, admin: null, root: 9 } }).ok).toBe(false)
  })

  it('rejeita não-objeto / null / array', () => {
    expect(parseImageGenConfig(null).ok).toBe(false)
    expect(parseImageGenConfig('x').ok).toBe(false)
    expect(parseImageGenConfig([valid]).ok).toBe(false)
    expect(parseImageGenConfig({ ...valid, dailyCapByRole: [3, 5, null] }).ok).toBe(false)
  })
})

describe('ADR-0064 — thinking e tamanho por modelo', () => {
  it('resolve: salvo válido vence; sem entrada ou fora do que o modelo aceita ⇒ defaults do modelo', () => {
    expect(resolveImageModelSettings('gemini-nano-banana-3', {})).toEqual({ thinking: 'medium', size: '1K' })
    expect(resolveImageModelSettings(NANO_BANANA_2_MODEL, undefined)).toEqual({ thinking: 'minimal', size: '1K' })
    expect(
      resolveImageModelSettings('gemini-nano-banana-3', { 'gemini-nano-banana-3': { thinking: 'minimal', size: '2K' } }),
    ).toEqual({ thinking: 'minimal', size: '2K' })
    // NB2 não aceita `medium` (um valor salvo que deixou de valer cai no default).
    expect(
      resolveImageModelSettings(NANO_BANANA_2_MODEL, {
        [NANO_BANANA_2_MODEL]: { thinking: 'medium', size: '1K' },
      } as unknown as ImageGenByModel),
    ).toEqual({ thinking: 'minimal', size: '1K' })
  })

  it('parse (PUT) é estrito; read (banco) descarta só o que não vale', () => {
    const ok = { 'gemini-nano-banana-3': { thinking: 'high', size: '2K' }, [NANO_BANANA_2_MODEL]: { thinking: 'high', size: '512' } }
    expect(parseImageGenByModel(ok)).toEqual(ok)
    expect(parseImageGenByModel({})).toEqual({})
    expect(parseImageGenByModel({ 'gemini-nano-banana-3': { thinking: 'high', size: '512' } })).toBeNull()
    expect(parseImageGenByModel({ 'gpt-image-1': { thinking: 'high', size: '1K' } })).toBeNull()
    expect(parseImageGenByModel([])).toBeNull()
    expect(
      readImageGenByModel({ ...ok, 'gpt-image-1': { thinking: 'high', size: '1K' }, [NANO_BANANA_2_MODEL]: { thinking: 'medium' } }),
    ).toEqual({ 'gemini-nano-banana-3': { thinking: 'high', size: '2K' } })
    expect(readImageGenByModel(null)).toEqual({})
  })

  it('parseImageGenConfig: byModel opcional; inválido ⇒ falha', () => {
    const base = { enabled: true, model: NANO_BANANA_2_MODEL, dailyCapByRole: { usuario: 1, curador: 2, admin: null } }
    const sem = parseImageGenConfig(base)
    expect(sem.ok && 'byModel' in sem.value).toBe(false)
    const com = parseImageGenConfig({ ...base, byModel: { [NANO_BANANA_2_MODEL]: { thinking: 'high', size: '2K' } } })
    expect(com.ok && com.value.byModel).toEqual({ [NANO_BANANA_2_MODEL]: { thinking: 'high', size: '2K' } })
    expect(parseImageGenConfig({ ...base, byModel: { [NANO_BANANA_2_MODEL]: { thinking: 'xhigh', size: '1K' } } }).ok).toBe(false)
  })

  it('todo modelo da allowlist tem capacidades com defaults dentro delas', () => {
    for (const mdl of IMAGE_GEN_MODELS) {
      const caps = IMAGE_MODEL_CAPABILITIES[mdl]
      expect(caps.thinking).toContain(caps.defaults.thinking)
      expect(caps.sizes).toContain(caps.defaults.size)
    }
  })
})
