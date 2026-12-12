# Changelog

All notable changes to **statusband** are listed here.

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
