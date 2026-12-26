import { expect, mock, test } from 'claude-code/testing'

const BAND = {
  component: 'AbovePrompt',
  props: { hasSurvey: false, isWorking: false, maxRows: 12, bodyColumns: 100, scroll: { offset: 0, bodyRows: 12 }, view: {} },
} as const
const WORKING = { ...BAND, props: { ...BAND.props, isWorking: true } } as const

const SETTINGS = '{\n  "language": "french",\n  "advisorModel": "sonnet",\n  "modelSettings": { "claude-opus-5-5": { "effortLevel": "xhigh" } }\n}'
const VSCODE = '{\r\n  "chat.fontSize": 13\r\n}\r\n'
const found = async (ui: { find: (q: object) => Promise<unknown> }, q: object) => (await ui.find(q)) !== undefined

// Chemins des faux fichiers : en style Windows (C:/…). Sous Linux et macOS, le moteur les rattache au dossier courant
// (« C:/ » n'y est pas un chemin absolu) : on garde ce qui suit la lettre de lecteur pour retrouver le même fichier partout.
const norm = (p: unknown) => {
  const s = String(p).split('\\').join('/')
  const i = s.search(/[A-Za-z]:\//)
  return i > 0 ? s.slice(i) : s
}
// Un fichier écrit à un chemin Linux ou macOS simulé (/home/u/…) : sous Windows, le moteur y met la lettre du lecteur (C:/home/u/…).
const at = (m: Map<string, string>, p: string) => m.get(p) ?? [...m].find(([k]) => k.replace(/^[A-Za-z]:/, '') === p)?.[1]

// Un environnement complet : usage avec limites et cache, réglages, git, fichiers de VS Code.
// opts.os : système simulé (Windows par défaut) ; opts.editor : dossier de l'éditeur qui a un settings.json (null : aucun, VS Code à distance) ;
// opts.noCode : la commande « code » est absente.
async function setup($: any, on: any, vscodeFile: string = VSCODE, compactFails = false, withPane = false, opts: { os?: 'windows' | 'linux' | 'mac'; editor?: string | null; noCode?: boolean } = {}) {
  const os = opts.os ?? 'windows'
  const editor = opts.editor === undefined ? 'Code' : opts.editor
  mock.store(on)
  const now = Date.UTC(2026, 11, 6, 12, 0)
  const iso = (min: number) => new Date(now + min * 60000).toISOString()
  const calls: string[] = []
  const written = new Map<string, string>()
  const clock = mock.clock(on, { now }) // l'heure ne bouge que si le test l'avance ; les attentes ($.clock.after) aussi
  const ENV: Record<string, Record<string, string>> = { windows: { APPDATA: 'C:/Users/u/AppData/Roaming', OS: 'Windows_NT', HOME: 'C:/Users/u' }, linux: { HOME: '/home/u' }, mac: { HOME: '/Users/u' } }
  on('env.get', ($: any, e: any) => ({ value: ENV[os]![e.name as string] }) as never)
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { tokens: 24000, window: 200000, percent: 12 },
      rateLimits: [
        { kind: 'five_hour', percentUsed: 9, resetsAt: iso(261) },
        { kind: 'seven_day', percentUsed: 86, resetsAt: iso(171) },
      ],
      cost: { usd: 1 },
      promptCache: { isWarm: true, expiresAt: now + 58 * 60000, ttl: '1h' },
    },
  }) as never)
  on('fs.read', ($: any, e: any) => {
    const f = norm(e.path)
    if (written.has(f)) return { value: written.get(f) } as never
    if (f.endsWith('/.claude/settings.json')) return { value: SETTINGS } as never
    if (f.endsWith('/.ponytail-active')) return { value: 'full' } as never
    if (editor !== null && f.endsWith(`/${editor}/User/settings.json`)) return { value: vscodeFile } as never
    if (f.endsWith('/statusband/widgets.json')) return { value: JSON.stringify([{ id: 'hello', icon: '👋', label: 'Salut', run: ['echo', 'salut'] }]) } as never
    if (f.endsWith('/etoile.svg')) return { value: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="512"><path d="M12 2l3 7 7 .5z"/></svg>' } as never
    return { deny: 'missing' } as never
  })
  // Un avatar perso déposé par l'utilisateur.
  on('fs.list', ($: any, e: any) => ({ value: norm(e.path).match(/statusband\/avatars|mes-avatars/) ? ['etoile.svg', 'LISEZMOI.txt'] : norm(e.path).endsWith('/p/caveman/skills') ? ['caveman', 'README.md'] : norm(e.path).endsWith('/.claude/skills') ? ['mine', 'manuel'] : [] }) as never)
  on('fs.exists', ($: any, e: any) => ({ value: written.has(norm(e.path)) }) as never)
  on('fs.write', ($: any, e: any) => {
    written.set(norm(e.path), e.content ?? e.text)
    return { value: undefined } as never
  })
  // session.compact est un évènement à hooks : le moteur attend { skip } ou { messages }.
  on('session.compact', () => {
    if (compactFails) throw new Error('$.session.compact: not available in a headless (-p / SDK) session')
    calls.push('compact')
    return { skip: 'test : pas de vrai compactage' } as never
  })
  // Sans ce hook, $.ui.open échoue comme sur une surface sans fenêtres : les réglages s'ouvrent alors sous la barre.
  if (withPane) {
    on('ui.open', (_: any, e: any) => {
      calls.push(`open:${e.id}`)
      return { value: { isPlaced: true } } as never
    })
  }
  on('prompt.fill', ($: any, e: any) => {
    calls.push(`fill:${e.text}`)
    return { isFilled: true } as never
  })
  on('command.run', ($: any, e: any) => {
    calls.push(JSON.stringify(e))
    return { text: '' } as never
  })
  on('ui.toast', ($: any, e: any) => {
    calls.push(`toast:${e.text}`)
    return { value: undefined } as never
  })
  on('command.list', () => ({ value: [
    { name: 'caveman:caveman', description: 'Short answers', source: 'plugin', plugin: 'caveman' },
    { name: 'model', description: 'Set the model', source: 'builtin' },
  ] }) as never)
  on('prompt.submit', ($: any, e: any) => {
    calls.push(`submit:${e.text}`)
    return { text: e.text } as never
  })
  on('session.model', () => ({ value: 'claude-opus-5-5' }) as never)
  on('session.version', () => ({ value: { version: ENGINE } }) as never)
  on('session.cwd', () => ({ value: 'C:/Users/u/demo' }) as never)
  // git : « status -b » (branche main, 2 fichiers modifiés, 1 commit d'avance, 3 de retard), liste des branches, changement de branche.
  on('process.run', async ($: any, e: any) => {
    const cmd = JSON.stringify(e)
    let stdout = 'main\n'
    if (cmd.includes('"status"')) stdout = '## main...origin/main [ahead 1, behind 3]\n M a.lua\n?? b.lua\n'
    if (cmd.includes('for-each-ref')) stdout = 'main\ndev\nfeature/x\n'
    if (cmd.includes('"plugin","list"') && CLI_LIST !== null) stdout = CLI_LIST
    if (cmd.includes('"plugin","list"') && CLI_SLOW_MS > 0) await clock.sleep(CLI_SLOW_MS) // `claude plugin list` lent, comme sous Windows
    if (cmd.includes('"plugin","update"')) {
      calls.push('update-ran')
      if (!UPDATE_BREAKS && CLI_LIST !== null && HTTP_LATEST !== null) CLI_LIST = CLI_LIST.replace(/"version":"[^"]+"/, `"version":"${HTTP_LATEST}"`)
    }
    if (cmd.includes('"switch"')) calls.push(`git:${cmd}`)
    if (cmd.includes('"echo","salut"')) calls.push('widget:hello')
    // Boîtes de dialogue Windows (PowerShell) et ouverture dans VS Code.
    if (cmd.includes('OpenFileDialog')) stdout = 'nouveau.svg\n'
    if (cmd.includes('FolderBrowserDialog')) stdout = 'D:\\mes-avatars\n'
    if (cmd.includes('Fichier de widgets')) stdout = 'D:\\w.json\n'
    if (cmd.includes('powershell') || cmd.includes('"code"')) calls.push(`run:${cmd}`)
    if (cmd.includes('"uname"')) stdout = os === 'mac' ? 'Darwin\n' : 'Linux\n'
    // Fenêtres de choix hors Windows : zenity (Linux) et osascript (macOS) rendent le chemin choisi.
    if (cmd.includes('"zenity"') || cmd.includes('"osascript"')) {
      calls.push(`dialog:${cmd}`)
      stdout = cmd.includes('--directory') || cmd.includes('choose folder') ? '/home/u/mes-avatars\n' : cmd.includes('json') ? '/home/u/w.json\n' : '/home/u/Images/etoile.svg\n'
    }
    if (cmd.includes('"xdg-open"') || cmd.includes('"open",')) calls.push(`run:${cmd}`)
    if (opts.noCode && cmd.includes('"code","-r"')) return { value: { exitCode: 127, stdout: '', stderr: 'code: not found' } } as never
    const bad = cmd.includes('"switch","bad"')
    return { value: { exitCode: bad ? 1 : 0, stdout, stderr: bad ? 'error: pathspec' : '' } } as never
  })
  // GitHub : le plugin.json du dépôt (null = injoignable).
  on('http.fetch', ($: any, e: any) => (HTTP_LATEST !== null && JSON.stringify(e).includes('raw.githubusercontent.com/AnarchyzR/statusband/main/CHANGELOG.md')
    ? { value: { status: 200, ok: true, headers: {}, text: `# Changelog\n\n## [${HTTP_LATEST}] - 2026-12-12\n\n- New \`thing\` in the [band](x.md).\n- Fix two.\n\n## [1.0.0]\n\n- Old.\n` } }
    : HTTP_LATEST === null || !JSON.stringify(e).includes('raw.githubusercontent.com/AnarchyzR/statusband/main/.claude-plugin/plugin.json') ? { deny: 'offline' } : { value: { status: 200, ok: true, headers: {}, text: JSON.stringify({ version: HTTP_LATEST }) } }) as never)
  on('session.start', ($: any, e: any) => ({ cwd: e.cwd }))
  // Réponses de base sous les hooks du plugin : un message, un outil (qui échoue si la commande est « rate »), la fin du tour.
  on('tool.call', ($: any, e: any) => (e.command === 'rate' ? { deny: 'test : échec' } : e.command === 'boom' ? { isError: true, result: 'erreur' } : { result: 'ok' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  await $.session.start({ cwd: 'C:/Users/u/demo', surface: null } as never)
  return { calls, written, clock }
}

test('le tableau de bord affiche tout, sur VS Code et dans le terminal', async ($: any, on: any) => {
  await setup($, on)
  for (const surface of ['vscode', 'terminal'] as const) {
    const ui = await $.ui.mount({ plugin: 'statusband', surface, ...BAND })
    expect(await found(ui, { type: 'Text', text: /statusband :/ })).toBe(false)
    for (const [label, text] of [
      ['modèle', /Opus 5\.5/], ['effort', /XHigh/], ['dossier', /demo/], ['branche', /main/], ['modifs', /● 2/], ['avance', /↑1/], ['retard', /↓3/], ['bourse', /\$1\.00/],
      ['ctx', /^\s*12%$/], ['tokens', /^24k( \/ 200k)?$|24k \/ 200k/], ['5h', /^\s*9%$/], ['5h reste', /4h21/],
      ['7j', /^\s*86%$/], ['7j reste', /2h51/], ['crâne', /💀/],
      ['advisor', /Sonnet 5\.5/], ['ponytail', /^Full ▾$/], ['coût', /\$1\.00/],
      ['cache clair', /Actif · 58min/],
    ] as const) {
      expect(`${surface} ${label}: ${await found(ui, { type: 'Text', text })}`).toBe(`${surface} ${label}: true`)
    }
    expect(`${surface} compacter: ${JSON.stringify(await ui.find({ key: 'compact' })).includes('Compacter')}`).toBe(`${surface} compacter: true`)
    // L'avatar n'existe qu'hors terminal ; au repos quand rien ne tourne.
    expect(`${surface} avatar: ${await found(ui, { type: 'Svg' })}`).toBe(`${surface} avatar: ${surface !== 'terminal'}`)
    if (surface !== 'terminal') expect(JSON.stringify(await ui.find({ type: 'Svg' }))).toContain('il dit bonjour')
    await ui.unmount()
  }
})

test('les clics : compacter, ponytail, advisor', async ($: any, on: any) => {
  const { calls, written } = await setup($, on)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })

  await ui.press({ key: 'compact' })
  expect(calls).toContain('compact')

  expect(await found(ui, { key: 'pt-lite' })).toBe(false)
  await ui.press({ key: 'ponytailmenu' })
  await ui.press({ key: 'pt-lite' })
  expect(calls.filter(c => c.includes('ponytail:ponytail') && c.includes('"lite"')).length).toBe(1)

  // Advisor : le menu liste off / Sonnet / Opus / Fable et lance /advisor avec le choix.
  expect(await found(ui, { key: 'adv-opus' })).toBe(false)
  await ui.press({ key: 'advisormenu' })
  for (const id of ['off', 'sonnet', 'opus', 'fable']) expect(`${id}: ${await found(ui, { key: `adv-${id}` })}`).toBe(`${id}: true`)
  await ui.press({ key: 'adv-opus' })
  expect(calls.filter(c => c.includes('"command":"advisor"') && c.includes('"args":"opus"')).length).toBe(1)
  expect(await found(ui, { key: 'adv-opus' })).toBe(true) // le menu reste ouvert
  // Au démarrage : Off retire advisorModel de settings.json, sans toucher au reste.
  await ui.press({ key: 'advdefault-off' })
  const saved = JSON.parse(written.get('C:/Users/u/.claude/settings.json') ?? '{}')
  expect('advisorModel' in saved).toBe(false)
  expect(saved.modelSettings !== undefined).toBe(true)
  await ui.unmount()
})

test("l'apparence : police, fond et couleur des barres, sans perdre le reste du fichier", async ($: any, on: any) => {
  const { calls, written } = await setup($, on)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  await ui.press({ key: 'lookmenu' })
  for (const key of ['font-segoe', 'font-cascadia', 'size-+', 'bg-graphite', 'bars-neon', 'bars-feu']) {
    expect(`${key}: ${await found(ui, { key })}`).toBe(`${key}: true`)
  }
  const file = 'C:/Users/u/AppData/Roaming/Code/User/settings.json'

  await ui.press({ key: 'font-segoe' })
  expect(JSON.parse(written.get(file)!)['chat.fontFamily']).toContain('Segoe UI')
  expect(written.get(file)).toContain('\r\n') // fins de ligne d'origine conservées
  expect(written.get(`${file}.bak-statusband`)).toBe(VSCODE) // copie de sécurité = l'original

  await ui.press({ key: 'size-+' })
  await ui.press({ key: 'bg-graphite' })
  const out = JSON.parse(written.get(file)!)
  expect(out['chat.fontSize']).toBe(14)
  expect(out['workbench.colorCustomizations']['progressBar.background']).toBe('#E3121B')
  expect(written.get(`${file}.bak-statusband`)).toBe(VSCODE) // la copie n'est faite qu'une fois
  expect(calls.some(c => c.startsWith('toast:Apparence : fond Graphite'))).toBe(true)

  // Couleurs des barres : le choix est retenu et appliqué aux cases.
  const before = JSON.stringify(await ui.find({ type: 'Text', text: /^\s*86%$/ }))
  expect(before).toContain('#f87171') // palette Feu par défaut : rouge au-delà de 80 %
  await ui.press({ key: 'bars-neon' })
  const after = JSON.stringify(await ui.find({ type: 'Text', text: /^\s*86%$/ }))
  expect(after).toContain('#f472b6')
  await ui.unmount()
})

test('projet : la branche réagit — liste, changement, refus pendant le travail', async ($: any, on: any) => {
  const { calls } = await setup($, on)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  expect(await found(ui, { key: 'git-dev' })).toBe(false)
  await ui.press({ key: 'projectmenu' })
  for (const b of ['main', 'dev', 'feature/x']) expect(`${b}: ${await found(ui, { key: `git-${b}` })}`).toBe(`${b}: true`)
  await ui.press({ key: 'git-dev' })
  expect(calls.some(c => c.startsWith('git:') && c.includes('"switch","dev"'))).toBe(true)
  expect(calls.some(c => c === 'toast:Branche : dev')).toBe(true)
  expect(await found(ui, { key: 'git-dev' })).toBe(false) // le menu se referme
  await ui.unmount()

  // Pendant que Claude travaille : refusé, aucun git switch de plus.
  const busy = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...WORKING })
  await busy.press({ key: 'projectmenu' })
  await busy.press({ key: 'git-dev' })
  expect(calls.filter(c => c.startsWith('git:')).length).toBe(1)
  expect(calls.some(c => c.includes('refusé : Claude travaille'))).toBe(true)
  await busy.unmount()
})

test('mise en page : compacte par défaut, fiche au choix, mêmes boutons', async ($: any, on: any) => {
  await setup($, on)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  for (const key of ['modelmenu', 'advisormenu', 'ponytailmenu', 'projectmenu', 'costmenu', 'cachemenu']) {
    expect(`${key}: ${await found(ui, { key })}`).toBe(`${key}: true`)
  }
  expect(await found(ui, { type: 'Text', text: /^SESSION$/ })).toBe(false) // les puces n'ont pas de titre de section
  await ui.press({ key: 'lookmenu' })
  await ui.press({ key: 'layout-fiche' })
  expect(await found(ui, { type: 'Text', text: /^SESSION$/ })).toBe(true)
  expect(await found(ui, { key: 'modelmenu' })).toBe(true)
  await ui.press({ key: 'layout-puces' })
  // Taille du HUD : les jauges s'allongent en « Grande ».
  expect(await found(ui, { type: 'Text', text: /^■{11,}$/ })).toBe(false)
  await ui.press({ key: 'scale-l' })
  expect(await found(ui, { type: 'Text', text: /^■{11,}$/ })).toBe(true)
  expect(await found(ui, { key: 'scale-s' })).toBe(true)
  // Affichage : masquer la puce coût et la jauge 7 jours, puis tout remettre.
  await ui.press({ key: 'show-cost' })
  await ui.press({ key: 'show-7j' })
  expect('cost:' + await found(ui, { key: 'costmenu' })).toBe('cost:false')
  expect('7j:' + await found(ui, { type: 'Text', text: /^7 jours$/ })).toBe('7j:false')
  expect(await found(ui, { key: 'modelmenu' })).toBe(true)
  await ui.press({ key: 'reset-all' })
  expect(await found(ui, { key: 'costmenu' })).toBe(true)
  expect(await found(ui, { type: 'Text', text: /^7 j$/ })).toBe(true) // retour à la mise en page compacte : jauges côte à côte
  expect(await found(ui, { type: 'Text', text: /^SESSION$/ })).toBe(false)
  await ui.unmount()
})

test('compacter : repli sur /compact quand session.compact est indisponible (panneau VS Code)', async ($: any, on: any) => {
  const { calls } = await setup($, on, undefined, true)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  await ui.press({ key: 'compact' })
  expect(calls).not.toContain('compact')
  // D'abord la commande /compact (en file), pas besoin d'appuyer sur Entrée.
  expect(calls.filter(c => c.includes('"command":"compact"')).length).toBe(1)
  expect(calls).not.toContain('fill:/compact')
  expect(calls.some(c => c.startsWith('toast:Compactage lancé'))).toBe(true)
  await ui.unmount()
})

test('réduire la barre sur une ligne, puis la déplier', async ($: any, on: any) => {
  await setup($, on)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  expect(await found(ui, { key: 'collapse' })).toBe(true)
  await ui.press({ key: 'collapse' })
  expect(await found(ui, { key: 'collapse' })).toBe(false)
  for (const [label, text] of [['modèle', /Opus 5\.5/], ['ctx', /12%/], ['7j', /86%/], ['coût', /\$1\.00/], ['déplier', /Déplier/]] as const) {
    expect(`${label}: ${await found(ui, { type: 'Text', text })}`).toBe(`${label}: true`)
  }
  expect(await found(ui, { type: 'Svg' })).toBe(true) // l'avatar reste, en petit
  await ui.press({ key: 'expand' })
  expect(await found(ui, { key: 'collapse' })).toBe(true)
  await ui.unmount()
})

for (const [engine, opus, sonnet, old] of [['2.1.346', 'Opus 5.5', 'Sonnet 5.5', true], ['2.1.358', 'Opus 5.6', 'Sonnet 5.6', false]] as const) {
  test(`les modèles proposés sont ceux de Claude Code ${engine}, et un advisor ignoré se voit`, async ($: any, on: any) => {
    ENGINE = engine
    const { calls } = await setup($, on)
    const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
    const label = async (key: string) => ((await ui.find({ key })) as any)?.props?.label
    await ui.press({ key: 'modelmenu' })
    expect(`${await label('model-opus')} | ${await label('model-sonnet')} | ${await label('model-fable')}`).toBe(`✓ ${opus} | ${sonnet} | Fable 5.2`)
    expect(await found(ui, { type: 'Text', text: /ne connaît pas encore Opus 5.6/ })).toBe(old) // trop ancien pour la 5.6 : la barre dit de le mettre à jour
    await ui.press({ key: 'advisormenu' })
    expect(`${await label('adv-opus')} | ${await label('adv-sonnet')} | ${await label('advdefault-opus')}`).toBe(`${opus} | ✓ ${sonnet} | ${opus}`)
    // Réglé sur Sonnet avec Opus en modèle principal : Claude Code ne le consulte pas, la barre le dit. Avec Opus, plus d'alerte.
    expect(await found(ui, { type: 'Text', text: /est moins fort que/ })).toBe(true)
    await ui.press({ key: 'adv-opus' })
    expect(`${await found(ui, { type: 'Text', text: /est moins fort que/ })} ${calls.some(c => c.includes('"command":"advisor"') && c.includes('"args":"opus"'))}`).toBe('false true')
    await ui.unmount()
    ENGINE = '2.1.346'
  })
}

test('valeurs cliquables : modèle, effort, coût', async ($: any, on: any) => {
  const { calls } = await setup($, on)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  // Modèle : le menu liste les 4 modèles, un clic lance /model puis referme.
  await ui.press({ key: 'modelmenu' })
  for (const id of ['sonnet', 'opus', 'haiku', 'fable']) expect(`${id}: ${await found(ui, { key: `model-${id}` })}`).toBe(`${id}: true`)
  expect(await found(ui, { type: 'Text', text: /vide le cache/ })).toBe(true)
  await ui.press({ key: 'model-sonnet' })
  expect(calls.filter(c => c.includes('"command":"model"') && c.includes('"args":"sonnet"')).length).toBe(1)
  expect(await found(ui, { key: 'model-sonnet' })).toBe(true) // le menu reste ouvert
  // Effort : 5 niveaux, un clic lance /effort.
  for (const l of ['low', 'medium', 'high', 'xhigh', 'max']) expect(`${l}: ${await found(ui, { key: `effort-${l}` })}`).toBe(`${l}: true`)
  await ui.press({ key: 'effort-high' })
  expect(calls.filter(c => c.includes('"command":"effort"') && c.includes('"args":"high"')).length).toBe(1)
  // /effort et /advisor « pour cette session » n'écrivent pas settings.json : la puce suit la commande.
  await ui.press({ key: 'effort-low' })
  expect(await found(ui, { type: 'Text', text: /Low ▾$/ })).toBe(true)
  await ui.press({ key: 'advisormenu' })
  await ui.press({ key: 'adv-off' })
  expect(await found(ui, { type: 'Text', text: /^Off ▾$/ })).toBe(true)
  // Coût : l'explication.
  await ui.press({ key: 'costmenu' })
  expect(await found(ui, { type: 'Text', text: /ce que ça vaudrait/ })).toBe(true)
  await ui.unmount()
})

test("avatar : choix du personnage et aide sur le cache", async ($: any, on: any) => {
  await setup($, on)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  expect(JSON.stringify(await ui.find({ type: 'Svg' }))).toContain('Cube')
  await ui.press({ key: 'lookmenu' })
  for (const id of ['cube', 'chat', 'robot', 'fantome']) expect(`${id}: ${await found(ui, { key: `avatar-${id}` })}`).toBe(`${id}: true`)
  await ui.press({ key: 'avatar-chat' })
  expect(JSON.stringify(await ui.find({ type: 'Svg' }))).toContain('Minou')
  await ui.press({ key: 'cachemenu' })
  expect(await found(ui, { type: 'Text', text: /facturé plein tarif/ })).toBe(true)
  await ui.unmount()
})

test("l'apparence refuse un settings.json avec commentaires", async ($: any, on: any) => {
  const { calls, written } = await setup($, on, '{\n // mon commentaire\n "a": 1\n}')
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  await ui.press({ key: 'lookmenu' })
  await ui.press({ key: 'font-segoe' })
  expect(calls.some(c => c.startsWith('toast:Apparence impossible'))).toBe(true)
  expect([...written.keys()].some(k => k.includes('Code/User'))).toBe(false) // rien écrit, pas même la copie
  await ui.unmount()
})

test("l'avatar change d'humeur selon la session : réflexion, travail, galère, repos", async ($: any, on: any) => {
  await setup($, on)
  const label = async (props: typeof BAND | typeof WORKING) => {
    const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...props })
    const svg = JSON.stringify(await ui.find({ type: 'Svg' }))
    await ui.unmount()
    return svg
  }
  expect(await label(BAND)).toContain('il dit bonjour') // au démarrage : il salue

  await $.prompt.submit({ text: 'fais ça', origin: { kind: 'user' } } as never)
  expect(await label(WORKING)).toContain('il réfléchit')
  expect(await label(BAND)).toContain('il dort') // rien ne tourne : il dort, quelle que soit l'humeur retenue

  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  expect(await label(WORKING)).toContain('il travaille')
  // L'outil choisit l'accessoire : Edit = clavier (et l'étiquette « Écrit… »), WebSearch = globe.
  await $.tool.call({ tool: 'Edit', command: 'x' } as never)
  const typing = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...WORKING })
  expect(JSON.stringify(await typing.find({ type: 'Svg' }))).toContain('M12 95 L84 95')
  await typing.press({ key: 'lookmenu' })
  await typing.press({ key: 'layout-puces' }) // l'humeur en toutes lettres : pas dans la mise en page compacte
  expect(await found(typing, { type: 'Text', text: 'Écrit…' })).toBe(true)
  await typing.unmount()
  await $.tool.call({ tool: 'WebSearch', command: 'x' } as never)
  expect(await label(WORKING)).toContain('#3b82f6')

  await $.tool.call({ tool: 'Bash', command: 'rate' } as never)
  expect(await label(WORKING)).toContain('ça coince')
  // Voyant : 3 erreurs d'outil d'affilée -> alerte « demander à Opus » ; un succès la remet à zéro.
  const alert = async () => { const u = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND }); const r = await found(u, { type: 'Text', text: /Ça coince : 3 erreurs/ }); await u.unmount(); return r }
  expect(await alert()).toBe(false)
  for (let i = 0; i < 2; i++) await $.tool.call({ tool: 'Bash', command: 'boom' } as never)
  expect(await alert()).toBe(false) // 2 seulement ; un refus de permission (« rate ») ne compte pas
  await $.tool.call({ tool: 'Bash', command: 'boom' } as never)
  expect(await alert()).toBe(true)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  expect(await alert()).toBe(false)

  await $.turn.complete({ answer: '', durationMs: 1000 } as never)
  expect(await label(BAND)).toContain('terminé') // fin de tour : il fête, bâille, s'endort
  expect(await label(WORKING)).toContain('il réfléchit') // isWorking encore vrai dans ce montage

  // Compacter : il s'écrase pendant l'opération puis fête la fin.
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  await ui.press({ key: 'compact' })
  expect(JSON.stringify(await ui.find({ type: 'Svg' }))).toContain('terminé')
  await ui.unmount()
})

test('réglages dans une fenêtre à part (pane) : ⚙ Personnaliser l’ouvre, les boutons y marchent', { timeoutMs: 20000 }, async ($: any, on: any) => {
  const { calls, written } = await setup($, on, undefined, false, true)
  const band = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  await band.press({ key: 'lookmenu' })
  expect(calls).toContain('open:statusband-settings')
  expect(await found(band, { key: 'show-cost' })).toBe(false) // rien ne s'ouvre sous la barre
  const pane = await $.ui.mount({
    plugin: 'statusband', surface: 'vscode', component: 'Pane', requestId: 'statusband-settings',
    props: { title: 'Réglages · statusband', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
  })
  for (const c of ['layout', 'style', 'avatar', 'editor', 'widgets', 'pins', 'plugins', 'skills']) await pane.press({ key: `fold-c-${c}` }) // cartes repliées par défaut
  for (const key of ['show-cost', 'scale-l', 'layout-fiche', 'avatar-robot', 'reset-all', 'closepane']) {
    expect(`${key}: ${await found(pane, { key })}`).toBe(`${key}: true`)
  }
  await pane.press({ key: 'show-cost' })
  expect(await found(band, { key: 'costmenu' })).toBe(false)
  // Widgets : l'heure s'ajoute à la barre.
  await pane.press({ key: 'widget-clock' })
  expect(await found(band, { type: 'Text', text: /^\d\d:\d\d$/ })).toBe(true)
  // Compteurs : un message et un outil raté comptés dans les widgets.
  await pane.press({ key: 'widget-turns' })
  await pane.press({ key: 'widget-tools' })
  await $.prompt.submit({ text: 'go', origin: { kind: 'user' } } as never)
  await $.tool.call({ tool: 'Bash', command: 'rate' } as never).catch(() => undefined)
  expect('msg ' + await found(band, { type: 'Text', text: /^1 message$/ })).toBe('msg true')
  expect('tools ' + await found(band, { type: 'Text', text: /1 outil · 1 ✗/ })).toBe('tools true')
  // Taille du compagnon, raccourci épinglé, widget perso.
  await pane.press({ key: 'avsize-xl' })
  expect(await found(pane, { key: 'avsize-xl' })).toBe(true)
  for (const key of ['widgetsfile', 'widgetsrun']) expect(`${key}: ${await found(pane, { key })}`).toBe(`${key}: true`)
  // widgets.json s'ouvre dans VS Code (code -r), pas avec « Ouvrir avec… ».
  await pane.press({ key: 'widgetsfile' })
  expect('code ' + calls.some(c => c.startsWith('run:') && c.includes('"code","-r"'))).toBe('code true')
  // Compagnons : sélecteur de fichiers (copie + choisi), puis sélecteur de dossier.
  await pane.press({ key: 'avataradd' })
  expect('add ' + calls.some(c => c.includes('OpenFileDialog') && c.includes('Copy-Item'))).toBe('add true')
  await pane.press({ key: 'avatardir' })
  expect('dir ' + await found(pane, { type: 'Text', text: 'D:\\mes-avatars' })).toBe('dir true')
  // Galerie : « Commande » par défaut, puis « Sur le web » au clic (avec ce qui la déclenche).
  expect('cmd ' + await found(pane, { type: 'Text', text: 'quand Claude lance une commande' })).toBe('cmd true')
  await pane.press({ key: 'anim-web' })
  expect('web ' + await found(pane, { type: 'Text', text: 'recherche ou page internet' })).toBe('web true')
  // Garde-robe : un chapeau en remplace un autre, le visage se cumule, « Tout enlever » vide tout.
  await pane.press({ key: 'wear-casquette' })
  await pane.press({ key: 'wear-bonnet' })
  await pane.press({ key: 'wear-rousseur' })
  await pane.press({ key: 'wear-rouge' })
  expect('worn ' + await found(pane, { key: 'wear-bonnet' })).toBe('worn true')
  expect('worn ' + JSON.stringify(await pane.find({ key: 'wear-casquette' })).includes('✓')).toBe('worn false')
  expect('worn ' + JSON.stringify(await pane.find({ key: 'wear-rousseur' })).includes('✓') + JSON.stringify(await pane.find({ key: 'wear-rouge' })).includes('✓')).toBe('worn truetrue')
  await pane.press({ key: 'wear-none' })
  expect('none ' + JSON.stringify(await pane.find({ key: 'wear-bonnet' })).includes('✓')).toBe('none false')
  // Tailles au pas : compagnon Très grand (160) -> 168 px, jauges 6 -> 7 cases.
  await pane.press({ key: 'avpx-plus' })
  expect('px ' + await found(pane, { type: 'Text', text: '168 px' })).toBe('px true')
  await pane.press({ key: 'cells-plus' })
  expect('cells ' + await found(pane, { type: 'Text', text: '7 cases' })).toBe('cells true')
  // Fichier de widgets choisi dans une fenêtre Windows.
  await pane.press({ key: 'widgetspick' })
  expect('wfile ' + await found(pane, { type: 'Text', text: /D:\\w\.json/ })).toBe('wfile true')
  // Styles de puces : pastilles (fond teinté), séparées (filet │).
  await pane.press({ key: 'chipstyle-separe' })
  expect('sep ' + await found(band, { type: 'Text', text: '│' })).toBe('sep true')
  await pane.press({ key: 'chipstyle-pastille' })
  expect(await found(band, { type: 'Text', text: '│' })).toBe(false)
  // Nouvelles mises en page.
  for (const id of ['haut', 'centre']) {
    await pane.press({ key: `layout-${id}` })
    expect(`${id}: ${await found(band, { key: 'collapse' })}`).toBe(`${id}: true`)
  }
  // Style des jauges : des points au lieu des carrés.
  await pane.press({ key: 'barstyle-points' })
  expect(await found(band, { type: 'Text', text: /^●+$/ })).toBe(true)
  // Mise en page « une ligne » puis « compagnon à gauche ».
  await pane.press({ key: 'layout-ligne' })
  expect(await found(band, { key: 'expand' })).toBe(true)
  await pane.press({ key: 'layout-gauche' })
  expect(await found(band, { key: 'expand' })).toBe(false)
  expect(await found(band, { key: 'collapse' })).toBe(true)
  // Avatars : les 8 intégrés et le fichier perso.
  for (const key of ['avatar-panda', 'avatar-renard', 'avatar-custom_etoile_svg', 'avatardir', 'motion-calme']) {
    expect(`${key}: ${await found(pane, { key })}`).toBe(`${key}: true`)
  }
  await pane.press({ key: 'avatar-custom_etoile_svg' })
  expect(await found(band, { type: 'Svg' })).toBe(true)
  // Plugins : couper un plugin écrit settings.json (avec copie de secours).
  written.set('C:/Users/u/.claude/settings.json', JSON.stringify({ enabledPlugins: { 'ponytail@market': true, 'statusband@statusband': true } }))
  await pane.press({ key: 'widget-session' }) // redessine la fenêtre avec la liste à jour
  await pane.press({ key: 'plugin-ponytail@market' })
  expect(JSON.parse(written.get('C:/Users/u/.claude/settings.json')!).enabledPlugins['ponytail@market']).toBe(false)
  expect(written.has('C:/Users/u/.claude/settings.json.bak-statusband')).toBe(true)
  await pane.press({ key: 'plugin-statusband@statusband' })
  expect(JSON.parse(written.get('C:/Users/u/.claude/settings.json')!).enabledPlugins['statusband@statusband']).toBe(true)
  await pane.unmount()
  await band.unmount()
})


// Réponse simulée de `claude plugin list --json` (null = commande absente : repli sur settings.json).
let ENGINE = '2.1.346' // version de Claude Code simulée
let CLI_LIST: string | null = null
let CLI_SLOW_MS = 0 // délai simulé de `claude plugin list`
let HTTP_LATEST: string | null = null // version publiée sur GitHub, simulée
let UPDATE_BREAKS = false // `claude plugin update` ne change rien

test('raccourcis, widgets perso et Caveman', { timeoutMs: 20000 }, async ($: any, on: any) => {
  const { calls, written } = await setup($, on, undefined, false, true)
  written.set('C:/Users/u/.claude/settings.json', JSON.stringify({ enabledPlugins: { 'caveman@dir': true } }))
  // Skills lus sur le disque : le dossier avec un SKILL.md compte, README.md non.
  written.set('C:/Users/u/.claude/plugins/installed_plugins.json', JSON.stringify({ plugins: { 'caveman@dir': [{ installPath: 'C:\\p\\caveman' }] } }))
  written.set('C:/p/caveman/.claude-plugin/plugin.json', JSON.stringify({ name: 'caveman', author: { name: 'Jane Doe' } }))
  written.set('C:/p/caveman/skills/caveman/SKILL.md', '---\nname: caveman\n---')
  written.set('C:/Users/u/.claude/skills/mine/SKILL.md', '---\nname: mine\n---')
  written.set('C:/Users/u/.claude/skills/manuel/SKILL.md', '---\nname: manuel\ndisable-model-invocation: true\n---')
  CLI_LIST = JSON.stringify([
    { id: 'caveman@dir', enabled: true, scope: 'user', installPath: 'C:\\p\\caveman' },
    { id: 'bad@dir', enabled: true, scope: 'user', errors: ['Plugin "bad" has a corrupt manifest file'] },
    { id: 'cfg@dir', enabled: true, scope: 'user', hasUserConfig: true, notes: ['2 userConfig options not yet set'] },
    { id: 'off@dir', enabled: false, scope: 'user' },
    { id: 'org@synced', enabled: true, scope: 'synced', requiredByOrganization: true },
  ])
  const band = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  const pane = await $.ui.mount({
    plugin: 'statusband', surface: 'vscode', component: 'Pane', requestId: 'statusband-settings',
    props: { title: 'x', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
  })
  for (const c of ['layout', 'style', 'avatar', 'editor', 'widgets', 'pins', 'plugins', 'skills']) await pane.press({ key: `fold-c-${c}` }) // cartes repliées par défaut
  // Les commandes de Claude Code ne sont pas proposées, celles des plugins oui.
  expect(await found(pane, { key: 'pin-model' })).toBe(false)
  await pane.press({ key: 'pin-caveman:caveman' })
  await band.press({ key: 'run-caveman:caveman' })
  expect(calls.filter(c => c.includes('"command":"caveman:caveman"')).length).toBe(1)
  // Widget perso : défini mais pas ajouté, sa commande n'est jamais lancée ; ajouté, elle part tout de suite.
  expect('avant ' + calls.includes('widget:hello')).toBe('avant false')
  await pane.press({ key: 'widget-c-hello' })
  expect('après ' + calls.includes('widget:hello')).toBe('après true')
  expect(await found(band, { type: 'Text', text: /^main$/ })).toBe(true)
  // Caveman : On lance la commande, Off envoie « normal answers ».
  await pane.press({ key: 'widget-caveman' })
  await band.press({ key: 'cavemenu' })
  await band.press({ key: 'cave-off' })
  expect(calls).toContain('submit:normal answers')
  expect(await found(band, { type: 'Text', text: /^Off$/ })).toBe(true)
  // Skills : couper puis réactiver écrit (puis retire) skillOverrides dans settings.json.
  expect(await found(pane, { key: 'skillbtn-caveman:README.md' })).toBe(false)
  expect(await found(pane, { key: 'skillbtn-caveman:caveman' })).toBe(false) // skill de plugin : se coupe avec son plugin, pas par skillOverrides
  // Plugins lus par `claude plugin list --json` : erreur et config manquante expliquées, plugin exigé par l'organisation sans bouton.
  await pane.press({ key: 'skillsrefresh' })
  expect('corrupt ' + (await found(pane, { type: 'Text', text: /corrupt manifest/ }))).toBe('corrupt true')
  expect('cfg ' + (await found(pane, { type: 'Text', text: /not yet set/ }))).toBe('cfg true')
  expect('bad ' + (await found(pane, { key: 'plugin-bad@dir' }))).toBe('bad true')
  expect(await found(pane, { key: 'plugin-org@synced' })).toBe(false)
  expect('btn ' + (await found(pane, { key: 'skillbtn-manuel' }))).toBe('btn true')
  expect('auteur ' + (await found(pane, { type: 'Text', text: /(by|par) Jane Doe/ }))).toBe('auteur true') // plugin et skill de plugin : auteur du plugin.json
  expect('manuel ' + (await found(pane, { type: 'Text', text: /you only|toi seul/ }))).toBe('manuel true') // skill « manuel » : disable-model-invocation
  // Puce « Skills » de la barre : ajoutée depuis les réglages, elle montre le nombre de skills actifs et ouvre les réglages.
  await pane.press({ key: 'widget-skills' })
  expect('puce ' + (await found(band, { key: 'skillsmenu' }))).toBe('puce true')
  expect('nombre ' + (await found(band, { type: 'Text', text: /^\d+ (actifs|active)$/ }))).toBe('nombre true')
  CLI_LIST = null
  await pane.press({ key: 'skillbtn-mine' })
  expect(JSON.parse(written.get('C:/Users/u/.claude/settings.json')!).skillOverrides).toEqual({ mine: 'off' })
  await pane.press({ key: 'skillbtn-mine' })
  expect(JSON.parse(written.get('C:/Users/u/.claude/settings.json')!).skillOverrides).toBeUndefined()
  await pane.unmount()
  await band.unmount()
})

test("langue : anglais sans réglage « language », français d'un clic", { timeoutMs: 20000 }, async ($: any, on: any) => {
  const { written } = await setup($, on, VSCODE, false, true)
  written.set('C:/Users/u/.claude/settings.json', '{ "advisorModel": "sonnet" }')
  const band = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  const pane = await $.ui.mount({
    plugin: 'statusband', surface: 'vscode', component: 'Pane', requestId: 'statusband-settings',
    props: { title: 'x', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
  })
  for (const c of ['layout', 'style', 'avatar', 'editor', 'widgets', 'pins', 'plugins', 'skills']) await pane.press({ key: `fold-c-${c}` }) // cartes repliées par défaut
  expect(JSON.stringify(await band.find({ key: 'compact' }))).toContain('⟲ Compact')
  for (const text of [/Active · 58min/, /Sonnet 5\.5 ⚠ ▾/]) expect(`${text}: ${await found(band, { type: 'Text', text })}`).toBe(`${text}: true`)
  expect(JSON.stringify(await band.find({ type: 'Svg' }))).toContain('saying hello')
  expect(JSON.stringify(await pane.find({ key: 'fold-c-layout' }))).toContain('Layout') // carte repliable : son titre est dans le bouton
  for (const text of [/^WARDROBE$/, /^Every choice applies right away/]) expect(`${text}: ${await found(pane, { type: 'Text', text })}`).toBe(`${text}: true`)
  // Tout ce qui s'affiche en anglais (fenêtre, barre et chacun de ses menus) : aucun reste de français.
  const texts = (node: any): string[] => node === undefined || node === null ? [] : [
    ...['text', 'label', 'alt', 'title'].map(k => (k === 'text' ? node.text : node.props?.[k])).filter((v: unknown) => typeof v === 'string'),
    ...(node.children ?? []).flatMap(texts),
  ]
  const seen = texts(await pane.find({ type: 'Box' }))
  for (const menu of ['ponytailmenu', 'advisormenu', 'cachemenu', 'projectmenu', 'modelmenu', 'costmenu']) {
    await band.press({ key: menu })
    seen.push(...texts(await band.find({ type: 'Box' })))
    await band.press({ key: menu })
  }
  const french = /[éèêàçùûôîœ]|\b(le|la|les|des|du|de|tes|ton|ta|une|est|pas|dans|pour|avec|sans|aucun|fichier|choix|réglages?)\b/i
  expect(seen.length > 100).toBe(true)
  expect(seen.filter(t => french.test(t) && !/statusband|README|Français/.test(t))).toEqual([])
  // Un clic sur Français : la barre et la fenêtre changent de langue.
  await pane.press({ key: 'lang-fr' })
  expect(await found(band, { type: 'Text', text: /Actif · 58min/ })).toBe(true)
  expect(JSON.stringify(await pane.find({ key: 'fold-c-layout' }))).toContain('Mise en page')
  await pane.unmount()
  await band.unmount()
})

test("usage.json : copie des limites 5 h / 7 j écrite sans token, pour les autres outils", async ($: any, on: any) => {
  const { written } = await setup($, on)
  await $.prompt.submit({ text: "go", origin: { kind: "user" } } as never)
  await $.tool.call({ tool: "Bash", command: "ls" } as never)
  const f = JSON.parse(written.get("C:/Users/u/.claude/statusband/usage.json") ?? "{}")
  expect(f.usage.rateLimits.map((l: { kind: string; percentUsed: number }) => [l.kind, l.percentUsed])).toEqual([["five_hour", 9], ["seven_day", 86]])
  expect(typeof f.updatedAt).toBe("number")
})

test('mise à jour : nouvelle version sur GitHub, puce, bouton, vérification du résultat', async ($: any, on: any) => {
  const { calls } = await setup($, on, VSCODE, false, true)
  CLI_LIST = JSON.stringify([{ id: 'statusband@statusband', enabled: true, scope: 'user', version: '1.1.0' }])
  const band = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  const pane = await $.ui.mount({
    plugin: 'statusband', surface: 'vscode', component: 'Pane', requestId: 'statusband-settings',
    props: { title: 'x', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
  })
  // À jour : aucune puce.
  HTTP_LATEST = '1.1.0'
  await pane.press({ key: 'updcheck' })
  expect('à jour ' + (await found(band, { key: 'updatebtn' }))).toBe('à jour false')
  // Une version plus récente : la puce apparaît, un clic installe, le résultat est vérifié.
  HTTP_LATEST = '1.2.0'
  await pane.press({ key: 'updcheck' })
  expect('puce ' + (await found(band, { key: 'updatebtn' }))).toBe('puce true')
  // Ce qui change est montré avant d'installer, tiré du CHANGELOG de la version (sans la mise en forme).
  expect('notes ' + (await found(pane, { type: 'Text', text: /^· New thing in the band\.$/ }))).toBe('notes true')
  expect('ancienne ' + (await found(pane, { type: 'Text', text: /Old/ }))).toBe('ancienne false')
  await band.press({ key: 'updatebtn' })
  expect(calls).toContain('update-ran')
  expect('ok ' + (await found(band, { type: 'Text', text: /1\.2\.0 (installé|installed), (aucune erreur|no error)/ }))).toBe('ok true')
  // La mise à jour ne change rien : on le dit au lieu d'annoncer un succès.
  HTTP_LATEST = '1.3.0'
  UPDATE_BREAKS = true
  await pane.press({ key: 'updcheck' })
  await band.press({ key: 'updatebtn' })
  expect('échec ' + (await found(band, { type: 'Text', text: /(Échec|Failed)/ }))).toBe('échec true')
  // GitHub injoignable : on ne dit rien.
  HTTP_LATEST = null
  UPDATE_BREAKS = false
  await pane.press({ key: 'updcheck' })
  expect('rien ' + (await found(band, { key: 'updatebtn' }))).toBe('rien false')
  CLI_LIST = null
  await pane.unmount()
  await band.unmount()
})

for (const os of ['linux', 'mac'] as const) {
  test(`${os} : fenêtre de choix du système (zenity / osascript), fichier ouvert sans VS Code`, { timeoutMs: 20000 }, async ($: any, on: any) => {
    const { calls, written } = await setup($, on, VSCODE, false, true, { os, noCode: true })
    const home = os === 'mac' ? '/Users/u' : '/home/u'
    const pane = await $.ui.mount({
      plugin: 'statusband', surface: 'vscode', component: 'Pane', requestId: 'statusband-settings',
      props: { title: 'x', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
    })
    for (const c of ['layout', 'style', 'avatar', 'editor', 'widgets', 'pins', 'plugins', 'skills']) await pane.press({ key: `fold-c-${c}` })
    // Ajouter un compagnon : la fenêtre du système, puis le .svg copié dans le dossier des avatars.
    await pane.press({ key: 'avataradd' })
    expect(`${os} fenêtre ` + calls.some(c => c.startsWith('dialog:') && c.includes(os === 'mac' ? '"osascript"' : '"zenity"'))).toBe(`${os} fenêtre true`)
    expect(`${os} copie ` + (at(written, `${home}/.claude/statusband/avatars/etoile.svg`) ?? '').includes('<svg')).toBe(`${os} copie true`)
    // Modifier le fichier de widgets sans la commande « code » : open (macOS) ou xdg-open (Linux), jamais l'inverse.
    await pane.press({ key: 'widgetsfile' })
    expect(`${os} ouvre ` + calls.some(c => c.startsWith('run:') && c.includes(os === 'mac' ? '"open",' : '"xdg-open"'))).toBe(`${os} ouvre true`)
    await pane.unmount()
  })
}

test("VS Code et ses cousins : Cursor trouvé, VS Code à distance expliqué", async ($: any, on: any) => {
  const cursor = await setup($, on, VSCODE, false, false, { os: 'linux', editor: 'Cursor' })
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  await ui.press({ key: 'lookmenu' })
  await ui.press({ key: 'font-segoe' })
  expect(JSON.parse(at(cursor.written, '/home/u/.config/Cursor/User/settings.json') ?? '{}')['chat.fontFamily']).toContain('Segoe UI')
  await ui.unmount()
})

test("VS Code à distance : aucun settings.json ici, un message clair au lieu d'une erreur", async ($: any, on: any) => {
  const { calls, written } = await setup($, on, VSCODE, false, false, { os: 'linux', editor: null })
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  await ui.press({ key: 'lookmenu' })
  await ui.press({ key: 'font-segoe' })
  expect(calls.some(c => c.startsWith('toast:Réglages de VS Code introuvables') && c.includes('Remote-SSH'))).toBe(true)
  expect([...written.keys()].some(k => k.endsWith('/User/settings.json'))).toBe(false) // aucun fichier créé
  await ui.unmount()
})

test('fenêtre de réglages : un `claude plugin list` lent ne la laisse plus vide', { timeoutMs: 30000 }, async ($: any, on: any) => {
  const { clock } = await setup($, on, VSCODE, false, true)
  CLI_LIST = JSON.stringify([{ id: 'lent@dir', enabled: true, scope: 'user' }])
  CLI_SLOW_MS = 4000
  try {
    const t = Date.now()
    const pane = await $.ui.mount({
      plugin: 'statusband', surface: 'vscode', component: 'Pane', requestId: 'statusband-settings',
      props: { title: 'x', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
    })
    for (const c of ['plugins', 'skills']) await pane.press({ key: `fold-c-${c}` })
    // Dessinée tout de suite, avec ses boutons, pendant que la liste se lit.
    expect('vite ' + (Date.now() - t < 2500)).toBe('vite true') // avant : attendait toute la lecture
    expect('boutons ' + (await found(pane, { key: 'show-cost' }))).toBe('boutons true')
    expect('lecture ' + (await found(pane, { type: 'Text', text: /^(Lecture des plugins…|Reading plugins…)$/ }))).toBe('lecture true')
    // Puis la liste arrive d'elle-même, sans redimensionner ni cliquer.
    expect('pas encore ' + (await found(pane, { key: 'plugin-lent@dir' }))).toBe('pas encore false')
    await clock.advance(CLI_SLOW_MS) // la lecture lancée après le dessin se termine
    expect('liste ' + (await found(pane, { key: 'plugin-lent@dir' }))).toBe('liste true')
    expect('plus de lecture ' + (await found(pane, { type: 'Text', text: /^(Lecture des plugins…|Reading plugins…)$/ }))).toBe('plus de lecture false')
    await pane.unmount()
  } finally {
    CLI_SLOW_MS = 0
    CLI_LIST = null
  }
})

test('fenêtre de réglages : un skill ou un plugin cliqué change tout de suite, sans attendre la relecture', { timeoutMs: 30000 }, async ($: any, on: any) => {
  const { written, clock } = await setup($, on, VSCODE, false, true)
  written.set('C:/Users/u/.claude/settings.json', JSON.stringify({ enabledPlugins: { 'lent@dir': true } }))
  written.set('C:/Users/u/.claude/skills/mine/SKILL.md', '---\nname: mine\n---')
  CLI_LIST = JSON.stringify([{ id: 'lent@dir', enabled: true, scope: 'user' }])
  CLI_SLOW_MS = 4000
  try {
    const pane = await $.ui.mount({
      plugin: 'statusband', surface: 'vscode', component: 'Pane', requestId: 'statusband-settings',
      props: { title: 'x', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
    })
    for (const c of ['plugins', 'skills']) await pane.press({ key: `fold-c-${c}` })
    await clock.advance(CLI_SLOW_MS) // première lecture terminée
    const label = async (key: string) => ((await pane.find({ key })) as { props?: { label?: string } } | undefined)?.props?.label
    expect('skill avant ' + (await label('skillbtn-mine'))).toMatch(/^skill avant (Actif|On)$/)
    // La relecture qui suit chaque clic est lente (4 s simulées, pas encore écoulées) : l'état cliqué est déjà affiché.
    await clock.advance(31000) // liste des plugins plus en mémoire (30 s) : la relecture relance `claude plugin list`
    await pane.press({ key: 'skillbtn-mine' })
    expect('skill coupé ' + (await label('skillbtn-mine'))).toMatch(/^skill coupé (Coupé|Off)$/)
    await pane.press({ key: 'plugin-lent@dir' })
    expect('plugin coupé ' + (await label('plugin-lent@dir'))).toMatch(/^plugin coupé (Coupé|Off)$/)
    await pane.press({ key: 'skillbtn-mine' })
    expect('skill réactivé ' + (await label('skillbtn-mine'))).toMatch(/^skill réactivé (Actif|On)$/)
    await clock.advance(3 * CLI_SLOW_MS) // les relectures se terminent : rien ne revient en arrière
    expect('skill après ' + (await label('skillbtn-mine'))).toMatch(/^skill après (Actif|On)$/)
    await pane.unmount()
  } finally {
    CLI_SLOW_MS = 0
    CLI_LIST = null
  }
})

test("l'équipe : chaque sous-agent a sa ligne, son action, sa fiche, puis s'en va", { timeoutMs: 20000 }, async ($: any, on: any) => {
  let agents: Record<string, unknown>[] = []
  let polls = 0
  const views: string[] = []
  let during = false
  let ui: any
  on('tool.call', { tool: 'Read' }, async ($: any, e: any, next: any) => { during = await found(ui, { type: 'Text', text: /Lit src\/app\.ts/ }); return next(e) })
  on('agent.list', () => { polls++; return { value: agents } as never })
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }) as never)
  on('ui.view', (_: any, e: any) => { views.push(String(e.agentId)); return { value: { deny: 'no view here' } } as never })
  const { calls, clock } = await setup($, on)
  const agent = (id: string, type: string, description: string, more: object = {}) => ({
    id, type, description, status: 'running', kind: 'local_agent', taskStatus: 'running', label: description, startTime: clock.now(),
    cwd: 'C:/Users/u/demo', model: 'claude-haiku-5-5', contextWindowSize: 200000, tokenCount: 18000, tokenSamples: [], hasRow: true, cost: { usd: 0.12 }, ...more,
  })
  ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  expect(await found(ui, { key: 'crew' })).toBe(false) // aucun agent : la barre ne prend pas de place en plus

  agents = [agent('a1', 'Explore', 'Chercher les tests'), agent('a2', 'Plan', 'Préparer le plan')]
  await $.agent.spawn({ prompt: 'x', description: 'Chercher les tests', subagentType: 'Explore' } as never)
  await clock.settle()
  expect(JSON.stringify(await ui.find({ key: 'crewfold' }))).toContain('2 agents au travail')
  expect(await found(ui, { type: 'Text', text: /Réfléchit….*Chercher les tests/ })).toBe(true)

  // Pendant l'outil : ce qu'il fait et sur quoi ; un outil raté est compté.
  await $.tool.call({ tool: 'Read', file_path: 'C:\\Users\\u\\demo\\src\\app.ts', agentId: 'a1' } as never)
  expect(`pendant ${during}`).toBe('pendant true')
  await $.tool.call({ tool: 'Bash', command: 'rate', agentId: 'a1' } as never)

  // La fiche : dossier, modèle, tokens, outils, dernières actions ; la conversation s'ouvre là où l'application le permet, sinon un message.
  await ui.press({ key: 'crew-btn-a1' })
  for (const text of [/C:\/Users\/u\/demo/, /Haiku 5\.5 · 18k tokens \(9%\) · 2 outils · 1 ✗ · \$0\.12/, /↳ Lit src\/app\.ts/]) expect(`${text}: ${await found(ui, { type: 'Text', text })}`).toBe(`${text}: true`)
  await ui.press({ key: 'crew-view-a1' })
  expect(views).toEqual(['a1'])
  expect(calls.some(c => c.startsWith('toast:Conversation non ouverte ici'))).toBe(true)
  await ui.press({ key: 'crew-btn-a1' })
  expect(await found(ui, { key: 'crew-card-a1' })).toBe(false)

  // Repliée, l'équipe tient sur une ligne ; masquée dans les réglages, elle disparaît.
  await ui.press({ key: 'crewfold' })
  expect(`${await found(ui, { key: 'crew-a1' })} ${(await ui.findAll({ type: 'Svg' })).length}`).toBe('false 3') // le compagnon et les deux agents
  await ui.press({ key: 'crewfold' })

  // Un agent fini reste une minute, puis plus rien n'est relu.
  agents = [{ ...agents[0], status: 'completed' }] // l'un est marqué fini, l'autre a déjà quitté la liste de Claude Code
  await clock.advance(2000)
  expect((await ui.findAll({ type: 'Text', text: /^Fini ·/ })).length).toBe(2)
  agents = []
  await clock.advance(62000)
  expect(await found(ui, { key: 'crew' })).toBe(false)
  const before = polls
  await clock.advance(20000)
  expect(polls).toBe(before)
  await ui.unmount()
})

test('la musique : titre et boutons, commandes envoyées au lecteur, guetteur fermé quand on la masque', { timeoutMs: 20000 }, async ($: any, on: any) => {
  const sent: string[] = []
  let opened = 0
  let closed = 0
  let push: (piece: object) => void = () => undefined
  const queue: object[] = []
  const say = (o: object | null) => { const piece = { stream: 'stdout', text: `${JSON.stringify(o)}\r\n` }; queue.push(piece); push(piece) }
  on('process.open', () => { opened++; return { value: { token: 'media' } } as never })
  on('process.send', (_: any, e: any) => { sent.push(e.text); return { value: undefined } as never })
  on('process.close', () => { closed++; queue.push({ exit: { code: 0, signal: null } }); push({}); return { value: undefined } as never })
  on('process.read', async () => {
    if (queue.length === 0) await new Promise<object>(resolve => { push = resolve })
    return { value: queue.shift() } as never
  })
  const { calls, clock } = await setup($, on)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  await clock.advance(1)
  expect(opened).toBe(1)
  expect(await found(ui, { key: 'music' })).toBe(false) // rien ne joue : pas de ligne
  const song = { app: 'Spotify.exe', title: 'Ma chanson', artist: 'Une artiste', playing: true, next: true, prev: true }
  say(song)
  await clock.settle()
  expect(await found(ui, { type: 'Text', text: /Ma chanson · Une artiste · Spotify/ })).toBe(true)
  for (const k of ['next', 'prev', 'toggle']) await ui.press({ key: `music-${k}` })
  expect(sent).toEqual(['next\n', 'prev\n', 'toggle\n'])
  // Le volume : absent si le lecteur n'en a pas ; − et + vont de 10 en 10 et s'affichent aussitôt, le haut-parleur coupe le son.
  expect(await found(ui, { key: 'volume' })).toBe(false)
  say({ ...song, volume: 84 })
  await clock.settle()
  for (const k of ['quieter', 'quieter', 'louder']) await ui.press({ key: `music-${k}` })
  await ui.press({ key: 'music-mute' })
  expect(sent.slice(3)).toEqual(['vol 80\n', 'vol 70\n', 'vol 80\n', 'mute\n'])
  await clock.settle()
  expect(await found(ui, { type: 'Text', text: /^80%$/ })).toBe(true)
  // Une vidéo YouTube seule : « suivant » va à la fin, la lecture automatique fait le reste ; un message le dit.
  expect(calls.some(c => c.startsWith('toast:La suite arrive'))).toBe(false)
  say({ ...song, app: 'Chrome', jump: true })
  await clock.settle()
  await ui.press({ key: 'music-next' })
  expect(calls.some(c => c.startsWith('toast:La suite arrive'))).toBe(true)
  // Une radio en direct : pas de bouton « suivant » qui ne ferait rien.
  say({ ...song, app: 'Chrome', next: false, prev: false, playing: false })
  await clock.settle()
  expect(`${await found(ui, { key: 'music-next' })} ${await found(ui, { key: 'music-toggle' })}`).toBe('false true')
  // Masquée : le guetteur est fermé ; remontrée : il repart.
  await ui.press({ key: 'lookmenu' })
  await ui.press({ key: 'show-music' })
  await clock.advance(1)
  expect(`${closed} ${await found(ui, { key: 'music' })}`).toBe('1 false')
  await ui.press({ key: 'show-music' })
  await clock.advance(1)
  expect(opened).toBe(2)
  await ui.unmount()
})

test('le compagnon reste à droite, déplié comme réduit', async ($: any, on: any) => {
  await setup($, on)
  const ui = await $.ui.mount({ plugin: 'statusband', surface: 'vscode', ...BAND })
  // Le dernier dessin de la rangée principale est le compagnon : tout le reste est avant lui.
  const rightmost = async () => { const t = JSON.stringify(await ui.drawn()); return t.lastIndexOf('"Svg"') > Math.max(t.lastIndexOf('$1.00'), t.lastIndexOf('86%')) }
  expect(await rightmost()).toBe(true)
  const tree = JSON.stringify(await ui.drawn())
  expect(Math.min(tree.lastIndexOf('⚙'), tree.lastIndexOf('−')) > tree.lastIndexOf('"Svg"')).toBe(true) // ses réglages, à sa droite
  await ui.press({ key: 'collapse' })
  expect(await rightmost()).toBe(true)
  await ui.unmount()
})
