export type Snap = {
  tried: boolean
  usage: {
    context?: { tokens?: number; window?: number; percent?: number }
    rateLimits?: { kind: string; percentUsed: number; resetsAt?: string }[]
    cost?: { usd?: number }
    promptCache?: { isWarm?: boolean; expiresAt?: number; ttl?: string }
  } | null
  model: string
  folder: string
  branch: string
  dirty: number
  ahead: number
  behind: number
}

// Plugins et skills de la fenêtre de réglages, lus hors du dessin (voir scanCatalog).
export type Catalog = {
  at: number
  cwd: string
  overrides: Record<string, string>
  cli: { id: string; enabled: boolean; version?: string; scope?: string; installPath?: string; hasUserConfig?: boolean; requiredByOrganization?: boolean; errors?: string[]; notes?: string[] }[] | null
  files: Record<string, string>
  authors: Record<string, string>
  authorOfId: Record<string, string>
  modes: Record<string, string>
}

declare module 'claude-code' {
  interface PluginState {
    statusband: { outputs: Record<string, string>; stats: { turns: number; tools: number; errors: number; streak: number; turnStart: number; lastTurnMs: number }; chosen: { effort: string; advisor: string; caveman: string; model: string; ponytail: string }; snap: Snap; ui: { menu: string; palette: string; avatar: string; branches: string[]; collapsed: string; layout: string; scale: string; hidden: string; prefs: Record<string, string> }; t0: number; catalog: Catalog | null; mood: { state: 'sleep' | 'think' | 'work' | 'struggle' | 'done' | 'hello' | 'squish'; errors: number }; task: string }
  }
}
