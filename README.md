<p align="center">
  <img src=".claude-plugin/icon.svg" width="96" height="96" alt="statusband icon">
</p>

<h1 align="center">statusband</h1>

<p align="center">
  <b>A live status band above the Claude Code prompt, with a little companion who works alongside you.</b><br>
  Model, effort, advisor, git branch, cost, prompt cache, context and usage limits, at a glance.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Claude%20Code-plugin-d97757" alt="Claude Code plugin">
  <img src="https://img.shields.io/badge/UI-English%20%7C%20Fran%C3%A7ais-6fdc8c" alt="English and French">
</p>

<p align="center">
  <b>English</b> · <a href="README.fr.md">Français</a>
</p>

<p align="center">
  <img src="docs/companion.gif" width="200" alt="The companion: says hello, thinks, types, browses the web, looks things up, runs commands, gets stuck, celebrates and falls asleep">
</p>

<p align="center">
  <img src="docs/band.png" width="720" alt="The band in VS Code: model, advisor, ponytail, project and branch, cost, then the context and usage gauges, with the companion on the right">
</p>

---

## Why

While Claude works, the questions are always the same: *which model am I on? How much context is left? When do my limits reset? Is the cache still warm, or will the next message cost full price?* The answers are scattered across commands.

statusband puts them all in one band above the prompt, updated live, and makes each one clickable: change the model or effort, switch branches, compact the context, turn the advisor on or off. And because watching a spinner is dull, a small companion shows what Claude is doing: typing on a keyboard when it edits a file, spinning a globe on the web, holding a magnifier when it reads, opening a terminal when it runs a command.

### The story

In the terminal, Claude Code has its status line (`/statusline`). One day I typed `/statusline` in the Claude chat in VS Code, and realised it wasn't there. So I built this plugin: two short hours with Claude, plus a few tweaks.

This is my first open source project, with Claude as the coder. I hope plenty of people find it useful. Requests and suggestions are welcome: open an issue or a pull request. The project will be updated now and then, when I feel like it or when a request calls for it.

## What it shows

| Chip or gauge | What it tells you | Click it to |
|---|---|---|
| 🤖 **Model · effort** | the current model and effort level | change model or effort |
| 🧑‍🏫 **Advisor** | whether a second model is consulted (it uses tokens too) | turn it on or off, now or at startup |
| 📁 **Project · branch** | folder, git branch, changed files, commits to push or pull | switch branch |
| 💰 **Cost** | estimated cost of the conversation at API prices | see what it means |
| ⚡ **Cache** | whether the prompt cache is warm, and for how long | see why it matters |
| 🧠 **Context** | how full the context window is | compact it (⟲ Compact) |
| ⏳ **5 hours / 📅 7 days** | your usage limits and when they reset | |
| 👾 **Agents** | one line per subagent at work: what it is doing, on which file, for how long, tokens used | open its card (task, folder, model, tokens, last actions) |
| 🎵 **Music** (Windows) | what is playing in Spotify, a browser (YouTube…), Media Player… | previous, play / pause, next, volume, mute |

Plus optional widgets (time, date, session length, messages, tools run, tokens, cost per hour, changed files, active plugins, active skills), **your own widgets** from a shell command, and **shortcut buttons** for any plugin command.

### Your subagents at work

<p align="center">
  <img src="docs/agents.png" width="640" alt="The compact band with three subagents working: each has its pixel character, what it is doing, on which file, its time and its tokens">
</p>

<p align="center">
  <img src="docs/agents.gif" width="400" alt="The pixel characters in motion: typing, reading, running a command, browsing, thinking, done, and the music equalizer">
</p>

When Claude starts subagents, each one shows up as a small pixel character holding whatever it is using: a keyboard, a magnifier, a globe, a terminal. When it is done it falls asleep with a ✓, and leaves the band a minute later. No subagents, no extra space taken.

Click a name to see its task and last actions. Click **▾ 3 agents working** to fold them all on one line. To hide them for good: **Display → Agents** in the settings.

### Your music

On Windows, the band shows the song playing, whichever player it comes from: Spotify, a YouTube tab, Media Player. You can pause, skip, and turn the volume up or down. There is no account to connect.

A few things worth knowing:

- **Next on YouTube:** a single video has no "next" button for Windows, so the band jumps to the end and autoplay starts the following one a few seconds later. Autoplay has to be on. Live streams cannot be skipped.
- **Volume:** **−** and **+** change the player only, not the whole PC. In a browser, that means every tab. A click on the speaker mutes it.
- **Hide it:** **Display → Music** in the settings.

## Install

```
claude plugin marketplace add AnarchyzR/statusband
claude plugin install statusband@statusband
```

Then type `/reload-plugins` (or restart Claude Code).

### Update

statusband tells you when a new version is out: a **🔔 chip** appears in the band, and a banner at the top of the settings window. Click **⬆ 1.x.y available · update**: it installs the new version, checks the result (version and no error) and reloads the plugins. If something goes wrong, the chip says what, and lets you retry.

It checks GitHub at most every 6 hours, and only reads public files (nothing is sent). When a new version is out, the settings window lists what changes, from its CHANGELOG section, before you install it. Turn it off in the settings (**Updates: No**); **↻ Check now** checks right away.

Without the chip, the same thing by hand:

```
claude plugin marketplace update statusband
claude plugin update statusband@statusband
```

Then `/reload-plugins`. See the [CHANGELOG](CHANGELOG.md) for what changed.

**Requirements:** Claude Code with plugin UI support. I use it on Windows, with Claude Code 2.1.346 and the VS Code extension 2.1.357. The tests also run on Linux and macOS. The companion needs the VS Code panel or the desktop app (the terminal cannot draw it).

## Customize everything

Nearly every part of the band can be changed. Click **⚙** next to the companion, or type `/statusband`: every choice applies right away and is saved.

<table>
<tr>
<td width="40%"><img src="docs/settings.png" alt="The settings window: what the band shows comes first, every other section is folded"></td>
<td>

- **Layout:** 8 arrangements, each with a live preview. **Compact** is the default in VS Code: chips, then the gauges side by side.
- **Style:** 5 chip styles, 9 gauge styles, 12 color palettes (one colorblind-friendly), gauge length.
- **Companion:** 8 characters or your own `.svg`, 22 clothes, size, lively or calm animations, and a gallery of every mood.
- **Display:** show or hide each chip and gauge.
- **Widgets:** 12 built in, plus any shell command of your own.
- **Shortcuts:** pin any plugin command as a button.
- **Plugins and skills:** see what is really on, off or broken, and who made it (see below).
- **Claude panel (VS Code):** font, font size and background of the whole panel, with a backup and one-click restore. Works with VS Code, Insiders, VSCodium, Cursor and Windsurf (the first one found). The background colors are VS Code's own (`workbench.colorCustomizations`): they change the side bar and inputs of the whole editor, not only the Claude panel.
- **Language:** English or Français. By default it follows Claude Code's `language` setting.

</td>
</tr>
</table>

### Plugins and skills: what is really on

<p align="center">
  <img src="docs/plugins-skills.png" alt="The Plugins and Skills cards: each plugin with its author and state, each skill with its author and mode">
</p>

- **Plugins** come from `claude plugin list --json`, Claude Code's own list. Each one shows **Active**, **Off**, **Error** or **Needs setup**, the reason Claude Code gives (a corrupt manifest, an option not set yet...), and **who made it** (`by <author>`, read from its `plugin.json`). A plugin required by your organization or synced from claude.ai has no button. If your setting says off but a project or your organization turns it on, the card says so.
- **Skills** are read from disk: personal (`~/.claude/skills`), project, plugin and claude.ai synced ones. Each shows its author, and its mode from the `SKILL.md` header: **you only** (`disable-model-invocation`) or **Claude only** (`user-invocable: false`).
- You can turn a personal or project skill on or off. A **plugin skill is turned off with its plugin**: Claude Code ignores `skillOverrides` for plugin skills, so the card gives no button there instead of showing a false state.
- If `claude` cannot be run, the cards fall back to your `settings.json` and say less, but never show a wrong state.

### Styles

<p align="center">
  <img src="docs/styles.png" alt="The 5 chip styles, the 9 gauge styles and the 12 color palettes">
</p>

### Layouts

<p align="center">
  <img src="docs/layouts.png" alt="The eight layouts: compact, chips, gauges on top, companion left, companion on top, companion center, card, one line">
</p>

### Widgets

<p align="center">
  <img src="docs/widgets.png" alt="Widgets: time, date, messages, tools, last turn, and two of your own (last commit, Node version)">
</p>

## Meet the companions

<p align="center">
  <img src="docs/companions.png" alt="Cube, Kitty, Bip, Ghost, Froggy, Panda, Gloop and Fox">
</p>

### Dress them up

The **Wardrobe** has 22 items in four slots: head (cap, beanie, headphones, bow, flowers, beret), eyes (round, square, sunglasses, heart glasses, monocle), face (freckles, blush, lipstick, lashes, beauty mark, moustache, beard; these combine) and neck (bow tie, tie, scarf, pearls).

<p align="center">
  <img src="docs/wardrobe.png" alt="Eight companions wearing different outfits">
</p>

---

# Make it yours

## 1. A widget: any command, its output in the band

1. `/statusband` → **Widgets** → **📂 Choose the file…** (created with two examples if it does not exist; default `~/.claude/statusband/widgets.json`).
2. **✏ Edit** to open it, add your widget, save.
3. Back in **Widgets**, under **Yours**, click **Add** next to it.

```json
[
  { "id": "commit", "icon": "🔖", "label": "Last commit", "run": ["git", "log", "-1", "--format=%s"] },
  { "id": "node", "icon": "🟩", "label": "Node", "run": ["node", "--version"] },
  { "id": "disk", "icon": "💾", "label": "Disk", "run": ["powershell", "-NoProfile", "-Command", "'{0:N0} GB free' -f ((Get-PSDrive C).Free/1GB)"] }
]
```

| Field | Meaning |
|---|---|
| `id` | a unique name |
| `icon` | an emoji (optional) |
| `label` | the name shown (optional) |
| `run` | the program, then its arguments, **one per item** |

- `run` is not a shell line: no `|`, `&&` or `>`. For those, call a shell: `["powershell", "-NoProfile", "-Command", "…"]` on Windows, `["sh", "-c", "…"]` elsewhere.
- The command runs in the project folder, when a session starts and after every answer.
- 5 seconds max, 12 widgets max, only the first line is shown (40 characters). A failure shows ⚠.

> ⚠️ **A widgets file is code that runs on your machine.** Never add a widget whose command you do not understand, especially from a file found online or in a repository. Only widgets you added to the band are run. If you later change the command of a widget you already added, the new one runs without asking again.

## 2. A companion: an .svg file

`/statusband` → **Companion** → **＋ Add .svg files…**, or **📂 Change folder…** to use your own folder (default `~/.claude/statusband/avatars`). On Linux, both need `zenity` or `kdialog`; without them, copy the files into the folder.

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <circle cx="12" cy="12" r="11" fill="#f472b6"/>
  <circle cx="8" cy="10" r="2" fill="#fff"/>
  <circle cx="16" cy="10" r="2" fill="#fff"/>
  <path d="M7 16 q5 4 10 0" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round"/>
</svg>
```

A square drawing with a `viewBox` looks best. Bounces, bubbles and work props are added automatically. Scripts, `on…` handlers, `foreignObject` and external links are removed.

### Dressing a custom avatar

Wardrobe items are drawn for the built-in characters. To make them fit your drawing, mark on the `<svg>` tag where the head, eyes, face and neck are, **in your drawing's own coordinates** (those of its `viewBox`):

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"
     data-tete="50 8"
     data-yeux="50 22 0.55"
     data-visage="50 28 0.55"
     data-cou="50 42 0.6">
  <circle cx="50" cy="25" r="18" fill="#fcd34d"/>           <!-- the head -->
  <circle cx="43" cy="22" r="2.5"/><circle cx="57" cy="22" r="2.5"/>
  <rect x="38" y="44" width="24" height="40" rx="6" fill="#60a5fa"/>
</svg>
```

| Anchor | Where | What goes there |
|---|---|---|
| `data-tete` | top of the head, centered | cap, beanie, headphones, bow, flowers, beret |
| `data-yeux` | between the eyes | glasses, monocle |
| `data-visage` | under the nose, above the mouth | freckles, blush, lashes, moustache, beard |
| `data-cou` | under the chin | bow tie, tie, scarf, pearls |

Each anchor is `x y`, plus an optional third number for the item's size: `1` = normal (made for a head about 70 % of the image width), `0.5` = half. A missing anchor keeps the default position. Lipstick only colors the mouth of built-in characters.

## 3. A shortcut: one of your plugin commands

`/statusband` → **Shortcuts** → **Pin**. The command becomes a button in the band and runs without arguments.

## 4. For developers

| You want to add | Where | What |
|---|---|---|
| gauge colors | `hooks/band/logic.ts`, `PALETTES` | `lava: { label: 'Lave', ok: '#fde047', warn: '#f97316', crit: '#dc2626', empty: '#44403c' },` |
| a gauge style | `hooks/band/previews.ts`, `BAR_STYLES` | `['triangles', 'Triangles', '▲'],` |
| a built-in companion | `hooks/band/avatar.ts`, `CHARS` and the `Avatar` type | an SVG shape in a 96×96 frame |
| a wardrobe item | `hooks/band/wardrobe.ts`, `WARDROBE` | `{ id: 'tiara', slot: 'tete', label: 'Tiare', svg: '<path …/>' }` (96×96 frame, anchors in `ANCHORS`) |
| any text | `hooks/band/i18n.ts`, `EN` | the French text is the key, its English translation the value |

The code and its comments are in French, and so are the labels: each one needs an English entry in `i18n.ts`. The tests list any text that is missing one.

A built-in widget is declared in two places in `hooks/band/register.tsx`:

```tsx
// 1. in the band, next to widgets.has('clock')
if (widgets.has('year')) items.push(row('year', '📅', 'Année', <Text bold>{new Date(now).getFullYear()}</Text>))

// 2. in the settings window, next to the other widgetRow(...)
{widgetRow('year', '📅', 'Année', 'l’année en cours')}
```

A plugin with several levels (like ponytail or Caveman) gets its own control: a `row(...)` chip, an `iconPick(...)` button that opens a `choices(...)` menu, and `$.command.run({ command, args })` to apply the choice. Search for `ponytailmenu` in `register.tsx`: that is the pattern to copy.

After a change:
```
claude plugin validate .
claude plugin test .
node --test tests/logic.check.ts
```

Contributions are welcome: open an issue or a pull request.

---

## What the plugin reads, writes and runs

**Network:** `raw.githubusercontent.com` only: the repository's `plugin.json`, to know if a new version is out, then its `CHANGELOG.md` when one is, to show what changes. Nothing is sent. statusband never reads your Claude login or token: everything comes from Claude Code's plugin API. At most every 6 hours; turn it off in the settings (Updates: No). A widget command can reach the network too.

**Reads:** `~/.claude/settings.json`, `.ponytail-active`, the widgets file, the avatars folder, VS Code's `settings.json`, the session usage and the list of subagents given by Claude Code (with the file, command or search of their last actions, shown in the band, kept in memory only), and the song playing (title, artist, player) from Windows, in memory only. When the settings window is open: each plugin's `plugin.json` (name, author) and the `SKILL.md` header of each skill (first 2,000 characters).

**Writes:**

| File | When |
|---|---|
| `~/.claude/settings.json` (active plugins, personal and project skills, advisor at startup) | on a click; `.bak-statusband` backup made the first time |
| VS Code `settings.json` (font, size, background) | on a click; `.bak-statusband` backup; a file with comments is refused |
| `~/.claude/statusband/usage.json` (model and 5 h / 7 day limits, no token) | at session start and after each turn, so other tools (statusline, scripts) can read it |
| widgets file (example) | on a click, if it does not exist |
| avatars folder (copies of your .svg; a file with the same name is replaced) | on a click |

**Runs:**

| Program | When |
|---|---|
| `git status` (with `core.fsmonitor` disabled) | automatically |
| `powershell` (Windows), one kept open to read the song playing and send it your clicks | while the band is shown, unless Music is hidden |
| the commands of widgets you added | automatically |
| `claude plugin list --json` | when the settings window is open (8 s max, result kept 30 s) |
| `claude plugin marketplace update` and `claude plugin update` | on a click of the update chip |
| `git for-each-ref`, `git switch` | on a click in the branch menu |
| file pickers: `powershell` (Windows), `zenity` or `kdialog` (Linux), `osascript` (macOS) | on a click |
| `code`, or Notepad / `xdg-open` / `open` without it | on a click |
| `uname` | outside Windows, to detect macOS |

**Sends to the conversation:** the commands you click (`/model`, `/effort`, `/advisor`, shortcuts…). "Caveman Off" sends the message `normal answers`, which counts as a turn.

## Known limits

- Music: Windows only for now. In a browser, the band shows the browser's name, not the site. VLC needs a plugin to tell Windows what it plays ([vlc-win10smtc](https://github.com/spmn/vlc-win10smtc)).
- No companion in the terminal (no SVG there).
- In the panel, images are not clickable and there is no slider to drag.
- File pickers on Linux need `zenity` or `kdialog` and a screen; without them (or on a remote server), the band tells you which folder to copy your files into.
- Remote VS Code (Remote-SSH, WSL, container): the plugin runs on the remote machine, where VS Code's `settings.json` is not; the band says so instead of changing a file with no effect.
- With several VS Code-family editors installed, the first one found is used (VS Code, Insiders, VSCodium, Cursor, Windsurf).
- A plugin skill cannot be turned off alone: only with its plugin (Claude Code limit).
- The plugin states need the `claude` command to be runnable; otherwise the cards use `settings.json` only.
- It uses Claude Code's plugin UI API, which may change.

## License

[MIT](LICENSE): free to use, modify and share, including in your own projects. Created by **AnarchyzR**.
