import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { AVATARS, avatarOf, avatarSvg, calm, CHARS, customSvg, faceOf, MOOD_ALT, MOOD_LABEL, nextMood, still, TASK_LABEL, taskOf, GALLERY } from './avatar'
import type { Flags } from './avatar'
import { SLOTS, toggleWear, WARDROBE, wearOf } from './wardrobe'
import { BAR_STYLES, barGlyph, layoutOf, layoutPreview, LAYOUTS, PREVIEW_H, PREVIEW_W } from './previews'
import type { Mood, MoodEvent } from './avatar'
import { applyLook, BACKGROUNDS, FONTS, settingsPath, restoreLook } from './look'
import type { Snap } from './types'
import {
  ADVISORS, advisorId, advisorName, baseName, cacheState, cells, compactLevel, contextPct, effortColor, effortLabel, effortOf,
  fmtCost, fmtTokens, limitOf, modelName, withLimits, PALETTES, paletteOf, parseGit, timeLeft, toneColor,
} from './logic'
import type { Palette } from './logic'
import { langOf, tr } from './i18n'

const PANE = 'statusband-settings'
const EMPTY: Snap = { tried: false, usage: null, model: '', folder: '', branch: '', dirty: 0, ahead: 0, behind: 0 }
const snap = atom({ plugin: 'statusband', key: 'snap' } as const, EMPTY)
// menu : '' (aucun), 'pt', 'adv', 'cache', 'avatar' ou 'look' ; palette / avatar : ids choisis.
const ui = atom({ plugin: 'statusband', key: 'ui' } as const, { menu: '', palette: '', avatar: '', branches: [] as string[], collapsed: '', layout: '', scale: '', hidden: '?', prefs: {} as Record<string, string> })
// Début de la session (pour le widget « durée »).
const t0 = atom({ plugin: 'statusband', key: 't0' } as const, 0)
// Compteurs de la session pour les widgets : messages, outils, erreurs, durée du dernier tour.
const STATS0 = { turns: 0, tools: 0, errors: 0, turnStart: 0, lastTurnMs: 0 }
const stats = atom({ plugin: 'statusband', key: 'stats' } as const, STATS0)
const count = ($: EngineInterface, f: (x: typeof STATS0) => typeof STATS0) => update($, stats, x => f({ ...STATS0, ...x })).catch(() => undefined)
// Choix « pour cette session seulement » (/effort, /advisor) : ils n'écrivent pas settings.json, on les retient au passage de la commande.
const chosen = atom({ plugin: 'statusband', key: 'chosen' } as const, { effort: '', advisor: '', caveman: '' })
// Dernière sortie de chaque widget perso (lancés hors rendu : au début de session et après chaque tour).
const outputs = atom({ plugin: 'statusband', key: 'outputs' } as const, {} as Record<string, string>)
const mood = atom({ plugin: 'statusband', key: 'mood' } as const, { state: 'hello' as Mood, errors: 0 })
// Ce qu'il fait au travail, d'après le dernier outil : clavier, globe, loupe ou terminal ('' = l'étoile).
const task = atom({ plugin: 'statusband', key: 'task' } as const, '')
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

// Réglages lus à chaque affichage (petits fichiers) : /advisor, /effort et le niveau ponytail changent sans recharger.
async function readExtras($: EngineInterface): Promise<{ settings: unknown; advisor: string; advisorKey: string; ponytail: string }> {
  const dir = await claudeDir($)
  let settings: unknown = null
  try {
    settings = JSON.parse(await $.fs.read(`${dir}/settings.json`))
  } catch {
    // settings.json illisible : ni advisor ni effort affichés
  }
  const raw = (settings as { advisorModel?: unknown } | null)?.advisorModel
  const ponytail = (await $.fs.read(`${dir}/.ponytail-active`).catch(() => '')).trim()
  return { settings, advisor: advisorName(raw), advisorKey: advisorId(raw), ponytail }
}

const langNow = async ($: EngineInterface) => langOf(await $.store.get('lang').catch(() => ''), (await readExtras($).catch(() => ({ settings: null }))).settings)

// Où VS Code range les réglages de l'utilisateur sur cette machine.
async function vscodeSettings($: EngineInterface): Promise<string> {
  const windows = (await $.env.get('APPDATA')) !== undefined || (await $.env.get('OS')) === 'Windows_NT'
  const mac = !windows && (await $.process.run(['uname'])).stdout.trim() === 'Darwin'
  const env = { APPDATA: await $.env.get('APPDATA'), HOME: await home($), XDG_CONFIG_HOME: await $.env.get('XDG_CONFIG_HOME') }
  return settingsPath(windows ? 'windows' : mac ? 'mac' : 'linux', env)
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
  await runCustomWidgets($).catch(() => undefined)
}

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
      const pick1 = await read($, chosen).catch(() => ({ effort: '', advisor: '' }))
      const { settings, ponytail } = extras
      const advisor = pick1.advisor !== '' ? advisorName(pick1.advisor) : extras.advisor
      const advisorKey = pick1.advisor !== '' ? advisorId(pick1.advisor) : extras.advisorKey
      const state = await read($, ui)
      const menu = state.menu
      const branches = state.branches ?? []
      // Réglages simples : la valeur choisie dans cette session, sinon celle du store, sinon le défaut.
      const pref = async (k: string, d: string) => (state.prefs?.[k] ?? (await $.store.get(k)) ?? '') || d
      // Mise en page ; le terminal garde la fiche tant qu'on n'a rien choisi (les puces y dessineraient des cadres de 3 lignes).
      const lang = langOf(await pref('lang', ''), extras.settings)
      // shortcut: les textes venus de l'utilisateur (branches, widgets) passent aussi par L ; seul un nom identique à un texte français serait traduit.
      const L = tr(lang)
      const wanted = layoutOf(state.layout || (await $.store.get('layout')) || options.layout)
      const layout = wanted !== '' && wanted !== 'ligne' ? wanted : e.surface === 'terminal' ? 'fiche' : 'puces'
      const glyph = barGlyph(await pref('barstyle', 'carres'))
      const chipStyle = await pref('chipstyle', 'cadre')
      const motion = await pref('motion', 'normal')
      const widgets = new Set((await pref('widgets', '')).split(',').filter(Boolean))
      // Taille du HUD : petite, normale ou grande (avatar et longueur des jauges).
      const scale = state.scale || (await $.store.get('scale')) || 'm'
      // Réglage fin (boutons − / +) s'il existe, sinon le préréglage choisi.
      const avatarPx = Number(await pref('avatarpx', '')) || (({ s: 64, m: 96, l: 128, xl: 160 } as Record<string, number>)[await pref('avatarsize', 'm')] ?? 96)
      const barCells = Number(await pref('barcells', '')) || (scale === 's' ? 6 : scale === 'l' ? 18 : 10)
      // Éléments masqués par l'utilisateur (liste « model,cost,… ») ; '?' = pas encore lu dans le store.
      const hidden = new Set((state.hidden !== '?' && state.hidden !== undefined ? state.hidden : ((await $.store.get('hidden')) ?? '')).split(',').filter(Boolean))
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
      const working = e.props?.isWorking === true
      // Au repos : bonjour au démarrage, joie en fin de tour, puis il dort ; sinon l'humeur donnée par les évènements.
      const felt = (await read($, mood)).state
      const doing = String(await read($, task).catch(() => ''))
      const face: Mood = faceOf(working, felt)
      const cap = (t: string) => (t === '' ? t : t[0]!.toUpperCase() + t.slice(1))

      // Un titre de section.
      const heading = (t: string) => <Text key={`h-${t}`} bold color="suggestion">{L(t)}</Text>
      // Une barre : icône, nom, cases colorées, %, 💀 si critique, détail.
      const bar = (key: string, icon: string, label: string, p: number, extra: string, skull = false) => (
        <Box key={key} flexDirection="row">
          <Box width={3}><Text>{icon}</Text></Box>
          <Box width={9}><Text dimColor>{L(label)}</Text></Box>
          <Text>
            <Text color={toneColor(p, pal)}>{cells(p, barCells, glyph)[0]}</Text>
            <Text color={pal.empty}>{cells(p, barCells, glyph)[1]}</Text>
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
          // Le panneau VS Code tourne en mode SDK : $.session.compact y est « not available ». On lance alors /compact comme si on le tapait.
          // $.command.run ne lance que des commandes de mods (rien ne se passait). On écrit donc /compact dans la saisie : une touche Entrée et c'est parti.
          try {
            await $.prompt.fill({ text: '/compact', mode: 'replace' })
            $.ui.toast(L('« /compact » est prêt dans la saisie : appuie sur Entrée'))
          } catch (err) {
            $.ui.toast(L('Compactage impossible ici : tape /compact dans la saisie ({0})', String(err).slice(0, 60)))
          }
          await update($, mood, () => ({ state: 'sleep' as Mood, errors: 0 })).catch(() => undefined)
        }
      }
      const toggle = (name: string) => update($, ui, x => ({ ...x, menu: x.menu === name ? '' : name }))
      const closeMenu = () => update($, ui, x => ({ ...x, menu: '' }))
      const setLevel = async (level: string) => {
        await closeMenu()
        await $.command.run({ command: 'ponytail:ponytail', args: level })
      }
      const setAdvisor = async (id: string) => {
        await closeMenu()
        try {
          await $.command.run({ command: 'advisor', args: id })
          await update($, chosen, c => ({ ...c, advisor: id }))
        } catch (err) {
          $.ui.toast(L('{0} impossible : {1}', 'Advisor', String(err).slice(0, 80)))
        }
      }
      const runCommand = async (command: string, args: string, what: string) => {
        await closeMenu()
        try {
          await $.command.run({ command, args })
        } catch (err) {
          $.ui.toast(L('{0} impossible : {1}', what, String(err).slice(0, 80)))
        }
      }
      const setModel = (id: string) => runCommand('model', id, L('Modèle'))
      const setEffort = async (level: string) => {
        await runCommand('effort', level, 'Effort')
        await update($, chosen, c => ({ ...c, effort: level })).catch(() => undefined)
      }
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
        for (const k of ['hidden', 'scale', 'layout', 'avatar', 'palette', 'barstyle', 'chipstyle', 'motion', 'widgets', 'collapsed', 'avatarpx', 'barcells', 'avatarsize', 'wear']) await $.store.set(k, '')
        await update($, ui, x => ({ ...x, hidden: '', scale: '', layout: '', avatar: '', palette: '', collapsed: '', prefs: {} }))
        $.ui.toast(L('Affichage remis par défaut'))
      }
      const setCaveman = async (v: string) => {
        await closeMenu()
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
        if ((await $.env.get('APPDATA')) === undefined) return openWidgetsFile()
        const done = await runDialog($, pickJsonScript(path.split('/').join('\\'), L('Fichier de widgets statusband'))).catch(err => ({ exitCode: 1, stdout: '', stderr: String(err) }))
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
        if (done.exitCode !== 0) await $.process.run(windows ? ['notepad', file] : ['xdg-open', file]).catch(() => $.ui.toast(L('Fichier : {0}', path)))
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
          $.ui.toast(msg)
          await update($, ui, x => ({ ...x }))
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
          return on ? L("{0} désactivé : tape /reload-plugins pour l'appliquer", name.split('@')[0]) : L("{0} activé : tape /reload-plugins pour l'appliquer", name.split('@')[0])
        })
      }
      // Advisor au démarrage : advisorModel dans settings.json (Off = clé retirée). /advisor dans le panneau ne vaut que pour la session.
      const setDefaultAdvisor = (id: string) =>
        editSettings(d => {
          if (id === 'off') delete d.advisorModel
          else d.advisorModel = id
          return id === 'off' ? L('Advisor coupé au démarrage des prochaines sessions') : L('Advisor {0} au démarrage des prochaines sessions', advisorName(id))
        })
      // Avatars perso : le sélecteur de fichiers Windows copie les .svg choisis dans le dossier des avatars.
      const addAvatars = async () => {
        const windows = (await $.env.get('APPDATA')) !== undefined
        const dir = await avatarDir($)
        if (!windows) {
          $.ui.toast(L('Copie tes .svg dans {0}', dir))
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
          $.ui.toast(L('Choix du dossier : Windows seulement pour l’instant'))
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
          $.ui.toast(L('Apparence impossible : {0}', L(err instanceof Error ? err.message : String(err)).slice(0, 100)))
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
      type Item = { key: string; icon: string | NonNullable<typeof below>; label: string; value: NonNullable<typeof below>; border?: string }
      const row = (key: string, icon: string | NonNullable<typeof below>, label: string, value: NonNullable<typeof below>, border?: string): Item => ({ key, icon, label, value, border })
      const renderRow = (it: Item) => (
        <Box key={it.key} flexDirection="row" alignItems="center">
          <Box width={3}>{typeof it.icon === 'string' ? <Text>{it.icon}</Text> : it.icon}</Box>
          <Box width={10}><Text dimColor>{L(it.label).padEnd(8)} │</Text></Box>
          {it.value}
        </Box>
      )
      // Pastille : fond teinté de la couleur de la puce (#rrggbb + 33 d'opacité), sans bordure.
      const tint = (c?: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? `${c}33` : '#2a2e36')
      const chipOf = (style: string) => (it: Item) =>
        style === 'pastille' ? (
          <Box key={it.key} backgroundColor={tint(it.border)} paddingX={1} flexDirection="row" alignItems="center" gap={typeof it.icon === 'string' ? 0 : 1}>
            {typeof it.icon === 'string' ? <Text>{it.icon} </Text> : it.icon}
            {it.value}
          </Box>
        ) : style === 'carre' ? (
          <Box key={it.key} borderStyle="single" borderColor={it.border ?? '#363a42'} paddingX={1} flexDirection="row" alignItems="center" gap={typeof it.icon === 'string' ? 0 : 1}>
            {typeof it.icon === 'string' ? <Text>{it.icon} </Text> : it.icon}
            {it.value}
          </Box>
        ) : style === 'discret' || style === 'separe' ? (
          <Box key={it.key} flexDirection="row" alignItems="center" paddingRight={1}>
            {typeof it.icon === 'string' ? <Text color={it.border}>{it.icon} </Text> : it.icon}
            {it.value}
          </Box>
        ) : (
          <Box key={it.key} borderStyle="round" borderColor={it.border ?? '#363a42'} paddingX={1} flexDirection="row" alignItems="center" gap={typeof it.icon === 'string' ? 0 : 1}>
            {typeof it.icon === 'string' ? <Text>{it.icon} </Text> : it.icon}
            {it.value}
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
      if (s.model) {
        // Modèle + effort dans la même puce (comme avant) ; la bordure suit l'effort, du froid au chaud.
        items.push(
          row('model', '🤖', 'Modèle',
            <Box flexDirection="row" gap={1}>
              {pick('modelmenu', 'model', <Text bold underline>{s.model}</Text>)}
              {/* VS Code dessine un bouton en texte brut : la couleur ne tient que hors bouton, donc l'effort est du texte (son menu est celui du modèle). */}
              {effort !== '' && <Text bold color={effortColor(effort)}>{effortLabel(effort)}</Text>}
            </Box>,
            effort !== '' ? effortColor(effort) : undefined)
        )
      }
      if (advisor !== '' || advisorKey === 'off') {
        const advOn = advisor !== '' && advisorKey !== 'off'
        items.push(row('advisor', iconPick('advisormenu', 'adv', '🧑‍🏫'), 'Advisor',
          <Text bold color={advOn ? '#fbbf24' : '#6fdc8c'}>{advOn ? L('{0} · 2 modèles', advisor) : 'Off'}</Text>, advOn ? '#fbbf24' : '#6fdc8c'))
      }
      if (ponytail !== '') {
        items.push(row('ponytail', iconPick('ponytailmenu', 'pt', '🐴'), 'Ponytail', <Text bold color={ponytail === 'off' ? undefined : '#6fdc8c'} dimColor={ponytail === 'off'}>{cap(ponytail)}</Text>, ponytail === 'off' ? undefined : '#6fdc8c'))
      }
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
            {showAvatar && <Svg source={art(face, flags)} alt={`${charLabel} : ${L(MOOD_ALT[face])}`} width={32} height={32} />}
            {mini}
            <Box flexGrow={1} />
            <Button key="expand" plain onPress={() => setCollapsed(false)}><Text dimColor>{L('+ Déplier')}</Text></Button>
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
      const rows = [
        layout === 'fiche' ? (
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
      if (menu !== '') rows.push(<Text key="rule" dimColor>{'─'.repeat(44)}</Text>)
      if (menu === 'pt' && ponytail !== '') {
        rows.push(choices('pt', 'PONYTAIL', LEVELS.map(l => [l, cap(l)]), ponytail, setLevel))
        rows.push(help('pthelp', 'Niveau de concision des réponses : plus il monte, moins il consomme de tokens.'))
      }
      if (menu === 'adv') {
        rows.push(choices('adv', 'CETTE SESSION', ADVISORS.map(a => [a, a === 'off' ? 'Off' : advisorName(a)]), advisorKey, setAdvisor))
        rows.push(choices('advdefault', 'AU DÉMARRAGE', ADVISORS.map(a => [a, a === 'off' ? 'Off' : advisorName(a)]), extras.advisorKey || 'off', setDefaultAdvisor))
        rows.push(help('advhelp', "L'advisor est un 2e modèle (plus fort) consulté avant les gros choix : il consomme en plus du modèle principal."))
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
          choices('model', 'MODÈLE', MODELS.map(m => [m, advisorName(m)]), s.model.split(' ')[0]?.toLowerCase() ?? '', setModel),
          choices('effort', 'EFFORT', EFFORTS.map(l => [l, effortLabel(l)]), effort, setEffort),
          help('efforthelp', "Effort : plus il est haut, plus Claude réfléchit (et consomme). Max ne dure que pour cette session."),
          help('modelhelp1', "Lance /model : le choix devient aussi ton modèle par défaut pour les prochaines sessions."),
          help('modelhelp2', 'Changer de modèle en cours de route vide le cache : le prochain message est facturé plein tarif.')
        )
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
      const openSettings = async () => {
        try {
          await $.ui.open({ id: PANE, title: L('Réglages · statusband'), focus: true })
        } catch {
          await toggle('look') // pas de fenêtre possible ici : réglages sous la barre
        }
      }
      const settingsRows = () => [
          help('lookhead1', 'AFFICHAGE · ● affiché, ○ masqué (clic pour basculer)'),
          shows('showchips', 'PUCES', [['model', 'Modèle'], ['advisor', 'Advisor'], ['ponytail', 'Ponytail'], ['project', 'Projet'], ['cost', 'Coût'], ['cache', 'Cache']]),
          shows('showbars', 'JAUGES', [['ctxbar', 'Contexte'], ['5h', '5 heures'], ['7j', '7 jours'], ['compactrow', 'Compacter'], ['avatar', 'Avatar']]),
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
        const card = (key: string, icon: string, title: string, note: string, body: any) => (
          <Box key={key} flexDirection="column" borderStyle="round" borderColor="#363a42" paddingX={1}>
            <Box flexDirection="row" gap={1}>
              <Text>{icon}</Text>
              <Text bold color="suggestion">{L(title)}</Text>
            </Box>
            {note !== '' && <Text dimColor>{L(note)}</Text>}
            <Box flexDirection="column" marginTop={1}>{body}</Box>
          </Box>
        )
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
            <Box width={12}><Text color={hidden.has(id) ? '#6b7280' : '#e5e7eb'} strikethrough={hidden.has(id)}>{L(label)}</Text></Box>
            <Button key={`show-${id}`} plain {...(hidden.has(id) ? { dimColor: true } : {})} label={hidden.has(id) ? L('Masqué') : L('Visible')} onPress={() => toggleShown(id)} />
          </Box>
        )
        const widgetRow = (id: string, icon: string, label: string, hint: string) => (
          <Box key={`wrow-${id}`} flexDirection="row" alignItems="center">
            <Box width={2}><Text color={widgets.has(id) ? '#6fdc8c' : '#6b7280'}>{widgets.has(id) ? '●' : '○'}</Text></Box>
            <Box width={3}><Text dimColor={!widgets.has(id)}>{icon}</Text></Box>
            <Box width={12}><Text color={widgets.has(id) ? '#e5e7eb' : '#6b7280'}>{L(label)}</Text></Box>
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
              </Box>
            </Box>

            {card('c-layout', '🧱', 'Mise en page', 'Où vont les puces, les jauges et le compagnon.', (
              <Box flexDirection="row" gap={2} flexWrap="wrap">
                {LAYOUTS.map(([id, label]) => (
                  <Box key={`lay-${id}`} flexDirection="column" alignItems="center">
                    <Svg source={layoutPreview(id, id === current, still(art('hello', {})), L)} alt={L(label)} width={PREVIEW_W} height={PREVIEW_H} />
                    {opt(`layout-${id}`, label, id === current, () => chooseLayout(id))}
                  </Box>
                ))}
              </Box>
            ))}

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
            ))}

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
                </Box>
              </Box>
            ))}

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
            ))}

            {card('c-pins', '⌘', 'Raccourcis', 'Épingle n’importe quelle commande de tes plugins : elle devient un bouton dans la barre.', (
              <Box flexDirection="column">
                {commands.length === 0 && <Text dimColor>{L('Aucune commande de plugin trouvée.')}</Text>}
                {folded('cmds', commands, 6).map(c => {
                  const on = pins.includes(c.name)
                  return (
                    <Box key={`cmd-${c.name}`} flexDirection="row" alignItems="center">
                      <Box width={2}><Text color={on ? '#6fdc8c' : '#6b7280'}>{on ? '●' : '○'}</Text></Box>
                      <Box width={26}><Text color={on ? '#e5e7eb' : '#9ca3af'}>/{c.name}</Text></Box>
                      <Box width={11}><Button key={`pin-${c.name}`} plain {...(on ? {} : { dimColor: true })} label={on ? L('Retirer') : L('Épingler')} onPress={() => togglePin(c.name)} /></Box>
                      <Text dimColor>{(c.description ?? '').slice(0, 48)}</Text>
                    </Box>
                  )
                })}
                {foldBtn('cmds', commands.length, 6)}
              </Box>
            ))}

            {card('c-plugins', '🧩', 'Plugins', 'Active ou coupe tes plugins. Effet après /reload-plugins.', (
              <Box flexDirection="column">
                {plugins.length === 0 && <Text dimColor>{L('Aucun plugin trouvé dans settings.json.')}</Text>}
                {folded('plugins', plugins, 8).map(([name, on]) => (
                  <Box key={`plug-${name}`} flexDirection="row" alignItems="center">
                    <Box width={2}><Text color={on === false ? '#6b7280' : '#6fdc8c'}>{on === false ? '○' : '●'}</Text></Box>
                    <Box width={24}><Text color={on === false ? '#6b7280' : '#e5e7eb'}>{name.split('@')[0]}</Text></Box>
                    <Box width={16}><Text dimColor>{name.split('@')[1] ?? ''}</Text></Box>
                    <Button key={`plugin-${name}`} plain {...(on === false ? { dimColor: true } : {})} label={on === false ? L('Coupé') : L('Actif')} onPress={() => togglePlugin(name)} />
                  </Box>
                ))}
                {foldBtn('plugins', plugins.length, 8)}
              </Box>
            ))}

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
            ))}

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
            ))}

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
    const started = await $.clock.now()
    await update($, t0, () => started).catch(() => undefined)
    const L = tr(await langNow($))
    await $.command.register({ name: 'statusband', description: L('Ouvre les réglages de la barre statusband') }).catch(() => undefined)
    const { advisor, advisorKey } = await readExtras($).catch(() => ({ advisor: '', advisorKey: '' }))
    if (advisor !== '' && advisorKey !== 'off') {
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
    if (e.agentId === undefined) await setTask($, typeof e.tool === 'string' ? e.tool : '')
    await feel($, 'tool.start')
    const ran = await next(e)
    const failed = ran?.deny !== undefined || ran?.isError === true
    await feel($, failed ? 'tool.error' : 'tool.ok')
    await count($, x => ({ ...x, tools: x.tools + 1, errors: x.errors + (failed ? 1 : 0) }))
    return ran
  }).catch(($, e, next) => next(e))

  // Toute commande /effort ou /advisor, tapée ou lancée par un bouton, passe ici.
  on('command.run', async ($, e, next) => {
    const ran = await next(e)
    const name = String(e.command ?? '').replace(/^\//, '').toLowerCase()
    const arg = String(e.args ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? ''
    if ((name === 'effort' || name === 'advisor') && arg !== '') {
      await update($, chosen, c => ({ ...c, [name]: arg === 'auto' ? '' : arg })).catch(() => undefined)
    }
    if (name === 'caveman:caveman' || name === 'caveman') await update($, chosen, c => ({ ...c, caveman: 'on' })).catch(() => undefined)
    return ran
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      await feel($, 'done')
      await setTask($, '')
      const at = await $.clock.now()
      await count($, x => ({ ...x, lastTurnMs: x.turnStart > 0 ? at - x.turnStart : 0 }))
      await refresh($)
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
