/**
 * Config da geração de imagem por IA — admin-configurável (issue #134, ADR-0017). PURO: tipos +
 * defaults + validação + resolução do teto. A fatia #132 deixou os defaults FIXOS (`image-quota.ts`:
 * `DAILY_IMAGE_GEN_CAP_BY_ROLE`/`capForRole`); #134 move a fonte para a config do admin
 * (singleton `app_config`) e passa os valores no lugar dos fixos. `decideImageQuota` já recebe o
 * `cap` por parâmetro — aqui só resolvemos o cap A PARTIR da config.
 *
 * Forma `imageGen { enabled, model, byModel, dailyCapByRole, sceneDirector }`:
 *  - `enabled`: liga/desliga a geração (desligada ⇒ a rota bloqueia, a UI esconde a ação).
 *  - `model`: modelo do gerador (allowlist EM CÓDIGO — muda mais rápido que migração; estática de
 *    propósito, ao contrário da lista viva do `default_model`, ADR-0033). Repassado ao seam `ImageGenerator`.
 *  - `dailyCapByRole`: teto diário por papel na janela 24h. `null` = ILIMITADO (admin ∞) — JSON não
 *    tem `Infinity`, então persistimos `null` no jsonb e mapeamos `null → Infinity` em `capFromConfig`.
 *  - `sceneDirector` (ADR-0044): liga/desliga o diretor de arte que escolhe o cenário de cada imagem.
 *  - `byModel` (ADR-0064): thinking e tamanho salvos por modelo; modelo sem entrada usa os defaults de
 *    `IMAGE_MODEL_CAPABILITIES` (a UI só grava o que difere do default, para um default novo valer).
 */

import { ROLES, type Role } from '@/domain/user'
import { DEFAULT_PLAN, type Plan } from '@/domain/plan'

/** Nano Banana 2 (ADR-0017). O Google o marcou como descontinuado em 2026-10-06, ainda sem data de desligamento. */
export const NANO_BANANA_2_MODEL = 'gemini-3.1-flash-image'

/** Nano Banana 3 (Google, dez/2026, ADR-0063): mesmo provedor, mesma chave e mesmo `:generateContent`. */
export const NANO_BANANA_3_MODEL = 'gemini-nano-banana-3'

/**
 * Modelo default do gerador (Nano Banana 3 desde a ADR-0065). Definido AQUI (domínio) — fonte única; o seam
 * `image-generator.ts` (server) o importa daqui (direção de camada correta: server depende de domínio).
 */
export const DEFAULT_IMAGE_MODEL = NANO_BANANA_3_MODEL

/**
 * Allowlist de modelos de imagem (EM CÓDIGO, não enum de banco; o `default_model` de texto usa a lista
 * viva da Anthropic, ADR-0033). Novos modelos entram aqui sem migração; o admin escolhe na aba IA. O
 * default é também o default da coluna `image_gen_model` (trocar pede migração); o modelo já salvo no
 * `app_config` é escolha do admin, e o deploy não mexe nele.
 */
export const IMAGE_GEN_MODELS = [NANO_BANANA_3_MODEL, NANO_BANANA_2_MODEL] as const
export type ImageGenModel = (typeof IMAGE_GEN_MODELS)[number]

export function isImageGenModel(v: unknown): v is ImageGenModel {
  return typeof v === 'string' && (IMAGE_GEN_MODELS as readonly string[]).includes(v)
}

/**
 * Ajustes por modelo de imagem (ADR-0064): nível de raciocínio (thinking) e tamanho da imagem. Cada modelo
 * aceita um conjunto próprio (Google, 2026-12-14): o Nano Banana 2 só MINIMAL/HIGH (default MINIMAL); o Nano
 * Banana 3 MINIMAL/MEDIUM/HIGH (default MEDIUM; não desliga). Tamanhos ficam em 512/1K/2K: 4K e 8K passam do
 * teto de 25 MB de leitura do blob (derivados WebP) e custam 2 a 10 vezes mais.
 */
export const IMAGE_THINKING_LEVELS = ['minimal', 'medium', 'high'] as const
export type ImageThinkingLevel = (typeof IMAGE_THINKING_LEVELS)[number]

export const IMAGE_SIZES = ['512', '1K', '2K'] as const
export type ImageSize = (typeof IMAGE_SIZES)[number]

export type ImageModelSettings = { thinking: ImageThinkingLevel; size: ImageSize }

export type ImageModelCapabilities = {
  thinking: readonly ImageThinkingLevel[]
  sizes: readonly ImageSize[]
  defaults: ImageModelSettings
}

/** O que cada modelo aceita e o default (o do próprio Google para o thinking; 1K para o tamanho). */
export const IMAGE_MODEL_CAPABILITIES: Record<ImageGenModel, ImageModelCapabilities> = {
  [NANO_BANANA_2_MODEL]: {
    thinking: ['minimal', 'high'],
    sizes: ['512', '1K', '2K'],
    defaults: { thinking: 'minimal', size: '1K' },
  },
  [NANO_BANANA_3_MODEL]: {
    thinking: ['minimal', 'medium', 'high'],
    sizes: ['1K', '2K'],
    defaults: { thinking: 'medium', size: '1K' },
  },
}

/** Ajustes salvos por modelo. Modelo sem entrada usa os defaults dele. */
export type ImageGenByModel = Partial<Record<ImageGenModel, ImageModelSettings>>

/** Os ajustes de um modelo cabem no que ele aceita? */
function settingsFit(model: ImageGenModel, v: unknown): v is ImageModelSettings {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const o = v as Record<string, unknown>
  if (Object.keys(o).some((k) => k !== 'thinking' && k !== 'size')) return false
  const caps = IMAGE_MODEL_CAPABILITIES[model]
  return (
    typeof o.thinking === 'string' &&
    (caps.thinking as readonly string[]).includes(o.thinking) &&
    typeof o.size === 'string' &&
    (caps.sizes as readonly string[]).includes(o.size)
  )
}

/** Ajustes efetivos do modelo: os salvos, se ainda cabem no que ele aceita; senão os defaults. PURO. */
export function resolveImageModelSettings(model: ImageGenModel, byModel: ImageGenByModel | undefined): ImageModelSettings {
  const saved = byModel?.[model]
  return settingsFit(model, saved) ? { thinking: saved.thinking, size: saved.size } : { ...IMAGE_MODEL_CAPABILITIES[model].defaults }
}

/**
 * Valida o `byModel` cru (PUT do admin). Contrato fechado: cada chave é um modelo da allowlist e cada valor cabe
 * no que o modelo aceita. Qualquer desvio ⇒ `null` (400).
 */
export function parseImageGenByModel(raw: unknown): ImageGenByModel | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const out: ImageGenByModel = {}
  for (const [key, value] of Object.entries(raw)) {
    if (!isImageGenModel(key) || !settingsFit(key, value)) return null
    out[key] = { thinking: value.thinking, size: value.size }
  }
  return out
}

/**
 * Leitura TOLERANTE do jsonb salvo (o banco pode guardar um modelo que saiu da allowlist ou um valor que o modelo
 * deixou de aceitar): fica só o que ainda vale; o resto cai no default na hora de usar. Nunca lança.
 */
export function readImageGenByModel(raw: unknown): ImageGenByModel {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const out: ImageGenByModel = {}
  for (const [key, value] of Object.entries(raw)) {
    if (isImageGenModel(key) && settingsFit(key, value)) out[key] = { thinking: value.thinking, size: value.size }
  }
  return out
}

/** Teto diário por papel. `null` = ilimitado (mapeado a `Infinity` em `capFromConfig`). */
export type ImageGenCapByRole = Record<Role, number | null>

/** Defaults FIXOS (mesmos números de `DAILY_IMAGE_GEN_CAP_BY_ROLE` da #132; admin ilimitado = null). */
export const DEFAULT_IMAGE_GEN_CAP_BY_ROLE: ImageGenCapByRole = {
  usuario: 3,
  curador: 5,
  admin: null,
}

export type ImageGenConfig = {
  enabled: boolean
  model: ImageGenModel
  /** ADR-0064: thinking e tamanho salvos por modelo (cada modelo guarda os seus). */
  byModel: ImageGenByModel
  dailyCapByRole: ImageGenCapByRole
  /**
   * ADR-0044: o diretor de arte (tarefa `imageScene`) escolhe o cenário de cada imagem. Desligado ⇒ só
   * as regras de reserva (categoria + cozinha), sem chamada extra. Default ligado.
   */
  sceneDirector: boolean
}

/** Config default (geração LIGADA, modelo default, tetos fixos da #132) — usada quando não há linha. */
export const DEFAULT_IMAGE_GEN_CONFIG: ImageGenConfig = {
  enabled: true,
  model: DEFAULT_IMAGE_MODEL,
  byModel: {},
  dailyCapByRole: DEFAULT_IMAGE_GEN_CAP_BY_ROLE,
  sceneDirector: true,
}

/**
 * Teto numérico para um papel A PARTIR da config. `null` (papel ilimitado, p.ex. admin) ⇒ `Infinity`
 * (que `decideImageQuota` lê como "sempre permite"). `role` null/desconhecido (não deveria ocorrer
 * pós-requireSession) ⇒ FAIL-CLOSED no teto de `usuario` (nunca libera geração paga sem papel claro).
 * Espelha a semântica de `capForRole` (#132), mas lendo da config.
 *
 * EIXO `plan` (#466, scaffold flag-off): considera o plano comercial ALÉM do papel. Default
 * (`plan='free'` OU sem `proCaps`) ⇒ BYTE-IDÊNTICO ao de hoje (tabela `caps`). Só `plan==='pro'` COM
 * `proCaps` (Fase 2) puxa o teto `pro`. NÃO ativa cobrança nem muda teto efetivo agora.
 */
export function capFromConfig(
  caps: ImageGenCapByRole,
  role: Role | null,
  plan: Plan = DEFAULT_PLAN,
  proCaps?: ImageGenCapByRole | null,
): number {
  const table = plan === 'pro' && proCaps != null ? proCaps : caps
  const raw = role != null ? table[role] : table.usuario
  return raw == null ? Infinity : raw
}

/**
 * Valida um teto por papel cru (entrada do PUT do admin). Exige um objeto com EXATAMENTE os papéis
 * conhecidos, cada valor `null` (ilimitado) ou um INTEIRO ≥ 0 (0 = bloqueia aquele papel; o futuro
 * permite zerar). Rejeita float/negativo/NaN/chave estranha. Sem `as`: estreita por checagem.
 *
 * EXPORTADA (Fase 2 de billing): a `proCaps.imageGen` (tabela `pro` do teto de imagem) reusa ESTE
 * validador — mesma disciplina de `parseRecipeGenCapByRole`/`parseExtractionCapByRole`, fonte ÚNICA.
 */
export function parseImageGenCapByRole(raw: unknown): ImageGenCapByRole | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const entries = raw as Record<string, unknown>
  // Nenhuma chave estranha (contrato fechado: exatamente os papéis conhecidos).
  for (const key of Object.keys(entries)) {
    if (!(ROLES as readonly string[]).includes(key)) return null
  }
  const out = {} as ImageGenCapByRole
  for (const role of ROLES) {
    const v = entries[role]
    if (v === null) {
      out[role] = null
    } else if (typeof v === 'number' && Number.isInteger(v) && v >= 0) {
      out[role] = v
    } else {
      return null
    }
  }
  return out
}

/** Valor do PUT: os 3 campos de sempre + `sceneDirector` e `byModel` OPCIONAIS (ausente ⇒ a coluna não muda). */
export type ImageGenConfigUpdate = Omit<ImageGenConfig, 'sceneDirector' | 'byModel'> & {
  sceneDirector?: boolean
  byModel?: ImageGenByModel
}

export type ImageGenConfigParse =
  | { ok: true; value: ImageGenConfigUpdate }
  | { ok: false }

/**
 * Valida o objeto `imageGen` cru do PUT (substituição COMPLETA dos 3 campos — a UI sempre os envia).
 * `enabled` boolean; `model` na allowlist; `dailyCapByRole` válido; `sceneDirector` (ADR-0044) opcional,
 * mas boolean quando presente. Qualquer desvio ⇒ `{ ok: false }` (o route mapeia a 400). PURO.
 */
export function parseImageGenConfig(raw: unknown): ImageGenConfigParse {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false }
  const obj = raw as {
    enabled?: unknown
    model?: unknown
    dailyCapByRole?: unknown
    sceneDirector?: unknown
    byModel?: unknown
  }
  if (typeof obj.enabled !== 'boolean') return { ok: false }
  if (!isImageGenModel(obj.model)) return { ok: false }
  const caps = parseImageGenCapByRole(obj.dailyCapByRole)
  if (caps === null) return { ok: false }
  if (obj.sceneDirector !== undefined && typeof obj.sceneDirector !== 'boolean') return { ok: false }
  const byModel = obj.byModel === undefined ? undefined : parseImageGenByModel(obj.byModel)
  if (byModel === null) return { ok: false }
  return {
    ok: true,
    value: {
      enabled: obj.enabled,
      model: obj.model,
      dailyCapByRole: caps,
      ...(obj.sceneDirector !== undefined ? { sceneDirector: obj.sceneDirector } : {}),
      ...(byModel !== undefined ? { byModel } : {}),
    },
  }
}
