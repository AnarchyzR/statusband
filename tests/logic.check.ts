import { appName, mediaArgv, mediaSvg, parseTrack } from '../hooks/band/media.ts'
import { ACT_LABELS, actEnd, actOf, actStart, crewColor, crewRows, crewSvg, fmtAge, KEEP_MS, shortPath, syncCrew } from '../hooks/band/crew.ts'
import { readAnchors, SLOTS, toggleWear, WARDROBE, wearOf, wearSvg } from '../hooks/band/wardrobe.ts'
import { EN, langOf, tr } from '../hooks/band/i18n.ts'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AVATARS, avatarOf, avatarSvg, calm, CHARS, customSvg, faceOf, still, MOOD_ALT, MOOD_LABEL, nextMood, safeSvg, taskOf, TASK_LABEL, GALLERY } from '../hooks/band/avatar.ts'
import { BAR_STYLES, barGlyph, layoutPreview, LAYOUTS } from '../hooks/band/previews.ts'
import type { Mood, MoodState } from '../hooks/band/avatar.ts'
import { applyLook, BACKGROUNDS, FONTS, settingsPath, settingsPaths, restoreLook } from '../hooks/band/look.ts'
import {
  advisorId, advisorIgnored, advisorName, aliasNames, olderThan, ADVISORS, baseName, cacheState, cells, compactLevel, contextPct, effortColor, effortLabel, effortOf,
  fmtCost, fmtTokens, limitOf, modelName, withLimits, PALETTES, paletteOf, parseGit, timeLeft, toneColor,
} from '../hooks/band/logic.ts'

test('modelName', () => {
  assert.equal(modelName('claude-opus-5-5'), 'Opus 5.5')
  assert.equal(modelName({ id: 'claude-sonnet-5-5' }), 'Sonnet 5.5')
  assert.equal(modelName({ displayName: 'Opus 5.5' }), 'Opus 5.5')
  assert.equal(modelName(undefined), '')
})

test('contextPct', () => {
  assert.equal(contextPct({ context: { tokens: 24000, window: 200000 } }), 12)
  assert.equal(contextPct({ context: { window: 200000 } }), null)
  assert.equal(contextPct(null), null)
})

test('limits, cells, couleurs', () => {
  const u = { rateLimits: [{ kind: 'five_hour', percentUsed: 9 }, { kind: 'seven_day', percentUsed: 86 }] }
  assert.equal(limitOf(u, 'seven_day')?.percentUsed, 86)
  assert.equal(limitOf(u, 'spend_limit'), undefined)
  assert.deepEqual(cells(86).map(s => s.length), [9, 1])
  assert.deepEqual(cells(150).map(s => s.length), [10, 0])
  const feu = PALETTES.feu!
  assert.equal(toneColor(9, feu), feu.ok)
  assert.equal(toneColor(50, feu), feu.warn)
  assert.equal(toneColor(86, feu), feu.crit)
})

test('palettes : toutes valides (#rrggbb), repli sur feu', () => {
  for (const [id, p] of Object.entries(PALETTES)) {
    for (const c of [p.ok, p.warn, p.crit, p.empty]) assert.match(c, /^#[0-9a-fA-F]{6}$/, id)
  }
  assert.equal(paletteOf('neon').label, 'Néon')
  assert.equal(paletteOf('nimporte quoi'), PALETTES.feu)
  assert.equal(paletteOf(undefined), PALETTES.feu)
})

test('timeLeft', () => {
  const now = Date.parse('2026-12-06T12:00:00Z')
  assert.equal(timeLeft('2026-12-06T16:21:00Z', now), '4h21')
  assert.equal(timeLeft('2026-12-06T12:12:30Z', now), '12min')
  assert.equal(timeLeft('2026-12-08T15:00:00Z', now), '2j 3h')
  assert.equal(timeLeft(undefined, now), '')
  assert.equal(timeLeft('garbage', now), '')
})

test('baseName', () => {
  assert.equal(baseName('D:\\dev\\mon-projet'), 'mon-projet')
  assert.equal(baseName('/home/x/demo/'), 'demo')
})

test('advisor, tokens, coût, cache', () => {
  assert.equal(advisorName('opus'), 'Opus 5.6')
  // Les noms courts suivent la version de Claude Code (vérifié avec 2.1.346 et 2.1.358), et le modèle en cours s'il est plus récent que la liste.
  const names = (v: string, live = '') => Object.values(aliasNames(v, live)).join(' ')
  assert.equal(names('2.1.358'), 'Opus 5.6 Sonnet 5.6 Haiku 5.5 Fable 5.2')
  assert.equal(names('2.1.354'), names('2.1.358'))
  assert.equal(names('2.1.346'), 'Opus 5.5 Sonnet 5.5 Haiku 5.5 Fable 5.2')
  assert.equal(names('2.1.353-dev.20261220.t1.sha1'), names('2.1.346'))
  assert.equal(names(''), names('2.1.358'))
  assert.equal(aliasNames('2.2.0', 'Opus 5.10').opus, 'Opus 5.10')
  assert.equal(aliasNames('2.1.358', 'Opus 5.5').opus, 'Opus 5.6') // une 5.5 choisie exprès ne change pas le nom court
  assert.deepEqual([['2.1.9', '2.1.10'], ['2.1.354', '2.1.354'], ['3.0.0', '2.1.354']].map(([a, b]) => olderThan(a!, b!)), [true, false, false])
  // Le tableau de la doc : un advisor moins fort que le modèle principal est ignoré.
  assert.deepEqual([['Sonnet 5.6', 'Opus 5.6'], ['Opus 5.6', 'Fable 5.2'], ['Haiku 5.5', 'Sonnet 5.5']].map(([a, m]) => advisorIgnored(a!, m!)), [true, true, true])
  assert.deepEqual([['Opus 5.6', 'Opus 5.6'], ['Fable 5.2', 'Opus 5.6'], ['Sonnet 5.6', 'Sonnet 5.6'], ['Sonnet 5.6', 'Haiku 5.5'], ['Sonnet 5.6', 'Opus 4.8'], ['', 'Opus 5.6'], ['Opus 5.6', '']].map(([a, m]) => advisorIgnored(a!, m!)), Array(7).fill(false))
  assert.equal(advisorName('claude-sonnet-5-5'), 'Sonnet 5.5')
  assert.equal(advisorName('off'), '')
  assert.equal(advisorName(undefined), '')
  assert.equal(advisorId('Opus'), 'opus')
  assert.equal(advisorId(undefined), 'off')
  assert.deepEqual([...ADVISORS], ['off', 'sonnet', 'opus', 'fable'])
  assert.equal(fmtTokens(194332), '194k')
  assert.equal(fmtTokens(1_000_000), '1M')
  assert.equal(fmtTokens(950), '950')
  assert.equal(fmtCost(5.8732), '$5.87')
  assert.equal(fmtCost(undefined), '')
  assert.deepEqual(cacheState({ expiresAt: 1_000_000 + 58 * 60000 }, 1_000_000), { warm: true, left: '58min' })
  assert.deepEqual(cacheState({ expiresAt: 1_000_000 + 83 * 60000 }, 1_000_000), { warm: true, left: '1h23' })
  assert.deepEqual(cacheState({ expiresAt: 1_000_000 - 1000 }, 1_000_000), { warm: false, left: '' })
  assert.equal(cacheState(undefined, 0), null)
})

test('effort et repères de compactage', () => {
  const settings = { modelSettings: { 'claude-sonnet-5-5': { effortLevel: 'High' } } }
  assert.equal(effortOf(settings, 'claude-sonnet-5-5'), 'high')
  assert.equal(effortOf(settings, 'claude-opus-5-5'), 'medium') // défaut documenté
  assert.equal(effortOf(settings, 'claude-opus-4-6'), '')
  assert.equal(effortOf(null, undefined), '')
  assert.equal(effortLabel('xhigh'), 'XHigh')
  assert.equal(effortLabel('high'), 'High')
  assert.deepEqual(['low', 'medium', 'high', 'xhigh', 'max'].map(effortColor), ['#7dd3fc', '#86efac', '#fde047', '#fb923c', '#f43f5e'])
  assert.equal(effortColor('inconnu'), undefined)
  assert.equal(compactLevel(100_000, 1_000_000), 'ok')
  assert.equal(compactLevel(320_000, 1_000_000), 'soon')
  assert.equal(compactLevel(370_000, 1_000_000), 'now')
  assert.equal(compactLevel(190_000, 200_000), 'ok') // pas de seuil documenté hors 1M
  assert.equal(compactLevel(undefined, 1_000_000), 'ok')
})

test('humeurs du compagnon : repos, réflexion, travail, galère, retour au calme', () => {
  const run = (evs: Parameters<typeof nextMood>[1][]) => evs.reduce<MoodState>(nextMood, { state: 'done', errors: 0 })
  assert.equal(run(['submit']).state, 'think')
  assert.equal(run(['submit', 'tool.start']).state, 'work')
  assert.equal(run(['submit', 'tool.start', 'tool.ok']).state, 'work')
  assert.equal(run(['submit', 'tool.start', 'tool.error']).state, 'struggle')
  // Après une erreur, l'outil suivant démarre en « galère » puis se rétablit s'il réussit.
  assert.equal(run(['submit', 'tool.error', 'tool.start']).state, 'struggle')
  assert.equal(run(['submit', 'tool.error', 'tool.start', 'tool.ok']).state, 'work')
  assert.equal(run(['submit', 'tool.error', 'tool.error']).errors, 2)
  assert.deepEqual(run(['submit', 'tool.error', 'done']), { state: 'done', errors: 0 })
  assert.equal(run(['tool.error', 'submit']).errors, 0) // un nouveau message remet à zéro
})

test('avatar : chaque personnage a un dessin animé valide par humeur', () => {
  const moods = Object.keys(MOOD_LABEL) as Mood[]
  assert.deepEqual(AVATARS, ['cube', 'chat', 'robot', 'fantome', 'grenouille', 'panda', 'slime', 'renard'])
  assert.equal(avatarOf('nimporte quoi'), 'cube')
  assert.equal(avatarOf('chat'), 'chat')
  assert.equal(MOOD_LABEL.sleep, '') // pas de texte quand il dort
  assert.deepEqual(Object.keys(MOOD_ALT), moods)
  const all = AVATARS.flatMap(a => moods.map(m => [a, m, avatarSvg(m, a)] as const))
  assert.equal(new Set(all.map(x => x[2])).size, all.length)
  for (const [a, m, svg] of all) {
    const id = `${a}/${m}`
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), id)
    assert.ok(svg.endsWith('</svg>'), id)
    assert.ok(/<animate(Transform)? /.test(svg), `${id} doit bouger en continu`)
    assert.ok(svg.length < 8000, `${id} reste léger`)
    const opens = (svg.match(/<[a-zA-Z]/g) ?? []).length
    const closes = (svg.match(/<\/[a-zA-Z]+>|\/>/g) ?? []).length
    assert.equal(opens, closes, `${id} balises équilibrées`)
    assert.ok(!svg.includes('""'), `${id} sans guillemets doublés`)
  }
  assert.ok(avatarSvg('struggle').includes('#7dd3fc')) // la goutte de sueur
  assert.ok(avatarSvg('think').includes('begin="0.4s"')) // trois points décalés
  assert.ok(avatarSvg('sleep').includes('M73 10')) // la bulle « Z z »
})

test('humeur affichée et surcouches', () => {
  assert.equal(faceOf(false, 'think'), 'sleep') // rien ne tourne : il dort
  assert.equal(faceOf(false, 'done'), 'done')
  assert.equal(faceOf(false, 'hello'), 'hello')
  assert.equal(faceOf(true, 'done'), 'think')
  assert.equal(faceOf(true, 'struggle'), 'struggle')
  assert.equal(faceOf(true, 'squish'), 'squish')
  assert.equal(faceOf(false, 'squish'), 'squish')
  const all = { hot: true, cold: true, hat: 'ultra', task: 'run' as const, wear: ['casque', 'soleil', 'barbe', 'rousseur', 'echarpe'] }
  for (const a of AVATARS) for (const m of Object.keys(MOOD_LABEL) as Mood[]) {
    const svg = avatarSvg(m, a, all)
    assert.ok(svg.length < 14000, `${a}/${m} avec toutes les surcouches (habits et accessoire compris)`)
    assert.equal((svg.match(/<[a-zA-Z]/g) ?? []).length, (svg.match(/<\/[a-zA-Z]+>|\/>/g) ?? []).length, `${a}/${m} balises`)
  }
  assert.notEqual(avatarSvg('sleep', 'cube', { hat: 'lite' }), avatarSvg('sleep', 'cube', { hat: 'full' }))
  assert.notEqual(avatarSvg('sleep', 'cube'), avatarSvg('sleep', 'cube', { cold: true }))
  assert.ok(!avatarSvg('work', 'cube', { hot: true, cold: true }).includes('#ef4444')) // plus de « ! » rouge sur le compagnon
  assert.ok(avatarSvg('done').includes('repeatCount="5"') && avatarSvg('done').includes('begin="5.5s"')) // joie puis sommeil
})

test('apparence : police, taille, fond', () => {
  const base = '{\n  "a": 1,\n  "chat.fontSize": 13\n}\n'
  const font = applyLook(base, 'font', 'segoe')
  assert.equal(JSON.parse(font.text)['chat.fontFamily'], FONTS.segoe!.css)
  assert.equal(JSON.parse(font.text).a, 1)
  assert.equal(font.message, 'police Segoe')
  assert.equal(JSON.parse(applyLook('{"chat.fontSize":22}', 'size', '+').text)['chat.fontSize'], 22)
  assert.equal(JSON.parse(applyLook('{"chat.fontSize":22}', 'size', '-').text)['chat.fontSize'], 21)
  assert.equal(JSON.parse(applyLook('{}', 'size', '3').text)['chat.fontSize'], 10)
  const bg = JSON.parse(applyLook('{"workbench.colorCustomizations":{"editor.background":"#111111"}}', 'bg', 'graphite').text)
  assert.equal(bg['workbench.colorCustomizations']['editor.background'], '#111111')
  assert.equal(bg['workbench.colorCustomizations']['sideBar.background'], BACKGROUNDS.graphite!.colors[0])
  assert.equal(bg['workbench.colorCustomizations']['progressBar.background'], '#E3121B')
})

test('apparence : refus sans rien modifier, fins de ligne gardées', () => {
  assert.throws(() => applyLook('{\n  // commentaire\n  "a": 1\n}', 'font', 'consolas'), /commentaires/)
  assert.throws(() => applyLook('{}', 'font', 'comic'), /inconnue/)
  assert.throws(() => applyLook('{}', 'bg', 'rose'), /inconnu/)
  assert.throws(() => applyLook('{}', 'nope', 'x'), /inconnu/)
  assert.throws(() => applyLook('{}', 'size', 'abc'), /invalide/)
  const crlf = applyLook('{\r\n  "a": 1\r\n}\r\n', 'size', '14').text
  assert.ok(crlf.includes('\r\n') && !crlf.replace(/\r\n/g, '').includes('\n'))
  assert.equal(JSON.parse(applyLook('\uFEFF{"a":1}', 'size', '14').text).a, 1) // BOM toléré
})

test('chemin des réglages VS Code selon le système', () => {
  assert.equal(settingsPath('windows', { APPDATA: 'C:/Users/u/AppData/Roaming' }), 'C:/Users/u/AppData/Roaming/Code/User/settings.json')
  assert.equal(settingsPath('mac', { HOME: '/Users/u' }), '/Users/u/Library/Application Support/Code/User/settings.json')
  assert.equal(settingsPath('linux', { HOME: '/home/u' }), '/home/u/.config/Code/User/settings.json')
  assert.equal(settingsPath('linux', { HOME: '/home/u', XDG_CONFIG_HOME: '/cfg' }), '/cfg/Code/User/settings.json')
})

test('parseGit : branche, modifications, avance / retard', () => {
  assert.deepEqual(parseGit('## main...origin/main [ahead 1, behind 3]\n M a.lua\n?? b.lua\n'), { branch: 'main', dirty: 2, ahead: 1, behind: 3 })
  assert.deepEqual(parseGit('## dev\r\n'), { branch: 'dev', dirty: 0, ahead: 0, behind: 0 })
  assert.deepEqual(parseGit('## feature/x...origin/feature/x [behind 2]\n'), { branch: 'feature/x', dirty: 0, ahead: 0, behind: 2 })
  assert.equal(parseGit('## No commits yet on main\n').branch, 'main')
  assert.equal(parseGit('## HEAD (no branch)\n').branch, 'HEAD détachée')
  assert.deepEqual(parseGit(''), { branch: '', dirty: 0, ahead: 0, behind: 0 })
})

test('avatar perso, mode calme, aperçus de mise en page, style des jauges', () => {
  const svg = customSvg('work', '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 24 24"><script>alert(1)</script><path d="M1 1h2z"/></svg>', { hat: 'full' })
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'))
  assert.ok(!svg.includes('<script') && !svg.includes('<?xml') && !svg.includes('width="512"'))
  assert.ok(svg.includes('x="12" y="16" width="72" height="72"'))
  assert.ok(!calm(avatarSvg('work', 'panda')).includes('animateTransform'))
  for (const [id] of LAYOUTS) assert.ok(layoutPreview(id, true).includes('#60a5fa'))
  assert.ok(!/<animate|<set/.test(still(avatarSvg('done', 'renard', { hot: true, hat: 'lite' }))))
  assert.equal(barGlyph('points'), '●')
  assert.equal(barGlyph('???'), '■')
  assert.deepEqual(cells(50, 4, '●'), ['●●', '●●'])
})

test('withLimits : garde les limites 5 h / 7 j connues quand l’usage frais n’en a pas', () => {
  const known = { context: { tokens: 1 }, rateLimits: [{ kind: 'five_hour', percentUsed: 52 }] }
  const fresh = { context: { tokens: 2 }, rateLimits: [] }
  assert.deepEqual(withLimits(fresh, known), { context: { tokens: 2 }, rateLimits: known.rateLimits })
  const newer = { context: { tokens: 3 }, rateLimits: [{ kind: 'five_hour', percentUsed: 60 }] }
  assert.equal(withLimits(newer, known), newer)
  assert.equal(withLimits(null, known), known)
})

test("l'outil lancé choisit l'accessoire du compagnon", () => {
  assert.equal(taskOf('Edit'), 'type')
  assert.equal(taskOf('mcp__windows__MultiEdit'), 'type')
  assert.equal(taskOf('WebSearch'), 'web')
  assert.equal(taskOf('WebFetch'), 'web')
  assert.equal(taskOf('Read'), 'look')
  assert.equal(taskOf('mcp__windows__Screenshot'), 'look')
  assert.equal(taskOf('Bash'), 'run')
  assert.equal(taskOf('mcp__windows__PowerShell'), 'run')
  assert.equal(taskOf('Agent'), '')
  assert.equal(taskOf(undefined), '')
  // l'accessoire remplace l'étoile ; sans outil reconnu, l'étoile reste
  assert.ok(avatarSvg('work', 'cube', { task: 'look' }).includes('#8b5a2b'))
  assert.ok(avatarSvg('work', 'cube', {}).includes('M0-9L2.5'))
})

test('un .svg piégé est nettoyé, un dessin normal reste intact', () => {
  const bad = '<svg onload="x()"><script>a()</script><foreignObject><b/></foreignObject><image href="http://evil/p.png"/><use xlink:href="#ok"/><rect/onclick=y() /><script src=z>'
  const out = safeSvg(bad)
  assert.ok(!/onload|onclick|<script|foreignObject|evil/i.test(out), out)
  assert.ok(out.includes('href="#ok"'))
  const good = '<svg viewBox="0 0 10 10"><path d="M1 1h8" stroke="red"/></svg>'
  assert.equal(safeSvg(good), good)
})

test("restaurer l'apparence ne touche pas aux autres réglages de VS Code", () => {
  const before = '{"chat.fontSize": 14, "editor.tabSize": 2}'
  const now = '{"chat.fontSize": 18, "chat.fontFamily": "X", "editor.tabSize": 8, "files.autoSave": "off", "workbench.colorCustomizations": {"input.border": "#111", "statusBar.background": "#222"}}'
  assert.deepEqual(JSON.parse(restoreLook(now, before)), { 'chat.fontSize': 14, 'editor.tabSize': 8, 'files.autoSave': 'off', 'workbench.colorCustomizations': { 'statusBar.background': '#222' } })
})

test("un .svg ne peut rien charger de l'extérieur, mais garde ses styles et dégradés", () => {
  const out = safeSvg('<svg><style>@import "http://evil/a.css"; .a{fill:url(http://evil/b)} .b{fill:url(#g)}</style><rect style="fill:url(\'//evil/c\')"/><set attributeName="href" to="http://evil/d"/></svg>')
  assert.ok(!out.includes('evil'), out)
  assert.ok(out.includes('.b{fill:url(#g)}'), out)
})

test('commande : terminal, clavier et commandes qui s’envolent ; la galerie couvre chaque accessoire', () => {
  const run = avatarSvg('work', 'cube', { task: 'run' })
  for (const bit of ['$ ls', 'M12 95 L84 95', '#0f172a']) assert.ok(run.includes(bit), bit)
  assert.ok(!avatarSvg('work', 'cube', { task: 'type' }).includes('$ ls'))
  assert.deepEqual(GALLERY.filter(g => g[3] !== '').map(g => g[3]).sort(), ['look', 'run', 'type', 'web'])
})

test('garde-robe : un seul habit par emplacement (sauf le visage), repères des avatars perso', () => {
  assert.deepEqual(toggleWear(['casquette', 'rousseur'], 'bonnet'), ['rousseur', 'bonnet'])
  assert.deepEqual(toggleWear(['rousseur'], 'rouge'), ['rousseur', 'rouge'])
  assert.deepEqual(toggleWear(['rousseur', 'rouge'], 'rouge'), ['rousseur'])
  assert.deepEqual(wearOf('bonnet,inconnu,,barbe'), ['bonnet', 'barbe'])
  // le rouge à lèvres colore la bouche ; un chapeau choisi remplace celui de ponytail
  assert.ok(avatarSvg('work', 'cube', { wear: ['rouge'] }).includes('#e11d48'))
  assert.ok(!avatarSvg('sleep', 'cube', { hat: 'full', wear: ['bonnet'] }).includes('#e3121b'))
  // repères : viewBox 0 0 100 100 posé dans 12,16 72×72 -> (50, 22) devient (48, 31.84), taille 0.5
  const a = readAnchors('<svg viewBox="0 0 100 100" data-yeux="50 22 0.5" data-cou="oops">', { x: 12, y: 16, w: 72, h: 72 })
  assert.deepEqual(a, { yeux: [48, 31.84, 0.5] })
  assert.ok(wearSvg(['rondes'], 'over', a).startsWith('<g transform="translate(48 31.84) scale(0.5) translate(-48 -51)">'))
  assert.ok(!wearSvg(['rondes'], 'under', a).includes('circle')) // les lunettes vont par-dessus le visage
})

test('langue : anglais par défaut, français si Claude Code répond en français ou si on le choisit', () => {
  assert.equal(langOf('', null), 'en')
  assert.equal(langOf('', { language: 'French' }), 'fr')
  assert.equal(langOf('', { language: 'français' }), 'fr')
  assert.equal(langOf('', { language: 'japanese' }), 'en')
  assert.equal(langOf('en', { language: 'french' }), 'en')
  assert.equal(langOf('fr', null), 'fr')
  assert.equal(tr('en')('{0} ajouté et choisi', 'Étoile'), 'Étoile added and selected')
  assert.equal(tr('fr')('{0} ajouté et choisi', 'Étoile'), 'Étoile ajouté et choisi')
  assert.equal(tr('en')('texte inconnu'), 'texte inconnu')
})

test('traductions : chaque texte affiché a sa version anglaise', () => {
  const src = readFileSync(new URL('../hooks/band/register.tsx', import.meta.url), 'utf8')
  assert.equal(/\bL\(`/.test(src), false, 'L() prend un texte fixe, pas un gabarit `…`')
  const wanted = new Set<string>()
  for (const m of src.matchAll(/\bL\((['"])((?:\\.|(?!\1)[^\\])*)\1/g)) wanted.add(m[2]!.replace(/\\'/g, "'"))
  for (const m of /const CHIP_STYLES = (.*)/.exec(src)![1]!.matchAll(/\['\w+', '([^']+)'\]/g)) wanted.add(m[1]!)
  const labels = [
    ...Object.values(PALETTES).map(p => p.label), ...BAR_STYLES.map(b => b[1]), ...LAYOUTS.map(l => l[1]),
    ...Object.values(FONTS).map(f => f.label), ...Object.values(BACKGROUNDS).map(b => b.label),
    ...Object.values(CHARS).map(c => c.label), ...Object.values(MOOD_LABEL), ...Object.values(MOOD_ALT), ...Object.values(TASK_LABEL),
    ...GALLERY.flatMap(g => [g[1], g[4]]), ...WARDROBE.map(w => w.label), ...SLOTS.map(s => s[1]),
  ]
  labels.push(...Object.values(ACT_LABELS))
  for (const l of labels) if (l !== '') wanted.add(l)
  // Les textes des miniatures de mise en page.
  for (const [id] of LAYOUTS) layoutPreview(id, false, undefined, t => (/[A-Za-zÀ-ÿ]{2}/.test(t) && wanted.add(t), t))
  const missing = [...wanted].filter(k => EN[k] === undefined)
  assert.deepEqual(missing, [])
  assert.ok(wanted.size > 150, `${wanted.size} textes trouvés`)
  assert.match(layoutPreview('haut', false, undefined, tr('en')), />Working</)
})

test('VS Code et ses cousins : un settings.json par éditeur, VS Code en premier', () => {
  const win = settingsPaths('windows', { APPDATA: 'C:/Users/u/AppData/Roaming' })
  assert.equal(win[0], 'C:/Users/u/AppData/Roaming/Code/User/settings.json')
  assert.ok(win.includes('C:/Users/u/AppData/Roaming/Cursor/User/settings.json'))
  assert.equal(settingsPaths('linux', { HOME: '/home/u' })[2], '/home/u/.config/VSCodium/User/settings.json')
  assert.equal(settingsPaths('mac', { HOME: '/Users/u' })[1], '/Users/u/Library/Application Support/Code - Insiders/User/settings.json')
  assert.equal(settingsPath('linux', { HOME: '/home/u', XDG_CONFIG_HOME: '/x' }), '/x/Code/User/settings.json')
})

test("l'équipe : action lue dans l'outil, chemins courts, durées", () => {
  assert.deepEqual(actOf({ tool: 'Read', file_path: 'C:\\p\\a.ts' }), { label: 'Lit {0}', what: 'C:\\p\\a.ts', tool: 'Read' })
  assert.equal(actOf({ tool: 'Bash', command: 'npm  test\n--x', description: '' }).what, 'npm test --x')
  assert.equal(actOf({ tool: 'mcp__github__get_issue' }).what, 'github · get_issue')
  assert.equal(actOf({ tool: 'Grep' }).what, 'Grep') // sans argument : le nom de l'outil
  assert.equal(shortPath('C:\\Dev\\app\\src\\a.ts', 'c:\\dev\\app'), 'src/a.ts')
  assert.equal(shortPath('/etc/nginx/conf.d/x.conf', '/home/u'), '…/conf.d/x.conf')
  assert.equal(shortPath('npm test', '/home/u'), 'npm test')
  assert.deepEqual([fmtAge(42_000), fmtAge(185_000), fmtAge(3_900_000)], ['42s', '3min05', '1h05'])
})

test("l'équipe : la liste de Claude Code fait foi, un agent fini reste une minute, un agent repris revient", () => {
  const info = (id: string, status: string, startTime = 0) => ({ id, type: 'Explore', description: 'd', status, startTime, cwd: '/w', tokenCount: 0 })
  let c = actStart({}, 'a', actOf({ tool: 'Read', file_path: '/w/x' }))
  assert.deepEqual(crewRows(c, 0), []) // inconnu de la liste : pas montré
  c = syncCrew(c, [info('b', 'running', 5), info('a', 'running')], 0)
  assert.deepEqual(crewRows(c, 0).map(r => [r.id, r.state]), [['a', 'work'], ['b', 'think']])
  c = actEnd(c, 'a', true)
  assert.deepEqual([c.a!.busy, c.a!.errors, c.a!.tools], [0, 1, 1])
  c = syncCrew(c, [info('a', 'completed'), info('b', 'idle')], 1000)
  assert.equal(syncCrew(c, [info('a', 'completed')], 9000).a!.endedAt, 1000)
  assert.deepEqual(crewRows(c, 2000).map(r => r.state), ['done'])
  assert.deepEqual(crewRows(c, 1000 + KEEP_MS), [])
  assert.equal(crewRows(syncCrew(c, [info('a', 'running')], 3000), 1e9).length, 1)
  // Retiré de la liste dès qu'il a fini : gardé une minute comme fini, puis oublié ; un id jamais listé est oublié tout de suite.
  const left = syncCrew(syncCrew({}, [info('z', 'running')], 0), [], 5000)
  assert.deepEqual(crewRows(left, 5000).map(r => [r.id, r.state]), [['z', 'done']])
  assert.deepEqual(syncCrew(left, [], 5000 + KEEP_MS), {})
  assert.deepEqual(syncCrew(actStart({}, 'interne', actOf({ tool: 'Read' })), [], 0), {})
})

test("l'équipe : un dessin valide par état, une couleur stable par type", () => {
  for (const s of ['work', 'think', 'wait', 'done', 'fail'] as const) {
    const svg = crewSvg(s, '#d97757', 'Bash')
    assert.equal((svg.match(/<(rect|g|svg)\b([^>]*[^/])?>/g) ?? []).length, (svg.match(/<\/(rect|g|svg)>/g) ?? []).length, s)
  }
  assert.equal(crewColor('mon-agent'), crewColor('mon-agent'))
  assert.match(crewColor('mon-agent'), /^#[0-9a-f]{6}$/)
})

test('la musique : lignes du guetteur, noms de lecteurs, script sans guillemet double', () => {
  assert.deepEqual(parseTrack('{"app":"Spotify.exe","title":"Été  78","artist":"A","playing":true,"next":true,"prev":false}'), { app: 'Spotify', title: 'Été 78', artist: 'A', playing: true, next: true, prev: false, jump: false, volume: null })
  assert.deepEqual([40.4, 250, -3, '40'].map(volume => parseTrack(JSON.stringify({ title: 'a', volume }))?.volume), [40, 100, 0, null])
  assert.equal(parseTrack('null'), null)
  assert.equal(parseTrack('{"title":""}'), null)
  assert.equal(parseTrack('{"title":'), undefined)
  assert.deepEqual(['SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify', 'MSEdge._xyz.Default', '308046B0AF4A39CB', 'Acme.Player_8wek!App', 'foobar2000.exe'].map(appName), ['Spotify', 'Edge', 'Firefox', 'Player', 'foobar2000'])
  assert.equal(mediaArgv().some(a => a.includes('"')), false) // le script est un argument de ligne de commande
  assert.equal(/animate/.test(mediaSvg(false, '#fff')), false)
  // Une animation dont les listes n'ont pas la même longueur, ou des temps qui reculent, ne bouge pas du tout.
  const anims = [...mediaSvg(true, '#fff').matchAll(/values="([^"]+)" keyTimes="([^"]+)" calcMode="spline" keySplines="([^"]+)"/g)]
  assert.equal(anims.length, 10)
  for (const [, values, times, splines] of anims) {
    const at = times!.split(';').map(Number)
    assert.deepEqual([values!.split(';').length, splines!.split(';').length, at[0], at.at(-1)], [at.length, at.length - 1, 0, 1])
    assert.ok(at.every((x, i) => i === 0 || x > at[i - 1]!))
    assert.ok(values!.split(';').every(v => Number(v) >= 0 && Number(v) <= 16))
  }
})
