// L'équipe : les sous-agents de la session, un petit personnage en pixels chacun. Logique pure, testée par logic.check.ts.
// Deux sources : `$.agent.list()` (qui, depuis quand, tokens, dossier) et les évènements `tool.call` de chaque agent (ce qu'il fait là, sur quoi).
import { taskOf } from './avatar.ts'
import type { Task } from './avatar.ts'

// Une action : le texte français à traduire (« Lit {0} ») et ce sur quoi elle porte (chemin, commande, recherche).
export type Act = { label: string; what: string; tool: string }
export type AgentLike = {
  id: string; type: string; description: string; status: string; startTime: number; cwd: string
  parentId?: string; model?: string; contextWindowSize?: number; tokenCount: number; cost?: { usd: number }
}
// info : absent tant que `$.agent.list()` n'a pas nommé l'agent. acts : la plus récente d'abord. busy : outils en cours.
export type Member = { info: AgentLike | null; busy: number; tools: number; errors: number; endedAt: number; acts: Act[] }
export type Crew = Record<string, Member>
export type CrewState = 'work' | 'think' | 'wait' | 'done' | 'fail'
export type CrewRow = Member & { id: string; info: AgentLike; state: CrewState }

const EMPTY: Member = { info: null, busy: 0, tools: 0, errors: 0, endedAt: 0, acts: [] }
const ENDED = ['completed', 'failed', 'killed']
// Un agent qui a fini reste visible une minute, le temps de voir son résultat.
export const KEEP_MS = 60_000

export const ACT_LABELS = {
  read: 'Lit {0}', write: 'Écrit {0}', find: 'Cherche {0}', run: 'Lance {0}', web: 'Web : {0}', team: 'Délègue {0}', other: 'Utilise {0}',
} as const

// L'outil appelé -> ce qu'on en dit. `e` est l'évènement tool.call : les arguments de l'outil sont ses champs.
export function actOf(e: Record<string, unknown>): Act {
  const tool = String(e.tool ?? '')
  const first = (...keys: string[]) => String(keys.map(k => e[k]).find(v => typeof v === 'string' && v !== '') ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const act = (label: string, what: string): Act => ({ label, what: what || tool, tool })
  if (tool === 'Read') return act(ACT_LABELS.read, first('file_path'))
  if (/^(Edit|Write|NotebookEdit)$/.test(tool)) return act(ACT_LABELS.write, first('file_path', 'notebook_path'))
  if (tool === 'Grep' || tool === 'Glob') return act(ACT_LABELS.find, first('pattern'))
  if (tool === 'Bash' || tool === 'PowerShell') return act(ACT_LABELS.run, first('description', 'command'))
  if (tool === 'WebFetch' || tool === 'WebSearch') return act(ACT_LABELS.web, first('query', 'url').replace(/^https?:\/\/(www\.)?/, ''))
  if (tool === 'Agent' || tool === 'Task') return act(ACT_LABELS.team, first('description'))
  return act(ACT_LABELS.other, tool.replace(/^mcp__/, '').replace(/__/g, ' · '))
}

const change = (crew: Crew, id: string, f: (m: Member) => Member): Crew => ({ ...crew, [id]: f(crew[id] ?? EMPTY) })
export const actStart = (crew: Crew, id: string, act: Act): Crew =>
  change(crew, id, m => ({ ...m, busy: m.busy + 1, tools: m.tools + 1, acts: [act, ...m.acts].slice(0, 4) }))
export const actEnd = (crew: Crew, id: string, failed: boolean): Crew =>
  crew[id] ? change(crew, id, m => ({ ...m, busy: Math.max(0, m.busy - 1), errors: m.errors + (failed ? 1 : 0) })) : crew

// Met l'équipe à jour avec la liste de Claude Code ; note l'heure de fin, l'efface si l'agent reprend. Claude Code retire un agent de sa liste
// dès qu'il a fini : un agent connu qui n'y est plus est donc fini, et reste ici le temps de KEEP_MS. Un id jamais listé (agent interne) est oublié.
export function syncCrew(crew: Crew, agents: AgentLike[], now: number): Crew {
  const gone = Object.entries(crew).flatMap(([id, m]): [string, Member][] => {
    if (!m.info || agents.some(a => a.id === id) || (m.endedAt > 0 && now - m.endedAt >= KEEP_MS)) return []
    return [[id, { ...m, busy: 0, endedAt: m.endedAt || now, info: { ...m.info, status: ENDED.includes(m.info.status) ? m.info.status : 'completed' } }]]
  })
  return Object.fromEntries([...gone, ...agents.map((a): [string, Member] => {
    const old = crew[a.id] ?? EMPTY
    const ended = ENDED.includes(a.status)
    const info: AgentLike = {
      id: a.id, type: a.type, description: a.description, status: a.status, startTime: a.startTime, cwd: a.cwd, tokenCount: a.tokenCount,
      ...(a.parentId !== undefined && { parentId: a.parentId }), ...(a.model !== undefined && { model: a.model }),
      ...(a.contextWindowSize !== undefined && { contextWindowSize: a.contextWindowSize }), ...(a.cost !== undefined && { cost: { usd: a.cost.usd } }),
    }
    return [a.id, { ...old, info, busy: ended ? 0 : old.busy, endedAt: ended ? old.endedAt || now : 0 }]
  })])
}

// Les lignes à montrer : au travail d'abord (du plus ancien au plus récent), puis ceux qui viennent de finir.
export function crewRows(crew: Crew, now: number): CrewRow[] {
  return Object.entries(crew)
    .flatMap(([id, m]): CrewRow[] => {
      if (!m.info || m.info.status === 'idle') return [] // un coéquipier au repos ne travaille pas
      if (m.endedAt > 0 && now - m.endedAt >= KEEP_MS) return []
      const s = m.info.status
      const state: CrewState = s === 'completed' ? 'done' : ENDED.includes(s) ? 'fail' : m.busy > 0 ? 'work' : s === 'waiting' ? 'wait' : 'think'
      return [{ ...m, id, info: m.info, state }]
    })
    .sort((a, b) => Number(a.endedAt > 0) - Number(b.endedAt > 0) || a.info.startTime - b.info.startTime)
}
export const isActive = (r: CrewRow) => r.endedAt === 0

// Un chemin montré depuis le dossier de l'agent ; ailleurs, ses deux derniers morceaux. Une commande ou une recherche reste telle quelle.
export function shortPath(what: string, cwd: string): string {
  const p = what.split('\\').join('/')
  if (!/^([A-Za-z]:)?\//.test(p)) return what
  const base = `${cwd.split('\\').join('/').replace(/\/+$/, '')}/`
  if (cwd !== '' && p.toLowerCase().startsWith(base.toLowerCase())) return p.slice(base.length)
  const parts = p.split('/').filter(Boolean)
  return parts.length <= 2 ? p : `…/${parts.slice(-2).join('/')}`
}

export function fmtAge(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}min${String(s % 60).padStart(2, '0')}` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

// Une couleur par type d'agent : les types connus ont la leur, les autres en reçoivent une, toujours la même.
const TYPE_COLORS: Record<string, string> = { 'general-purpose': '#d97757', claude: '#d97757', Explore: '#4f9cf0', Plan: '#a77bf3', 'code-reviewer': '#3fb27f', 'test-engineer': '#e0a526' }
const SPARE = ['#e0679b', '#2fb3b3', '#8aa82f', '#c77dff', '#ef8354']
export const crewColor = (type: string): string =>
  TYPE_COLORS[type] ?? SPARE[[...type].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % SPARE.length]!

// Le personnage : un petit bloc à pattes sur une grille de 22 × 14 pixels. Au travail il trotte, avec son outil à côté
// (clavier, globe, loupe, terminal) ; il réfléchit en regardant autour, attend, dort une fois fini (coche), ou a les yeux en croix.
const px = (x: number, y: number, w: number, h: number, fill: string, inner = '') =>
  inner === '' ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}">${inner}</rect>`
const EYE = '#1b1b1f'
const TOOL: Record<Task, string> = {
  type: px(16, 9, 6, 3, '#9ca3af') + [17, 19].map(x => px(x, 10, 1, 1, EYE)).join('') + px(20, 10, 1, 1, '#fde047', '<animate attributeName="opacity" values="1;0" calcMode="discrete" dur="0.4s" repeatCount="indefinite"/>'),
  web: px(17, 6, 3, 5, '#38bdf8') + px(16, 7, 5, 3, '#38bdf8') + px(17, 7, 1, 2, '#4ade80') + px(19, 9, 1, 1, '#4ade80'),
  look: px(17, 5, 3, 1, '#9ca3af') + px(16, 6, 1, 3, '#9ca3af') + px(20, 6, 1, 3, '#9ca3af') + px(17, 9, 3, 1, '#9ca3af') + px(17, 6, 3, 3, '#bae6fd') + px(20, 10, 1, 1, '#9ca3af') + px(21, 11, 1, 1, '#9ca3af'),
  run: px(16, 6, 6, 5, '#374151') + px(17, 7, 1, 1, '#4ade80') + px(18, 8, 1, 1, '#4ade80') + px(19, 9, 2, 1, '#4ade80', '<animate attributeName="opacity" values="1;0" calcMode="discrete" dur="0.8s" repeatCount="indefinite"/>'),
  '': '',
}
export function crewSvg(state: CrewState, color: string, tool = ''): string {
  const move = (values: string, dur: string) => `<animateTransform attributeName="transform" type="translate" values="${values}" calcMode="discrete" dur="${dur}" repeatCount="indefinite"/>`
  const legs = (xs: number[], step: string) => `<g>${xs.map(x => px(x, 10, 1, 2, color)).join('')}${state === 'work' ? move(step, '0.4s') : ''}</g>`
  const eyes =
    state === 'done' ? px(4, 6, 2, 1, EYE) + px(10, 6, 2, 1, EYE)
    : state === 'fail' ? [4, 10].map(x => px(x, 4, 1, 1, EYE) + px(x + 2, 4, 1, 1, EYE) + px(x + 1, 5, 1, 1, EYE) + px(x, 6, 1, 1, EYE) + px(x + 2, 6, 1, 1, EYE)).join('')
    : `<g>${px(5, 4, 1, 3, EYE)}${px(10, 4, 1, 3, EYE)}${state === 'think' ? move('0 0;-1 0;0 0;1 0', '2.4s') : ''}<animate attributeName="opacity" values="1;1;1;1;1;1;1;1;1;0" calcMode="discrete" dur="3s" repeatCount="indefinite"/></g>`
  const side =
    state === 'work' ? TOOL[taskOf(tool)]
    : state === 'think' ? [16, 18, 20].map((x, i) => px(x, 3, 1, 1, '#9ca3af', `<animate attributeName="opacity" values="${[0, 1, 2, 3].map(k => (k > i ? 1 : 0)).join(';')}" calcMode="discrete" dur="1.6s" repeatCount="indefinite"/>`)).join('')
    : state === 'wait' ? px(17, 4, 4, 1, '#9ca3af') + px(18, 5, 2, 1, '#fbbf24') + px(18, 6, 2, 1, '#fbbf24') + px(17, 7, 4, 1, '#9ca3af')
    : state === 'done' ? px(16, 5, 1, 1, '#4ade80') + px(17, 6, 1, 1, '#4ade80') + px(18, 5, 1, 1, '#4ade80') + px(19, 4, 1, 1, '#4ade80') + px(20, 3, 1, 1, '#4ade80')
    : px(18, 3, 1, 3, '#f87171') + px(18, 7, 1, 1, '#f87171')
  const body = px(3, 2, 10, 8, color) + px(1, 5, 2, 2, color) + px(13, 5, 2, 2, color)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 14" shape-rendering="crispEdges">` +
    legs([4, 9], '0 0;0 -1') + legs([6, 11], '0 -1;0 0') + body + eyes + side + '</svg>'
}
