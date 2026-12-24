// Miniatures des mises en page, pour la fenêtre de réglages : la vraie barre en petit (puces, jauges, compagnon, ⚙ et −),
// dans le même ordre que draw() les pose.

export const LAYOUTS = [
  ['compacte', 'Compacte'],
  ['puces', 'Puces'],
  ['jauges', 'Jauges en haut'],
  ['gauche', 'Compagnon à gauche'],
  ['haut', 'Compagnon en haut'],
  ['centre', 'Compagnon au centre'],
  ['fiche', 'Fiche'],
  ['ligne', 'Une ligne'],
] as const
export type Layout = (typeof LAYOUTS)[number][0]
export const layoutOf = (id: unknown): Layout | '' => (LAYOUTS.some(([l]) => l === id) ? (id as Layout) : '')

export const PREVIEW_W = 184
export const PREVIEW_H = 100
const FONT = 'font-family="Segoe UI, sans-serif"'
const txt = (x: number, y: number, t: string, color = '#e5e7eb', size = 7, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" ${FONT} fill="${color}"${extra}>${t}</text>`
const CHIPS: [string, string][] = [['Opus · High', '#f87171'], ['Advisor', '#4b5563'], ['demo · main', '#4b5563'], ['$34', '#4b5563'], ['Cache', '#6fdc8c']]
// Les puces, retour à la ligne quand la largeur est atteinte ; rend aussi la hauteur prise.
function chipBlock(x: number, y: number, w: number, list = CHIPS): { svg: string; h: number } {
  let cx = x
  let cy = y
  let svg = ''
  for (const [label, color] of list) {
    const cw = Math.round(label.length * 3.3 + 10)
    if (cx + cw > x + w && cx > x) {
      cx = x
      cy += 14
    }
    svg += `<rect x="${cx}" y="${cy}" width="${cw}" height="11" rx="4" fill="none" stroke="${color}" stroke-width="1.1"/>` + txt(cx + 5, cy + 8, label, color === '#4b5563' ? '#d1d5db' : color)
    cx += cw + 4
  }
  return { svg, h: cy - y + 11 }
}
const BARS: [string, number, string][] = [['Contexte', 0.13, '#4ade80'], ['5 heures', 0.42, '#fbbf24'], ['7 jours', 0.85, '#f87171']]
function barBlock(x: number, y: number, cells = 8): { svg: string; h: number } {
  const svg = BARS.map(([label, p, color], i) => {
    const yy = y + i * 11
    const on = Math.round(p * cells)
    return txt(x, yy + 7, label, '#9ca3af', 6.5) +
      Array.from({ length: cells }, (_, k) => `<rect x="${x + 32 + k * 5}" y="${yy + 2}" width="4" height="5" rx="0.8" fill="${k < on ? color : '#374151'}"/>`).join('') +
      txt(x + 34 + cells * 5, yy + 7, `${Math.round(p * 100)}%`, color, 6.5)
  }).join('')
  return { svg, h: BARS.length * 11 }
}
// Le compagnon : le vrai dessin (figé) si on le donne, sinon une bulle.
const buddy = (x: number, y: number, size: number, art?: string) =>
  art
    ? art.replace(/^<svg\b([^>]*)>/, (_m, a: string) => `<svg${a.replace(/\s(width|height|x|y)="[^"]*"/g, '')} x="${x}" y="${y}" width="${size}" height="${size}">`)
    : `<circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size * 0.4}" fill="#7d97ff"/>`
const gear = (x: number, y: number) => txt(x, y, '⚙', '#6b7280', 8)
const minus = (x: number, y: number) => txt(x, y, '−', '#6b7280', 9)

// L traduit les textes de la miniature (français par défaut).
export function layoutPreview(id: Layout, active: boolean, art?: string, L: (s: string) => string = s => s): string {
  const W = PREVIEW_W
  const H = PREVIEW_H
  const frame = `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="8" fill="#16181d" stroke="${active ? '#60a5fa' : '#2b2f37'}" stroke-width="${active ? 2.2 : 1.2}"/>`
  const av = 40
  let body = ''
  if (id === 'compacte') {
    body = buddy(W - 50, 7, 34, art) + chipBlock(8, 9, 122, CHIPS.filter(([l]) => l !== 'Advisor' && l !== 'Cache')).svg + gear(W - 13, 20) + minus(W - 13, 34) +
      BARS.map(([label, p, color], i) => txt(8 + i * 42, 32, label, '#9ca3af', 6) + txt(34 + i * 42, 32, `${Math.round(p * 100)}%`, color, 6)).join('')
  } else if (id === 'puces' || id === 'jauges') {
    const first = id === 'puces' ? chipBlock(8, 9, 120) : barBlock(8, 10)
    const second = id === 'puces' ? barBlock(8, 9 + first.h + 6) : chipBlock(8, 10 + first.h + 6, 120)
    body = first.svg + second.svg + (id === 'puces' ? minus(128, 17) : '') + buddy(W - av - 8, 14, av, art) + gear(W - 16, 70)
  } else if (id === 'gauche') {
    const c = chipBlock(54, 9, 122)
    body = buddy(6, 14, av, art) + gear(38, 70) + c.svg + barBlock(54, 9 + c.h + 6).svg
  } else if (id === 'haut') {
    const top = buddy(8, 5, 28, art) + txt(40, 22, 'Au travail', '#9ca3af', 7) + gear(W - 16, 20)
    const c = chipBlock(8, 38, 170, CHIPS.filter(([l]) => l !== 'Advisor'))
    body = top + c.svg + barBlock(8, 38 + c.h + 6).svg
  } else if (id === 'centre') {
    body = chipBlock(8, 14, 60).svg + buddy(70, 14, av, art) + gear(102, 70) + barBlock(114, 16, 3).svg
  } else if (id === 'fiche') {
    const rows: [string, string][] = [['Modèle', 'Opus'], ['Advisor', 'Opus'], ['Projet', 'demo'], ['Coût', '$34'], ['Cache', 'Actif']]
    body = txt(8, 14, 'SESSION', '#60a5fa', 6.5, ' font-weight="bold"') +
      rows.map(([k, v], i) => txt(8, 25 + i * 10, k, '#9ca3af', 6.5) + txt(38, 25 + i * 10, v, '#e5e7eb', 6.5)).join('') +
      txt(64, 14, 'LIMITES', '#60a5fa', 6.5, ' font-weight="bold"') + barBlock(64, 19, 4).svg +
      minus(W - 16, 14) + buddy(W - av - 6, 22, av, art) + gear(W - 16, 76)
  } else {
    body = buddy(W - 30, 39, 22, art) + txt(8, 52, 'Opus', '#e5e7eb', 7, ' font-weight="bold"') +
      txt(30, 52, '13%', '#4ade80', 7) + txt(52, 52, '42%', '#fbbf24', 7) + txt(74, 52, '85%', '#f87171', 7) + txt(96, 52, '$34', '#e5e7eb', 7) + txt(120, 52, '+ Déplier', '#6b7280', 6.5)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${frame}${body}</svg>`.replace(/>([^<>]+)<\/text>/g, (_m, t: string) => `>${L(t)}</text>`)
}

// Styles de jauge : le caractère de chaque case.
export const BAR_STYLES = [
  ['carres', 'Carrés', '■'],
  ['points', 'Points', '●'],
  ['blocs', 'Blocs', '█'],
  ['trait', 'Trait', '━'],
  ['pilules', 'Pilules', '▰'],
  ['barres', 'Barres', '▮'],
  ['losanges', 'Losanges', '◆'],
  ['etoiles', 'Étoiles', '★'],
  ['coeurs', 'Cœurs', '♥'],
] as const
export const barGlyph = (id: unknown): string => BAR_STYLES.find(([b]) => b === id)?.[2] ?? '■'
