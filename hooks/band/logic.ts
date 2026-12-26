// Logique pure, testée par logic.test.ts (node --test).

export type Limit = { kind: string; percentUsed: number; resetsAt?: string }
export type Usage = {
  context?: { tokens?: number; window?: number; percent?: number }
  rateLimits?: Limit[]
  cost?: { usd?: number }
  promptCache?: { isWarm?: boolean; expiresAt?: number; ttl?: string }
}

// « opus », « sonnet »… sont des noms courts : c'est la version de Claude Code qui décide du modèle derrière. Le plus récent d'abord,
// avec la version de Claude Code qui l'a apporté (https://code.claude.com/docs/en/model-config, « Version history »).
const RELEASES: Record<string, [since: string, name: string][]> = {
  opus: [['2.1.354', 'Opus 5.6'], ['', 'Opus 5.5']],
  sonnet: [['2.1.354', 'Sonnet 5.6'], ['', 'Sonnet 5.5']],
  haiku: [['', 'Haiku 5.5']],
  fable: [['', 'Fable 5.2']],
}
export const NEWEST_SINCE = '2.1.354' // la plus haute version citée ci-dessus : en dessous, le menu dit de mettre Claude Code à jour
const num = (v: string) => v.split(/[.-]/).slice(0, 3).map(n => Number(n) || 0)
export function olderThan(version: string, than: string): boolean {
  const [a, b] = [num(version), num(than)]
  const i = a.findIndex((n, k) => n !== b[k])
  return i >= 0 && a[i]! < b[i]!
}
const versionOf = (name: string) => { const r = / (\d+)\.(\d+)$/.exec(name); return r ? Number(r[1]) * 100 + Number(r[2]) : 0 }
const familyOf = (name: string) => name.split(' ')[0]!.toLowerCase()
// Le nom complet derrière chaque nom court. `live` : le modèle de la session ; plus récent que la liste, il la corrige (Claude Code a avancé, pas nous).
// Version inconnue : les plus récents.
export function aliasNames(version = '', live = ''): Record<string, string> {
  return Object.fromEntries(Object.entries(RELEASES).map(([id, list]) => {
    const name = (list.find(([since]) => since === '' || version === '' || !olderThan(version, since)) ?? list[0]!)[1]
    return [id, familyOf(live) === id && versionOf(live) > versionOf(name) ? live : name]
  }))
}

// "opus" -> "Opus 5.6" (réglage `advisorModel`) ; un id complet passe par modelName ; off/absent -> "".
export function advisorName(setting: unknown, names: Record<string, string> = aliasNames()): string {
  if (typeof setting !== 'string' || setting === '' || setting === 'off') return ''
  return names[setting.toLowerCase()] ?? modelName(setting)
}

// Un advisor moins fort que le modèle principal est ignoré par Claude Code (https://code.claude.com/docs/en/advisor, « Choose an advisor model »).
const RANKS = ['haiku', 'sonnet', 'opus', 'fable']
export const advisorIgnored = (advisor: string, main: string): boolean =>
  versionOf(main) >= 500 && RANKS.includes(familyOf(advisor)) && RANKS.indexOf(familyOf(advisor)) < RANKS.indexOf(familyOf(main))

// Ce que /advisor accepte, dans l'ordre des boutons.
export const ADVISORS = ['off', 'sonnet', 'opus', 'fable'] as const
export const advisorId = (setting: unknown) => (typeof setting === 'string' && setting !== '' ? setting.toLowerCase() : 'off')

// 194332 -> "194k", 1000000 -> "1M", 950 -> "950".
export function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`
  return String(Math.round(n))
}

export const fmtCost = (usd: number | undefined) => (usd === undefined ? '' : `$${usd.toFixed(2)}`)

// Effort du modèle, lu dans settings.modelSettings[<id>].effortLevel. Absent : "medium", le défaut documenté des modèles 5.x.
export function effortOf(settings: unknown, modelId: unknown): string {
  const id = typeof modelId === 'string' ? modelId : ''
  const level = (settings as { modelSettings?: Record<string, { effortLevel?: unknown }> } | null)?.modelSettings?.[id]?.effortLevel
  if (typeof level === 'string' && level !== '') return level.toLowerCase()
  return /^claude-(opus|sonnet|haiku|fable)-5/.test(id) ? 'medium' : ''
}

export const effortLabel = (level: string) => (level === 'xhigh' ? 'XHigh' : level.charAt(0).toUpperCase() + level.slice(1))

// Du froid au chaud : plus l'effort monte, plus la couleur chauffe (tous lisibles sur fond sombre).
const EFFORT_COLORS: Record<string, string> = { low: '#7dd3fc', medium: '#86efac', high: '#fde047', xhigh: '#fb923c', max: '#f43f5e' }
export const effortColor = (level: string): string | undefined => EFFORT_COLORS[level]

// Repères de compactage. Doc (model-config) : les modèles 1M natifs compactent seuls "near 400K", soit ≈367K tokens.
// Aucun pourcentage officiel ailleurs : sur une fenêtre plus petite on ne dit rien.
export function compactLevel(tokens: number | undefined, window: number | undefined): 'ok' | 'soon' | 'now' {
  if (tokens === undefined || !window || window < 1_000_000) return 'ok'
  return tokens >= 367_000 ? 'now' : tokens >= 300_000 ? 'soon' : 'ok'
}

// Cache de prompt : à chaque message, Claude relit toute la conversation. Tant que le cache est actif (1 h sur abonnement),
// cette relecture coûte une fraction du prix ; une fois expiré, le message suivant la refacture en entier.
export function cacheState(c: Usage['promptCache'], now: number): { warm: boolean; left: string } | null {
  if (!c || c.expiresAt === undefined) return null
  const min = Math.floor((c.expiresAt - now) / 60000)
  return min > 0 ? { warm: true, left: min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min}min` } : { warm: false, left: '' }
}

// "claude-opus-5-5" -> "Opus 5.5" ; un objet { id } ou { displayName } est accepté.
export function modelName(m: unknown): string {
  const o = (m ?? {}) as { displayName?: string; display_name?: string; id?: string }
  const id = typeof m === 'string' ? m : o.displayName ?? o.display_name ?? o.id ?? ''
  const r = /claude-([a-z]+)-(\d+)-(\d+)/i.exec(id)
  return r ? `${r[1]!.charAt(0).toUpperCase()}${r[1]!.slice(1)} ${r[2]}.${r[3]}` : id
}

// Contexte en % calculé sur tokens/window : null tant qu'aucune requête n'est partie.
export function contextPct(u: Usage | null): number | null {
  const c = u?.context
  if (!c?.window || c.tokens === undefined) return null
  return clamp((c.tokens / c.window) * 100)
}

export const limitOf = (u: Usage | null, kind: string) => u?.rateLimits?.find(l => l.kind === kind)

export const clamp = (p: number) => Math.max(0, Math.min(100, p))

// Couleurs des barres de chargement (hexadécimal : le moteur accepte #rrggbb). Le choix se fait dans « apparence ».
export type Palette = { label: string; ok: string; warn: string; crit: string; empty: string }
export const PALETTES: Record<string, Palette> = {
  feu: { label: 'Feu', ok: '#4ade80', warn: '#fbbf24', crit: '#f87171', empty: '#475569' },
  neon: { label: 'Néon', ok: '#22d3ee', warn: '#c084fc', crit: '#f472b6', empty: '#334155' },
  graphite: { label: 'Graphite', ok: '#cbd5e1', warn: '#fb923c', crit: '#E3121B', empty: '#3f4650' },
  ocean: { label: 'Océan', ok: '#60a5fa', warn: '#38bdf8', crit: '#818cf8', empty: '#334155' },
  coucher: { label: 'Couchant', ok: '#fcd34d', warn: '#fb923c', crit: '#e11d48', empty: '#44403c' },
  pastel: { label: 'Pastel', ok: '#a7f3d0', warn: '#fde68a', crit: '#fca5a5', empty: '#3f3f46' },
  foret: { label: 'Forêt', ok: '#86efac', warn: '#a3e635', crit: '#f59e0b', empty: '#2f3b2f' },
  matrix: { label: 'Matrix', ok: '#22c55e', warn: '#84cc16', crit: '#facc15', empty: '#14532d' },
  glace: { label: 'Glace', ok: '#e0f2fe', warn: '#7dd3fc', crit: '#3b82f6', empty: '#334155' },
  rose: { label: 'Rose', ok: '#f9a8d4', warn: '#f472b6', crit: '#db2777', empty: '#4a3044' },
  mono: { label: 'Mono', ok: '#e5e7eb', warn: '#9ca3af', crit: '#ffffff', empty: '#374151' },
  // Lisible pour les daltoniens (rouge/vert) : bleu -> jaune -> orange.
  lisible: { label: 'Lisible', ok: '#60a5fa', warn: '#fbbf24', crit: '#f97316', empty: '#475569' },
}
export const paletteOf = (id: unknown): Palette => PALETTES[typeof id === 'string' ? id : ''] ?? PALETTES.feu!

// Vert sous 50 %, orange jusqu'à 80 %, rouge au-delà : les seuils de la vidéo.
export const toneColor = (p: number, pal: Palette) => (p >= 80 ? pal.crit : p >= 50 ? pal.warn : pal.ok)

// 10 cases pleines/vides, comme la capture.
export function cells(p: number, width = 10, glyph = '■'): [string, string] {
  const full = Math.round((clamp(p) / 100) * width)
  return [glyph.repeat(full), glyph.repeat(width - full)]
}

// Temps avant réinitialisation : "4h21", "2j 3h", "12min".
export function timeLeft(resetsAt: string | undefined, now: number): string {
  if (!resetsAt) return ''
  const ms = Date.parse(resetsAt) - now
  if (!Number.isFinite(ms)) return ''
  const min = Math.max(0, Math.floor(ms / 60000))
  const h = Math.floor(min / 60)
  if (h >= 24) return `${Math.floor(h / 24)}j ${h % 24}h`
  return h > 0 ? `${h}h${String(min % 60).padStart(2, '0')}` : `${min}min`
}

export const baseName = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? path

// Lit la sortie de `git status --porcelain=v1 -b` : branche, nombre de fichiers modifiés, commits d'avance / de retard.
export function parseGit(out: string): { branch: string; dirty: number; ahead: number; behind: number } {
  const lines = out.split(/\r?\n/).filter(Boolean)
  const head = lines[0]?.startsWith('## ') ? lines[0].slice(3) : ''
  const name = head.replace(/^No commits yet on /, '').split('...')[0]!.split(' ')[0]!
  return {
    branch: name === 'HEAD' ? 'HEAD détachée' : name,
    dirty: lines.length - (head === '' ? 0 : 1),
    ahead: Number(/ahead (\d+)/.exec(head)?.[1] ?? 0),
    behind: Number(/behind (\d+)/.exec(head)?.[1] ?? 0),
  }
}

// L'usage le plus frais, sans perdre les limites 5 h / 7 j déjà connues quand il n'en porte pas encore
// (juste après /reload-plugins, l'usage n'a que le contexte jusqu'à la prochaine réponse de l'API).
type UsageLike = { rateLimits?: unknown[] } & Record<string, unknown>
export function withLimits<U extends UsageLike | null>(fresh: U, known: U): U {
  if (!fresh) return known
  return fresh.rateLimits && fresh.rateLimits.length > 0 ? fresh : ({ ...fresh, rateLimits: known?.rateLimits } as U)
}
