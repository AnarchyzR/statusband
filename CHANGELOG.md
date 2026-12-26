# Changelog

All notable changes to **statusband** are listed here.

## [1.3.1] - 2026-12-26

The model and advisor menus show the right versions again.

- Opus 5.6 and Sonnet 5.6 now appear in the model and advisor menus. The band kept showing 5.5, even when Claude Code was already running 5.6.
- The names now follow your version of Claude Code. You need 2.1.354 or later for the 5.6 models; with an older one, the menu tells you to update.
- An advisor weaker than your main model is ignored by Claude Code, for example Sonnet when you work with Opus. The band now shows a ⚠ and explains why.

## [1.3.0] - 2026-12-24

A smaller band that shows your subagents at work and lets you control your music.

### New
- Subagents: each one gets its own line and a small pixel character. See what it is doing, on which file, for how long and how many tokens it used.
- Music, on Windows: see what is playing in Spotify, your browser and most players. Pause, skip and change the volume without leaving VS Code.
- Compact layout: the band takes about half the height it used to. It is now the default in VS Code.
- Prefer the old look? Open ⚙, then Layout, and pick Chips. If you had already chosen a layout, nothing changes for you.

### Good to know
- Click a subagent to see its task, folder, model, cost and last actions. It leaves the band one minute after it finishes. Click the "agents working" line to fold them all.
- On a single YouTube video, "next" jumps to the end and lets autoplay do the rest, so the next one takes a few seconds to start.
- The volume buttons change the player, not the whole PC. In a browser, that means every tab.
- Both can be hidden in the settings, under Display.

### Changed
- In the compact and one-line bands, the companion always sits on the right.
- Borders and plain text now follow your VS Code theme, light or dark. Empty gauge cells are easier to see.

### Behind the scenes
- Every change is now tested automatically on Linux, Windows and macOS.
- The README had fallen behind: new pictures, and it no longer says that the file pickers only work on Windows.

## [1.2.1] - 2026-12-12

- Settings window: it no longer opens empty. The plugin and skill lists (`claude plugin list`, several seconds on Windows, and one file per skill) are read outside the drawing, then shown when ready ("Reading plugins…" meanwhile). Before, the drawing waited for them, and a drawing held too long was dropped until the panel was resized.
- Adding a companion: the band and the window update without waiting for that list.
- Turning a plugin or skill on or off: its new state shows at once; the lists are read again in the background to confirm it (before, the button kept its old state for up to 25 s on Windows).
- New tests: a slow `claude plugin list` no longer delays the window, nor a click on a plugin or skill.

## [1.2.0] - 2026-12-12

Linux and macOS on a par with Windows, and a quicker end of turn.

- File pickers on Linux (`zenity`, then `kdialog`) and macOS (`osascript`): add companions, pick their folder, pick the widgets file. Without a picker, the band says which folder to use.
- VS Code family: Insiders, VSCodium, Cursor and Windsurf are found too. Remote VS Code (Remote-SSH, WSL, container): a clear message instead of an error.
- macOS: the widgets file opens with `open` when the `code` command is missing (it tried `xdg-open`).
- The end of a turn no longer waits for the band: git, `usage.json` and your widgets (up to 5 s each) refresh right after.
- Before an update, the settings window lists what changes, from that version's CHANGELOG section.
- A session started on an older version keeps working after the update (missing fields get their defaults); the state types are up to date.
- Tests: they pass on Linux and macOS too (Windows-style test paths), slow tests have more time, `logic.check.ts` moved to `tests/`, new tests for Linux, macOS, Cursor and remote VS Code.

## [1.1.0] - 2026-12-12

Settings you can read at a glance, and a real view of your plugins and skills.

### Added
- **Plugins card**: each plugin shows its real state (**Active**, **Off**, **Error**, **Needs setup**), the reason Claude Code gives, and its author (`by <author>`). The state comes from `claude plugin list --json` (8 s timeout, cached 30 s). If `claude` cannot be run, the card falls back to `settings.json`.
- **Skills card**: personal, project, plugin and claude.ai skills, each with its author and its mode read from `SKILL.md` (**you only** / **Claude only**). Personal and project skills can be turned on or off.
- **Skills chip** (📚) for the band: the number of active skills. A click opens the settings, like the Plugins chip.
- A plugin required by your organization, or synced from claude.ai, has no on/off button. The card also says when your setting is off but a project or your organization turns the plugin on.
- **Update notice**: a 🔔 chip in the band, and a banner in the settings, when a newer version is on GitHub. One click installs it, checks the result (version, no error) and reloads the plugins. It reads one public file (`plugin.json`) at most every 6 hours and sends nothing; **Updates: No** in the settings turns it off.
- `~/.claude/statusband/usage.json`: a copy of the model and the 5 h / 7 day limits (no token), written at session start and after each turn, for other tools to read.

### Changed
- **Settings window**: what the band shows comes first; layout, style, companion, Claude panel, widgets, shortcuts, plugins and skills are folded cards. Layout previews are smaller.
- **Compact button** now runs `/compact` through the command API, with a fallback that fills the prompt.
- Built-in widgets: 12 (was 11).

### Known limits
- A plugin skill cannot be turned off alone, only with its plugin: Claude Code ignores `skillOverrides` for plugin skills.
- The model / effort picker under the VS Code chat does not follow a change made by a plugin until `/reload-plugins`. This is on the Claude Code side.
- No drag and drop in the VS Code panel: the plugin UI API has none.

## [1.0.0] - 2026-12-06

First release: live band, animated companion, layouts, styles, widgets, wardrobe, English and French.
