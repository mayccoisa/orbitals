# Changelog · Orbitals Game

What's new in each official **Orbitals Game** release (`mayccoisa/meu-hub`), shown inside the app when a new version is available. Versions before 1.28.0 are only in Portuguese.

## [1.29.0] · 2026-12-07

### Installed app and shortcuts
- **Create shortcuts:** in Settings, Updates, in both modes, a button creates the Orbitals shortcut on the Desktop and in the Start Menu, even if you deleted the old one.
- **App installed in a folder:** Orbitals can be installed in its own folder, opens faster and shows the right name and icon in Task Manager. Automatic updates bring the right package for this format.
- **Shortcut on first launch:** in the portable version, the first launch shortcut is created again.

### Fixes
- **Console without the old shelf:** when opening the app, opening a game and in the old Settings, the background is always the Orbitals one.
- **Notice when the Console doesn't load:** instead of the old screen, a notice with Try again and Go to Desktop.
- **Changing the language in Desktop** no longer sends you to Console Mode.

## [1.28.0] · 2026-12-06

### Portuguese and English
- **Pick your language:** Orbitals now works in Portuguese and English, in both modes and in the first-run setup. On first launch it follows the Windows language, and you can switch it in Settings.
- **Release notes in both languages:** each version's notes show in the language you picked.

### Fixes
- **The real Xbox sound:** the Xbox sound when switching tabs and selecting now plays. Before, the choice was saved but the app kept playing Aero.
- **Console boot survives updates:** after updating, Orbitals comes back in optimized mode, without opening Explorer and Task Manager.
- **Reopening during a game:** opening Orbitals again while a game is running opens the Guide.
- **Accurate hours:** time the game spends updating or loading before it starts no longer counts as playtime, and playing in a window before going full screen no longer loses time.
- **No blank Settings pages:** Cloud, Achievements, Memory Card and Console Mode open correctly when switching between them and when reopening Settings.
- **Undoing an update in Console Mode** waits for the copy to finish before opening the app.
- **Console buttons without controller symbols:** Play, Favorite, Options and Test in game show only text. The symbol lives in the footer.

### Desktop Mode
- **Always the new game page:** opening a game with the keyboard shortcut, the controller, the 3D Shelf, Activity or Local Games now goes to the new game page, not the old details screen.
- **Search covers on the web:** for PC games, Change cover in Desktop now searches the internet for covers, icons and backgrounds, with preview and resolution, like Console Mode, and the new cover shows right away. A file from your PC is still an option, and it is the way to go for emulator games.

### Console Mode
- **Collection suggestions in their own window:** the Collections tab shows only your collections, and the Suggestions button opens ideas with Apply and Dismiss.
- **Showcase view for platforms:** besides the grid, a showcase with the last game's artwork, total games, hours and last session. Switch with the View button or X.
- **News without the white focus box** on the article text.
- **Steam key kept:** the Steam Web API key is no longer lost while the screen refreshes.
- **Repack covers** load from the PC cache.

### Lighter
- **Lighter startup:** Memory Card only loads when you open it.
