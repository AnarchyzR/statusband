// Garde-robe du compagnon : chapeaux, lunettes, maquillage et pilosité, cou. Des dessins fixes (aucune animation en plus)
// posés dans le cadre 96×96 commun à tous les personnages : yeux vers (36, 51) et (60, 51), joues vers y 63, bouche vers y 68,
// haut de la tête vers y 22, bas vers y 84. Ils sont dans le corps, donc suivent rebonds, tremblements et sauts.

export type Slot = 'tete' | 'yeux' | 'visage' | 'cou'
export const SLOTS: [Slot, string, boolean][] = [
  // [emplacement, titre, plusieurs à la fois]
  ['tete', 'Tête', false],
  ['yeux', 'Yeux', false],
  ['visage', 'Visage', true],
  ['cou', 'Cou', false],
]

// Dessus du visage (lunettes) ou dessous (le reste : la bouche et les yeux passent par-dessus).
type Item = { id: string; slot: Slot; label: string; over?: boolean; svg: string }

const flower = (x: number, y: number, petal: string) =>
  [0, 72, 144, 216, 288].map(a => `<circle cx="${(x + 3.2 * Math.cos((a * Math.PI) / 180)).toFixed(1)}" cy="${(y + 3.2 * Math.sin((a * Math.PI) / 180)).toFixed(1)}" r="2.6" fill="${petal}"/>`).join('') +
  `<circle cx="${x}" cy="${y}" r="2" fill="#fde047"/>`
const pearls = Array.from({ length: 11 }, (_, i) => {
  const t = i / 10
  // courbe de (24, 80) à (72, 80) qui descend jusqu'à y 89 au milieu
  const x = (1 - t) ** 2 * 24 + 2 * (1 - t) * t * 48 + t ** 2 * 72
  const y = (1 - t) ** 2 * 80 + 2 * (1 - t) * t * 98 + t ** 2 * 80
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.8"/>`
}).join('')
const heart = (x: number, y: number) => `<path transform="translate(${x} ${y}) scale(1.15)" d="M0 6 C-12 -2 -8 -12 0 -6 C8 -12 12 -2 0 6Z" fill="#f43f5e" fill-opacity="0.88" stroke="#be123c" stroke-width="1"/>`

export const WARDROBE: Item[] = [
  // Tête
  { id: 'casquette', slot: 'tete', label: 'Casquette', svg: '<path d="M27 25 Q48 0 69 25Z" fill="#2563eb"/><path d="M58 23 Q78 19 86 26 Q72 28 58 26Z" fill="#1e40af"/><circle cx="48" cy="12" r="2" fill="#1e40af"/>' },
  { id: 'bonnet', slot: 'tete', label: 'Bonnet', svg: '<path d="M27 25 Q27 5 48 5 Q69 5 69 25Z" fill="#dc2626"/><rect x="25" y="19" width="46" height="8" rx="3.5" fill="#f8fafc"/><circle cx="48" cy="4" r="5" fill="#f8fafc"/>' },
  { id: 'casque', slot: 'tete', label: 'Casque audio', svg: '<path d="M18 46 Q18 7 48 7 Q78 7 78 46" stroke="#1f2937" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="9" y="37" width="13" height="21" rx="5.5" fill="#ef4444"/><rect x="74" y="37" width="13" height="21" rx="5.5" fill="#ef4444"/>' },
  { id: 'noeud', slot: 'tete', label: 'Nœud', svg: '<g transform="translate(66 21) rotate(18)"><path d="M0 0 L-13 -9 V9Z M0 0 L13 -9 V9Z" fill="#f472b6" stroke="#db2777" stroke-width="1.2" stroke-linejoin="round"/><circle r="4" fill="#db2777"/></g>' },
  { id: 'fleurs', slot: 'tete', label: 'Fleurs', svg: '<path d="M24 25 Q48 12 72 25" stroke="#22c55e" stroke-width="2.4" fill="none"/>' + flower(28, 23, '#f9a8d4') + flower(38, 18.5, '#fff') + flower(48, 17, '#c4b5fd') + flower(58, 18.5, '#fff') + flower(68, 23, '#f9a8d4') },
  { id: 'beret', slot: 'tete', label: 'Béret', svg: '<g transform="rotate(-10 46 20)"><rect x="44" y="9" width="3.5" height="5" rx="1.5" fill="#111827"/><ellipse cx="46" cy="19" rx="23" ry="7.5" fill="#111827"/></g>' },
  // Yeux
  { id: 'rondes', slot: 'yeux', label: 'Rondes', over: true, svg: '<circle cx="36" cy="51" r="10" fill="#e0f2fe" fill-opacity="0.15" stroke="#374151" stroke-width="2.2"/><circle cx="60" cy="51" r="10" fill="#e0f2fe" fill-opacity="0.15" stroke="#374151" stroke-width="2.2"/><path d="M46 50 q2 -2.5 4 0" stroke="#374151" stroke-width="2" fill="none"/><path d="M26 49 L16 46 M70 49 L80 46" stroke="#374151" stroke-width="2" stroke-linecap="round"/>' },
  { id: 'carrees', slot: 'yeux', label: 'Carrées', over: true, svg: '<rect x="25" y="43" width="22" height="16" rx="3" fill="none" stroke="#78350f" stroke-width="3"/><rect x="49" y="43" width="22" height="16" rx="3" fill="none" stroke="#78350f" stroke-width="3"/><path d="M47 49 h2" stroke="#78350f" stroke-width="3"/><path d="M25 47 L15 45 M71 47 L81 45" stroke="#78350f" stroke-width="2.4" stroke-linecap="round"/>' },
  { id: 'soleil', slot: 'yeux', label: 'Soleil', over: true, svg: '<path d="M24 44 h24 v6 q0 10 -12 10 q-12 0 -12 -10Z M48 44 h24 v6 q0 10 -12 10 q-12 0 -12 -10Z" fill="#111827" fill-opacity="0.94"/><path d="M24 44 h48" stroke="#111827" stroke-width="2.6"/><path d="M28 48 l5 0 M52 48 l5 0" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/><path d="M24 46 L15 44 M72 46 L81 44" stroke="#111827" stroke-width="2.2" stroke-linecap="round"/>' },
  { id: 'coeurs', slot: 'yeux', label: 'Cœurs', over: true, svg: heart(36, 51) + heart(60, 51) + '<path d="M46 49 h4" stroke="#be123c" stroke-width="2"/>' },
  { id: 'monocle', slot: 'yeux', label: 'Monocle', over: true, svg: '<circle cx="60" cy="51" r="10.5" fill="#fff" fill-opacity="0.12" stroke="#d4a017" stroke-width="2.2"/><path d="M69 57 Q80 66 76 84" stroke="#d4a017" stroke-width="1.2" fill="none" stroke-dasharray="2 1.6"/>' },
  // Visage (plusieurs à la fois)
  { id: 'rousseur', slot: 'visage', label: 'Taches de rousseur', svg: [[21, 60], [25, 57.5], [28.5, 61], [23.5, 63.5], [27, 64.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.15" fill="#a0522d" opacity="0.85"/><circle cx="${96 - x!}" cy="${y}" r="1.15" fill="#a0522d" opacity="0.85"/>`).join('') },
  { id: 'blush', slot: 'visage', label: 'Joues roses', svg: '<ellipse cx="25" cy="63" rx="6" ry="3.4" fill="#ff6b81" opacity="0.5"/><ellipse cx="71" cy="63" rx="6" ry="3.4" fill="#ff6b81" opacity="0.5"/>' },
  // le rouge à lèvres colore la bouche elle-même (voir avatar.ts), ici seulement le reflet
  { id: 'rouge', slot: 'visage', label: 'Rouge à lèvres', svg: '' },
  { id: 'cils', slot: 'visage', label: 'Cils', over: true, svg: '<path d="M27 43 l-3 -3 M31 41 l-1.5 -3.5 M69 43 l3 -3 M65 41 l1.5 -3.5" stroke="#1f2937" stroke-width="1.8" stroke-linecap="round"/>' },
  { id: 'grain', slot: 'visage', label: 'Grain de beauté', svg: '<circle cx="64" cy="64" r="1.4" fill="#3b2416"/>' },
  { id: 'moustache', slot: 'visage', label: 'Moustache', svg: '<path d="M35 64 q6 -6 13 -1.5 q7 -4.5 13 1.5 q-6 3.5 -13 0.5 q-7 3 -13 -0.5Z" fill="#5b3a1e"/>' },
  { id: 'barbe', slot: 'visage', label: 'Barbe', svg: '<path d="M22 64 Q25 90 48 90 Q71 90 74 64 Q66 79 48 79 Q30 79 22 64Z" fill="#6b4423"/>' },
  // Cou
  { id: 'papillon', slot: 'cou', label: 'Nœud pap', svg: '<g transform="translate(48 85)"><path d="M0 0 L-11 -6.5 V6.5Z M0 0 L11 -6.5 V6.5Z" fill="#dc2626" stroke="#991b1b" stroke-width="1" stroke-linejoin="round"/><circle r="3" fill="#991b1b"/></g>' },
  { id: 'cravate', slot: 'cou', label: 'Cravate', svg: '<path d="M43.5 81 h9 l-1.8 5.5 h-5.4Z" fill="#1e3a8a"/><path d="M45 86.5 h6 l2.5 7.5 l-5.5 2 l-5.5 -2Z" fill="#2563eb"/>' },
  { id: 'echarpe', slot: 'cou', label: 'Écharpe', svg: '<path d="M14 79 Q48 91 82 79 L82 87 Q48 99 14 87Z" fill="#f59e0b"/><path d="M14 83 Q48 95 82 83" stroke="#b45309" stroke-width="1.2" fill="none" stroke-dasharray="3 3"/><rect x="62" y="84" width="9" height="12" rx="1.5" fill="#f59e0b" transform="rotate(10 66 90)"/>' },
  { id: 'perles', slot: 'cou', label: 'Perles', svg: pearls },
]

// Ce que porte le compagnon : liste « id,id,… » enregistrée ; les inconnus sont ignorés.
export const wearOf = (v: unknown): string[] =>
  String(v ?? '').split(',').filter(id => WARDROBE.some(w => w.id === id))

// Mettre ou enlever un habit : un seul par emplacement, sauf le visage (taches, maquillage, barbe… se combinent).
export function toggleWear(current: string[], id: string): string[] {
  const item = WARDROBE.find(w => w.id === id)
  if (!item) return current
  if (current.includes(id)) return current.filter(x => x !== id)
  const multi = SLOTS.find(([s]) => s === item.slot)?.[2] === true
  return [...current.filter(x => multi || WARDROBE.find(w => w.id === x)?.slot !== item.slot), id]
}

// Repères : où chaque emplacement se pose ([x, y, taille]). Ceux des personnages intégrés, dans le cadre 96×96.
export type Anchors = Partial<Record<Slot, [number, number, number]>>
export const ANCHORS: Record<Slot, [number, number, number]> = { tete: [48, 22, 1], yeux: [48, 51, 1], visage: [48, 64, 1], cou: [48, 84, 1] }

// Avatar perso : ses repères sont écrits sur la balise <svg>, dans ses propres coordonnées (celles de son viewBox),
//   <svg viewBox="0 0 24 24" data-tete="12 2" data-yeux="12 9 0.8" data-visage="12 13" data-cou="12 22">
// 3e nombre facultatif = taille de l'habit (1 = normale). On les ramène dans le cadre 96×96 où le dessin est posé
// (x, y, largeur, hauteur de la place, comme le fait un navigateur : dessin centré, proportions gardées).
export function readAnchors(svgTag: string, place: { x: number; y: number; w: number; h: number }): Anchors {
  const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(svgTag)?.[1]
  const vb = (attr('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
  const [vx, vy, vw, vh] = vb.length === 4 && vb.every(Number.isFinite) && vb[2]! > 0 && vb[3]! > 0 ? vb : [0, 0, place.w, place.h]
  const k = Math.min(place.w / vw!, place.h / vh!)
  const ox = place.x + (place.w - vw! * k) / 2 - vx! * k
  const oy = place.y + (place.h - vh! * k) / 2 - vy! * k
  const out: Anchors = {}
  for (const [slot] of SLOTS) {
    const n = (attr(`data-${slot}`) ?? '').trim().split(/[\s,]+/).map(Number)
    if (n.length < 2 || !Number.isFinite(n[0]) || !Number.isFinite(n[1])) continue
    const size = Number.isFinite(n[2]) && n[2]! > 0 ? Math.min(4, n[2]!) : 1
    out[slot] = [+(ox + n[0]! * k).toFixed(2), +(oy + n[1]! * k).toFixed(2), size]
  }
  return out
}

// Les dessins à poser : sous le visage (layer 'under') ou par-dessus (layer 'over', les lunettes et cils),
// déplacés sur les repères donnés quand ils diffèrent de ceux des personnages intégrés.
export const wearSvg = (wear: string[] | undefined, layer: 'under' | 'over', anchors: Anchors = {}) =>
  (wear ?? [])
    .map(id => WARDROBE.find(w => w.id === id))
    .filter(w => w !== undefined && (w.over === true) === (layer === 'over'))
    .map(w => {
      const [x0, y0] = ANCHORS[w!.slot]
      const to = anchors[w!.slot]
      if (!to) return w!.svg
      const [x, y, size] = to
      return `<g transform="translate(${x} ${y}) scale(${size}) translate(${-x0} ${-y0})">${w!.svg}</g>`
    })
    .join('')
export const wearsHat = (wear: string[] | undefined) => (wear ?? []).some(id => WARDROBE.find(w => w.id === id)?.slot === 'tete')
