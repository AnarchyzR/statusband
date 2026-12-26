import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { AVATARS, avatarOf, avatarSvg, calm, CHARS, customSvg, faceOf, MOOD_ALT, MOOD_LABEL, nextMood, still, TASK_LABEL, taskOf, GALLERY } from './avatar'
import type { Flags } from './avatar'
import { SLOTS, toggleWear, WARDROBE, wearOf } from './wardrobe'
import { BAR_STYLES, barGlyph, layoutOf, layoutPreview, LAYOUTS, PREVIEW_H, PREVIEW_W } from './previews'
import type { Mood, MoodEvent } from './avatar'
import { applyLook, BACKGROUNDS, FONTS, settingsPaths, restoreLook } from './look'
import type { Platform } from './look'
import type { Catalog, Snap } from './types'
import {
  ADVISORS, advisorId, advisorIgnored, advisorName, aliasNames, NEWEST_SINCE, olderThan, baseName, cacheState, cells, compactLevel, contextPct, effortColor, effortLabel, effortOf,
  fmtCost, fmtTokens, limitOf, modelName, withLimits, PALETTES, paletteOf, parseGit, timeLeft, toneColor,
} from './logic'
import type { Palette } from './logic'
import { langOf, tr } from './i18n'
import { actEnd, actOf, actStart, crewColor, crewRows, crewSvg, fmtAge, isActive, shortPath, syncCrew } from './crew'
import type { AgentLike, Crew, CrewRow } from './crew'
import { mediaArgv, mediaSvg, parseTrack } from './media'
import type { MediaCommand, Track } from './media'

const PANE = 'statusband-settings'
const EMPTY: Snap = { tried: false, usage: null, model: '', folder: '', branch: '', dirty: 0, ahead: 0, behind: 0 }
const snap = atom({ plugin: 'statusband', key: 'snap' } as const, EMPTY)
// menu : '' (aucun), 'pt', 'adv', 'cache', 'avatar' ou 'look' ; palette / avatar : ids choisis.
const ui = atom({ plugin: 'statusband', key: 'ui' } as const, { menu: '', palette: '', avatar: '', branches: [] as string[], collapsed: '', layout: '', scale: '', hidden: '?', prefs: {} as Record<string, string> })
// Début de la session (pour le widget « durée »).
const t0 = atom({ plugin: 'statusband', key: 't0' } as const, 0)
// Compteurs de la session pour les widgets : messages, outils, erreurs, durée du dernier tour.
const STATS0 = { turns: 0, tools: 0, errors: 0, streak: 0, turnStart: 0, lastTurnMs: 0 }
const stats = atom({ plugin: 'statusband', key: 'stats' } as const, STATS0)
const count = ($: EngineInterface, f: (x: typeof STATS0) => typeof STATS0) => update($, stats, x => f({ ...STATS0, ...x })).catch(() => undefined)
// Choix « pour cette session seulement » (/effort, /advisor) : ils n'écrivent pas settings.json, on les retient au passage de la commande.
const CHOSEN0 = { effort: '', advisor: '', caveman: '', model: '', ponytail: '' }
const chosen = atom({ plugin: 'statusband', key: 'chosen' } as const, CHOSEN0)
// Dernière sortie de chaque widget perso (lancés hors rendu : au début de session et après chaque tour).
const outputs = atom({ plugin: 'statusband', key: 'outputs' } as const, {} as Record<string, string>)
const mood = atom({ plugin: 'statusband', key: 'mood' } as const, { state: 'hello' as Mood, errors: 0 })
// Ce qu'il fait au travail, d'après le dernier outil : clavier, globe, loupe ou terminal ('' = l'étoile).
const task = atom({ plugin: 'statusband', key: 'task' } as const, '')
// Les sous-agents de la session (voir crew.ts).
const crew = atom({ plugin: 'statusband', key: 'crew' } as const, {} as Crew)
const setTask = ($: EngineInterface, v: string) => update($, task, () => v).catch(() => undefined)
const load = async ($: EngineInterface): Promise<Snap> => ({ ...EMPTY, ...(await read($, snap)) })

const LEVELS = ['off', 'lite', 'full', 'ultra']
const CHIP_STYLES = [['cadre', 'Encadrées'], ['carre', 'Carrées'], ['pastille', 'Pastilles'], ['discret', 'Discrètes'], ['separe', 'Séparées']] as const
const MODELS = ['sonnet', 'opus', 'haiku', 'fable']
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']
type Options = { readonly [field: string]: unknown }

// Windows sets USERPROFILE, not HOME.
const home = async ($: EngineInterface) => (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
const claudeDir = async ($: EngineInterface) => (await $.env.get('CLAUDE_CONFIG_DIR')) ?? `${await home($)}/.claude`

// Plugins : `claude plugin list --json` (source officielle, ~1,3 s) gardé 30 s ; sinon null et on lit settings.json.
type PlugInfo = { id: string; enabled: boolean; version?: string; scope?: string; installPath?: string; hasUserConfig?: boolean; requiredByOrganization?: boolean; errors?: string[]; notes?: string[] }
let plugCache: { at: number; list: PlugInfo[] | null } | null = null
async function pluginList($: EngineInterface, force = false): Promise<PlugInfo[] | null> {
  const now = await $.clock.now()
  if (!force && plugCache && now - plugCache.at < 30000) return plugCache.list
  const windows = (await $.env.get('APPDATA')) !== undefined
  let list: PlugInfo[] | null = null
  try {
    const done = await $.process.run(windows ? ['cmd', '/c', 'claude', 'plugin', 'list', '--json'] : ['claude', 'plugin', 'list', '--json'], { timeoutMs: 8000 })
    const got: unknown = done.exitCode === 0 ? JSON.parse(done.stdout) : null
    if (Array.isArray(got)) list = got.filter((x): x is PlugInfo => typeof (x as PlugInfo)?.id === 'string')
  } catch {
    // claude introuvable ou trop lent : repli sur settings.json
  }
  plugCache = { at: now, list }
  return list
}

// Mise à jour du plugin : on lit deux fichiers publics du dépôt GitHub (plugin.json, puis le CHANGELOG si une version est sortie), rien n'est envoyé. Au plus une fois toutes les 6 h ; désactivable dans les réglages.
const REPO_MANIFEST = 'https://raw.githubusercontent.com/AnarchyzR/statusband/main/.claude-plugin/plugin.json'
type Upd = { current: string; latest: string; state: 'new' | 'busy' | 'done' | 'err'; msg: string; notes?: string[] }

// Ce qui change dans une version : les lignes « - … » de sa section du CHANGELOG (4 au plus), sans la mise en forme Markdown.
export function changelogNotes(md: string, version: string): string[] {
  const at = md.split(/\r?\n/)
  const start = at.findIndex(l => l.startsWith(`## [${version}]`))
  if (start < 0) return []
  const out: string[] = []
  for (const l of at.slice(start + 1)) {
    if (l.startsWith('## ')) break
    if (/^\s*[-*] /.test(l)) out.push(l.replace(/^\s*[-*] /, '').replace(/[`*_]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').slice(0, 160))
  }
  return out.slice(0, 4)
}
let upd: Upd | null = null
const isNewer = (a: string, b: string) => {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}
const ownVersion = async ($: EngineInterface, force = false) => (await pluginList($, force))?.find(p => p.id.startsWith('statusband@'))?.version ?? ''
// Renvoie '' si la vérification a abouti (nouvelle version ou non), sinon la raison de l'échec.
async function checkUpdate($: EngineInterface, force = false): Promise<string> {
  if (String(await $.store.get('updcheck').catch(() => '')) === 'off') {
    upd = null
    return ''
  }
  const now = await $.clock.now()
  if (!force && now - (Number(await $.store.get('updat').catch(() => 0)) || 0) < 6 * 3600000) return ''
  await $.store.set('updat', String(now)) // même si ça échoue : pas de nouvel essai avant 6 h
  try {
    const url = ((await $.store.get('updurl').catch(() => '')) as string | undefined) || REPO_MANIFEST // « updurl » : pour tester avec un faux serveur
    const r = await $.http.fetch(url, { timeoutMs: 5000 })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const latest = String(JSON.parse(r.text).version ?? '')
    const current = await ownVersion($, force)
    upd = /^\d+\.\d+\.\d+$/.test(latest) && current !== '' && isNewer(latest, current) ? { current, latest, state: 'new', msg: '' } : null
    if (upd) {
      // Ce qui change, montré avant d'installer (sans CHANGELOG joignable : la version seule, comme avant).
      const log = await $.http.fetch(url.replace(/\.claude-plugin\/plugin\.json$/, 'CHANGELOG.md'), { timeoutMs: 5000 }).catch(() => null)
      if (log?.ok && upd) upd = { ...upd, notes: changelogNotes(log.text, latest) }
    }
    return ''
  } catch (err) {
    upd = null // hors ligne ou GitHub injoignable : la barre ne dit rien (seul « Vérifier maintenant » explique)
    return String(err).slice(0, 90)
  }
}
// Installe la nouvelle version (marketplace puis plugin), relit `claude plugin list` pour vérifier la version et l'absence d'erreur, puis demande le rechargement.
async function runUpdate($: EngineInterface, L: (s: string, ...a: unknown[]) => string, redraw: () => unknown): Promise<void> {
  if (!upd || upd.state === 'busy') return
  const target = upd.latest
  upd = { ...upd, state: 'busy', msg: '' }
  await redraw()
  const windows = (await $.env.get('APPDATA')) !== undefined
  const run = (args: string[]) => $.process.run(windows ? ['cmd', '/c', 'claude', ...args] : ['claude', ...args], { timeoutMs: 90000 })
  let why = ''
  try {
    await run(['plugin', 'marketplace', 'update', 'statusband'])
    const done = await run(['plugin', 'update', 'statusband@statusband'])
    if (done.exitCode !== 0) why = (done.stderr || done.stdout).trim().slice(0, 100)
    const me = (await pluginList($, true))?.find(p => p.id.startsWith('statusband@'))
    if (why === '') why = !me ? L('plugin introuvable après la mise à jour') : me.version !== target ? L('version {0} au lieu de {1}', me.version, target) : (me.errors?.[0] ?? '')
  } catch (err) {
    why = String(err).slice(0, 100)
  }
  if (why !== '') {
    upd = { current: upd.current, latest: target, state: 'err', msg: why }
    $.ui.toast(L('Mise à jour échouée : {0}', why))
  } else {
    let msg = ''
    try {
      await $.command.run({ command: 'reload-plugins' })
    } catch {
      msg = 'manual'
    }
    upd = { current: target, latest: target, state: 'done', msg }
    $.ui.toast(msg === 'manual' ? L('statusband {0} installé, aucune erreur : tape /reload-plugins', target) : L('statusband {0} installé, aucune erreur : rechargement…', target))
  }
  await redraw()
}

// Auteur d'un plugin : champ « author » (texte ou { name }) de son .claude-plugin/plugin.json. Vide si absent.
async function authorOf($: EngineInterface, root: string): Promise<string> {
  try {
    const a = (JSON.parse(await $.fs.read(`${root.split('\\').join('/')}/.claude-plugin/plugin.json`)) as { author?: unknown }).author
    return (typeof a === 'string' ? a : String((a as { name?: unknown } | undefined)?.name ?? '')).trim()
  } catch {
    return ''
  }
}

// Skills lus sur le disque : la liste de commandes de Claude Code mélange commandes et skills.
// Renvoie « nom -> chemin du SKILL.md » : plugins activés (« plugin:skill »), skills perso (~/.claude/skills) et skills du projet. Limite : le nom vient du dossier, pas du « name: » du SKILL.md.
async function diskSkills($: EngineInterface, plugins: { key: string; path: string }[], cwd: string): Promise<{ files: Record<string, string>; authors: Record<string, string> }> {
  const dir = await claudeDir($)
  const ls = async (base: string): Promise<string[]> => {
    try {
      const got: unknown = await $.fs.list(base)
      return (Array.isArray(got) ? got : []).map(x => (typeof x === 'string' ? x : String((x as { name?: unknown }).name ?? ''))).map(n => n.split(/[\\/]/).pop() ?? '').filter(n => n !== '')
    } catch {
      return []
    }
  }
  const skillsIn = async (base: string): Promise<string[]> => {
    const names = await ls(base)
    const ok: string[] = []
    for (const n of names) if (await $.fs.exists(`${base}/${n}/SKILL.md`).catch(() => false)) ok.push(n)
    return ok
  }
  const out: Record<string, string> = {}
  const authors: Record<string, string> = {} // nom du plugin -> auteur
  const json = async (f: string): Promise<{ name?: string; skills?: unknown } | null> => {
    try {
      return JSON.parse(await $.fs.read(f))
    } catch {
      return null
    }
  }
  const inDir = async (prefix: string, base: string) => {
    for (const n of await skillsIn(base)) out[`${prefix}${n}`] ??= `${base}/${n}/SKILL.md`
  }
  // Un plugin : « plugin:skill » pour chaque dossier skills/ (ou chemin « skills » de plugin.json), et le SKILL.md posé à sa racine.
  const fromPlugin = async (root: string, fallback: string) => {
    const pname = (await json(`${root}/.claude-plugin/plugin.json`))?.name ?? fallback
    authors[pname] = await authorOf($, root)
    const declared = [(await json(`${root}/.claude-plugin/plugin.json`))?.skills].flat().filter((x): x is string => typeof x === 'string')
    if (await $.fs.exists(`${root}/SKILL.md`).catch(() => false)) out[`${pname}:${pname}`] ??= `${root}/SKILL.md`
    for (const rel of new Set(['skills', ...declared].map(x => x.replace(/^\.\//, '').replace(/\/$/, '')))) {
      if (rel === '' || rel === '.') continue
      if (await $.fs.exists(`${root}/${rel}/SKILL.md`).catch(() => false)) out[`${pname}:${rel.split('/').pop()}`] ??= `${root}/${rel}/SKILL.md`
      else await inDir(`${pname}:`, `${root}/${rel}`)
    }
  }
  for (const p of plugins) await fromPlugin(p.path, p.key.split('@')[0] ?? p.key)
  // Plugins de l'organisation (plugins/synced/<id>/<plugin>) : actifs d'office.
  for (const org of await ls(`${dir}/plugins/synced`)) for (const name of await ls(`${dir}/plugins/synced/${org}`)) await fromPlugin(`${dir}/plugins/synced/${org}/${name}`, name)
  // Skills synchronisés depuis claude.ai : « anthropic-skills:skill ».
  for (const id of await ls(`${dir}/skills/synced`)) await inDir('anthropic-skills:', `${dir}/skills/synced/${id}`)
  authors['anthropic-skills'] = 'Anthropic'
  await inDir('', `${dir}/skills`)
  if (cwd !== '') await inDir('', `${cwd}/.claude/skills`)
  return { files: out, authors }
}

// Règles d'état des skills (identiques dans la barre et dans les réglages) : skillOverrides ne s'applique pas aux skills de plugin.
const overrideKey = (o: Record<string, string>, n: string) => (n in o ? n : (Object.keys(o).find(k => k.endsWith(`:${n}`)) ?? n)) // « chrome-browser » est rangé sous « anthropic-skills:chrome-browser »
const isPluginSkill = (n: string) => n.includes(':') && !n.startsWith('anthropic-skills:')
const skillIsOn = (o: Record<string, string>, n: string) => isPluginSkill(n) || (o[overrideKey(o, n)] ?? 'on') === 'on'
const skillList = (o: Record<string, string>, found: string[]) => [...new Set([...found, ...Object.keys(o).filter(k => !isPluginSkill(k) && !found.some(n => overrideKey(o, n) === k))])]

// Tout ce qu'il faut pour lister les skills : réglages (skillOverrides), plugins (CLI ou installed_plugins.json) et skills trouvés sur le disque.
// skillOverrides des réglages utilisateur, puis projet et local (le dernier l'emporte) : trois petits fichiers, lus vite.
async function readOverrides($: EngineInterface, cwdNow: string): Promise<Record<string, string>> {
  const overrides: Record<string, string> = {}
  for (const f of [`${await claudeDir($)}/settings.json`, ...(cwdNow ? [`${cwdNow}/.claude/settings.json`, `${cwdNow}/.claude/settings.local.json`] : [])]) {
    try {
      Object.assign(overrides, (JSON.parse(await $.fs.read(f)) as { skillOverrides?: Record<string, string> }).skillOverrides ?? {})
    } catch {
      // fichier absent ou illisible : sans effet
    }
  }
  return overrides
}

async function skillScan($: EngineInterface, userEnabled: Record<string, boolean>) {
  const cwdNow = (await $.session.cwd().catch(() => '')) as string
  const overrides = await readOverrides($, cwdNow)
  const cli = await pluginList($)
  const roots: { key: string; path: string }[] = []
  if (cli) {
    for (const p of cli) if (p.enabled && p.installPath) roots.push({ key: p.id, path: p.installPath.split('\\').join('/') })
  } else {
    try {
      const inst = JSON.parse(await $.fs.read(`${await claudeDir($)}/plugins/installed_plugins.json`)) as { plugins?: Record<string, { installPath?: string }[]> }
      for (const [key, list] of Object.entries(inst.plugins ?? {})) {
        const path = list.at(-1)?.installPath?.split('\\').join('/')
        if (userEnabled[key] === true && path) roots.push({ key, path })
      }
    } catch {
      // pas de installed_plugins.json : seulement les skills perso
    }
  }
  const { files, authors } = await diskSkills($, roots, cwdNow)
  return { cwdNow, overrides, cli, files, authors }
}

// Nombre de skills actifs / coupés pour la puce de la barre, gardé en mémoire (mis à jour au début de session, après chaque tour et à l'ouverture des réglages).
let skillCount: { on: number; off: number } | null = null
async function countSkills($: EngineInterface) {
  const settings = JSON.parse(await $.fs.read(`${await claudeDir($)}/settings.json`).catch(() => '{}')) as { enabledPlugins?: Record<string, boolean> }
  const { overrides, files } = await skillScan($, settings.enabledPlugins ?? {})
  const names = skillList(overrides, Object.keys(files))
  skillCount = { on: names.filter(n => skillIsOn(overrides, n)).length, off: names.filter(n => !skillIsOn(overrides, n)).length }
}

// Plugins et skills de la fenêtre de réglages : lus ici, hors du dessin. `claude plugin list` (plusieurs secondes sous Windows) et un fichier
// par skill rendaient le dessin si long que la fenêtre restait vide (un dessin tenu 30 s par ses appels est abandonné) jusqu'à un redimensionnement.
// Le dessin lit le dernier résultat (atome « catalog ») et se redessine quand il arrive. Une lecture à la fois ; une demande pendant ce temps la relance à la fin.
const catalog = atom({ plugin: 'statusband', key: 'catalog' } as const, null as Catalog | null)
let catalogBusy = false
let catalogAgain = false
async function scanCatalog($: EngineInterface, force = false): Promise<void> {
  if (catalogBusy) {
    catalogAgain = true
    return
  }
  catalogBusy = true
  try {
    if (force) plugCache = null
    const settings = JSON.parse(await $.fs.read(`${await claudeDir($)}/settings.json`).catch(() => '{}')) as { enabledPlugins?: Record<string, boolean> }
    const { cwdNow, overrides, cli, files, authors } = await skillScan($, settings.enabledPlugins ?? {})
    const authorOfId: Record<string, string> = {}
    await Promise.all((cli ?? []).map(async p => { if (p.installPath) authorOfId[p.id] = await authorOf($, p.installPath) }))
    const modes: Record<string, string> = {}
    await Promise.all(Object.keys(files).map(async n => { modes[n] = await skillMode($, files[n] ?? '') }))
    const names = skillList(overrides, Object.keys(files))
    skillCount = { on: names.filter(n => skillIsOn(overrides, n)).length, off: names.filter(n => !skillIsOn(overrides, n)).length }
    const at = await $.clock.now()
    await update($, catalog, () => ({ at, cwd: cwdNow, overrides, cli, files, authors, authorOfId, modes }))
  } catch {
    // illisible : la fenêtre garde le résultat précédent (ou settings.json seul)
  } finally {
    catalogBusy = false
  }
  if (catalogAgain) {
    catalogAgain = false
    await scanCatalog($)
  }
}

// Mode d'un skill lu dans l'en-tête de son SKILL.md : disable-model-invocation -> toi seul le lances ; user-invocable: false -> Claude seul.
async function skillMode($: EngineInterface, file: string): Promise<'' | 'manual' | 'model'> {
  try {
    const head = ((await $.fs.read(file)).slice(0, 2000)).replace(/\r/g, '')
    const fm = /^---\n([\s\S]*?)\n---/.exec(head)?.[1] ?? ''
    if (/^disable-model-invocation:\s*true\s*$/m.test(fm)) return 'manual'
    if (/^user-invocable:\s*false\s*$/m.test(fm)) return 'model'
  } catch {
    // illisible : pas de mode affiché
  }
  return ''
}

// Réglages lus à chaque affichage (petits fichiers) : /advisor, /effort et le niveau ponytail changent sans recharger.
async function readExtras($: EngineInterface): Promise<{ settings: unknown; advisorKey: string; ponytail: string }> {
  const dir = await claudeDir($)
  let settings: unknown = null
  try {
    settings = JSON.parse(await $.fs.read(`${dir}/settings.json`))
  } catch {
    // settings.json illisible : ni advisor ni effort affichés
  }
  const raw = (settings as { advisorModel?: unknown } | null)?.advisorModel
  const ponytail = (await $.fs.read(`${dir}/.ponytail-active`).catch(() => '')).trim()
  return { settings, advisorKey: advisorId(raw), ponytail }
}
// La version de Claude Code, lue une fois ; '' si elle est inconnue.
let engineVersion = ''
async function versionOfEngine($: EngineInterface): Promise<string> {
  try {
    if (engineVersion === '') engineVersion = (await $.session.version()).version
  } catch {
    // Claude Code trop ancien pour dire sa version
  }
  return engineVersion
}

const langNow = async ($: EngineInterface) => langOf(await $.store.get('lang').catch(() => ''), (await readExtras($).catch(() => ({ settings: null }))).settings)

// Où VS Code range les réglages de l'utilisateur sur cette machine.
let platformMemo: Platform | null = null
async function platformOf($: EngineInterface): Promise<Platform> {
  if (platformMemo) return platformMemo
  const windows = (await $.env.get('APPDATA')) !== undefined || (await $.env.get('OS')) === 'Windows_NT'
  const mac = !windows && (await $.process.run(['uname']).catch(() => ({ stdout: '' }))).stdout.trim() === 'Darwin'
  platformMemo = windows ? 'windows' : mac ? 'mac' : 'linux'
  return platformMemo
}

// Le settings.json du premier éditeur trouvé : VS Code, puis Insiders, VSCodium, Cursor, Windsurf.
// Aucun : VS Code tourne sans doute à distance (Remote-SSH, WSL, conteneur), et ses réglages sont sur l'autre machine.
async function vscodeSettings($: EngineInterface): Promise<string> {
  const env = { APPDATA: await $.env.get('APPDATA'), HOME: await home($), XDG_CONFIG_HOME: await $.env.get('XDG_CONFIG_HOME') }
  const paths = settingsPaths(await platformOf($), env)
  for (const path of paths) {
    if ((await $.fs.read(path).then(() => true, () => false))) return path
  }
  throw new Error(`NO_VSCODE_SETTINGS ${paths[0]}`)
}

// Avatars perso : les fichiers .svg déposés dans ~/.claude/statusband/avatars.
const avatarDir = async ($: EngineInterface) => String((await $.store.get('avatardir').catch(() => '')) || `${await claudeDir($)}/statusband/avatars`)
async function listCustoms($: EngineInterface): Promise<string[]> {
  let got: unknown = []
  try {
    got = await $.fs.list(await avatarDir($))
  } catch {
    // pas de dossier d'avatars : aucun avatar perso
  }
  const names = Array.isArray(got) ? got.map(x => (typeof x === 'string' ? x : String((x as { name?: unknown }).name ?? ''))) : []
  return names.map(n => n.split(/[\\/]/).pop() ?? '').filter(n => /\.svg$/i.test(n)).sort().slice(0, 24)
}
const customLabel = (file: string) => file.replace(/\.svg$/i, '').replace(/[-_]+/g, ' ').slice(0, 14)

// Boîtes de dialogue Windows (choisir des fichiers / un dossier). Une fenêtre parente TopMost les fait passer devant VS Code,
// sinon Windows les ouvre derrière (même raison pour laquelle l'explorateur lancé d'ici restait caché).
// PowerShell ferme aussi une chaîne sur les apostrophes courbes (‘ ’ ‚ ‛) : toutes sont doublées.
const psQuote = (t: string) => `'${t.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'`
const PS_OWNER = "Add-Type -AssemblyName System.Windows.Forms; $o = New-Object System.Windows.Forms.Form -Property @{TopMost=$true}; "
const pickSvgScript = (dest: string, title: string) =>
  PS_OWNER +
  `$dest = ${psQuote(dest)}; New-Item -ItemType Directory -Force -Path $dest | Out-Null; ` +
  `$d = New-Object System.Windows.Forms.OpenFileDialog -Property @{Filter='SVG (*.svg)|*.svg'; Multiselect=$true; Title=${psQuote(title)}}; ` +
  "if ($d.ShowDialog($o) -eq 'OK') { foreach ($f in $d.FileNames) { Copy-Item -LiteralPath $f -Destination $dest -Force; Split-Path $f -Leaf } }"
const pickDirScript = (start: string, title: string) =>
  PS_OWNER +
  `$d = New-Object System.Windows.Forms.FolderBrowserDialog -Property @{Description=${psQuote(title)}; ShowNewFolderButton=$true; SelectedPath=${psQuote(start)}}; ` +
  "if ($d.ShowDialog($o) -eq 'OK') { $d.SelectedPath }"
const pickJsonScript = (file: string, title: string) =>
  PS_OWNER +
  `$f = ${psQuote(file)}; ` +
  `$d = New-Object System.Windows.Forms.OpenFileDialog -Property @{Filter='Widgets (*.json)|*.json'; Title=${psQuote(title)}; InitialDirectory=(Split-Path $f); FileName=(Split-Path $f -Leaf)}; ` +
  "if ($d.ShowDialog($o) -eq 'OK') { $d.FileName }"
// Le temps de choisir : 10 minutes au plus.
const DIALOG_MS = 600000

// Linux (zenity, sinon kdialog) et macOS (osascript) : la même fenêtre de choix que sous Windows.
// ok = false : aucune fenêtre possible ici (outil absent, pas d'écran, session distante) ; paths vide : annulé.
type Kind = 'svg' | 'dir' | 'json'
const asQuote = (t: string) => `"${t.replace(/[\\"]/g, '\\$&')}"`
function nativeDialogs(platform: Platform, kind: Kind, title: string, start: string): string[][] {
  if (platform === 'mac') {
    const where = start ? ` default location (POSIX file ${asQuote(start)})` : ''
    const body = kind === 'dir'
      ? [`return POSIX path of (choose folder with prompt ${asQuote(title)}${where})`]
      : kind === 'json'
        ? [`return POSIX path of (choose file with prompt ${asQuote(title)} of type {"json", "public.json"}${where})`]
        : [`set fs to choose file with prompt ${asQuote(title)} of type {"svg", "public.svg-image"} with multiple selections allowed${where}`,
            'set out to ""', 'repeat with f in fs', 'set out to out & POSIX path of f & linefeed', 'end repeat', 'return out']
    return [['osascript', ...body.flatMap(l => ['-e', l])]]
  }
  const dir = kind === 'json' ? start.replace(/\/[^/]*$/, '') : start
  const zenity = ['zenity', '--file-selection', '--title', title, ...(kind === 'dir' ? ['--directory'] : []),
    ...(kind === 'svg' ? ['--multiple', '--separator=\n', '--file-filter=SVG | *.svg'] : kind === 'json' ? ['--file-filter=JSON | *.json'] : []),
    ...(start ? [`--filename=${kind === 'json' ? start : `${dir}/`}`] : [])]
  const kdialog = kind === 'dir' ? ['kdialog', '--title', title, '--getexistingdirectory', start || '.']
    : ['kdialog', '--title', title, ...(kind === 'svg' ? ['--multiple', '--separate-output'] : []), '--getopenfilename', start || '.', kind === 'svg' ? '*.svg' : '*.json']
  return [zenity, kdialog]
}
async function pickNative($: EngineInterface, kind: Kind, title: string, start: string): Promise<{ ok: boolean; paths: string[] }> {
  for (const cmd of nativeDialogs(await platformOf($), kind, title, start)) {
    const done = await $.process.run(cmd, { timeoutMs: DIALOG_MS }).catch(() => null)
    if (done === null) continue // outil absent : on essaie le suivant
    const paths = done.stdout.split(/\r?\n/).map(l => l.trim()).filter(l => l !== '')
    if (done.exitCode === 0) return { ok: true, paths }
    // Annulé par l'utilisateur : zenity et kdialog sortent en 1 sans message, osascript dit « User canceled (-128) ».
    if ((done.exitCode === 1 && done.stderr.trim() === '') || /-128/.test(done.stderr)) return { ok: true, paths: [] }
  }
  return { ok: false, paths: [] }
}
const runDialog = ($: EngineInterface, script: string) =>
  $.process.run(['powershell', '-NoProfile', '-STA', '-Command', script], { timeoutMs: DIALOG_MS })

// Police, taille et fond actuels du panneau Claude, pour cocher le bon choix (lecture seule, sans erreur si illisible).
async function currentLook($: EngineInterface): Promise<{ font: string; size: number | null; bg: string; hasBackup: boolean }> {
  try {
    const path = await vscodeSettings($)
    const data = JSON.parse(await $.fs.read(path)) as Record<string, unknown>
    const font = Object.entries(FONTS).find(([, f]) => f.css === data['chat.fontFamily'])?.[0] ?? ''
    const colors = data['workbench.colorCustomizations'] as Record<string, unknown> | undefined
    const bg = Object.entries(BACKGROUNDS).find(([, b]) => b.colors[0] === colors?.['sideBar.background'])?.[0] ?? ''
    const size = typeof data['chat.fontSize'] === 'number' ? (data['chat.fontSize'] as number) : null
    return { font, size, bg, hasBackup: await $.fs.exists(`${path}.bak-statusband`) }
  } catch {
    return { font: '', size: null, bg: '', hasBackup: false }
  }
}

// Lecture seule : autorisée pendant le rendu (git en plus seulement hors rendu).
async function gather($: EngineInterface, withGit: boolean): Promise<Snap & { rawModel: unknown }> {
  const usage = await $.session.usage().catch(() => null)
  const rawModel = await $.session.model().catch(() => '')
  const cwd = await $.session.cwd().catch(() => '')
  const git = withGit && cwd ? await $.process.run(['git', '-c', 'core.fsmonitor=false', '-C', cwd, 'status', '--porcelain=v1', '-b']).catch(() => undefined) : undefined
  const info = git?.exitCode === 0 ? parseGit(git.stdout) : { branch: '', dirty: 0, ahead: 0, behind: 0 }
  return { tried: true, usage, model: modelName(rawModel), folder: cwd ? baseName(cwd) : '', ...info, rawModel }
}

// Photo prise au début de session et après chaque tour ; le rendu, qui doit rester pur, ne fait que la lire.
// Widgets perso : chacun lance une commande et affiche la 1re ligne de sa sortie.
type CustomWidget = { id: string; icon: string; label: string; run: string[] }
const widgetsFile = async ($: EngineInterface) => String((await $.store.get('widgetsfile').catch(() => '')) || `${await claudeDir($)}/statusband/widgets.json`)
const widgetsExample = (L: (s: string) => string) => [
  { id: 'lastcommit', icon: '🔖', label: L('Dernier commit'), run: ['git', 'log', '-1', '--format=%s'] },
  { id: 'node', icon: '🟩', label: 'Node', run: ['node', '--version'] },
]
async function readCustomWidgets($: EngineInterface): Promise<CustomWidget[]> {
  try {
    const list = JSON.parse(await $.fs.read(await widgetsFile($))) as unknown
    if (!Array.isArray(list)) return []
    return list
      .filter((w): w is CustomWidget => typeof w?.id === 'string' && Array.isArray(w?.run) && w.run.length > 0 && w.run.every((x: unknown) => typeof x === 'string'))
      .slice(0, 12)
      .map(w => ({ id: `c-${w.id}`.slice(0, 40), icon: typeof w.icon === 'string' ? w.icon : '▪', label: typeof w.label === 'string' ? w.label : w.id, run: w.run }))
  } catch {
    return []
  }
}
async function runCustomWidgets($: EngineInterface) {
  // Seuls les widgets ajoutés à la barre sont lancés : définir une commande dans le fichier ne suffit pas à l'exécuter.
  const added = new Set(String((await $.store.get('widgets').catch(() => '')) ?? '').split(','))
  const defs = (await readCustomWidgets($)).filter(w => added.has(w.id))
  if (defs.length === 0) return
  const cwd = (await $.session.cwd().catch(() => '')) as string
  const out: Record<string, string> = {}
  await Promise.all(defs.map(async w => {
    const done = await $.process.run(w.run, cwd ? { cwd, timeoutMs: 5000 } : { timeoutMs: 5000 }).catch(err => ({ exitCode: 1, stdout: '', stderr: String(err) }))
    const text = (done.exitCode === 0 ? done.stdout : `⚠ ${done.stderr || `exit ${done.exitCode}`}`).split(/\r?\n/).find(l => l.trim() !== '') ?? ''
    out[w.id] = text.trim().slice(0, 40)
  }))
  await update($, outputs, () => out).catch(() => undefined)
}

async function refresh($: EngineInterface) {
  const { rawModel: _, ...s } = await gather($, true)
  await update($, snap, old => ({ ...s, usage: withLimits(s.usage, old?.usage ?? null) }))
  // Copie lisible par d'autres outils (statusline, scripts) : aucun token, écrite au début de session et après chaque tour.
  const saved = await load($).catch(() => null)
  const usageFile = `${await claudeDir($)}/statusband/usage.json`
  await $.fs.write(usageFile, `${JSON.stringify({ updatedAt: await $.clock.now(), model: s.model, usage: saved?.usage ?? s.usage }, null, 2)}\n`).catch(() => undefined)
  if (String((await $.store.get('widgets').catch(() => '')) ?? '').split(',').includes('skills')) await countSkills($).catch(() => undefined)
  await checkUpdate($).catch(() => undefined)
  await runCustomWidgets($).catch(() => undefined)
}

// La musique en cours (voir media.ts) : un guetteur ouvert au premier dessin de la barre, fermé si l'on masque la musique ou avec la session.
const media = atom({ plugin: 'statusband', key: 'media' } as const, null as Track | null)
type Child = Awaited<ReturnType<EngineInterface['process']['open']>>['token']
let mediaChild: Child | null = null
let mediaRun = 0 // un guetteur fermé qui finit après l'ouverture du suivant ne doit rien effacer
let mediaState: 'off' | 'on' | 'dead' = 'off' // dead : impossible ici (autre système, PowerShell bloqué), on n'insiste pas
async function startMedia($: EngineInterface): Promise<void> {
  if (mediaState !== 'off') return
  mediaState = 'on'
  const run = ++mediaRun
  try {
    if ((await platformOf($)) === 'windows') {
      const { token } = await $.process.open({ argv: mediaArgv() })
      mediaChild = token
      let rest = ''
      for (;;) {
        const piece = await $.process.read({ token })
        if ('exit' in piece) break
        if (piece.stream !== 'stdout' || !('text' in piece)) continue
        const lines = (rest + piece.text).split(/\r?\n/)
        rest = lines.pop() ?? ''
        const track = lines.map(parseTrack).filter(t => t !== undefined).at(-1)
        if (track !== undefined) await update($, media, () => track)
      }
    }
  } catch {
    // guetteur fermé par stopMedia, ou lancement refusé : pas de musique affichée
  }
  if (run !== mediaRun) return
  mediaState = 'dead'
  mediaChild = null
  await update($, media, () => null).catch(() => undefined)
}
async function stopMedia($: EngineInterface): Promise<void> {
  const token = mediaChild
  if (token === null) return
  mediaRun++
  mediaState = 'off'
  mediaChild = null
  await $.process.close({ token }).catch(() => undefined)
  await update($, media, () => null).catch(() => undefined)
}

// L'équipe : la liste des agents est relue toutes les 2 s tant qu'un agent est visible, et plus du tout ensuite.
let crewTimer: { cancel: () => void } | null = null
async function pollCrew($: EngineInterface): Promise<void> {
  let list: AgentLike[] = []
  try {
    list = (await $.agent.list()) as AgentLike[]
  } catch {
    // Claude Code trop ancien pour `$.agent.list` : pas d'équipe affichée
  }
  const now = await $.clock.now()
  const next = await update($, crew, c => syncCrew(c ?? {}, list, now)).then(() => read($, crew)).catch(() => ({}) as Crew)
  const visible = crewRows(next, now).length > 0
  if (visible && !crewTimer) crewTimer = $.clock.every(2000, () => pollCrew($).catch(() => undefined))
  if (!visible && crewTimer) {
    crewTimer.cancel()
    crewTimer = null
  }
}
const watchCrew = ($: EngineInterface) => { if (!crewTimer) void pollCrew($).catch(() => undefined) }

// L'humeur du compagnon ne doit jamais faire échouer l'outil qu'elle observe.
const feel = ($: EngineInterface, ev: MoodEvent) => update($, mood, m => nextMood(m, ev)).catch(() => undefined)

  // Dessine la barre (pane = false) ou la fenêtre de réglages (pane = true) : mêmes données, mêmes boutons.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function draw($: EngineInterface, e: any, below: any, pane: boolean, options: Options) {
    const { Box, Text, Button, Svg } = $.ui.resolve(e)
    const stack = (mine: any) => (below ? <Box flexDirection="column">{mine}{below}</Box> : mine)

    try {
      // Usage lu en direct à chaque affichage : les limites 5 h / 7 j n'existent qu'après la 1re réponse de l'API.
      // Seule la branche git vient de la photo (lancer git est interdit pendant le rendu).
      const saved = await load($)
      const live = await gather($, false)
      const s: Snap = { ...live, usage: withLimits(live.usage, saved.usage), model: live.model || saved.model, folder: live.folder || saved.folder, branch: saved.branch, dirty: saved.dirty, ahead: saved.ahead, behind: saved.behind }
      const now = await $.clock.now()
      const extras = await readExtras($)
      const pick1 = { ...CHOSEN0, ...(await read($, chosen).catch(() => CHOSEN0)) } // un état d'une version plus ancienne n'a pas tous les champs
      const { settings, ponytail } = extras
      const engine = await versionOfEngine($)
      const names = aliasNames(engine, live.model)
      const advisorKey = pick1.advisor !== '' ? advisorId(pick1.advisor) : extras.advisorKey
      const advisor = advisorName(advisorKey, names)
      const state = await read($, ui)
      const menu = state.menu
      const branches = state.branches ?? []
      // Réglages simples : la valeur choisie dans cette session, sinon celle du store, sinon le défaut.
      const pref = async (k: string, d: string): Promise<string> => String((state.prefs?.[k] ?? (await $.store.get(k)) ?? '') || d)
      // Mise en page ; le terminal garde la fiche tant qu'on n'a rien choisi (les puces y dessineraient des cadres de 3 lignes).
      const lang = langOf(await pref('lang', ''), extras.settings)
      // shortcut: les textes venus de l'utilisateur (branches, widgets) passent aussi par L ; seul un nom identique à un texte français serait traduit.
      const L = tr(lang)
      const wanted = layoutOf(state.layout || (await $.store.get('layout')) || options.layout)
      const layout = wanted !== '' && wanted !== 'ligne' ? wanted : e.surface === 'terminal' ? 'fiche' : 'compacte'
      const glyph = barGlyph(await pref('barstyle', 'carres'))
      const chipStyle = await pref('chipstyle', 'cadre')
      const motion = await pref('motion', 'normal')
      const widgets = new Set((await pref('widgets', '')).split(',').filter(Boolean))
      // Taille du HUD : petite, normale ou grande (avatar et longueur des jauges).
      const scale = String(state.scale || (await $.store.get('scale')) || 'm')
      // Réglage fin (boutons − / +) s'il existe, sinon le préréglage choisi.
      const avatarPx = Number(await pref('avatarpx', '')) || (({ s: 64, m: 96, l: 128, xl: 160 } as Record<string, number>)[await pref('avatarsize', 'm')] ?? 96)
      const barCells = Number(await pref('barcells', '')) || (scale === 's' ? 6 : scale === 'l' ? 18 : layout === 'compacte' ? 6 : 10)
      // Éléments masqués par l'utilisateur (liste « model,cost,… ») ; '?' = pas encore lu dans le store.
      const hidden = new Set(String(state.hidden !== '?' && state.hidden !== undefined ? state.hidden : ((await $.store.get('hidden')) ?? '')).split(',').filter(Boolean))
      // Barre réduite sur une ligne : choix mémorisé entre les sessions.
      const collapsed = (state.collapsed || (await $.store.get('collapsed')) || '') === '1'
      const pal: Palette = paletteOf(state.palette || (await $.store.get('palette')) || options.palette)
      const charId = String(state.avatar || (await $.store.get('avatar')) || options.avatar || '')
      const customs = await listCustoms($)
      const custom = charId.startsWith('custom:') && customs.includes(charId.slice(7)) ? charId.slice(7) : ''
      const customRaw = custom !== '' ? await $.fs.read(`${await avatarDir($)}/${custom}`).catch(() => '') : ''
      const char = avatarOf(charId)
      const charLabel = custom !== '' ? customLabel(custom) : L(CHARS[char].label)
      // Le dessin du compagnon (personnage intégré ou fichier perso), sans déplacements en mode « calme ».
      const art = (m: Mood, f: Flags, id: string = charId) => {
        const svg = id.startsWith('custom:')
          ? customSvg(m, id === charId ? customRaw : '', f)
          : avatarSvg(m, avatarOf(id), f)
        return motion === 'calme' ? calm(svg) : svg
      }
      const effort = pick1.effort || effortOf(settings, live.rawModel)
      const modelShown = advisorName(pick1.model, names) || s.model
      const advisorOff = advisorIgnored(advisor, modelShown)
      const ponytailShown = pick1.ponytail || ponytail
      const working = e.props?.isWorking === true
      // Au repos : bonjour au démarrage, joie en fin de tour, puis il dort ; sinon l'humeur donnée par les évènements.
      const felt = (await read($, mood)).state
      const doing = String(await read($, task).catch(() => ''))
      const face: Mood = faceOf(working, felt)
      const cap = (t: string) => (t === '' ? t : t[0]!.toUpperCase() + t.slice(1))

      // Un titre de section.
      const heading = (t: string) => <Text key={`h-${t}`} bold color="suggestion">{L(t)}</Text>
      // Cases vides : à demi transparentes hors du terminal, pour rester discrètes sur un thème clair comme sombre.
      const hollow = e.surface === 'terminal' ? pal.empty : `${pal.empty}88`
      // Une barre : icône, nom, cases colorées, %, 💀 si critique, détail.
      const bar = (key: string, icon: string, label: string, p: number, extra: string, skull = false) => (
        <Box key={key} flexDirection="row">
          <Box width={3}><Text>{icon}</Text></Box>
          <Box width={9}><Text dimColor>{L(label)}</Text></Box>
          <Text>
            <Text color={toneColor(p, pal)}>{cells(p, barCells, glyph)[0]}</Text>
            <Text color={hollow}>{cells(p, barCells, glyph)[1]}</Text>
          </Text>
          <Text color={toneColor(p, pal)}> {String(Math.round(p)).padStart(3)}%</Text>
          {skull && <Text> 💀</Text>}
          {extra !== '' && <Text dimColor> · {extra}</Text>}
        </Box>
      )

      // Actions : mêmes appels que le moteur propose aux mods (voir le module band de ponytail).
      const compact = async () => {
        $.ui.toast(L('Compactage du contexte…'))
        await update($, mood, () => ({ state: 'squish' as Mood, errors: 0 })).catch(() => undefined)
        try {
          await $.session.compact()
          $.ui.toast(L('Contexte compacté'))
          await feel($, 'done')
        } catch {
          // Le panneau VS Code tourne en mode SDK : $.session.compact y est « not available » (et il ne compacte qu'entre deux tours).
          // On passe donc par la commande /compact, mise en file comme /model et /effort ; sinon, repli : on l'écrit dans la saisie (une touche Entrée).
          try {
            await $.command.run({ command: 'compact' })
            $.ui.toast(L('Compactage lancé : il démarre à la fin du tour en cours'))
          } catch {
            try {
              await $.prompt.fill({ text: '/compact', mode: 'replace' })
              $.ui.toast(L('« /compact » est prêt dans la saisie : appuie sur Entrée'))
            } catch (err) {
              $.ui.toast(L('Compactage impossible ici : tape /compact dans la saisie ({0})', String(err).slice(0, 60)))
            }
          }
          await update($, mood, () => ({ state: 'sleep' as Mood, errors: 0 })).catch(() => undefined)
        }
      }
      const toggle = (name: string) => update($, ui, x => ({ ...x, menu: x.menu === name ? '' : name }))
      const closeMenu = () => update($, ui, x => ({ ...x, menu: '' }))
      // Les menus restent ouverts après un choix (régler modèle puis effort d'affilée) ; un no-op sur ui relance l'affichage.
      const redraw = () => update($, ui, x => ({ ...x })).catch(() => undefined)
      const setLevel = async (level: string) => {
        try {
          await $.command.run({ command: 'ponytail:ponytail', args: level })
          await update($, chosen, c => ({ ...c, ponytail: level }))
        } catch (err) {
          $.ui.toast(L('{0} impossible : {1}', 'Ponytail', String(err).slice(0, 80)))
        }
      }
      const setAdvisor = async (id: string) => {
        try {
          await $.command.run({ command: 'advisor', args: id })
          await update($, chosen, c => ({ ...c, advisor: id }))
        } catch (err) {
          $.ui.toast(L('{0} impossible : {1}', 'Advisor', String(err).slice(0, 80)))
        }
      }
      // Mise à jour tout de suite (la commande peut attendre la fin du tour de Claude) ; si elle échoue, on remet l'ancienne valeur.
      const runCommand = async (command: string, args: string, what: string, key?: 'model' | 'effort') => {
        const old = key ? ((await read($, chosen).catch(() => ({}))) as Record<string, string>)[key] ?? '' : ''
        if (key) await update($, chosen, c => ({ ...c, [key]: args })).catch(() => undefined)
        try {
          await $.command.run({ command, args })
        } catch (err) {
          if (key) await update($, chosen, c => ({ ...c, [key]: old })).catch(() => undefined)
          $.ui.toast(L('{0} impossible : {1}', what, String(err).slice(0, 80)))
        }
        await redraw()
      }
      const setModel = (id: string) => runCommand('model', id, L('Modèle'), 'model')
      const setEffort = (level: string) => runCommand('effort', level, 'Effort', 'effort')
      const setPalette = async (id: string) => {
        await $.store.set('palette', id)
        await update($, ui, x => ({ ...x, palette: id }))
      }
      const setCollapsed = async (yes: boolean) => {
        await $.store.set('collapsed', yes ? '1' : '0')
        await update($, ui, x => ({ ...x, collapsed: yes ? '1' : '0', menu: '' }))
      }
      const setLayout = async (id: string) => {
        await $.store.set('layout', id)
        await update($, ui, x => ({ ...x, layout: id }))
      }
      const setScale = async (id: string) => {
        await setPref('barcells', '')
        await $.store.set('scale', id)
        await update($, ui, x => ({ ...x, scale: id }))
      }
      const toggleShown = async (id: string) => {
        const set = new Set(hidden)
        if (set.has(id)) set.delete(id)
        else set.add(id)
        const v = [...set].join(',')
        await $.store.set('hidden', v)
        await update($, ui, x => ({ ...x, hidden: v }))
      }
      const resetLook = async () => {
        for (const k of ['hidden', 'scale', 'layout', 'avatar', 'palette', 'barstyle', 'chipstyle', 'motion', 'widgets', 'collapsed', 'avatarpx', 'barcells', 'avatarsize', 'wear', 'crewfold']) await $.store.set(k, '')
        await update($, ui, x => ({ ...x, hidden: '', scale: '', layout: '', avatar: '', palette: '', collapsed: '', prefs: {} }))
        $.ui.toast(L('Affichage remis par défaut'))
      }
      const setCaveman = async (v: string) => {
        try {
          if (v === 'on') await $.command.run({ command: 'caveman:caveman', args: '' })
          else await $.prompt.submit({ text: 'normal answers' })
          await update($, chosen, c => ({ ...c, caveman: v }))
        } catch (err) {
          $.ui.toast(L('{0} impossible : {1}', 'Caveman', String(err).slice(0, 80)))
        }
      }
      const togglePin = async (name: string) => {
        const set = new Set((await pref('pins', '')).split(',').filter(Boolean))
        if (set.has(name)) set.delete(name)
        else set.add(name)
        return setPref('pins', [...set].join(','))
      }
      // Fenêtre Windows : on part du fichier actuel (créé avec un exemple s'il n'existe pas), l'utilisateur peut en prendre un autre ;
      // le fichier choisi devient celui de la barre puis s'ouvre dans VS Code pour être modifié.
      const pickWidgetsFile = async () => {
        const path = await widgetsFile($)
        if (!(await $.fs.exists(path).catch(() => false))) await $.fs.write(path, `${JSON.stringify(widgetsExample(L), null, 2)}\n`)
        let done: { exitCode: number; stdout: string; stderr?: string }
        if ((await $.env.get('APPDATA')) === undefined) {
          const got = await pickNative($, 'json', L('Fichier de widgets statusband'), path)
          if (!got.ok) return openWidgetsFile()
          done = { exitCode: 0, stdout: got.paths[0] ?? '' }
        } else done = await runDialog($, pickJsonScript(path.split('/').join('\\'), L('Fichier de widgets statusband'))).catch(err => ({ exitCode: 1, stdout: '', stderr: String(err) }))
        const chosenFile = done.stdout.trim()
        if (done.exitCode !== 0) {
          $.ui.toast(L('Fenêtre impossible : {0}', (done.stderr || '').slice(0, 90)))
          return
        }
        if (chosenFile === '') return
        // Autre fichier : ses commandes ne sont pas celles qu'on avait acceptées, il faut les ajouter à nouveau.
        if (chosenFile.split('\\').join('/') !== path.split('\\').join('/')) await setPref('widgets', [...widgets].filter(id => !id.startsWith('c-')).join(','))
        await setPref('widgetsfile', chosenFile)
        await runCustomWidgets($)
        await openWidgetsFile()
      }
      const openWidgetsFile = async () => {
        const path = await widgetsFile($)
        if (!(await $.fs.exists(path).catch(() => false))) await $.fs.write(path, `${JSON.stringify(widgetsExample(L), null, 2)}\n`)
        const windows = (await $.env.get('APPDATA')) !== undefined
        // « code » est un .cmd : il passe par cmd /c. -r = dans la fenêtre VS Code déjà ouverte. Sans VS Code : le Bloc-notes.
        const file = windows ? path.split('/').join('\\') : path
        const unsafe = windows && /[&|<>^%"]/.test(file)
        const done = unsafe ? { exitCode: 1 } : await $.process.run(windows ? ['cmd', '/c', 'code', '-r', file] : ['code', '-r', file], { timeoutMs: 15000 }).catch(() => ({ exitCode: 1 }))
        if (done.exitCode !== 0) await $.process.run(windows ? ['notepad', file] : [(await platformOf($)) === 'mac' ? 'open' : 'xdg-open', file]).catch(() => $.ui.toast(L('Fichier : {0}', path)))
      }
      const reloadWidgets = async () => {
        await runCustomWidgets($)
        $.ui.toast(L('Widgets perso actualisés'))
      }
      const setPref = async (k: string, v: string) => {
        await $.store.set(k, v)
        await update($, ui, x => ({ ...x, prefs: { ...(x.prefs ?? {}), [k]: v } }))
      }
      const toggleWidget = (id: string) => {
        const set = new Set(widgets)
        if (set.has(id)) set.delete(id)
        else set.add(id)
        const saved = setPref('widgets', [...set].join(','))
        // Un widget perso qu'on vient d'ajouter affiche sa valeur tout de suite.
        return id.startsWith('c-') && set.has(id) ? saved.then(() => runCustomWidgets($)) : saved
      }
      // Modifie ~/.claude/settings.json : copie de secours, refuse un fichier illisible, garde tout le reste. Rend le message à afficher.
      const editSettings = async (change: (d: Record<string, unknown>) => string) => {
        try {
          const path = `${await claudeDir($)}/settings.json`
          const raw = await $.fs.read(path)
          const data = JSON.parse(raw) as Record<string, unknown>
          const backup = `${path}.bak-statusband`
          if (!(await $.fs.exists(backup))) await $.fs.write(backup, raw)
          const msg = change(data)
          await $.fs.write(path, `${JSON.stringify(data, null, 2)}
`)
          // Le nouvel état s'affiche tout de suite (skills coupés ou actifs, plugins activés ou non) ; la lecture complète suit et le confirme.
          const cwdNow = (await $.session.cwd().catch(() => '')) as string
          const overrides = await readOverrides($, cwdNow)
          const on = (data.enabledPlugins ?? {}) as Record<string, boolean>
          await update($, catalog, c => (c ? { ...c, overrides, cli: c.cli?.map(p => (p.id in on ? { ...p, enabled: on[p.id] !== false } : p)) ?? null } : c))
          const names = skillList(overrides, Object.keys((await read($, catalog).catch(() => null))?.files ?? {}))
          if (names.length > 0) skillCount = { on: names.filter(n => skillIsOn(overrides, n)).length, off: names.filter(n => !skillIsOn(overrides, n)).length }
          $.ui.toast(msg)
          await update($, ui, x => ({ ...x }))
          void scanCatalog($).catch(() => undefined) // plugins et skills relus pour la fenêtre de réglages
        } catch (err) {
          $.ui.toast(L('Réglage non modifié : {0}', String(err).slice(0, 90)))
        }
      }
      // Plugins : on/off, effet après /reload-plugins.
      const togglePlugin = async (name: string) => {
        if (name.startsWith('statusband@')) {
          $.ui.toast(L('statusband ne peut pas se désactiver lui-même : passe par /plugin'))
          return
        }
        await editSettings(d => {
          const list = (d.enabledPlugins ?? {}) as Record<string, boolean>
          const on = list[name] !== false
          d.enabledPlugins = { ...list, [name]: !on }
          plugCache = null
          return on ? L("{0} désactivé : tape /reload-plugins pour l'appliquer", name.split('@')[0]) : L("{0} activé : tape /reload-plugins pour l'appliquer", name.split('@')[0])
        })
      }
      // Skills : skillOverrides dans settings.json (absent = actif, « off » = coupé). Un autre état (nom seul, manuel) repasse à actif.
      const toggleSkill = (name: string) =>
        editSettings(d => {
          const list = { ...((d.skillOverrides ?? {}) as Record<string, string>) }
          const key = name in list ? name : (Object.keys(list).find(k => k.endsWith(`:${name}`)) ?? name) // « chrome-browser » est rangé sous « anthropic-skills:chrome-browser »
          const on = (list[key] ?? 'on') === 'on'
          if (on) list[key] = 'off'
          else delete list[key]
          if (Object.keys(list).length === 0) delete d.skillOverrides
          else d.skillOverrides = list
          return on ? L('Skill {0} coupé : tape /reload-plugins pour l\'appliquer', name) : L('Skill {0} actif : tape /reload-plugins pour l\'appliquer', name)
        })
      // Advisor au démarrage : advisorModel dans settings.json (Off = clé retirée). /advisor dans le panneau ne vaut que pour la session.
      const setDefaultAdvisor = (id: string) =>
        editSettings(d => {
          if (id === 'off') delete d.advisorModel
          else d.advisorModel = id
          return id === 'off' ? L('Advisor coupé au démarrage des prochaines sessions') : L('Advisor {0} au démarrage des prochaines sessions', advisorName(id, names))
        })
      // Avatars perso : le sélecteur de fichiers Windows copie les .svg choisis dans le dossier des avatars.
      const addAvatars = async () => {
        const windows = (await $.env.get('APPDATA')) !== undefined
        const dir = await avatarDir($)
        if (!windows) {
          const got = await pickNative($, 'svg', L('Ajouter des compagnons (.svg)'), await home($) ?? '')
          if (!got.ok) {
            $.ui.toast(L('Copie tes .svg dans {0}', dir))
            return
          }
          const names: string[] = []
          for (const f of got.paths.filter(x => /\.svg$/i.test(x))) {
            const name = f.split(/[\\/]/).pop()!
            await $.fs.write(`${dir}/${name}`, await $.fs.read(f)).then(() => names.push(name), () => undefined)
          }
          if (names.length === 0) return
          await setAvatar(`custom:${names[0]}`)
          $.ui.toast(names.length === 1 ? L('{0} ajouté et choisi', customLabel(names[0]!)) : L('{0} compagnons ajoutés', names.length))
          return
        }
        const done = await runDialog($, pickSvgScript(dir.split('/').join('\\'), L('Ajouter des compagnons (.svg)'))).catch(err => ({ exitCode: 1, stdout: '', stderr: String(err) }))
        const added = done.stdout.split(/\r?\n/).map(l => l.trim()).filter(l => /\.svg$/i.test(l))
        if (done.exitCode !== 0) $.ui.toast(L('Ajout impossible : {0}', (done.stderr || '').slice(0, 90)))
        else if (added.length === 0) return
        else {
          await setAvatar(`custom:${added[0]}`)
          $.ui.toast(added.length === 1 ? L('{0} ajouté et choisi', customLabel(added[0]!)) : L('{0} compagnons ajoutés', added.length))
        }
      }
      const chooseAvatarDir = async () => {
        if ((await $.env.get('APPDATA')) === undefined) {
          const got = await pickNative($, 'dir', L('Dossier de tes compagnons (.svg)'), await avatarDir($))
          if (!got.ok) $.ui.toast(L('Pas de fenêtre de choix ici : copie tes .svg dans {0}', await avatarDir($)))
          else if (got.paths[0]) {
            await setPref('avatardir', got.paths[0])
            $.ui.toast(L('Compagnons lus dans {0}', got.paths[0]))
          }
          return
        }
        const done = await runDialog($, pickDirScript((await avatarDir($)).split('/').join('\\'), L('Dossier de tes compagnons (.svg)'))).catch(err => ({ exitCode: 1, stdout: '', stderr: String(err) }))
        const dir = done.stdout.trim()
        if (done.exitCode !== 0) $.ui.toast(L('Dossier non changé : {0}', (done.stderr || '').slice(0, 90)))
        else if (dir !== '') {
          await setPref('avatardir', dir)
          $.ui.toast(L('Compagnons lus dans {0}', dir))
        }
      }
      const restoreVscode = async () => {
        try {
          const path = await vscodeSettings($)
          const backup = `${path}.bak-statusband`
          await $.fs.write(path, restoreLook(await $.fs.read(path), await $.fs.read(backup)))
          $.ui.toast(L("Panneau Claude : réglages d'origine restaurés"))
          await update($, ui, x => ({ ...x }))
        } catch (err) {
          $.ui.toast(L('Restauration impossible : {0}', String(err).slice(0, 90)))
        }
      }
      const setAvatar = async (id: string) => {
        await $.store.set('avatar', id)
        await update($, ui, x => ({ ...x, avatar: id }))
      }
      // Police, taille, fond : modifie le settings.json de VS Code (copie de sécurité, refuse un fichier avec commentaires).
      const chooseLayout = async (id: string) => {
        if (id === 'ligne') return setCollapsed(true)
        if (collapsed) await setCollapsed(false)
        return setLayout(id)
      }
      const look = async (kind: string, value: string) => {
        try {
          const path = await vscodeSettings($)
          const raw = await $.fs.read(path)
          const { text, message } = applyLook(raw, kind, value)
          const backup = `${path}.bak-statusband`
          if (!(await $.fs.exists(backup))) await $.fs.write(backup, raw)
          await $.fs.write(path, text)
          $.ui.toast(L('Apparence : {0}', message.split(' ').map(w => L(w)).join(' ')))
          await update($, ui, x => ({ ...x }))
        } catch (err) {
          const why = err instanceof Error ? err.message : String(err)
          if (why.startsWith('NO_VSCODE_SETTINGS ')) $.ui.toast(L('Réglages de VS Code introuvables sur cette machine ({0}). VS Code à distance (Remote-SSH, WSL, conteneur) : ils sont sur ton PC.', why.slice(19)), { timeoutMs: 9000 })
          else $.ui.toast(L('Apparence impossible : {0}', L(why).slice(0, 100)))
        }
      }

      // Git : liste des branches chargée au clic (lancer git est interdit pendant le rendu), changement de branche sur demande.
      const gitCwd = async () => (await $.session.cwd().catch(() => '')) as string
      const openGit = async () => {
        if (menu !== 'git') {
          const cwd = await gitCwd()
          const out = cwd
            ? await $.process.run(['git', '-c', 'core.fsmonitor=false', '-C', cwd, 'for-each-ref', '--sort=-committerdate', '--count=8', '--format=%(refname:short)', 'refs/heads']).catch(() => undefined)
            : undefined
          const list = out?.exitCode === 0 ? out.stdout.split(/\r?\n/).filter(Boolean) : []
          await update($, ui, x => ({ ...x, branches: list }))
        }
        await toggle('git')
      }
      const switchBranch = async (name: string) => {
        if (working) {
          $.ui.toast(L('Changement de branche refusé : Claude travaille'))
          return
        }
        const cwd = await gitCwd()
        const done = await $.process.run(['git', '-c', 'core.fsmonitor=false', '-C', cwd, 'switch', name]).catch(err => ({ exitCode: 1, stdout: '', stderr: String(err) }))
        if (done.exitCode === 0) {
          $.ui.toast(L('Branche : {0}', name))
          await closeMenu()
          await refresh($)
        } else {
          $.ui.toast(L('Changement impossible : {0}', (done.stderr || done.stdout).split(/\r?\n/)[0]?.slice(0, 90)))
        }
      }

      // Colonne SESSION : une ligne = icône, étiquette │ valeur. Toute valeur soulignée est cliquable et ouvre son menu.
      const cost = fmtCost(s.usage?.cost?.usd)
      const cache = cacheState(s.usage?.promptCache, now)
      type Item = { key: string; icon: string | NonNullable<typeof below>; label: string; value: NonNullable<typeof below>; border?: string; chip?: NonNullable<typeof below> }
      const row = (key: string, icon: string | NonNullable<typeof below>, label: string, value: NonNullable<typeof below>, border?: string): Item => ({ key, icon, label, value, border })
      // Mise à jour : le texte et le bouton (dans la barre et dans les réglages).
      const doUpdate = () => runUpdate($, L, () => update($, ui, x => ({ ...x })))
      const updNode = () => {
        if (!upd) return <Text> </Text>
        if (upd.state === 'busy') return <Text bold color="#fbbf24">{L('Installation en cours…')}</Text>
        if (upd.state === 'done') return <Text bold color="#6fdc8c">{upd.msg === 'manual' ? L('✔ {0} installé, aucune erreur · tape /reload-plugins', upd.current) : L('✔ {0} installé, aucune erreur', upd.current)}</Text>
        if (upd.state === 'err') return <Button key="updatebtn" plain onPress={() => doUpdate()}><Text bold underline color="#f87171">{L('⚠ Échec : {0} · réessayer', upd.msg)}</Text></Button>
        return <Button key="updatebtn" plain onPress={() => doUpdate()}><Text bold underline color="#fbbf24">{L('⬆ {0} disponible · mettre à jour', upd.latest)}</Text></Button>
      }
      const renderRow = (it: Item) => (
        <Box key={it.key} flexDirection="row" alignItems="center">
          <Box width={3}>{typeof it.icon === 'string' ? <Text>{it.icon}</Text> : it.icon}</Box>
          <Box width={10}><Text dimColor>{L(it.label).padEnd(8)} │</Text></Box>
          {it.value}
        </Box>
      )
      // Pastille : fond teinté de la couleur de la puce (#rrggbb + 33 d'opacité), sans bordure.
      const tint = (c?: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? `${c}33` : '#2a2e36')
      // Sans couleur propre, le bord et le texte prennent ceux du thème de VS Code (clair ou sombre) ; le terminal garde son gris.
      const edge = e.surface === 'terminal' ? '#363a42' : undefined
      const chipOf = (style: string) => (it: Item) =>
        style === 'pastille' ? (
          <Box key={it.key} backgroundColor={tint(it.border)} paddingX={1} flexDirection="row" alignItems="center" gap={typeof it.icon === 'string' ? 0 : 1}>
            {typeof it.icon === 'string' ? (it.icon === '' ? null : <Text>{it.icon} </Text>) : it.icon}
            {it.chip ?? it.value}
          </Box>
        ) : style === 'carre' ? (
          <Box key={it.key} borderStyle="single" borderColor={it.border ?? edge} paddingX={1} flexDirection="row" alignItems="center" gap={typeof it.icon === 'string' ? 0 : 1}>
            {typeof it.icon === 'string' ? (it.icon === '' ? null : <Text>{it.icon} </Text>) : it.icon}
            {it.chip ?? it.value}
          </Box>
        ) : style === 'discret' || style === 'separe' ? (
          <Box key={it.key} flexDirection="row" alignItems="center" paddingRight={1}>
            {typeof it.icon === 'string' ? (it.icon === '' ? null : <Text color={it.border}>{it.icon} </Text>) : it.icon}
            {it.chip ?? it.value}
          </Box>
        ) : (
          <Box key={it.key} borderStyle="round" borderColor={it.border ?? edge} paddingX={1} flexDirection="row" alignItems="center" gap={typeof it.icon === 'string' ? 0 : 1}>
            {typeof it.icon === 'string' ? (it.icon === '' ? null : <Text>{it.icon} </Text>) : it.icon}
            {it.chip ?? it.value}
          </Box>
        )
      const chip = chipOf(chipStyle)
      // Une rangée de puces ; le style « séparées » met un filet │ entre elles.
      const chipLine = (style: string, list: Item[]) =>
        style === 'separe'
          ? list.flatMap((it, i) => (i === 0 ? [chipOf(style)(it)] : [<Text key={`sep-${it.key}`} color="#4b5563">│</Text>, chipOf(style)(it)]))
          : list.map(chipOf(style))
      // Un bouton-texte : la valeur elle-même, soulignée ; elle prend la couleur d'accent tant que son menu est ouvert.
      const pick = (key: string, menuName: string, content: NonNullable<typeof below>) => (
        <Button key={key} plain onPress={() => (menuName === 'git' ? openGit() : toggle(menuName))}>{content}<Text> </Text></Button>
      )
      const open = (name: string, color?: string) => (menu === name ? 'suggestion' : color)
      // L'icône cliquable d'une puce dont la valeur est colorée (une couleur ne survit pas dans un bouton).
      const iconPick = (key: string, menuName: string, icon: string) => <Button key={key} plain label={icon} onPress={() => toggle(menuName)} />
      const items: Item[] = []
      // Une puce-réglage : icône + nom en titre, puis la valeur cliquable avec sa flèche ▾.
      // Le texte coloré ne tient pas dans un bouton (VS Code) : la couleur passe par la bordure de la puce.
      const setting = (key: string, icon: string, label: string, menuName: string, value: string, border?: string) => {
        const btn = pick(`${key}menu`, menuName, <Text bold>{value} ▾</Text>)
        return { ...row(key, icon, label, btn, border), chip: <Box flexDirection="row" gap={1}><Text dimColor>{L(label)}</Text>{btn}</Box> }
      }
      // Voyant : 3 erreurs d'outil d'affilée = on suggère d'appeler Opus (agent code-dur).
      const stuck = (await read($, stats).catch(() => STATS0)).streak ?? 0
      if (stuck >= 3) items.push(row('stuck', '⚠', 'Alerte', <Text bold color="warning">{L("Ça coince : {0} erreurs d'affilée. Demander à Opus ?", stuck)}</Text>, '#f59e0b'))
      // Modèle et effort dans la même puce : « Sonnet 5.5 · Medium » ; la bordure suit l'effort, du froid au chaud.
      if (modelShown) items.push(setting('model', '🤖', 'Modèle', 'model', effort !== '' ? `${modelShown} · ${effortLabel(effort)}` : modelShown, effort !== '' ? effortColor(effort) : undefined))
      if (advisor !== '' || advisorKey === 'off') {
        const advOn = advisor !== '' && advisorKey !== 'off'
        items.push(setting('advisor', '🧑‍🏫', 'Advisor', 'adv', advOn ? `${advisor}${advisorOff ? ' ⚠' : ''}` : 'Off', advOn ? '#fbbf24' : '#6fdc8c'))
      }
      if (ponytail !== '') items.push(setting('ponytail', '🐴', 'Ponytail', 'pt', cap(ponytailShown), ponytailShown === 'off' ? undefined : '#6fdc8c'))
      if (s.folder || s.branch) {
        const gitInfo = (
          <Text underline color={open('git', 'success')}>
            🌿 {s.branch === 'HEAD détachée' ? L(s.branch) : s.branch}
            {s.dirty > 0 && <Text color="warning"> ● {s.dirty}</Text>}
            {s.ahead > 0 && <Text color="suggestion"> ↑{s.ahead}</Text>}
            {s.behind > 0 && <Text color="warning"> ↓{s.behind}</Text>}
          </Text>
        )
        items.push(
          row('project', '📁', 'Projet',
            <Box flexDirection="row">
              <Text color="suggestion"> {s.folder}</Text>
              {s.branch !== '' && <Text dimColor> · </Text>}
              {s.branch !== '' && pick('projectmenu', 'git', gitInfo)}
            </Box>)
        )
      }
      if (cost !== '') items.push(row('cost', '💰', 'Coût', pick('costmenu', 'cost', <Text bold underline color={open('cost')}>{cost}</Text>)))
      if (cache) {
        items.push(
          row('cache', iconPick('cachemenu', 'cache', '⚡'), 'Cache',
            <Text bold color={cache.warm ? '#6fdc8c' : '#fbbf24'}>{cache.warm ? L('Actif · {0}', cache.left) : L('Expiré')}</Text>, cache.warm ? '#6fdc8c' : '#fbbf24')
        )
      }

      // Widgets ajoutés par l'utilisateur.
      const c0 = s.usage?.context
      const enabledPlugins = Object.entries(((settings as { enabledPlugins?: Record<string, boolean> } | null)?.enabledPlugins) ?? {})
      if (widgets.has('clock')) items.push(row('clock', '🕐', 'Heure', <Text bold>{new Date(now).toLocaleTimeString(lang === 'fr' ? 'fr-FR' : 'en-US', { hour: '2-digit', minute: '2-digit' })}</Text>))
      const since = await read($, t0).catch(() => 0)
      if (widgets.has('session') && since > 0) {
        const min = Math.max(0, Math.round((now - since) / 60000))
        items.push(row('session', '⏱', 'Session', <Text bold>{min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min} min`}</Text>))
      }
      const st = { ...STATS0, ...(await read($, stats).catch(() => STATS0)) }
      const dur = (ms: number) => (ms >= 3600000 ? `${Math.floor(ms / 3600000)}h${String(Math.round((ms % 3600000) / 60000)).padStart(2, '0')}` : ms >= 60000 ? `${Math.round(ms / 60000)} min` : `${Math.round(ms / 1000)} s`)
      if (widgets.has('date')) items.push(row('date', '📆', 'Date', <Text bold>{new Date(now).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short' })}</Text>))
      if (widgets.has('turns')) items.push(row('turns', '💬', 'Messages', <Text bold>{st.turns > 1 ? L('{0} messages', st.turns) : L('{0} message', st.turns)}</Text>))
      if (widgets.has('tools')) items.push(row('tools', '🛠', 'Outils', <Text bold>{st.tools > 1 ? L('{0} outils', st.tools) : L('{0} outil', st.tools)}{st.errors > 0 ? ` · ${st.errors} ✗` : ''}</Text>, st.errors > 0 ? '#fbbf24' : undefined))
      if (widgets.has('lastturn') && st.lastTurnMs > 0) items.push(row('lastturn', '⏲', 'Dernier tour', <Text bold>{dur(st.lastTurnMs)}</Text>))
      const usd = s.usage?.cost?.usd
      if (widgets.has('rate') && usd !== undefined && since > 0 && now - since > 60000) items.push(row('rate', '📈', 'Coût / h', <Text bold>{fmtCost((usd * 3600000) / (now - since))}/h</Text>))
      if (widgets.has('dirty') && s.branch !== '') items.push(row('dirty', '📝', 'Modifiés', <Text bold color={s.dirty > 0 ? 'warning' : undefined}>{s.dirty > 1 ? L('{0} fichiers', s.dirty) : L('{0} fichier', s.dirty)}</Text>))
      if (widgets.has('tokens') && c0?.tokens !== undefined) items.push(row('tokens', '🧾', 'Tokens', <Text bold>{fmtTokens(c0.tokens)}</Text>))
      // Caveman : pas de fichier d'état, on retient le dernier choix fait ici ou par /caveman.
      const hasCaveman = enabledPlugins.some(([n, v]) => n.startsWith('caveman@') && v !== false)
      const cave = pick1.caveman ?? ''
      if (hasCaveman && widgets.has('caveman')) {
        items.push(row('caveman', iconPick('cavemenu', 'cave', '🪨'), 'Caveman', <Text bold color={cave === 'on' ? '#6fdc8c' : undefined} dimColor={cave !== 'on'}>{cave === 'on' ? 'On' : cave === 'off' ? 'Off' : '?'}</Text>, cave === 'on' ? '#6fdc8c' : undefined))
      }
      // Widgets perso (fichier widgets.json) : leur dernière sortie.
      const customDefs = await readCustomWidgets($)
      const outs = await read($, outputs).catch(() => ({} as Record<string, string>))
      for (const w of customDefs) {
        if (widgets.has(w.id)) items.push(row(w.id, w.icon, w.label, <Text bold>{outs[w.id] ?? '…'}</Text>))
      }
      // Raccourcis : n'importe quelle commande épinglée, lancée d'un clic.
      const pins = (await pref('pins', '')).split(',').filter(Boolean)
      for (const name of pins) {
        items.push(row(`pin-${name}`, '⌘', name, <Button key={`run-${name}`} plain label={`/${name}`} onPress={() => runCommand(name, '', `/${name}`)} />))
      }
      if (widgets.has('plugins')) {
        const n = enabledPlugins.filter(([, v]) => v !== false).length
        items.push(row('plugins', '🧩', 'Plugins', <Button key="pluginsmenu" plain onPress={() => openSettings()}><Text bold underline>{L('{0} actifs', n)}</Text><Text> </Text></Button>))
      }

      if (upd) items.push(row('update', '🔔', 'Mise à jour', updNode(), upd.state === 'err' ? '#f87171' : upd.state === 'done' ? '#6fdc8c' : '#fbbf24'))
      if (widgets.has('skills')) {
        items.push(row('skills', '📚', 'Skills', <Button key="skillsmenu" plain onPress={() => openSettings()}><Text bold underline>{skillCount ? L('{0} actifs', skillCount.on) : '…'}</Text><Text> </Text></Button>))
      }

      items.splice(0, items.length, ...items.filter(it => !hidden.has(it.key)))
      const sess = [heading('SESSION'), ...items.map(renderRow)]

      // Colonne LIMITES : contexte, 5 heures, 7 jours, compactage.
      const lim = [heading('LIMITES')]
      const ctx = contextPct(s.usage)
      const reset = (iso?: string) => (timeLeft(iso, now) === '' ? '' : `reset ${lang === 'en' ? timeLeft(iso, now).replace(/(\d)j\b/, '$1d') : timeLeft(iso, now)}`)
      const c = s.usage?.context
      const warn = compactLevel(c?.tokens, c?.window)
      const counts = c?.tokens !== undefined && c.window ? `${fmtTokens(c.tokens)} / ${fmtTokens(c.window)}` : ''
      if (ctx !== null && !hidden.has('ctxbar')) lim.push(bar('ctxbar', '🧠', 'Contexte', ctx, counts))
      const five = limitOf(s.usage, 'five_hour')
      if (five && !hidden.has('5h')) lim.push(bar('5h', '⏳', '5 heures', five.percentUsed, reset(five.resetsAt), five.percentUsed >= 80))
      const week = limitOf(s.usage, 'seven_day')
      if (week && !hidden.has('7j')) lim.push(bar('7j', '📅', '7 jours', week.percentUsed, reset(week.resetsAt), week.percentUsed >= 80))
      if (ctx !== null && !hidden.has('compactrow')) {
        lim.push(
          <Box key="compactrow" flexDirection="row" gap={1}>
            <Button key="compact" plain onPress={compact}><Text color="suggestion">{L('⟲ Compacter')}</Text></Button>
            {warn !== 'ok' && <Text color={warn === 'now' ? 'error' : 'warning'}>{L('⚠ Auto-compactage proche (≈367k)')}</Text>}
          </Box>
        )
      }

      // Par-dessus l'humeur : limite à 80 %, compactage proche, cache expiré, accessoire selon le niveau ponytail.
      const flags = {
        hot: [ctx, five?.percentUsed, week?.percentUsed].some(p => p !== undefined && p !== null && p >= 80),
        cold: cache !== null && !cache.warm,
        hat: LEVELS.includes(ponytail) && ponytail !== 'off' ? ponytail : '',
        task: taskOf(doing),
        wear: wearOf(await pref('wear', '')),
      }
      const moodText = L(face === 'work' && flags.task !== '' ? TASK_LABEL[flags.task] : MOOD_LABEL[face])
      const showAvatar = e.surface !== 'terminal' && options.showAvatar !== false && !hidden.has('avatar')
      // L'équipe : une ligne par sous-agent (qui, ce qu'il fait, sur quoi, depuis quand). Un clic sur son nom ouvre sa fiche.
      const team = hidden.has('agents') ? [] : crewRows(await read($, crew).catch(() => ({}) as Crew), now)
      const teamOn = team.filter(isActive).length
      const teamText = teamOn > 0 ? (teamOn > 1 ? L('{0} agents au travail', teamOn) : L('{0} agent au travail', teamOn)) : L('Agents : terminé')
      const sprite = (r: CrewRow, w: number) => {
        const svg = crewSvg(r.state, crewColor(r.info.type), r.acts[0]?.tool)
        return e.surface === 'terminal'
          ? <Text key={`crew-pic-${r.id}`} color={crewColor(r.info.type)}>{r.state === 'done' ? '✓' : r.state === 'fail' ? '✗' : '●'}</Text>
          : <Svg key={`crew-pic-${r.id}`} source={motion === 'calme' ? calm(svg) : svg} alt={r.info.type} width={w} height={Math.round((w * 14) / 22)} />
      }
      const doingText = (r: CrewRow) => {
        const act = r.acts[0]
        if (r.state === 'done') return L('Fini')
        if (r.state === 'fail') return L('Arrêté')
        if (r.state === 'wait') return L('Attend la suite')
        return r.state === 'work' && act ? L(act.label, shortPath(act.what, r.info.cwd)) : L('Réfléchit…')
      }
      // La musique : titre, artiste, lecteur, et les boutons que ce lecteur accepte (une radio en direct n'a pas de « suivant »).
      const wantsMusic = !hidden.has('music')
      if (!pane && (wantsMusic ? mediaState === 'off' : mediaChild !== null)) $.clock.after(0, () => (wantsMusic ? startMedia($) : stopMedia($)).catch(() => undefined))
      const track = wantsMusic ? await read($, media).catch(() => null) : null
      const control = async (command: MediaCommand) => {
        try {
          if (mediaChild === null) throw new Error(L('lecteur introuvable'))
          await $.process.send({ token: mediaChild, text: `${command}\n` })
          if (command.startsWith('vol ')) await update($, media, t => t && { ...t, volume: Number(command.slice(4)) }) // sans attendre la réponse de Windows
          if (command === 'next' && track?.jump) $.ui.toast(L('La suite arrive dans quelques secondes (lecture automatique)'))
        } catch (err) {
          $.ui.toast(L('{0} impossible : {1}', L('Musique'), String(err).slice(0, 80)))
        }
      }
      // Le volume du lecteur : − et + de 10 en 10, le haut-parleur coupe ou remet le son.
      const volume = track?.volume ?? null
      const volumeBox = volume !== null && (
        <Box key="volume" flexDirection="row" flexWrap="nowrap" alignItems="center" flexShrink={0}>
          <Button key="music-mute" plain label={volume === 0 ? '🔇' : '🔊'} onPress={() => control('mute')} />
          <Button key="music-quieter" plain label="−" onPress={() => control(`vol ${Math.max(0, Math.ceil(volume / 10) * 10 - 10)}`)} />
          <Text dimColor>{volume}%</Text>
          <Button key="music-louder" plain label="+" onPress={() => control(`vol ${Math.min(100, Math.floor(volume / 10) * 10 + 10)}`)} />
        </Box>
      )
      const musicBox = (short: boolean) => track && (
        <Box key="music" flexDirection="row" flexWrap="nowrap" alignItems="center" gap={1} {...(short ? { flexShrink: 1 } : {})}>
          {e.surface === 'terminal' ? <Text color={pal.ok}>♪</Text> : <Svg source={motion === 'calme' ? still(mediaSvg(track.playing, pal.ok)) : mediaSvg(track.playing, pal.ok)} alt={L('Musique')} width={21} height={16} />}
          <Box flexDirection="row" flexWrap="nowrap" flexShrink={0}>
            {track.prev && !short && <Button key="music-prev" plain label={'⏮\ufe0e'} onPress={() => control('prev')} />}
            <Button key="music-toggle" plain label={track.playing ? '⏸\ufe0e' : '▶\ufe0e'} onPress={() => control('toggle')} />
            {track.next && <Button key="music-next" plain label={'⏭\ufe0e'} onPress={() => control('next')} />}
          </Box>
          <Box flexDirection="column" flexGrow={1} flexShrink={1}><Text wrap="truncate">{track.title}{!short && <Text dimColor wrap="truncate">{track.artist !== '' ? ` · ${track.artist}` : ''} · {track.app}</Text>}</Text></Box>
          {!short && volumeBox}
        </Box>
      )
      const teamOpen = state.prefs?.['crew-open'] ?? ''
      const setMemo = (k: string, v: string) => update($, ui, x => ({ ...x, prefs: { ...(x.prefs ?? {}), [k]: v } })) // le temps de la session seulement
      const viewAgent = async (id: string) => {
        const shown = await $.ui.view({ agentId: id }).catch(err => ({ deny: String(err) }))
        if (shown?.deny !== undefined) $.ui.toast(L("Conversation non ouverte ici : elle est dans la liste des tâches de Claude Code ({0})", shown.deny.slice(0, 60)))
      }
      const crewCard = (r: CrewRow) => {
        const { info } = r
        const size = info.contextWindowSize
        const facts = [
          modelName(info.model), `${fmtTokens(info.tokenCount)} tokens${size ? ` (${Math.round((info.tokenCount / size) * 100)}%)` : ''}`,
          r.tools > 1 ? L('{0} outils', r.tools) : L('{0} outil', r.tools), r.errors > 0 ? `${r.errors} ✗` : '', fmtCost(info.cost?.usd),
        ].filter(t => t !== '')
        return (
          <Box key={`crew-card-${r.id}`} flexDirection="column" paddingLeft={5}>
            <Text wrap="truncate">{info.description}</Text>
            <Text dimColor wrap="truncate">📁 {info.cwd}</Text>
            <Text dimColor wrap="truncate">{facts.join(' · ')}</Text>
            {r.acts.slice(r.state === 'work' ? 1 : 0, 4).map((a, i) => <Text key={`crew-act-${i}`} dimColor wrap="truncate">↳ {L(a.label, shortPath(a.what, info.cwd))}</Text>)}
            <Button key={`crew-view-${r.id}`} plain dimColor label={L('Voir sa conversation')} onPress={() => viewAgent(r.id)} />
          </Box>
        )
      }
      const crewLine = (r: CrewRow) => (
        <Box key={`crew-${r.id}`} flexDirection="row" flexWrap="nowrap" alignItems="center" gap={1}>
          {sprite(r, 33)}
          <Box flexShrink={0}><Button key={`crew-btn-${r.id}`} plain label={r.info.type} onPress={() => setMemo('crew-open', teamOpen === r.id ? '' : r.id)} /></Box>
          <Box flexGrow={1} flexShrink={1} flexDirection="column"><Text wrap="truncate">{doingText(r)}<Text dimColor wrap="truncate"> · {r.info.description}</Text></Text></Box>
          <Box flexShrink={0}><Text dimColor>{fmtAge((r.endedAt || now) - r.info.startTime)} · {fmtTokens(r.info.tokenCount)}</Text></Box>
        </Box>
      )
      const CREW_MAX = team.length === 4 ? 4 : 3 // pas de bouton « Afficher les autres » pour un seul agent de plus
      const crewAll = state.prefs?.['crew-all'] === '1'
      // Repliée, l'équipe tient sur une ligne : les personnages et leur nombre.
      const crewFolded = (await pref('crewfold', '')) === '1'
      const crewHead = <Button key="crewfold" plain dimColor label={`${crewFolded ? '▸' : '▾'} ${teamText}`} onPress={() => setPref('crewfold', crewFolded ? '' : '1')} />
      const crewBox = team.length === 0 ? null : (
        <Box key="crew" flexDirection="column">
          <Box flexDirection="row" gap={1} alignItems="center">{crewHead}{crewFolded && team.slice(0, 8).map(r => sprite(r, 33))}</Box>
          {!crewFolded && team.slice(0, crewAll ? 12 : CREW_MAX).flatMap(r => (r.id === teamOpen ? [crewLine(r), crewCard(r)] : [crewLine(r)]))}
          {!crewFolded && team.length > CREW_MAX && (
            <Button key="crewall" plain dimColor label={crewAll ? L('▴ Réduire la liste') : L('▾ Afficher les {0} autres', team.length - CREW_MAX)} onPress={() => setMemo('crew-all', crewAll ? '' : '1')} />
          )}
        </Box>
      )
      if (collapsed && !pane) {
        const pct = (p: number | null | undefined, icon: string) =>
          p === null || p === undefined ? null : <Text key={icon} color={toneColor(p, pal)}>{icon} {Math.round(p)}%</Text>
        const mini = [
          s.model && <Text key="m" bold>{s.model}</Text>,
          pct(ctx, '🧠'), pct(five?.percentUsed, '⏳'), pct(week?.percentUsed, '📅'),
          cost !== '' && <Text key="c" bold>💰 {cost}</Text>,
        ].filter(Boolean)
        return stack(
          <Box flexDirection="row" gap={2} alignItems="center">
            {mini}
            {musicBox(true)}
            {team.length > 0 && <Box key="crew" flexDirection="row" gap={1} alignItems="center">{team.slice(0, 5).map(r => sprite(r, 28))}<Text dimColor>{teamText}</Text></Box>}
            <Box flexGrow={1} />
            <Button key="expand" plain onPress={() => setCollapsed(false)}><Text dimColor>{L('+ Déplier')}</Text></Button>
            {showAvatar && <Svg source={art(face, flags)} alt={`${charLabel} : ${L(MOOD_ALT[face])}`} width={32} height={32} />}
          </Box>
        )
      }
      const avatarCol = (
        <Box flexDirection="column" alignItems="center" flexShrink={0}>
          {/* Le terminal ne dessine pas de SVG : pas d'avatar là-bas. */}
          {showAvatar && <Svg source={art(face, flags)} alt={`${charLabel} : ${L(MOOD_ALT[face])}`} width={avatarPx} height={avatarPx} />}
          {showAvatar && !hidden.has('moodlabel') && moodText !== '' && <Text dimColor>{moodText}</Text>}
          <Box alignSelf="flex-end"><Button key="lookmenu" plain dimColor label="⚙" onPress={() => (menu === 'look' ? toggle('look') : openSettings())} /></Box>
        </Box>
      )
      // Réduire : un petit « − » discret au bout de la rangée de puces.
      const collapseBtn = <Button key="collapse" plain onPress={() => setCollapsed(true)}><Text dimColor>−</Text></Button>
      const chipRow = (
        <Box flexDirection="row" flexWrap="nowrap" alignItems="flex-start">
          <Box flexDirection="row" flexWrap="wrap" gap={chipStyle === 'discret' ? 2 : 1} flexGrow={1} flexShrink={1} alignItems="center">{chipLine(chipStyle, items)}</Box>
          <Box flexShrink={0}>{collapseBtn}</Box>
        </Box>
      )
      const barCol = <Box flexDirection="column">{lim.slice(1)}</Box>
      // Mise en page compacte : jauges côte à côte (nom, cases, %, détail), sans emoji.
      const slim = (key: string, label: string, p: number, extra: string) => (
        <Box key={key} flexDirection="row" flexWrap="nowrap" gap={1}>
          <Text dimColor>{L(label)}</Text>
          <Text><Text color={toneColor(p, pal)}>{cells(p, barCells, glyph)[0]}</Text><Text color={hollow}>{cells(p, barCells, glyph)[1]}</Text></Text>
          <Text color={toneColor(p, pal)}>{Math.round(p)}%</Text>
          {p >= 80 && key !== 'ctxbar' && <Text>💀</Text>}
          {extra !== '' && <Text dimColor>{extra}</Text>}
        </Box>
      )
      const span = (iso?: string) => reset(iso).replace(/^reset /, '')
      const slimBars = [
        ctx !== null && !hidden.has('ctxbar') && slim('ctxbar', 'Contexte', ctx, c?.tokens !== undefined ? fmtTokens(c.tokens) : ''),
        five && !hidden.has('5h') && slim('5h', '5 h', five.percentUsed, span(five.resetsAt)),
        week && !hidden.has('7j') && slim('7j', '7 j', week.percentUsed, span(week.resetsAt)),
      ].filter(Boolean)
      // « Compacter » suit les puces : seul au bout des jauges, il prendrait une ligne de plus.
      const slimCompact = ctx !== null && !hidden.has('compactrow') && (
        <Box key="compactrow" flexDirection="row" flexWrap="nowrap" gap={1}>
          <Button key="compact" plain dimColor label={L('⟲ Compacter')} onPress={compact} />
          {warn !== 'ok' && <Text color={warn === 'now' ? 'error' : 'warning'}>{L('⚠ Auto-compactage proche (≈367k)')}</Text>}
        </Box>
      )
      // Panneau étroit : le filet │ des puces « séparées » tomberait en bout de ligne, un simple espace les sépare.
      const narrow = (Number(e.props?.bodyColumns) || 0) < 90
      const sidePx = Math.round(avatarPx * 0.75)
      const music = musicBox(false)
      const rows = [
        layout === 'compacte' ? (
          <Box key="main" flexDirection="row" flexWrap="nowrap" gap={1} alignItems="center">
            <Box flexDirection="column" flexGrow={1} flexShrink={1}>
              <Box flexDirection="row" flexWrap="wrap" columnGap={1} alignItems="center">{chipLine(chipStyle === 'separe' && narrow ? 'discret' : chipStyle, items.map(it => ({ ...it, chip: it.value })))}{slimCompact}</Box>
              <Box flexDirection="row" flexWrap="wrap" columnGap={2} alignItems="center">{slimBars}</Box>
              {!narrow && music}
            </Box>
            {showAvatar && <Box flexShrink={0}><Svg source={art(face, flags)} alt={`${charLabel} : ${L(MOOD_ALT[face])}`} width={sidePx} height={sidePx} /></Box>}
            <Box flexDirection="column" flexShrink={0} alignItems="center">
              <Button key="lookmenu" plain dimColor label="⚙" onPress={() => (menu === 'look' ? toggle('look') : openSettings())} />
              {collapseBtn}
            </Box>
          </Box>
        ) : layout === 'fiche' ? (
          <Box key="main" flexDirection="row" gap={4}>
            <Box flexDirection="column">{sess}</Box>
            <Box flexDirection="column">{lim}</Box>
            <Box flexGrow={1} />
            <Box flexDirection="column" alignItems="flex-end">
              {collapseBtn}
              {avatarCol}
            </Box>
          </Box>
        ) : layout === 'haut' ? (
          <Box key="main" flexDirection="column" gap={1}>
            <Box flexDirection="row" alignItems="center" gap={2}>
              {showAvatar && <Svg source={art(face, flags)} alt={`${charLabel} : ${L(MOOD_ALT[face])}`} width={Math.round(avatarPx * 0.75)} height={Math.round(avatarPx * 0.75)} />}
              {showAvatar && !hidden.has('moodlabel') && moodText !== '' && <Text dimColor>{moodText}</Text>}
              <Box flexGrow={1} />
              <Button key="lookmenu" plain dimColor label="⚙" onPress={() => (menu === 'look' ? toggle('look') : openSettings())} />
            </Box>
            {chipRow}
            {barCol}
          </Box>
        ) : layout === 'centre' ? (
          <Box key="main" flexDirection="row" flexWrap="nowrap" gap={3} alignItems="center">
            <Box flexDirection="column" flexGrow={1} flexShrink={1}>{chipRow}</Box>
            {avatarCol}
            <Box flexDirection="column" flexGrow={1}>{barCol}</Box>
          </Box>
        ) : layout === 'gauche' ? (
          <Box key="main" flexDirection="row" flexWrap="nowrap" gap={3}>
            {avatarCol}
            <Box flexDirection="column" flexGrow={1} flexShrink={1}>{chipRow}{barCol}</Box>
          </Box>
        ) : (
          // La colonne des puces rétrécit (les puces passent à la ligne) au lieu de pousser le compagnon dessous.
          <Box key="main" flexDirection="row" flexWrap="nowrap" gap={3}>
            <Box flexDirection="column" flexGrow={1} flexShrink={1}>
              {layout === 'jauges' ? [<Box key="b">{barCol}</Box>, <Box key="c">{chipRow}</Box>] : [<Box key="c">{chipRow}</Box>, <Box key="b">{barCol}</Box>]}
            </Box>
            {avatarCol}
          </Box>
        ),
      ]
      if (music && (narrow || layout !== 'compacte')) rows.push(music)
      if (crewBox) rows.push(crewBox)

      // Sous-menus : un filet, puis une ligne par réglage « TITRE  [choix] [choix] ».
      const choices = (name: string, title: string, items: [string, string][], current: string, pick: (id: string) => unknown) => (
        <Box key={name} flexDirection="row" gap={1}>
          <Text bold color="suggestion">{L(title).padEnd(13)}</Text>
          {items.map(([id, label]) => (
            <Button
              key={`${name}-${id}`}
              label={id === current ? `✓ ${L(label)}` : L(label)}
              {...(id === current ? { variant: 'primary' as const } : { plain: true as const, dimColor: true })}
              onPress={() => pick(id)}
            />
          ))}
        </Box>
      )
      const shows = (name: string, title: string, list: [string, string][]) => (
        <Box key={name} flexDirection="row" gap={1} flexWrap="wrap">
          <Text bold color="suggestion">{L(title).padEnd(13)}</Text>
          {list.map(([id, label]) => (
            <Button key={`show-${id}`} plain {...(hidden.has(id) ? { dimColor: true } : {})} label={hidden.has(id) ? `○ ${L(label)}` : `● ${L(label)}`} onPress={() => toggleShown(id)} />
          ))}
        </Box>
      )
      const help = (key: string, text: string) => <Text key={key} dimColor>{L(text)}</Text>
      const tools = (name: string, title: string, items: [string, string][], onPress: (id: string) => unknown) => (
        <Box key={name} flexDirection="row" gap={1}>
          <Text bold color="suggestion">{L(title).padEnd(13)}</Text>
          {items.map(([id, label]) => <Button key={`${name}-${id}`} plain label={L(label)} onPress={() => onPress(id)} />)}
        </Box>
      )
      // Filet + petite croix rouge cliquable, décalée à droite, en haut de chaque menu (pas de variante rouge pour un bouton : le fond rouge est celui du Box).
      if (menu !== '') rows.push(<Box key="rule" flexDirection="row" gap={2} alignItems="center"><Text dimColor>{'─'.repeat(46)}</Text><Box backgroundColor="#e5484d" paddingX={1}><Button key="closemenu" plain label="✕" onPress={closeMenu} /></Box></Box>)
      const updateHint = engine !== '' && olderThan(engine, NEWEST_SINCE) && (
        <Text key="oldengine" color="warning">{L('⚠ Ton Claude Code ({0}) ne connaît pas encore {1} : mets-le à jour ({2} ou plus).', engine, 'Opus 5.6 / Sonnet 5.6', NEWEST_SINCE)}</Text>
      )
      if (menu === 'pt' && ponytail !== '') {
        rows.push(choices('pt', 'PONYTAIL', LEVELS.map(l => [l, cap(l)]), ponytailShown, setLevel))
        rows.push(help('pthelp', 'Niveau de concision des réponses : plus il monte, moins il consomme de tokens.'))
      }
      if (menu === 'adv') {
        rows.push(choices('adv', 'CETTE SESSION', ADVISORS.map(a => [a, a === 'off' ? 'Off' : advisorName(a, names)]), advisorKey, setAdvisor))
        rows.push(choices('advdefault', 'AU DÉMARRAGE', ADVISORS.map(a => [a, a === 'off' ? 'Off' : advisorName(a, names)]), extras.advisorKey || 'off', setDefaultAdvisor))
        rows.push(help('advhelp', "L'advisor est un 2e modèle (plus fort) consulté avant les gros choix : il consomme en plus du modèle principal."))
        if (advisorOff) rows.push(<Text key="advweak" color="warning">{L('⚠ {0} est moins fort que {1} : Claude Code ne le consulte pas. Choisis un advisor au moins aussi fort.', advisor, modelShown)}</Text>)
        if (updateHint) rows.push(updateHint)
      }
      if (menu === 'cache') {
        rows.push(help('cachehelp1', 'CACHE · Claude relit toute la conversation à chaque message.'))
        rows.push(help('cachehelp2', 'Tant que le cache est actif, cette relecture coûte une fraction du prix et va plus vite.'))
        rows.push(help('cachehelp3', 'Passé 1 h sans message il expire : le prochain message est facturé plein tarif.'))
      }
      if (menu === 'git') {
        rows.push(
          branches.length > 0
            ? choices('git', 'BRANCHE', branches.map(b => [b, b]), s.branch, switchBranch)
            : help('gitnone', 'BRANCHE · aucune autre branche locale.'),
          help('githelp', '● fichiers modifiés · ↑ commits à envoyer · ↓ commits à récupérer. Cliquer une branche lance « git switch » (refusé si Claude travaille).')
        )
      }
      if (menu === 'model' || menu === 'effort') {
        rows.push(
          choices('model', 'MODÈLE', MODELS.map(m => [m, advisorName(m, names)]), modelShown.split(' ')[0]?.toLowerCase() ?? '', setModel),
          choices('effort', 'EFFORT', EFFORTS.map(l => [l, effortLabel(l)]), effort, setEffort),
          help('efforthelp', "Effort : plus il est haut, plus Claude réfléchit (et consomme). Max ne dure que pour cette session."),
          help('modelhelp1', "Pour cette session seulement. La valeur réelle est celle de cette barre : le sélecteur du bas de VS Code ne relit pas un effort choisi ici (limite de l'extension)."),
          help('modelhelp2', 'Changer de modèle en cours de route vide le cache : le prochain message est facturé plein tarif.')
        )
        if (updateHint) rows.push(updateHint)
      }
      if (menu === 'cave') {
        rows.push(
          choices('cave', 'CAVEMAN', [['on', 'On'], ['off', 'Off']], cave, setCaveman),
          help('cavehelp', 'On lance /caveman (réponses courtes) ; Off envoie « normal answers », comme le prévoit le plugin.')
        )
      }
      if (menu === 'cost') {
        rows.push(
          help('costhelp1', "COÛT · estimation de la conversation en cours, aux tarifs de l'API."),
          help('costhelp2', "Sur abonnement, ce n'est pas ce que tu paies : c'est ce que ça vaudrait.")
        )
      }
      const updOn = String(await $.store.get('updcheck').catch(() => '')) !== 'off'
      const setUpdCheck = async (on: boolean) => {
        await $.store.set('updcheck', on ? '' : 'off')
        await checkUpdate($, true)
        await update($, ui, x => ({ ...x }))
      }
      const checkNow = async () => {
        const failed = await checkUpdate($, true)
        $.ui.toast(failed !== '' ? L('Impossible de joindre GitHub : {0}', failed) : upd ? L('Nouvelle version disponible : {0}', upd.latest) : L('statusband est à jour ({0})', (await ownVersion($)) || '?'))
        await update($, ui, x => ({ ...x }))
      }
      const openSettings = async () => {
        void scanCatalog($).catch(() => undefined) // la liste des plugins et des skills se lit pendant que la fenêtre s'ouvre
        try {
          await $.ui.open({ id: PANE, title: L('Réglages · statusband'), focus: true })
        } catch {
          await toggle('look') // pas de fenêtre possible ici : réglages sous la barre
        }
      }
      const settingsRows = () => [
          help('lookhead1', 'AFFICHAGE · ● affiché, ○ masqué (clic pour basculer)'),
          shows('showchips', 'PUCES', [['model', 'Modèle'], ['advisor', 'Advisor'], ['ponytail', 'Ponytail'], ['project', 'Projet'], ['cost', 'Coût'], ['cache', 'Cache']]),
          shows('showbars', 'JAUGES', [['ctxbar', 'Contexte'], ['5h', '5 heures'], ['7j', '7 jours'], ['compactrow', 'Compacter'], ['avatar', 'Avatar'], ['agents', 'Agents'], ['music', 'Musique']]),
          help('lookhead2', 'HUD'),
          choices('scale', 'TAILLE DU HUD', [['s', 'Petite'], ['m', 'Normale'], ['l', 'Grande']], scale, setScale),
          choices('layout', 'MISE EN PAGE', LAYOUTS.map(([id, label]) => [id, label]), collapsed ? 'ligne' : layout, chooseLayout),
          choices('avatar', 'PERSONNAGE', AVATARS.map(a => [a, CHARS[a].label]), charId || char, setAvatar),
          help('lookhead3', 'ÉDITEUR VS CODE (police et fond du panneau Claude)'),
          tools('font', 'POLICE', Object.entries(FONTS).map(([id, f]) => [id, f.label]), id => look('font', id)),
          tools('size', 'TAILLE', [['-', 'A−'], ['+', 'A+']], v => look('size', v)),
          tools('bg', 'FOND', Object.entries(BACKGROUNDS).map(([id, b]) => [id, b.label]), id => look('bg', id)),
          choices('bars', 'TEINTE', Object.entries(PALETTES).map(([id, p]) => [id, p.label]), Object.keys(PALETTES).find(id => PALETTES[id] === pal) ?? '', setPalette),
          tools('reset', 'RÉGLAGES', [['all', '↺ Tout remettre par défaut']], () => resetLook()),
      ]
      if (pane) {
        // Fenêtre de réglages : des cartes, chacune avec un aperçu de ce qu'elle change.
        const vs = await currentLook($)
        // Une carte : les réglages principaux restent ouverts, les autres se déplient d'un clic (fold).
        const card = (key: string, icon: string, title: string, note: string, body: any, fold = false) => {
          const open = !fold || state.prefs?.[`card-${key}`] === '1'
          return (
            <Box key={key} flexDirection="column" borderStyle="round" borderColor={edge} paddingX={1}>
              {fold ? (
                <Button key={`fold-${key}`} plain label={`${open ? '▾' : '▸'} ${icon} ${L(title)}`}
                  onPress={() => update($, ui, x => ({ ...x, prefs: { ...(x.prefs ?? {}), [`card-${key}`]: open ? '' : '1' } }))} />
              ) : (
                <Box flexDirection="row" gap={1}>
                  <Text>{icon}</Text>
                  <Text bold color="suggestion">{L(title)}</Text>
                </Box>
              )}
              {open && note !== '' && <Text dimColor>{L(note)}</Text>}
              {open && <Box flexDirection="column" marginTop={1}>{body}</Box>}
            </Box>
          )
        }
        const sub = (t: string) => <Text key={`sub-${t}`} dimColor bold>{L(t)}</Text>
        // Une option : le choix actuel en pastille pleine, les autres en simple texte.
        const opt = (key: string, label: string, active: boolean, onPress: () => unknown) => (
          <Button key={key} label={active ? `✓ ${L(label)}` : L(label)} {...(active ? { variant: 'primary' as const } : { plain: true as const })} onPress={onPress} />
        )
        const swatch = (colors: string[], w = 2) => (
          <Box flexDirection="row">{colors.map((c, i) => <Text key={i} color={c}>{'■'.repeat(w)}</Text>)}</Box>
        )
        const meter = (g: string, n: number) => {
          const [full, empty] = cells(62, n, g)
          return <Box flexDirection="row"><Text color={toneColor(62, pal)}>{full}</Text><Text color={pal.empty}>{empty}</Text></Box>
        }
        // Un réglage au pas (pas de curseur glissant dans le panneau) : − valeur +, borné.
        const stepper = (key: string, value: number, unit: string, step: number, min: number, max: number, set: (v: number) => unknown) => (
          <Box key={key} flexDirection="row" gap={1} alignItems="center">
            <Button key={`${key}-minus`} plain {...(value <= min ? { dimColor: true } : {})} label="−" onPress={() => set(Math.max(min, value - step))} />
            <Text bold>{value} {L(unit)}</Text>
            <Button key={`${key}-plus`} plain {...(value >= max ? { dimColor: true } : {})} label="+" onPress={() => set(Math.min(max, value + step))} />
          </Box>
        )
        // Une liste longue : les premiers, puis « Afficher les N autres ».
        const folded = <T,>(name: string, list: T[], keep: number) => (state.prefs?.[`open-${name}`] === '1' ? list : list.slice(0, keep))
        const foldBtn = (name: string, total: number, keep: number) =>
          total <= keep ? null : (
            <Button key={`more-${name}`} plain dimColor
              label={state.prefs?.[`open-${name}`] === '1' ? L('▴ Réduire la liste') : L('▾ Afficher les {0} autres', total - keep)}
              onPress={() => update($, ui, x => ({ ...x, prefs: { ...(x.prefs ?? {}), [`open-${name}`]: x.prefs?.[`open-${name}`] === '1' ? '' : '1' } }))} />
          )
        // Une ligne réglable : nom à gauche (largeur fixe), contrôles à droite.
        const line = (key: string, label: string, body: any) => (
          <Box key={key} flexDirection="row" alignItems="center">
            <Box width={12} flexShrink={0}><Text dimColor>{L(label)}</Text></Box>
            <Box flexDirection="row" gap={1} flexWrap="wrap" alignItems="center">{body}</Box>
          </Box>
        )
        const toggleRow = (id: string, icon: string, label: string) => (
          <Box key={`row-${id}`} flexDirection="row" alignItems="center">
            <Box width={2}><Text color={hidden.has(id) ? '#6b7280' : '#6fdc8c'}>{hidden.has(id) ? '○' : '●'}</Text></Box>
            <Box width={3}><Text dimColor={hidden.has(id)}>{icon}</Text></Box>
            <Box width={12}><Text color={hidden.has(id) ? '#6b7280' : undefined} strikethrough={hidden.has(id)}>{L(label)}</Text></Box>
            <Button key={`show-${id}`} plain {...(hidden.has(id) ? { dimColor: true } : {})} label={hidden.has(id) ? L('Masqué') : L('Visible')} onPress={() => toggleShown(id)} />
          </Box>
        )
        const widgetRow = (id: string, icon: string, label: string, hint: string) => (
          <Box key={`wrow-${id}`} flexDirection="row" alignItems="center">
            <Box width={2}><Text color={widgets.has(id) ? '#6fdc8c' : '#6b7280'}>{widgets.has(id) ? '●' : '○'}</Text></Box>
            <Box width={3}><Text dimColor={!widgets.has(id)}>{icon}</Text></Box>
            <Box width={12}><Text color={widgets.has(id) ? undefined : '#6b7280'}>{L(label)}</Text></Box>
            <Box width={11}><Button key={`widget-${id}`} plain {...(widgets.has(id) ? {} : { dimColor: true })} label={widgets.has(id) ? L('Retirer') : L('Ajouter')} onPress={() => toggleWidget(id)} /></Box>
            <Text dimColor>{L(hint)}</Text>
          </Box>
        )
        const palId = Object.keys(PALETTES).find(id => PALETTES[id] === pal) ?? ''
        const current = collapsed ? 'ligne' : layout
        const charTile = (id: string, label: string) => (
          <Box key={`pv-${id}`} flexDirection="column" alignItems="center" width={11}>
            <Svg source={id === charId || (charId === '' && id === 'cube') ? art('work', {}, id) : still(art('hello', {}, id))} alt={label} width={44} height={44} />
            {opt(`avatar-${id.replace(/[^A-Za-z0-9_-]/g, '_')}`, label, id === charId || (!charId.startsWith('custom:') && id === char), () => setAvatar(id))}
          </Box>
        )
        const shown = GALLERY.find(([id]) => id === state.prefs?.gallery) ?? GALLERY[5]!
        const plugins = enabledPlugins.slice().sort(([a], [b]) => a.localeCompare(b))
        const avDir = (await avatarDir($)).split('/').join(e.surface === 'terminal' ? '/' : '\\')
        // Commandes des plugins et de l'utilisateur (pas les commandes de Claude Code ni les nôtres).
        const commands = (((await $.command.list().catch(() => [])) as unknown as { name: string; description?: string; source?: string; plugin?: string }[]) ?? [])
          .filter(c => (c.source === 'plugin' || c.source === 'user') && c.plugin !== 'statusband' && c.name !== 'statusband')
          .sort((a, b) => Number(pins.includes(b.name)) - Number(pins.includes(a.name)) || a.name.localeCompare(b.name))
          .slice(0, 60)

        // Skills : lus sur le disque (plugins activés, perso, projet) + ceux coupés dans skillOverrides (réglages utilisateur, projet, local).
        const userEnabled = Object.fromEntries(enabledPlugins)
        // Lu hors du dessin (scanCatalog) : ici seulement le dernier résultat, sinon settings.json seul en attendant.
        const cat = await read($, catalog).catch(() => null)
        const cwdHere = (await $.session.cwd().catch(() => '')) as string
        if (!cat || cat.cwd !== cwdHere) $.clock.after(0, () => scanCatalog($).catch(() => undefined))
        const { cwd: cwdNow, overrides, cli, files: foundFiles, authors: skillAuthors, authorOfId, modes } = cat ?? ({ at: 0, cwd: cwdHere, overrides: {}, cli: null, files: {}, authors: {}, authorOfId: {}, modes: {} } as Catalog)
        const loading = !cat
        const byAuthor = (n: string) => (n.includes(':') ? (skillAuthors[n.split(':')[0] ?? ''] ?? '') : '')
        const found = Object.keys(foundFiles)
        // État de chaque plugin : Actif / Coupé / En erreur / À configurer, avec la raison donnée par Claude Code.
        const plugRows = (cli ?? plugins.map(([id, on]) => ({ id, enabled: on !== false }) as PlugInfo)).map(p => {
          const why = [...(p.errors ?? []), ...(p.notes ?? [])]
          const needsCfg = why.some(t => /userConfig|configuration|not yet set/i.test(t))
          const state = !p.enabled ? 'off' : (p.errors?.length ?? 0) > 0 ? 'err' : needsCfg ? 'cfg' : 'on'
          const reason = p.requiredByOrganization ? L('exigé par ton organisation')
            : why[0] ? why[0]
            : p.enabled && userEnabled[p.id] === false ? L('coupé dans tes réglages mais actif ailleurs (projet ou organisation)')
            : ''
          const toggle = !p.requiredByOrganization && !/@(synced|inline|skills-dir)$/.test(p.id)
          return { id: p.id, state, reason, toggle, author: authorOfId[p.id] ?? '' }
        }).sort((a, b) => Number(b.state !== 'off') - Number(a.state !== 'off') || a.id.localeCompare(b.id))
        const plugLabel = (st: string) => ({ on: L('Actif'), off: L('Coupé'), err: L('En erreur'), cfg: L('À configurer') } as Record<string, string>)[st] ?? st
        const okey = (n: string) => overrideKey(overrides, n)
        // skillOverrides ne s'applique pas aux skills de plugin (doc officielle ; 24 skills chargés alors que 6 y sont « off ») : ils se coupent avec leur plugin.
        const skillOn = (n: string) => skillIsOn(overrides, n)
        const skillNames = skillList(overrides, found)
          .sort((x, y) => Number(skillOn(y)) - Number(skillOn(x)) || x.localeCompare(y))
        const skillState = (n: string) => ({ on: L('Actif'), off: L('Coupé'), 'name-only': L('Nom seul'), 'user-invocable-only': L('Manuel seulement') } as Record<string, string>)[overrides[okey(n)] ?? 'on'] ?? overrides[okey(n)]
        return (
          <Box flexDirection="column" paddingX={1} gap={1}>
            <Box flexDirection="row" gap={2} alignItems="center">
              <Svg source={still(art('hello', { hat: flags.hat }))} alt={charLabel} width={56} height={56} />
              <Box flexDirection="column">
                <Text bold>statusband</Text>
                <Text dimColor>{L("Chaque choix s'applique tout de suite et reste enregistré.")}</Text>
                <Box flexDirection="row" gap={1} alignItems="center">
                  <Text dimColor>{L('Langue :')}</Text>
                  {opt('lang-fr', 'Français', lang === 'fr', () => setPref('lang', 'fr'))}
                  {opt('lang-en', 'English', lang === 'en', () => setPref('lang', 'en'))}
                </Box>
                <Box flexDirection="row" gap={1} alignItems="center">
                  <Text dimColor>{L('Mises à jour :')}</Text>
                  {opt('upd-on', L('Vérifiées sur GitHub'), updOn, () => setUpdCheck(true))}
                  {opt('upd-off', L('Non'), !updOn, () => setUpdCheck(false))}
                  <Button key="updcheck" plain label={L('↻ Vérifier maintenant')} onPress={() => checkNow()} />
                </Box>
              </Box>
            </Box>
            {upd && (
              <Box key="updbanner" flexDirection="column" borderStyle="round" borderColor={upd.state === 'err' ? '#f87171' : upd.state === 'done' ? '#6fdc8c' : '#fbbf24'} paddingX={1}>
                <Text bold>{L('Une nouvelle version de statusband est sortie sur GitHub')}</Text>
                <Text dimColor>{L('Installée : {0} · Disponible : {1}', upd.current, upd.latest)}</Text>
                {(upd.notes ?? []).length > 0 && <Text bold>{L('Ce qui change :')}</Text>}
                {(upd.notes ?? []).map((n, i) => <Text key={`updnote-${i}`} dimColor>{`· ${n}`}</Text>)}
                {updNode()}
              </Box>
            )}

            {card('c-show', '👁', 'Affichage', 'Ce que montre la barre.', (
              <Box flexDirection="row" gap={3} flexWrap="wrap">
                <Box flexDirection="column">
                  {sub('PUCES')}
                  {toggleRow('model', '🤖', 'Modèle')}
                  {toggleRow('advisor', '🧑‍🏫', 'Advisor')}
                  {toggleRow('ponytail', '🐴', 'Ponytail')}
                  {toggleRow('project', '📁', 'Projet')}
                  {toggleRow('cost', '💰', 'Coût')}
                  {toggleRow('cache', '⚡', 'Cache')}
                </Box>
                <Box flexDirection="column">
                  {sub('JAUGES')}
                  {toggleRow('ctxbar', '🧠', 'Contexte')}
                  {toggleRow('5h', '⏳', '5 heures')}
                  {toggleRow('7j', '📅', '7 jours')}
                  {toggleRow('compactrow', '⟲', 'Compacter')}
                  {toggleRow('avatar', '🙂', 'Compagnon')}
                  {toggleRow('agents', '👾', 'Agents')}
                  {toggleRow('music', '🎵', 'Musique')}
                </Box>
              </Box>
            ))}

            {card('c-layout', '🧱', 'Mise en page', 'Où vont les puces, les jauges et le compagnon.', (
              <Box flexDirection="row" gap={2} flexWrap="wrap">
                {LAYOUTS.map(([id, label]) => (
                  <Box key={`lay-${id}`} flexDirection="column" alignItems="center">
                    <Svg source={layoutPreview(id, id === current, still(art('hello', {})), L)} alt={L(label)} width={Math.round(PREVIEW_W * 0.6)} height={Math.round(PREVIEW_H * 0.6)} />
                    {opt(`layout-${id}`, label, id === current, () => chooseLayout(id))}
                  </Box>
                ))}
              </Box>
            ), true)}

            {card('c-style', '🎨', 'Style', '', (
              <Box flexDirection="column" gap={1}>
                {line('l-size', 'Taille', ([['s', 'Petite', 6], ['m', 'Normale', 10], ['l', 'Grande', 18]] as const).map(([id, label, n]) => (
                  <Box key={`sz-${id}`} flexDirection="column" alignItems="flex-start">
                    {opt(`scale-${id}`, label, scale === id, () => setScale(id))}
                    {meter(glyph, n)}
                  </Box>
                )).concat([stepper('cells', barCells, 'cases', 1, 3, 30, v => setPref('barcells', String(v)))]))}
                {line('l-bars', 'Jauges', BAR_STYLES.map(([id, label, g]) => (
                  <Box key={`bs-${id}`} flexDirection="column" alignItems="flex-start">
                    {opt(`barstyle-${id}`, label, glyph === g, () => setPref('barstyle', id))}
                    {meter(g, 6)}
                  </Box>
                )))}
                {line('l-tint', 'Couleurs', Object.entries(PALETTES).map(([id, p]) => (
                  <Box key={`tint-${id}`} flexDirection="column" alignItems="flex-start">
                    {opt(`bars-${id}`, p.label, id === palId, () => setPalette(id))}
                    {swatch([p.ok, p.warn, p.crit, p.empty])}
                  </Box>
                )))}
                {line('l-chips', 'Puces', CHIP_STYLES.map(([id, label]) => (
                  <Box key={`cs-${id}`} flexDirection="column" alignItems="flex-start">
                    {opt(`chipstyle-${id}`, label, chipStyle === id, () => setPref('chipstyle', id))}
                    <Box flexDirection="row" gap={id === 'discret' ? 2 : 1} alignItems="center">
                      {chipLine(id, [row(`pv-${id}-m`, '🤖', '', <Text bold color="#f87171">Opus</Text>, '#f87171'), row(`pv-${id}-c`, '💰', '', <Text bold>$3</Text>)])}
                    </Box>
                  </Box>
                )))}
              </Box>
            ), true)}

            {card('c-avatar', '🙂', 'Compagnon', 'Clique un personnage. Les tiens : des fichiers .svg dans le dossier des avatars.', (
              <Box flexDirection="column" gap={1}>
                <Box flexDirection="row" gap={1} flexWrap="wrap">
                  {AVATARS.map(a => charTile(a, L(CHARS[a].label)))}
                  {customs.map(f => charTile(`custom:${f}`, customLabel(f)))}
                </Box>
                {line('l-avdir', 'Les tiens', [
                  <Button key="avataradd" plain label={L('＋ Ajouter des .svg…')} onPress={() => addAvatars()} />,
                  <Button key="avatardir" plain label={L('📂 Changer de dossier…')} onPress={() => chooseAvatarDir()} />,
                  <Text key="avcount" dimColor>{customs.length === 0 ? L('aucun pour l’instant') : L('{0} trouvé(s)', customs.length)}</Text>,
                ])}
                {line('l-avpath', 'Dossier', [<Text key="avpath" dimColor>{avDir}</Text>])}
                {line('l-avsize', 'Taille', ([['s', 'Petit'], ['m', 'Moyen'], ['l', 'Grand'], ['xl', 'Très grand']] as const).map(([id, label]) =>
                  opt(`avsize-${id}`, label, avatarPx === ({ s: 64, m: 96, l: 128, xl: 160 } as Record<string, number>)[id], async () => {
                    await setPref('avatarpx', '')
                    await setPref('avatarsize', id)
                  })).concat([stepper('avpx', avatarPx, 'px', 8, 40, 240, v => setPref('avatarpx', String(v)))]))}
                {line('l-motion', 'Animations', [
                  opt('motion-normal', 'Vivantes', motion !== 'calme', () => setPref('motion', 'normal')),
                  opt('motion-calme', 'Calmes', motion === 'calme', () => setPref('motion', 'calme')),
                ])}
                {line('l-mood', 'Humeur', [
                  <Button key="show-moodlabel" plain label={hidden.has('moodlabel') ? L('○ Texte masqué') : L('● « Au travail », « Réfléchit… »')} onPress={() => toggleShown('moodlabel')} />,
                ])}
                {sub('GARDE-ROBE')}
                {SLOTS.map(([slot, title, multi]) => line(`l-wear-${slot}`, multi ? `${L(title)} (+)` : title, WARDROBE.filter(w => w.slot === slot).map(w => (
                  <Box key={`wr-${w.id}`} flexDirection="column" alignItems="center" width={12}>
                    {/* Miniature : le compagnon avec cet habit seul (le rouge à lèvres se voit sur la bouche). */}
                    <Svg source={still(art('hello', { wear: [w.id] }))} alt={L(w.label)} width={40} height={40} />
                    {opt(`wear-${w.id}`, w.label, (flags.wear ?? []).includes(w.id), () => setPref('wear', toggleWear(flags.wear ?? [], w.id).join(',')))}
                  </Box>
                ))))}
                <Box flexDirection="row" gap={2}>
                  <Button key="wear-none" plain dimColor label={L('Tout enlever')} onPress={() => setPref('wear', '')} />
                  <Text dimColor>{L("Visage (+) : plusieurs à la fois. Un 2e clic enlève l'habit.")}</Text>
                </Box>
                {custom !== '' && <Text dimColor>{L('Avatar perso : pour que les habits tombent juste, ajoute des repères à ton .svg (voir le README, « Habiller un avatar perso »).')}</Text>}
                {sub('GALERIE DES ANIMATIONS')}
                {/* Une seule animation joue (la choisie) : les autres sont figées, sinon le panneau rame. */}
                <Box flexDirection="row" gap={2} alignItems="center">
                  <Svg source={art(shown[2], { task: shown[3], hat: flags.hat, wear: flags.wear })} alt={`${charLabel} : ${L(shown[1])}`} width={112} height={112} />
                  <Box flexDirection="column">
                    <Text bold>{L(shown[1])}</Text>
                    <Text dimColor>{L(shown[4])}</Text>
                  </Box>
                </Box>
                <Box flexDirection="row" gap={1} flexWrap="wrap">
                  {GALLERY.map(([id, label, m, t]) => (
                    <Box key={`gal-${id}`} flexDirection="column" alignItems="center" width={11}>
                      <Svg source={still(art(m, { task: t }))} alt={L(label)} width={40} height={40} />
                      {opt(`anim-${id}`, label, id === shown[0], () => update($, ui, x => ({ ...x, prefs: { ...(x.prefs ?? {}), gallery: id } })))}
                    </Box>
                  ))}
                </Box>
              </Box>
            ), true)}

            {card('c-editor', '🖥', 'Panneau Claude (VS Code)', 'Police et fond de tout le panneau Claude ; une copie de secours de tes réglages est gardée.', (
              <Box flexDirection="column" gap={1}>
                {line('l-font', 'Police', Object.entries(FONTS).map(([id, f]) => opt(`font-${id}`, f.label, vs.font === id, () => look('font', id))))}
                {line('l-fsize', 'Taille', [
                  <Button key="size--" plain label="A−" onPress={() => look('size', '-')} />,
                  <Text key="size-now" bold>{vs.size === null ? L('défaut') : `${vs.size} px`}</Text>,
                  <Button key="size-+" plain label="A+" onPress={() => look('size', '+')} />,
                ])}
                {line('l-bg', 'Fond', Object.entries(BACKGROUNDS).map(([id, b]) => (
                  <Box key={`bgc-${id}`} flexDirection="column" alignItems="flex-start">
                    {opt(`bg-${id}`, b.label, vs.bg === id, () => look('bg', id))}
                    {swatch(b.colors, 2)}
                  </Box>
                )))}
                {vs.hasBackup && line('l-restore', 'Origine', [<Button key="vsrestore" plain label={L("↺ Remettre mes réglages VS Code d'avant")} onPress={() => restoreVscode()} />])}
              </Box>
            ), true)}

            {card('c-widgets', '➕', 'Widgets', 'Des puces en plus, à ajouter à la barre.', (
              <Box flexDirection="column">
                {sub('TEMPS')}
                {widgetRow('clock', '🕐', 'Heure', 'l’heure qu’il est')}
                {widgetRow('date', '📆', 'Date', 'le jour')}
                {widgetRow('session', '⏱', 'Session', 'depuis quand tu travailles')}
                {widgetRow('lastturn', '⏲', 'Dernier tour', 'durée de la dernière réponse')}
                {sub('ACTIVITÉ')}
                {widgetRow('turns', '💬', 'Messages', 'messages envoyés')}
                {widgetRow('tools', '🛠', 'Outils', 'outils lancés, et ratés')}
                {widgetRow('tokens', '🧾', 'Tokens', 'taille de la conversation')}
                {widgetRow('rate', '📈', 'Coût / h', 'rythme de dépense')}
                {sub('PROJET')}
                {widgetRow('dirty', '📝', 'Modifiés', 'fichiers modifiés (git)')}
                {widgetRow('plugins', '🧩', 'Plugins', 'nombre de plugins actifs')}
                {widgetRow('skills', '📚', 'Skills', 'nombre de skills actifs')}
                {hasCaveman && sub('RÉGLAGES DE PLUGINS')}
                {hasCaveman && widgetRow('caveman', '🪨', 'Caveman', 'réponses courtes : On / Off')}
                {sub('LES TIENS')}
                {customDefs.map(w => widgetRow(w.id, w.icon, w.label, w.run.join(' ').slice(0, 30)))}
                <Text dimColor>{L("Une commande par widget dans le fichier : sa 1re ligne de sortie s'affiche, actualisée à chaque tour.")}</Text>
                <Text dimColor>{L('Fichier : {0}', (await widgetsFile($)).split('/').join(e.surface === 'terminal' ? '/' : '\\'))}</Text>
                <Box flexDirection="row" gap={2}>
                  <Button key="widgetspick" plain label={L('📂 Choisir le fichier…')} onPress={() => pickWidgetsFile()} />
                  <Button key="widgetsfile" plain label={L('✏ Modifier')} onPress={() => openWidgetsFile()} />
                  <Button key="widgetsrun" plain label={L('↻ Actualiser')} onPress={() => reloadWidgets()} />
                </Box>
              </Box>
            ), true)}

            {card('c-pins', '⌘', 'Raccourcis', 'Épingle n’importe quelle commande de tes plugins : elle devient un bouton dans la barre.', (
              <Box flexDirection="column">
                {commands.length === 0 && <Text dimColor>{L('Aucune commande de plugin trouvée.')}</Text>}
                {folded('cmds', commands, 6).map(c => {
                  const on = pins.includes(c.name)
                  return (
                    <Box key={`cmd-${c.name}`} flexDirection="row" alignItems="center">
                      <Box width={2}><Text color={on ? '#6fdc8c' : '#6b7280'}>{on ? '●' : '○'}</Text></Box>
                      <Box width={26}><Text color={on ? undefined : '#9ca3af'}>/{c.name}</Text></Box>
                      <Box width={11}><Button key={`pin-${c.name}`} plain {...(on ? {} : { dimColor: true })} label={on ? L('Retirer') : L('Épingler')} onPress={() => togglePin(c.name)} /></Box>
                      <Text dimColor>{(c.description ?? '').slice(0, 48)}</Text>
                    </Box>
                  )
                })}
                {foldBtn('cmds', commands.length, 6)}
              </Box>
            ), true)}

            {card('c-plugins', '🧩', 'Plugins', 'Active ou coupe tes plugins. Effet après /reload-plugins.', (
              <Box flexDirection="column">
                {loading && <Text dimColor>{L('Lecture des plugins…')}</Text>}
                {plugRows.length === 0 && !loading && <Text dimColor>{L('Aucun plugin trouvé dans settings.json.')}</Text>}
                {plugRows.length > 0 && <Text dimColor>{L('{0} actifs · {1} coupés · {2} à vérifier', plugRows.filter(r => r.state === 'on').length, plugRows.filter(r => r.state === 'off').length, plugRows.filter(r => r.state === 'err' || r.state === 'cfg').length)}</Text>}
                {folded('plugins', plugRows, 8).map(r => (
                  <Box key={`plug-${r.id}`} flexDirection="column">
                    <Box flexDirection="row" alignItems="center">
                      <Box width={2}><Text color={r.state === 'off' ? '#6b7280' : r.state === 'on' ? '#6fdc8c' : '#f5b942'}>{r.state === 'off' ? '○' : '●'}</Text></Box>
                      <Box width={24}><Text color={r.state === 'off' ? '#6b7280' : undefined}>{r.id.split('@')[0]}</Text></Box>
                      <Box width={22}><Text dimColor wrap="truncate">{r.author !== '' ? L('par {0}', r.author) : (r.id.split('@')[1] ?? '').replace('anthropic-plugin-directory', 'anthropic')}</Text></Box>
                      {r.toggle
                        ? <Button key={`plugin-${r.id}`} plain {...(r.state === 'off' ? { dimColor: true } : {})} label={plugLabel(r.state)} onPress={() => togglePlugin(r.id)} />
                        : <Text dimColor>{plugLabel(r.state)}</Text>}
                    </Box>
                    {r.reason !== '' && <Box paddingLeft={2}><Text color={r.state === 'err' ? 'error' : '#f5b942'} wrap="truncate">{r.reason}</Text></Box>}
                  </Box>
                ))}
                {foldBtn('plugins', plugRows.length, 8)}
              </Box>
            ), true)}

            {card('c-skills', '🛠', 'Skills', 'Active ou coupe chaque skill. Effet après /reload-plugins.', (
              <Box flexDirection="column">
                <Text dimColor>{L('{0} actifs · {1} coupés', skillNames.filter(skillOn).length, skillNames.filter(n => !skillOn(n)).length)}</Text>
                {loading && <Text dimColor>{L('Lecture des skills…')}</Text>}
                {skillNames.length === 0 && !loading && <Text dimColor>{L('Aucun skill trouvé.')}</Text>}
                {folded('skills', skillNames, 10).map(n => (
                  <Box key={`skill-${n}`} flexDirection="column">
                  <Box flexDirection="row" alignItems="center">
                    <Box width={2}><Text color={skillOn(n) ? '#6fdc8c' : '#6b7280'}>{skillOn(n) ? '●' : '○'}</Text></Box>
                    <Box width={34}><Text color={skillOn(n) ? undefined : '#6b7280'}>{n}</Text></Box>
                    {isPluginSkill(n)
                      ? <Text dimColor wrap="truncate">{byAuthor(n) !== '' ? L('par {0}', byAuthor(n)) : L('via le plugin')}</Text>
                      : <Button key={`skillbtn-${n}`} plain {...(skillOn(n) ? {} : { dimColor: true })} label={skillState(n)} onPress={() => toggleSkill(n)} />}
                  </Box>
                  {modes[n] === 'manual' && <Box paddingLeft={2}><Text dimColor>{L('toi seul : Claude ne le lance jamais de lui-même')}</Text></Box>}
                  {modes[n] === 'model' && <Box paddingLeft={2}><Text dimColor>{L('Claude seul : tu ne peux pas le lancer à la main')}</Text></Box>}
                  </Box>
                ))}
                {foldBtn('skills', skillNames.length, 10)}
                <Text dimColor>{L('Les skills perso et de projet sont pris en compte seuls. Un skill de plugin se coupe avec son plugin (carte Plugins), après /reload-plugins.')}</Text>
                <Button key="skillsrefresh" plain label={L('↻ Actualiser la liste')} onPress={() => scanCatalog($, true)} />
              </Box>
            ), true)}

            <Box flexDirection="row" gap={3}>
              <Button key="reset-all" plain onPress={() => resetLook()}><Text dimColor>{L('↺ Tout remettre par défaut')}</Text></Button>
              <Button key="closepane" plain onPress={() => $.ui.close({ id: PANE })}><Text dimColor>{L('✕ Fermer')}</Text></Button>
            </Box>
          </Box>
        )
      }
      if (menu === 'look') rows.push(...settingsRows())

      return stack(<Box flexDirection="column">{rows}</Box>)
    } catch (err) {
      // Une erreur visible vaut mieux qu'une barre absente sans explication.
      return stack(<Text color="error">statusband : {String(err)}</Text>)
    }
  }

export const register: Register = (on, options: Options) => {
  on('session.start', async ($, e, next) => {
    await refresh($)
    watchCrew($) // après /reload-plugins, des agents peuvent déjà travailler
    const started = await $.clock.now()
    await update($, t0, () => started).catch(() => undefined)
    const L = tr(await langNow($))
    await $.command.register({ name: 'statusband', description: L('Ouvre les réglages de la barre statusband') }).catch(() => undefined)
    const { advisorKey } = await readExtras($).catch(() => ({ advisorKey: '' }))
    const main = modelName(await $.session.model().catch(() => ''))
    const advisor = advisorName(advisorKey, aliasNames(await versionOfEngine($), main))
    if (advisor !== '' && !advisorIgnored(advisor, main)) {
      // Sans toast possible ici, la puce orange suffit.
      await Promise.resolve($.ui.toast(L('Advisor {0} actif (réglé par défaut) : 2 modèles consomment. Clique 🧑‍🏫 dans la barre pour le couper.', advisor))).catch(() => undefined)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('prompt.submit', async ($, e, next) => {
    await feel($, 'submit')
    await setTask($, '')
    const at = await $.clock.now()
    await count($, x => ({ ...x, turns: x.turns + 1, turnStart: at }))
    return next(e)
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const agent = e.agentId
    if (agent === undefined) await setTask($, typeof e.tool === 'string' ? e.tool : '')
    else {
      await update($, crew, c => actStart(c ?? {}, agent, actOf(e as Record<string, unknown>))).catch(() => undefined)
      watchCrew($)
    }
    await feel($, 'tool.start')
    let ran: Awaited<ReturnType<typeof next>> | undefined
    try {
      ran = await next(e)
    } finally {
      // Même si l'outil est interrompu : sinon l'agent resterait « au travail ».
      if (agent !== undefined) await update($, crew, c => actEnd(c ?? {}, agent, ran === undefined || ran.deny !== undefined || ran.isError === true)).catch(() => undefined)
    }
    const failed = ran?.deny !== undefined || ran?.isError === true
    await feel($, failed ? 'tool.error' : 'tool.ok')
    // streak = erreurs d'outil d'affilée (un refus de permission n'en est pas une) : sert au voyant « ça coince ».
    await count($, x => ({ ...x, tools: x.tools + 1, errors: x.errors + (failed ? 1 : 0), streak: ran?.isError === true ? x.streak + 1 : failed ? x.streak : 0 }))
    return ran
  }).catch(($, e, next) => next(e))

  // Un agent démarre ou reprend : il apparaît dans la barre sans attendre son premier outil.
  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    watchCrew($)
    return started
  }).catch(($, e, next) => next(e))

  // Toute commande /effort ou /advisor, tapée ou lancée par un bouton, passe ici.
  on('command.run', async ($, e, next) => {
    const ran = await next(e)
    const name = String(e.command ?? '').replace(/^\//, '').toLowerCase()
    const arg = String(e.args ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? ''
    if ((name === 'effort' || name === 'advisor' || name === 'model') && arg !== '') {
      await update($, chosen, c => ({ ...c, [name]: arg === 'auto' ? '' : arg })).catch(() => undefined)
    }
    if (name === 'ponytail:ponytail' && arg !== '') await update($, chosen, c => ({ ...c, ponytail: arg })).catch(() => undefined)
    if (name === 'caveman:caveman' || name === 'caveman') await update($, chosen, c => ({ ...c, caveman: 'on' })).catch(() => undefined)
    return ran
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      await feel($, 'done')
      await setTask($, '')
      const at = await $.clock.now()
      await count($, x => ({ ...x, lastTurnMs: x.turnStart > 0 ? at - x.turnStart : 0 }))
      // La fin du tour passe d'abord : git, usage.json et les widgets perso (5 s chacun au plus) ne la retiennent plus.
      const out = await next(e)
      void refresh($).catch(() => undefined)
      return out
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    // Les autres mods partagent cet emplacement : les leurs s'affichent sous le nôtre.
    const below = await next(e).catch(() => undefined)
    return draw($, e, below, false, options)
  }).catch(($, e, next) => next(e))

  // Fenêtre de réglages à part (un « pane » du panneau Claude), ouverte par ⚙ Personnaliser ou /statusband.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => draw($, e, undefined, true, options))

  on('command.run', { command: 'statusband' }, async $ => {
    const L = tr(await langNow($))
    await $.ui.open({ id: PANE, title: L('Réglages · statusband'), focus: true })
    return { text: L('Réglages statusband ouverts.') }
  })
}
