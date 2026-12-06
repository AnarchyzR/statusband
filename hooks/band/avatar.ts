// P'tit Compagnon : la mascotte de la barre, en 4 personnages (Cube, Minou, Bip, Fantôme…) dessinés en SVG.
// Chaque humeur est une animation SMIL qui tourne toute seule : le panneau ne redessine que
// lorsque la source change, donc on ne change de dessin que quand l'humeur ou le personnage change.

// Humeurs : dort, réfléchit, travaille, galère ; « done » = fin de tour (saute de joie, bâille, s'endort tout seul) ;
// « hello » = bonjour au démarrage (salue, puis s'endort) ; « squish » = pendant un compactage.
import { readAnchors, wearsHat, wearSvg } from './wardrobe.ts'

export type Mood = 'sleep' | 'think' | 'work' | 'struggle' | 'done' | 'hello' | 'squish'
export type MoodState = { state: Mood; errors: number }
export type MoodEvent = 'submit' | 'tool.start' | 'tool.ok' | 'tool.error' | 'done'
export type Avatar = 'cube' | 'chat' | 'robot' | 'fantome' | 'grenouille' | 'panda' | 'slime' | 'renard'
// Ce qui se superpose à n'importe quelle humeur : limite à 80 %, cache expiré, compactage proche, accessoire selon ponytail.
// task : ce qu'il fait au travail (clavier, globe, loupe, terminal), d'après le dernier outil lancé.
export type Flags = { hot?: boolean; cold?: boolean; hat?: string; task?: Task; wear?: string[] }
export type Task = 'type' | 'web' | 'look' | 'run' | ''

// L'outil lancé -> l'accessoire : écrire = clavier, internet = globe, lire / chercher / capture = loupe, commande = terminal.
export function taskOf(tool: unknown): Task {
  const t = typeof tool === 'string' ? tool : ''
  if (/^(Edit|Write|NotebookEdit)$/.test(t) || /(^|_)(edit|write|multiedit)/i.test(t)) return 'type'
  if (/web|fetch|brows|http|url/i.test(t)) return 'web'
  if (/^(Read|Grep|Glob|LS)$/.test(t) || /screenshot|snapshot|look|image|scrape|search|find|grep|read/i.test(t)) return 'look'
  if (/bash|shell|exec|process|terminal/i.test(t)) return 'run'
  return ''
}

export const TASK_LABEL: Record<Task, string> = { type: 'Écrit…', web: 'Sur le web…', look: 'Cherche…', run: 'Commande…', '': '' }

// Texte sous le dessin ; vide quand rien d'utile à dire (il dort, il salue, il fête).
export const MOOD_LABEL: Record<Mood, string> = {
  sleep: '',
  think: 'Réfléchit…',
  work: 'Au travail',
  struggle: 'Ça coince…',
  done: '',
  hello: '',
  squish: 'Compactage…',
}

// Description pour l'accessibilité (texte alternatif du dessin).
export const MOOD_ALT: Record<Mood, string> = {
  sleep: 'il dort',
  think: 'il réfléchit',
  work: 'il travaille',
  struggle: 'ça coince',
  done: 'terminé, il se détend',
  hello: 'il dit bonjour',
  squish: 'compactage en cours',
}

// Quelle humeur afficher : le travail en cours prime ; au repos, on garde la fin de tour ou le bonjour, sinon il dort.
export function faceOf(working: boolean, felt: Mood): Mood {
  if (felt === 'squish') return 'squish'
  if (working) return felt === 'think' || felt === 'work' || felt === 'struggle' ? felt : 'think'
  return felt === 'done' || felt === 'hello' ? felt : 'sleep'
}

type Char = { label: string; ink: string; eye: string; brow: string; top: string; bottom: string; shape: (fill: string) => string }

const ears = (color: string) => `<circle cx="30" cy="25" r="9" fill="${color}"/><circle cx="66" cy="25" r="9" fill="${color}"/>`
const box = (rx: number) => (fill: string) => `<rect x="14" y="22" width="68" height="62" rx="${rx}" fill="${fill}"/>`

export const CHARS: Record<Avatar, Char> = {
  // Le petit cube bleu à deux oreilles.
  cube: { label: 'Cube', ink: '#1b2a6b', eye: '#fff', brow: '#fff', top: '#7d97ff', bottom: '#4560e6', shape: f => ears('#6f8cff') + box(20)(f) },
  // Un chat orange : oreilles pointues, moustaches.
  chat: {
    label: 'Minou', ink: '#5a2d0c', eye: '#fff', brow: '#fff', top: '#ffc07a', bottom: '#f08a24',
    shape: f =>
      '<path d="M18 40 L21 8 L44 26Z" fill="#ffa955"/><path d="M78 40 L75 8 L52 26Z" fill="#ffa955"/>' +
      box(24)(f) +
      '<path d="M16 58 L4 55 M16 64 L4 67 M80 58 L92 55 M80 64 L92 67" stroke="#a85a14" stroke-width="2" stroke-linecap="round"/>',
  },
  // Un petit robot : antenne qui clignote, boulons sur les côtés.
  robot: {
    label: 'Bip', ink: '#0b3b36', eye: '#fff', brow: '#fff', top: '#6ee7d4', bottom: '#14a392',
    shape: f =>
      '<path d="M48 22 V9" stroke="#0e7a6d" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="48" cy="8" r="4.5" fill="#ffc857"><animate attributeName="opacity" values="1;0.25;1" dur="1.6s" repeatCount="indefinite"/></circle>' +
      '<rect x="8" y="42" width="8" height="20" rx="4" fill="#0e7a6d"/><rect x="80" y="42" width="8" height="20" rx="4" fill="#0e7a6d"/>' +
      box(12)(f),
  },
  // Un petit fantôme : yeux sombres, bas ondulé.
  fantome: {
    label: 'Fantôme', ink: '#1b2a6b', eye: '#1b2a6b', brow: '#1b2a6b', top: '#ffffff', bottom: '#c3cdff',
    shape: f => `<path d="M16 54 C16 34 30 22 48 22 S80 34 80 54 V86 l-10.7-8 -10.7 8 -10.7-8 -10.7 8 -10.7-8 -10.7 8Z" fill="${f}"/>`,
  },
  // Une rainette : deux bosses pour les yeux, ventre clair.
  grenouille: {
    label: 'Rainette', ink: '#14421f', eye: '#fff', brow: '#14421f', top: '#7be495', bottom: '#2fa24f',
    shape: f =>
      '<circle cx="30" cy="27" r="11" fill="#5fd27a"/><circle cx="66" cy="27" r="11" fill="#5fd27a"/>' +
      box(26)(f) +
      '<ellipse cx="48" cy="79" rx="22" ry="6" fill="#d9f8e0" opacity="0.55"/>',
  },
  // Un panda : oreilles noires, taches autour des yeux.
  panda: {
    label: 'Panda', ink: '#1f2230', eye: '#fff', brow: '#1f2230', top: '#ffffff', bottom: '#dfe3ee',
    shape: f =>
      '<circle cx="27" cy="26" r="10" fill="#1f2230"/><circle cx="69" cy="26" r="10" fill="#1f2230"/>' +
      box(28)(f) +
      '<ellipse cx="36" cy="51" rx="10.5" ry="13.5" transform="rotate(-18 36 51)" fill="#1f2230"/><ellipse cx="60" cy="51" rx="10.5" ry="13.5" transform="rotate(18 60 51)" fill="#1f2230"/>',
  },
  // Une goutte de gelée, avec un reflet.
  slime: {
    label: 'Gloop', ink: '#1d4d12', eye: '#fff', brow: '#1d4d12', top: '#c6f26b', bottom: '#6cc12a',
    shape: f =>
      `<path d="M48 16 C62 30 84 42 84 64 C84 80 70 86 48 86 C26 86 12 80 12 64 C12 42 34 30 48 16Z" fill="${f}"/>` +
      '<ellipse cx="30" cy="42" rx="4.5" ry="8" transform="rotate(25 30 42)" fill="#fff" opacity="0.55"/>',
  },
  // Un renard : oreilles pointues à bout sombre, museau blanc.
  renard: {
    label: 'Renard', ink: '#3b1a06', eye: '#fff', brow: '#fff', top: '#ff9a4d', bottom: '#e0601a',
    shape: f =>
      '<path d="M16 42 L20 6 L44 26Z" fill="#ff8a3d"/><path d="M80 42 L76 6 L52 26Z" fill="#ff8a3d"/>' +
      '<path d="M19.2 15 L20 6 L28 12.6Z" fill="#3b1a06"/><path d="M76.8 15 L76 6 L68 12.6Z" fill="#3b1a06"/>' +
      box(26)(f) +
      '<ellipse cx="48" cy="71" rx="17" ry="11" fill="#fff5ea"/>',
  },
}

export const AVATARS = Object.keys(CHARS) as Avatar[]
export const avatarOf = (id: unknown): Avatar => (typeof id === 'string' && id in CHARS ? (id as Avatar) : 'cube')

// Quel évènement de la session met le compagnon dans quelle humeur.
export function nextMood(prev: MoodState, ev: MoodEvent): MoodState {
  switch (ev) {
    case 'submit':
      return { state: 'think', errors: 0 }
    case 'tool.start':
      return { state: prev.errors > 0 ? 'struggle' : 'work', errors: prev.errors }
    case 'tool.ok':
      return { state: 'work', errors: prev.errors }
    case 'tool.error':
      return { state: 'struggle', errors: prev.errors + 1 }
    case 'done':
      return { state: 'done', errors: 0 }
  }
}

const SPARK = 'M0-9L2.5-2.5 9 0 2.5 2.5 0 9-2.5 2.5-9 0-2.5-2.5Z'

// Mouvement doux : chaque aller-retour accélère puis ralentit (courbe d'aisance), au lieu d'un va-et-vient sec.
// Les rotations complètes (0;360) restent régulières, sinon elles marqueraient un arrêt à chaque tour.
const EASE = '0.42 0 0.58 1'
const move = (type: string, values: string, dur: string, extra = ' repeatCount="indefinite"') => {
  const n = values.split(';').length
  const spin = /^0;360$/.test(values)
  const ease = spin || n < 2 ? '' : ` calcMode="spline" keyTimes="${Array.from({ length: n }, (_, i) => +(i / (n - 1)).toFixed(3)).join(';')}" keySplines="${Array(n - 1).fill(EASE).join(';')}"`
  return `<animateTransform attributeName="transform" type="${type}" values="${values}" dur="${dur}"${ease}${extra}/>`
}

const stroke = (d: string, w: number, color: string) =>
  `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`

const BREATH = '0 0;0 2;0 0'

// Un morceau visible seulement entre deux instants (en secondes) : c'est ce qui enchaîne joie -> bâillement -> sommeil sans rien redessiner.
const timed = (content: string, from: number, to?: number) =>
  `<g opacity="${from > 0 ? 0 : 1}">` +
  (from > 0 ? `<animate attributeName="opacity" to="1" dur="0.01s" begin="${from}s" fill="freeze"/>` : '') +
  (to !== undefined ? `<animate attributeName="opacity" to="0" dur="0.01s" begin="${to}s" fill="freeze"/>` : '') +
  `${content}</g>`

const zz = (d: string, w: number, begin: string) =>
  `<path d="${d}" stroke="#4560e6" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"><animate attributeName="opacity" values="0.35;1;0.35" dur="3s"${begin} repeatCount="indefinite"/></path>`

// Bulle « Zz » du sommeil.
const bubble = (begin = 0) =>
  `<g>${move('translate', '0 0;0 -1.6;0 0', '3s')}<path d="M75 20 l-5 7 l10 -4Z" fill="#e8edff"/><ellipse cx="82" cy="12" rx="13" ry="9" fill="#e8edff"/>` +
  zz('M73 10 h5 l-5 6 h5', 2, begin ? ` begin="${begin}s"` : '') +
  zz('M81 5 h7 l-7 8 h7', 2.2, ` begin="${begin + 1.2}s"`) +
  '</g>'

// Confettis de fin de tour.
const confetti = ['#ffc857', '#f472b6', '#7dd3fc', '#86efac', '#fca5a5', '#c4b5fd', '#fde68a']
  .map((col, i) => {
    const begin = `begin="${(i * 0.15).toFixed(2)}s"`
    return `<g transform="rotate(${i * 25} ${10 + i * 12} 4)"><rect x="${8 + i * 12}" y="2" width="3" height="6" fill="${col}" opacity="0">` +
      `<animateTransform attributeName="transform" type="translate" values="0 -4;0 44" dur="1.5s" ${begin} repeatCount="2"/>` +
      `<animate attributeName="opacity" values="0;1;1;0" dur="1.5s" ${begin} repeatCount="2"/></rect></g>`
  })
  .join('')

const DOTS = [60, 70, 80].map((cx, i) => `<circle cx="${cx}" cy="9" r="3" fill="#9db1ff"><animate attributeName="opacity" values="0.15;1;0.15" dur="1.2s" begin="${i * 0.2}s" repeatCount="indefinite"/></circle>`).join('')
const DROP = `<g transform="translate(86 40)"><path d="M0-6C3-1 4.5 1.5 4.5 3.5A4.5 4.5 0 1 1-4.5 3.5C-4.5 1.5-3-1 0-6Z" fill="#7dd3fc">${move('translate', '0 0;0 18', '1.1s')}<animate attributeName="opacity" values="1;1;0" keyTimes="0;0.6;1" dur="1.1s" repeatCount="indefinite"/></path></g>`
const SPIN = `<g transform="translate(86 24)"><path d="${SPARK}" fill="#ffc857"><animateTransform attributeName="transform" type="rotate" values="0;360" dur="1.6s" repeatCount="indefinite"/></path></g>`

// Accessoires du travail. Peu d'animations chacun : le panneau peint tous les SVG animés avec un seul peintre partagé.
const blinkOn = (dur: string, begin: string) => `<animate attributeName="opacity" values="0;1;0" dur="${dur}" begin="${begin}" repeatCount="indefinite"/>`
// Ce qui s'envole pendant qu'il tape : [texte, x, y, départ].
type Flying = [string, number, number, string][]
const CODE: Flying = [['{', 80, 34, '0s'], ['}', 88, 34, '0.75s']]
const COMMANDS: Flying = [['$ ls', 2, 44, '0s'], ['git', 4, 44, '0.8s'], ['npm', 1, 44, '1.6s']]
// Il tape au clavier : deux mains qui frappent à tour de rôle, des touches qui s'allument, du code qui s'envole.
const typing = (hand: string, ink: string, flying: Flying = CODE) =>
  '<path d="M12 95 L84 95 L77 79 L19 79Z" fill="#2b2f3a" stroke="#5b6272" stroke-width="1.2" stroke-linejoin="round"/>' +
  [0, 1].map(row => Array.from({ length: 7 }, (_, i) => `<rect x="${22.5 + i * 7.4 - row * 1.4}" y="${82 + row * 5.5}" width="5.4" height="3.4" rx="0.8" fill="#6b7280"/>`).join('')).join('') +
  [[30.1, 82, '0.6s', '0s'], [58.3, 87.5, '0.45s', '0.2s'], [44.9, 82, '0.7s', '0.35s']].map(([x, y, d, b]) => `<rect x="${x}" y="${y}" width="5.4" height="3.4" rx="0.8" fill="#ffc857" opacity="0">${blinkOn(String(d), String(b))}</rect>`).join('') +
  [[34, '0s'], [62, '0.16s']].map(([x, b]) => `<g>${move('translate', '0 -3.5;0 0.5;0 -3.5', '0.32s', ` begin="${b}" repeatCount="indefinite"`)}<ellipse cx="${x}" cy="79" rx="7" ry="5" fill="${hand}" stroke="${ink}" stroke-width="1.3"/></g>`).join('') +
  flying.map(([ch, x, y, b]) => {
    const dur = `${flying.length * 0.8}s`
    return `<text x="${x}" y="${y}" font-family="monospace" font-size="${ch.length > 1 ? 8 : 12}" font-weight="bold" fill="${ch.length > 1 ? '#4ade80' : '#93c5fd'}" opacity="0">${ch}${move('translate', '0 0;0 -24', dur, ` begin="${b}" repeatCount="indefinite"`)}${blinkOn(dur, b)}</text>`
  }).join('')
// Il surfe : un globe qui tourne (méridiens qui défilent) et un petit satellite.
const GLOBE =
  '<g transform="translate(80 17)"><circle r="12" fill="#3b82f6" stroke="#1e3a8a" stroke-width="1.5"/>' +
  '<path d="M-6 -7 q4 -2 7 1 q-1 4 -5 4 q-3 0 -2 -5Z M3 3 q5 -1 6 3 q-3 4 -6 2Z" fill="#4ade80"/>' +
  '<ellipse rx="12" ry="4.5" fill="none" stroke="#bfdbfe" stroke-width="1"/>' +
  '<ellipse rx="6" ry="12" fill="none" stroke="#bfdbfe" stroke-width="1"><animate attributeName="rx" values="12;0.5;12" dur="2s" repeatCount="indefinite"/></ellipse>' +
  `<g>${move('rotate', '0;360', '2.6s')}<circle cx="15.5" cy="0" r="2.2" fill="#ffc857"/></g></g>`
// Il cherche : une loupe passe d'un œil à l'autre et grossit son œil.
const magnifier = (eye: string, ink: string) =>
  `<g>${move('translate', '-24 0;0 0;-24 0', '2.4s')}` +
  `<circle cx="60" cy="51" r="12.5" fill="#e0f2fe" fill-opacity="0.35"/><ellipse cx="60" cy="51" rx="8.5" ry="10.5" fill="${eye}"/><ellipse cx="61.5" cy="53" rx="4" ry="5" fill="${ink}"/><circle cx="63" cy="50.5" r="1.4" fill="#fff"/>` +
  '<circle cx="60" cy="51" r="12.5" fill="none" stroke="#cbd5e1" stroke-width="3.5"/><path d="M52 45 a10 10 0 0 1 7 -4" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.8"/>' +
  '<path d="M69 60 L80 71" stroke="#8b5a2b" stroke-width="5.5" stroke-linecap="round"/></g>'
// Il lance une commande : un petit terminal où la ligne se tape, curseur clignotant.
const TERMINAL =
  '<g transform="translate(63 4)"><rect width="31" height="22" rx="3" fill="#0f172a" stroke="#475569" stroke-width="1.2"/><rect width="31" height="5" rx="2" fill="#334155"/>' +
  '<circle cx="4" cy="2.5" r="1.1" fill="#f87171"/><circle cx="7.5" cy="2.5" r="1.1" fill="#fbbf24"/><circle cx="11" cy="2.5" r="1.1" fill="#4ade80"/>' +
  '<text x="2.5" y="13" font-family="monospace" font-size="7" font-weight="bold" fill="#4ade80">&gt;</text>' +
  '<rect x="8" y="9" width="0" height="4" fill="#94a3b8"><animate attributeName="width" values="0;15;15" keyTimes="0;0.7;1" dur="1.4s" repeatCount="indefinite"/></rect>' +
  '<rect x="8" y="9" width="3" height="4" fill="#4ade80"><animate attributeName="x" values="8;23;23" keyTimes="0;0.7;1" dur="1.4s" repeatCount="indefinite"/></rect>' +
  '<rect x="2.5" y="16" width="20" height="2" rx="1" fill="#475569"/></g>'
const taskProp = (task: Task | undefined, hand: string, eye: string, ink: string) =>
  task === 'type' ? typing(hand, ink) : task === 'web' ? GLOBE : task === 'look' ? magnifier(eye, ink) : task === 'run' ? TERMINAL + typing(hand, ink, COMMANDS) : SPIN

// La galerie des réglages : chaque animation, avec ce qui la déclenche.
export const GALLERY: [id: string, label: string, mood: Mood, task: Task, when: string][] = [
  ['hello', 'Bonjour', 'hello', '', 'au début de la session'],
  ['sleep', 'Dort', 'sleep', '', 'quand rien ne tourne'],
  ['think', 'Réfléchit', 'think', '', 'juste après ton message'],
  ['work', 'Travaille', 'work', '', 'pendant un outil sans accessoire'],
  ['type', 'Écrit', 'work', 'type', 'quand Claude modifie un fichier'],
  ['run', 'Commande', 'work', 'run', 'quand Claude lance une commande'],
  ['look', 'Cherche', 'work', 'look', 'lecture, recherche, capture'],
  ['web', 'Sur le web', 'work', 'web', 'recherche ou page internet'],
  ['struggle', 'Galère', 'struggle', '', 'après une erreur d’outil'],
  ['done', 'Fête', 'done', '', 'à la fin d’une réponse'],
  ['squish', 'Compactage', 'squish', '', 'pendant /compact'],
]

// Accessoire posé sur la tête selon le niveau de ponytail.
const HATS: Record<string, string> = {
  lite: '<path d="M48 21 l-10 -6 v12Z M48 21 l10 -6 v12Z" fill="#ff8fb1"/><circle cx="48" cy="21" r="3.2" fill="#e0527f"/>',
  full: '<rect x="38" y="6" width="20" height="14" rx="2" fill="#2b2f3a"/><rect x="33" y="19" width="30" height="4" rx="2" fill="#2b2f3a"/><rect x="38" y="15" width="20" height="3" fill="#e3121b"/>',
  ultra: '<path d="M36 22 L36 8 L42 15 L48 5 L54 15 L60 8 L60 22Z" fill="#ffc857"/><circle cx="48" cy="17" r="2" fill="#ef4444"/>',
}

function faces(c: Char, f: Flags): Record<Mood, string> {
  const eye = (cx: number, cy: number, ry: number, inner = '') => `<ellipse cx="${cx}" cy="${cy}" rx="6.5" ry="${ry}" fill="${c.eye}">${inner}</ellipse>`
  const ink = (d: string, w = 3) => stroke(d, w, c.ink)
  // La bouche : en rouge (et un peu plus épaisse) avec le rouge à lèvres.
  const lips = f.wear?.includes('rouge') ? '#e11d48' : c.ink
  const mouth = (d: string, w = 3) => stroke(d, lips === c.ink ? w : w + 0.9, lips)
  const blink = '<animate attributeName="ry" values="11;11;1.2;11;11" keyTimes="0;0.88;0.92;0.96;1" dur="4.5s" repeatCount="indefinite"/>'
  const cheeks = (op: string) =>
    [25, 71].map(cx => `<ellipse cx="${cx}" cy="63" rx="4.5" ry="2.8" fill="#ff6b81" opacity="${op}"/>`).join('')
  // Accessoires et joues rouges (limite à 80 %) : dans le corps, donc ils suivent tous ses mouvements.
  const extras =
    (f.hat && HATS[f.hat] && !wearsHat(f.wear) ? HATS[f.hat] : '') +
    wearSvg(f.wear, 'under') +
    (f.hot ? `<ellipse cx="25" cy="63" rx="5" ry="3" fill="#ff6b81"><animate attributeName="opacity" values="0.25;0.75;0.25" dur="1s" repeatCount="indefinite"/></ellipse><ellipse cx="71" cy="63" rx="5" ry="3" fill="#ff6b81"><animate attributeName="opacity" values="0.25;0.75;0.25" dur="1s" repeatCount="indefinite"/></ellipse>` : '')
  // Le corps : un groupe qui bouge (rebond, balancement, tremblement) autour du visage.
  const body = (motion: string, face: string) => `<g>${motion}${c.shape(`url(#g-${c.label})`)}${extras}${face}${wearSvg(f.wear, 'over')}</g>`

  // Visages réutilisés par plusieurs humeurs.
  const faceSleep =
    [36, 60].map(cx => ink(`M${cx - 7} 52 q7 6 14 0`)).join('') +
    `<ellipse cx="48" cy="69" rx="2.6" ry="2" fill="${lips}"><animate attributeName="ry" values="1.6;3;1.6" dur="4s" repeatCount="indefinite"/></ellipse>`
  const faceHappy = [36, 60].map(cx => ink(`M${cx - 7} 54 q7 -9 14 0`)).join('') + `<path d="M40 64 q8 13 16 0Z" fill="${lips}"/>` + cheeks('0.6')
  const faceYawn = (begin: number) =>
    [36, 60].map(cx => ink(`M${cx - 7} 52 h14`)).join('') +
    `<ellipse cx="48" cy="68" rx="5" ry="2" fill="${lips}"><animate attributeName="ry" values="2;8;8;2" keyTimes="0;0.4;0.7;1" dur="2.5s" begin="${begin}s"/></ellipse>`
  const faceHello =
    [36, 60].map(cx => eye(cx, 50, 11, blink)).join('') +
    mouth('M41 66 q7 8 14 0') +
    cheeks('0.5') +
    `<g transform="translate(83 66)"><g>${move('rotate', '-28;28;-28', '0.5s')}<rect x="-3.5" y="-20" width="7" height="22" rx="3.5" fill="${c.bottom}"/></g></g>`
  const squishBody = body(
    '',
    ink('M29 45 l11 6 l-11 6') + ink('M67 45 l-11 6 l11 6') + mouth('M42 69 h12'),
  )

  return {
    sleep: body(move('translate', BREATH, '4s'), faceSleep) + bubble(),

    // Il penche la tête, les yeux vers le haut ; trois points clignotent au-dessus.
    think:
      body(move('rotate', '-4 48 84;4 48 84;-4 48 84', '2.4s'), eye(39, 46, 10) + eye(63, 46, 10) + mouth('M43 69 h10')) +
      DOTS,

    // Concentré : il dodeline, les yeux plissés suivent le travail, la langue tirée sur le côté gigote.
    work:
      body(
        move('translate', '0 0;0 -2;0 0', '0.8s'),
        `<g>${move('translate', '-2 0;2 0;-2 0', '1.6s')}${eye(36, 51, 8)}${eye(60, 51, 8)}</g>` +
          stroke('M29 41.5 L43 42.5', 2.4, c.brow) + stroke('M53 39 Q60 34.5 67 37', 2.4, c.brow) +
          mouth('M39 68 q7 3 15 -1.5') +
          `<g transform="translate(53.5 66.8) rotate(-62)"><g>${move('rotate', '-12;14;-12', '0.9s')}` +
          `<path d="M0 0 C5 0 9 3 8.5 7.5 C8 10.5 4 10.5 2.6 8 C1.6 6 0.6 3 0 0Z" fill="#ff7a93" stroke="${c.ink}" stroke-width="1.4" stroke-linejoin="round"/>` +
          `<path d="M3.2 2.8 L5.2 7" stroke="#e0527f" stroke-width="1" stroke-linecap="round"/></g></g>`,
      ) +
      taskProp(f.task, c.bottom, c.eye === '#fff' ? '#fff' : '#f8fafc', c.ink),

    // Il tremble, plisse les yeux, les sourcils inquiets, une goutte de sueur coule.
    struggle:
      body(
        move('translate', '-1.4 0;1.4 0;-1.4 0', '0.36s'),
        eye(36, 52, 7) + eye(60, 52, 7) + stroke('M28 42 L44 37', 2.6, c.brow) + stroke('M68 42 L52 37', 2.6, c.brow) + mouth('M39 71 q3.2 -4 6.4 0 t6.4 0 t6.4 0'),
      ) +
      DROP +
      `<g transform="translate(10 24)"><path d="${SPARK}" fill="#f87171" transform="scale(0.7)">${move('rotate', '-14;14;-14', '0.5s')}</path></g>`,

    // Fin de tour : 3 s de joie (sauts, confettis), 2,5 s de bâillement, puis il s'endort et reste endormi.
    done:
      body(
        move('translate', '0 0;0 -9;0 0', '0.6s', ' begin="0s" repeatCount="5"') + move('translate', BREATH, '4s', ' begin="5.5s" repeatCount="indefinite"'),
        timed(faceHappy, 0, 3) + timed(faceYawn(3), 3, 5.5) + timed(faceSleep, 5.5),
      ) +
      confetti +
      timed(bubble(5.5), 5.5),

    // Bonjour : il salue de la main 4,5 s, puis il s'endort.
    hello:
      body(
        move('rotate', '-3 48 84;3 48 84;-3 48 84', '0.9s', ' begin="0s" repeatCount="5"') + move('translate', BREATH, '4s', ' begin="4.5s" repeatCount="indefinite"'),
        timed(faceHello, 0, 4.5) + timed(faceSleep, 4.5),
      ) +
      timed(bubble(4.5), 4.5),

    // Compactage : il s'écrase et se relâche, les yeux serrés, deux flèches le pressent.
    squish:
      `<g transform="translate(48 84)"><g>${move('scale', '1 1;1.1 0.8;1 1', '0.8s')}<g transform="translate(-48 -84)">${squishBody}</g></g></g>` +
      `<path d="M3 54 l9 -6 v12Z" fill="#9db1ff">${move('translate', '0 0;5 0;0 0', '0.8s')}</path>` +
      `<path d="M93 54 l-9 -6 v12Z" fill="#9db1ff">${move('translate', '0 0;-5 0;0 0', '0.8s')}</path>`,
  }
}

// Par-dessus l'humeur : goutte (limite à 80 %), flocon + frissons (cache expiré). Le compactage proche s'annonce en texte, près du bouton.
function overlays(f: Flags): { before: string; after: string } {
  const hot = f.hot
    ? `<g transform="translate(8 44)"><path d="M0-6C3-1 4.5 1.5 4.5 3.5A4.5 4.5 0 1 1-4.5 3.5C-4.5 1.5-3-1 0-6Z" fill="#7dd3fc">${move('translate', '0 0;0 16', '1.3s')}<animate attributeName="opacity" values="1;1;0" keyTimes="0;0.6;1" dur="1.3s" repeatCount="indefinite"/></path></g>`
    : ''
  const cold = f.cold
    ? `<g transform="translate(10 40)"><g>${move('rotate', '0;360', '6s')}${stroke('M0-8V8M-7-4L7 4M-7 4L7-4', 1.8, '#9bdcff')}</g></g>`
    : ''
  return { before: f.cold ? `<g>${move('translate', '-0.8 0;0.8 0;-0.8 0', '0.32s')}` : '<g>', after: `</g>${hot}${cold}` }
}

export const avatarSvg = (mood: Mood, avatar: Avatar = 'cube', flags: Flags = {}): string => {
  const c = CHARS[avatar]
  const o = overlays(flags)
  const defs = `<defs><linearGradient id="g-${c.label}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.top}"/><stop offset="1" stop-color="${c.bottom}"/></linearGradient></defs>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${defs}${o.before}${faces(c, flags)[mood]}${o.after}</svg>`
}

// « Calme » : plus aucun déplacement (rebonds, balancements), seulement les clignements et fondus.
export const calm = (svg: string) => svg.replace(/<animateTransform\b[^>]*\/>/g, '')

// Un .svg vient parfois d'un inconnu : ni script, ni HTML embarqué, ni gestionnaire on…, ni lien vers l'extérieur.
export const safeSvg = (raw: string) =>
  raw
    .replace(/<\?xml[^>]*>/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    // d'abord les paires complètes, puis les balises seules, enfin une balise jamais fermée (tout ce qui suit part)
    .replace(/<(script|foreignObject)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|foreignObject)\b[^>]*\/>/gi, '')
    .replace(/<(script|foreignObject)\b[\s\S]*$/i, '')
    .replace(/(?<=[\s/"'])on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"(?!#|data:image\/(?:png|jpe?g|gif|webp))[^"]*"|'(?!#|data:image\/(?:png|jpe?g|gif|webp))[^']*'|(?!["'#])[^\s>]+)/gi, '')
    // styles : aucun chargement extérieur (url(#…) reste, les dégradés en ont besoin)
    .replace(/@import[^;<"']*(?:"[^"]*"|'[^']*')?[^;<"']*;?/gi, '')
    .replace(/url\(\s*(?!["']?(?:#|data:image\/(?:png|jpe?g|gif|webp)))[^)]*\)/gi, 'none')
    // une animation ne doit pas pouvoir réécrire un lien ou poser un gestionnaire
    .replace(/<(animate|set)\b[^>]*attributeName\s*=\s*["']?(?:(?:xlink:)?href|on[a-z]+)\b[^>]*>/gi, '')
    .trim()

// Avatar perso : un fichier SVG de l'utilisateur, posé dans le cadre et animé comme les autres (mouvements + bulles).
export function customSvg(mood: Mood, raw: string, flags: Flags = {}): string {
  const root = safeSvg(raw)
  // Le dessin de l'utilisateur, ramené à la place du corps (sa largeur et hauteur d'origine sont remplacées).
  const art = root.replace(/^<svg\b([^>]*)>/, (_m, attrs: string) => `<svg${attrs.replace(/\s(width|height|x|y)="[^"]*"/g, '')} x="12" y="16" width="72" height="72">`)
  const hat = flags.hat && HATS[flags.hat] && !wearsHat(flags.wear) ? HATS[flags.hat] : ''
  // Les habits suivent les repères data-tete / data-yeux / data-visage / data-cou du fichier, s'il en a.
  const anchors = readAnchors(/^<svg[^>]*>/.exec(root)?.[0] ?? '', { x: 12, y: 16, w: 72, h: 72 })
  const body = (motion: string) => `<g>${motion}${art}${hat}${wearSvg(flags.wear, 'under', anchors)}${wearSvg(flags.wear, 'over', anchors)}</g>`
  const parts: Record<Mood, string> = {
    sleep: body(move('translate', BREATH, '4s')) + bubble(),
    think: body(move('rotate', '-4 48 84;4 48 84;-4 48 84', '2.4s')) + DOTS,
    work: body(move('translate', '0 0;0 -3;0 0', '0.8s')) + taskProp(flags.task, '#d1d5db', '#fff', '#1f2937'),
    struggle: body(move('translate', '-1.4 0;1.4 0;-1.4 0', '0.36s')) + DROP,
    done: body(move('translate', '0 0;0 -9;0 0', '0.6s', ' begin="0s" repeatCount="5"') + move('translate', BREATH, '4s', ' begin="5.5s" repeatCount="indefinite"')) + confetti + timed(bubble(5.5), 5.5),
    hello: body(move('rotate', '-6 48 84;6 48 84;-6 48 84', '0.9s', ' begin="0s" repeatCount="5"')),
    squish: `<g transform="translate(48 84)"><g>${move('scale', '1 1;1.1 0.8;1 1', '0.8s')}<g transform="translate(-48 -84)">${body('')}</g></g></g>`,
  }
  const o = overlays(flags)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${o.before}${parts[mood]}${o.after}</svg>`
}

// Image figée (première pose) : le panneau ne la peint qu'une fois au lieu de 30 fois par seconde.
// Toutes les miniatures de la fenêtre de réglages passent par là, sinon le peintre partagé sature et le compagnon rame.
export const still = (svg: string) => svg.replace(/<(animate|animateTransform|set)\b[^>]*\/>/g, '')
