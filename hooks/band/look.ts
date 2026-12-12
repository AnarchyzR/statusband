// Apparence du chat dans VS Code : police, taille, fond. Ne touche qu'à quelques clés du settings.json
// de l'utilisateur, sur un clic, avec une copie de sécurité (faite par l'appelant) et sans jamais
// effacer de commentaires : un fichier qui n'est pas du JSON pur est refusé.

export const FONTS: Record<string, { label: string; css: string }> = {
  cascadia: { label: 'Cascadia', css: "'Cascadia Code', Consolas, monospace" },
  consolas: { label: 'Consolas', css: 'Consolas, monospace' },
  source: { label: 'Source', css: "'Source Code Pro', Consolas, monospace" },
  segoe: { label: 'Segoe', css: "'Segoe UI', sans-serif" },
  calibri: { label: 'Calibri', css: "Calibri, 'Segoe UI', sans-serif" },
  verdana: { label: 'Verdana', css: 'Verdana, sans-serif' },
}

// [barre latérale, champs, bordures, accent]
export const BACKGROUNDS: Record<string, { label: string; colors: [string, string, string, string] }> = {
  nuit: { label: 'Nuit', colors: ['#0f1a2e', '#16243f', '#24365a', '#3b82f6'] },
  graphite: { label: 'Graphite', colors: ['#14161a', '#1c1f24', '#2a2e35', '#E3121B'] },
  noir: { label: 'Noir', colors: ['#000000', '#0d0d0d', '#222222', '#888888'] },
  ardoise: { label: 'Ardoise', colors: ['#1e2430', '#262d3b', '#343d50', '#7aa2f7'] },
}

export type Platform = 'windows' | 'mac' | 'linux'
type Env = Record<string, string | undefined>

// Éditeurs de la famille VS Code, dans l'ordre où on les cherche (le premier dont le settings.json existe).
export const EDITORS = ['Code', 'Code - Insiders', 'VSCodium', 'Cursor', 'Windsurf'] as const

export function settingsPath(platform: Platform, env: Env, editor: string = 'Code'): string {
  if (platform === 'windows') return `${env.APPDATA}/${editor}/User/settings.json`
  if (platform === 'mac') return `${env.HOME}/Library/Application Support/${editor}/User/settings.json`
  return `${env.XDG_CONFIG_HOME ?? `${env.HOME}/.config`}/${editor}/User/settings.json`
}

export const settingsPaths = (platform: Platform, env: Env): string[] => EDITORS.map(e => settingsPath(platform, env, e))

export function applyLook(raw: string, kind: string, value: string): { text: string; message: string } {
  let data: Record<string, unknown>
  try {
    data = JSON.parse(raw.replace(/^﻿/, ''))
  } catch {
    throw new Error('settings.json contient des commentaires ou une erreur : rien modifié')
  }
  let message: string
  if (kind === 'font') {
    const font = FONTS[value]
    if (!font) throw new Error(`police inconnue : ${value}`)
    data['chat.fontFamily'] = font.css
    message = `police ${font.label}`
  } else if (kind === 'size') {
    const now = Number(data['chat.fontSize'] ?? 13)
    const size = value === '+' ? now + 1 : value === '-' ? now - 1 : Number(value)
    if (!Number.isFinite(size)) throw new Error(`taille invalide : ${value}`)
    data['chat.fontSize'] = Math.max(10, Math.min(22, Math.round(size)))
    message = `taille ${data['chat.fontSize']}`
  } else if (kind === 'bg') {
    const bg = BACKGROUNDS[value]
    if (!bg) throw new Error(`fond inconnu : ${value}`)
    const [side, field, border, accent] = bg.colors
    data['workbench.colorCustomizations'] = {
      ...(data['workbench.colorCustomizations'] as object | undefined),
      'sideBar.background': side,
      'sideBarSectionHeader.background': side,
      'input.background': field,
      'input.border': border,
      'menu.background': field,
      'progressBar.background': accent,
    }
    message = `fond ${bg.label}`
  } else {
    throw new Error(`réglage inconnu : ${kind}`)
  }
  const text = JSON.stringify(data, null, 2) + '\n'
  return { text: raw.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text, message }
}

// « Remettre mes réglages d'avant » : seules les clés que la barre modifie reprennent leur valeur de la copie ;
// tout ce que l'utilisateur a changé d'autre depuis reste tel quel.
const FONT_KEYS = ['chat.fontFamily', 'chat.fontSize']
const COLOR_KEYS = ['sideBar.background', 'sideBarSectionHeader.background', 'input.background', 'input.border', 'menu.background', 'progressBar.background']

export function restoreLook(raw: string, backupRaw: string): string {
  const parse = (x: string): Record<string, unknown> => {
    try {
      return JSON.parse(x.replace(/^\uFEFF/, ''))
    } catch {
      throw new Error('settings.json contient des commentaires ou une erreur : rien modifié')
    }
  }
  const data = parse(raw)
  const old = parse(backupRaw)
  const put = (to: Record<string, unknown>, from: Record<string, unknown>, k: string) => {
    if (k in from) to[k] = from[k]
    else delete to[k]
  }
  for (const k of FONT_KEYS) put(data, old, k)
  const colors = { ...((data['workbench.colorCustomizations'] ?? {}) as Record<string, unknown>) }
  for (const k of COLOR_KEYS) put(colors, (old['workbench.colorCustomizations'] ?? {}) as Record<string, unknown>, k)
  if (Object.keys(colors).length > 0) data['workbench.colorCustomizations'] = colors
  else delete data['workbench.colorCustomizations']
  const text = JSON.stringify(data, null, 2) + '\n'
  return raw.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text
}
