# Changelog · Orbitals Game

What's new in each official **Orbitals Game** release (`mayccoisa/orbitals`), shown inside the app when a new version is available. Versions before 1.28.0 are only in Portuguese.

## [1.43.1] · 2026-12-26

### Fixes
- **No more small stutters from the Library:** Orbitals checks your library every so often, and the screen, controller and sound hitched for a moment each time. The check now runs without holding anything up, even with hundreds of games.
- **Notices at the right size:** the ones for a friend playing, a finished session and new games are smaller and only as wide as what they show. The achievement one stays as it was.
- **Finished session notice with the numbers:** it showed codes instead of the time, achievements and captures.

## [1.43.0] · 2026-12-26

### Highlights
- **RetroAchievements per profile, on every device:** each Orbitals profile has its own account and only sees its own achievements. The account goes to the cloud and works on your other devices, in the profile with the same name, without typing the key again. If you already had an account set up, it stays with the first profile opened in this version.
- **Bring from Playnite:** if your RetroAchievements account is already set up in Playnite on this PC, one tap in Settings, Achievements connects it.
- **Retro game achievements before you play:** an emulator game's page now shows the full RetroAchievements list, even with nothing earned yet. Lists arrive gradually in the background and wait while you play.
- **Fan games where they belong:** Orbitals recognizes fan games already in your library and suggests moving them all to the Fan Games platform at once. Nothing changes unless you confirm.

### Improvements
- **Fan game updates:** when a fan game with a compatible updater gets a new version, Orbitals tells you, and the download shows up in the Downloads tab along with Steam and recompilation ones. It only updates when you say so, never with the game open.
- **Fan Games folder:** choose a folder in Settings and everything that shows up in it joins the platform.

### Fixes
- **Emulator achievements on the game page:** opening a game with no saved list now fetches its achievements right away.

## [1.42.2] · 2026-12-26

### Fixes
- **The controller responds right away in Stremio and YouTube:** with either one open, buttons could take up to a second and the stick didn't move the pointer. Both now work like the rest of Orbitals.

## [1.42.1] · 2026-12-26

### Improvements
- **Syncing achievements is much faster:** with a large library, what took 14 seconds now takes about 3, and the screen doesn't stutter meanwhile.

### Fixes
- **Stremio opens without freezing:** the first time each day, the screen could stop for a second or two when opening Stremio from Apps.
- **One highlighted item at a time in Apps:** when you switched from the pointer to the D-pad, the item under the pointer stayed highlighted. Now it goes off.

## [1.42.0] · 2026-12-25

### Highlights
- **Controller as mouse in Apps:** on YouTube, YouTube Music, Stremio and the other sites, the left stick moves the pointer, A clicks and the right stick scrolls the page. It starts on, and L3 + R3 turns it off or back on. The D-pad still moves item by item. It also works in installed programs you open from Apps.
- **Recompilation updates in the Downloads tab:** follow Steam downloads and your recompilation updates in the same list, each with its progress. You can update one, update all, or cancel just the one you want.

### Improvements
- **Update queue:** asking for another update while one is running now queues it instead of showing an error. If you open a game, the running update finishes and the next ones wait for the game to close.
- **The Downloads tab works without Steam:** if Steam is not on the PC, you still see your recompilations.

### Fixes
- **Controller stuck inside Apps:** while a page was loading the controller stopped responding, sometimes even B. It now responds as soon as the page appears.
- **Signing in to Google on YouTube Music:** Google refused the sign-in because it did not trust the browser. It now accepts it. If you already used YouTube Music from Apps, sign in once.

## [1.41.0] · 2026-12-25

### Highlights
- **Full-screen collections in Console mode:** one collection at a time, with a background made from its own games, light particles and the covers alongside. Move up and down to switch. In Library, Collections.
- **Each collection has its own look:** fighting, horror, racing, RPG and the others have their own lettering and icon.

### Improvements
- **Trophies split on the Achievements card:** the game page shows the total and also how many are platinum, gold, silver and bronze.
- **The new games notice opens a ready list:** the screen used to search for everything again. The games now show up checked and ready to import, and the buttons have room.
- **Saves from every emulator of a console:** when a game closes, Memory Card also copies the saves of the second emulator, such as Ryujinx next to Eden.

### Fixes
- **Ryujinx closed on launch:** the launch screen showed and Orbitals went back to the menu. The game now opens.
- **Game still paused after closing the Guide:** Ryujinx could stay paused and look frozen.
- **Different achievement counts inside and outside the game:** both screens show the same count, and an open page updates when an achievement arrives.
- **Fewer freezes:** reading the achievements of a large library stopped the app for about half a second. With Switch 2 set up, the 6 to 7 second freeze shortly after opening is also gone.

## [1.40.0] · 2026-12-25

### Highlights
- **Web games:** a new Library platform for games that run in the browser. All you need is the address: in Console mode, open Library, Platforms, Web and choose Paste the copied address. The game opens full screen, gets the controller, counts play time and keeps you signed in, separately for each profile.
- **Apps in Console mode:** a new section at the top with YouTube for TV, YouTube Music, Stremio, Netflix, Prime Video, Disney+, Crunchyroll and a Browser, all inside Orbitals and driven by the controller.
- **A video in the corner while you play:** with a YouTube or Stremio video open, start a game and it goes on in a corner of the screen, with its own volume. In the Guide you can pause it, hide it, change its corner or size, or bring it back to full screen. The Y button also sends the video to the corner.
- **More than one emulator per platform:** on Switch, for example, keep Eden as the default and Ryujinx (Ryubing) next to it. Play opens the default, and the small arrow beside it shows the others. To add one or change the default, open Settings, Library.
- **Files:** view, copy, move, rename and extract files with the controller. What you delete goes to the Recycle Bin.
- **Selector color:** eleven tones for the border that shows where you are, in Settings, Appearance and sound. Each profile has its own.

### Improvements
- **Time spent in Apps:** Activity shows how long each app was open, in a block apart from play time.
- **An icon for each emulator:** lists, Settings, the game page and the launch screen show the program's icon next to its name.
- **Ryujinx saves in Memory Card:** with Eden and Ryujinx on the same PC, saves from both show up. Progress doesn't move from one to the other.
- **More games in Recompilations:** a game already built in RecompLauncher could be left out. It now shows in Recompilations too, next to the original version.

### Fixes
- **Updating with YouTube Music open:** the update failed when YouTube Music had been opened by Orbitals. From this version on, future updates work with it open. **To install this one, quit YouTube Music first**, from the icon near the clock. On a ROG Ally in console mode, restart the device and update before playing music.
- **No more freezes on startup:** with a sleeping or busy external drive, the window and the controller stopped for several seconds. That reading now runs in the background.
- **Guide over a game opened elsewhere:** the shortcut brought the Orbitals window to the front. The Guide now opens over the game and, when closed, the game gets the controller back.
- **Right platform in the session summary:** in Console mode, emulator games showed the Windows logo.
- **Play from All games in Console mode:** the game could fail to start, saying it wasn't in a games folder.
- **The right profile on screen:** the name, avatar and favorites could belong to another profile in the house.

## [1.40.0-nightling.3] · 2026-12-25

### New
- **More than one emulator per platform:** on Switch, for example, keep Eden as the default and Ryujinx (Ryubing) next to it. Play opens the default, and the small arrow beside it shows Play with for each of the others, in both modes. To add one or change the default, open Settings, Library.
- **An icon for each emulator:** lists, Settings, the game page and the launch screen show the program's own icon next to its name.
- **Ryujinx saves in Memory Card:** with Eden and Ryujinx on the same PC, saves from both show in Memory Card. Progress doesn't move from one emulator to the other.

### Improvements and Fixes
- **Guide over a game opened elsewhere:** with a game or emulator that Orbitals didn't start, the Guide shortcut brought the Orbitals window to the front. The Guide now opens over the game and, when closed, the game gets the controller back, in both modes.
- **Play from All games in Console mode:** the game could fail to start, saying it wasn't in a games folder. It now opens normally.
- **Right platform in the session summary:** in Console mode, emulator games showed the Windows logo when a session ended. It now shows the platform, such as Switch or PS2.
- **No more freeze after opening:** with games or emulators on a busy hard drive, the window stopped for several seconds while the Library was put together. That reading now runs in the background.
- **More games in Recompilations:** a game already built in RecompLauncher could be left out, such as Super Mario Party Jamboree. It now shows in Recompilations too, next to the Switch version.
- **The right profile on screen:** the name, avatar and favorites could belong to another profile in the house. Orbitals fixes this when it opens and keeps each person's favorites.

## [1.40.0-nightling.2] · 2026-12-25

### Improvements and Fixes
- **Updating with YouTube Music open:** the update failed when YouTube Music had been opened by Orbitals. From this version on, future updates work with it open. To install this one, quit YouTube Music first, from the icon near the clock.

## [1.40.0-nightling.1] · 2026-12-24

### New
- **Apps in Console mode:** a new section at the top with YouTube for TV, YouTube Music, Stremio, Netflix, Prime Video, Disney+, Crunchyroll and a Browser, all inside Orbitals and driven by the controller. On YouTube, you sign in with the QR code.
- **Files:** view, copy, move, rename and extract files with the controller. What you delete goes to the Recycle Bin, and Orbitals asks before replacing anything.
- **Selector color:** pick one of eleven tones for the border that shows where you are, in Settings, Appearance and sound, in both modes. Each profile has its own.

### Improvements and Fixes
- **No more freeze on startup:** with a sleeping external drive, the window and the controller stopped for 3 to 9 seconds while Orbitals looked for games. The search now runs in the background.

## [1.39.1] · 2026-12-24

### Highlights
- **Clean achievement picture:** the automatic capture is taken before the notice shows, so it has only the game.
- **Repacks, Load more:** the button now brings the next releases. The list stays where you were, on the first one that arrived, and tells you next to the button when there is nothing new.

### Quality
- **Every action checked in each version:** a new version only comes out after the tests go through every request the screens make to Orbitals.

## [1.39.0] · 2026-12-23

### Highlights
- **Recompilations without RecompLauncher:** when a new version comes out, the game page shows Update. Orbitals downloads and recompiles in the background without opening another program, including Donkey Kong. Your saves and settings stay.
- **Choose game by game what recompiles:** pick which games recompile again as soon as they are updated, in Settings, Library, Recompilations or in the game menu. You can also update all of them at once there.
- **Epic Games and GOG accounts:** in Settings, Library. The Library also shows the games you have not installed, and Install opens the right store. You sign in on the store's own page.
- **One card per game:** a game you own in more than one store shows only once. When you install or play it, you choose the store.
- **Library scan:** Orbitals checks your platforms from time to time and tells you how many games were added, how many were not found and how many are new on Steam. Scan whenever you want and see the history.
- **Cloud screen:** see the mods and saves stored in your account, by game and by device.
- **Achievements with a hunter level:** redone trophies, and each achievement opens on click, with rarity, date and the capture of the moment. For PC games, the list also shows in the Quick Guide.

### Console mode
- **New Home for everyone:** Start opens your Profile and Select opens Settings. From any section, B returns to Home.
- **Tabs only with LB/RB or a click:** the arrows no longer stop on tab buttons and go straight to the content.
- **Game page with tabs:** the same ones on every game, each with its count. A tab with nothing in it stays on screen, marked as empty.
- **Game background fits the screen:** the picture adapts to the device's resolution instead of being blown up.
- **Same Settings as Desktop mode:** same categories, names and order.
- **Game page in the Store:** deals and upcoming games open full screen, with pictures to go through and enlarge.
- **Cleaner News, Collections and Captures:** fewer buttons on screen, a full outline on the selected item and an arrow on each side of the capture.
- **Game options menu:** it scrolls with the controller, and every option shows on the ROG Ally screen.
- **Volume bar:** when the device starts straight into Orbitals, changing the volume shows the level.

### ROG Ally
- **M1 and M2 no longer stop:** Orbitals writes both buttons again when a game opens or closes, after sleep and when Armoury Crate opens or closes. It works with F13 and with Ctrl+Shift+G.
- **Volume when starting in Console mode:** the buttons work right after an update and recover by themselves if they stop.
- **Stick mode from the Guide:** the change is always sent to the controller, and again when the Guide closes or a game opens.
- **Activity icons:** back to the right size.

### Desktop mode
- **Search in Platforms and Collections:** the Library search now works in both.
- **Hours per platform:** Steam no longer stays at 0 h.
- **Open the game's local folder:** works again from the right-click menu and, if the folder can't be opened, a notice says why.

### Steam and local games
- **Live Steam downloads:** percentage, speed, time left and free space. A paused download says why it stopped, and the PC does not sleep while downloading.
- **Update and uninstall from the game page:** the Update button starts the download right away. Game files you replaced by hand go back to the original; if the mod came from Orbitals, it opens the Steam queue so the mod is not undone. Uninstall shows how much space it frees, and Steam asks for the final confirmation.
- **Fan Games:** a new shelf for fan-made games. In a local game's options menu, choose Move to Fan Games.
- **Updater per game:** for local games and Fan Games, choose the file that updates the game.
- **Update notices together:** several games with a new version become a single notice.

### Improvements and fixes
- **Sound and notice when you take a screenshot:** with a game open, a screenshot plays the sound and shows "Capture saved", even when another program took it.
- **Cleaner release notes window:** each item shows only the essentials, and "View details" opens the full text.
- **Deleting a mod or save:** it is an icon, with a window that explains what happens first.
- **Freeze with a sleeping drive:** with a games folder on a drive that was off or asleep, the screen froze for several seconds while Orbitals checked the folder. Fixed.
- **Music:** YouTube Music opens with the first song paused instead of starting by itself, and recommendations show up again.
- **Updating Orbitals:** the app no longer says the new version has no package when it does.

## [1.39.0-nightling.8] · 2026-12-23

### What's new
- **Recompilations without RecompLauncher:** Update and Recompile run in the background inside Orbitals, even with RecompLauncher open. This includes Donkey Kong, which used to open that program on screen.
- **Choose game by game:** pick which games recompile again as soon as they are updated, in Settings, Library, Recompilations or in the game menu, in both modes.
- **Recompile now:** the button shows when the game was built by an older version than the package. If the original game file is missing, Orbitals asks for it right there.

### Improvements and fixes
- **Saves protected when recompiling:** for a game that runs from its own folder, the saves are copied first. If the compilation fails, the good copy is kept and Orbitals shows where it is.
- **Disk space:** for Donkey Kong, Orbitals checks the free space before starting and says how much is missing.
- **Game in use:** the game does not open from Orbitals while it is being updated or recompiled, and recompiling does not start while it is open.
- **Music at startup:** YouTube Music opens with the first song paused, instead of starting to play by itself along with Orbitals.

## [1.39.0-nightling.7] · 2026-12-23

### What's new
- **Game page with tabs in Console mode:** the same tabs show on every game, as in Desktop mode, each with its count. A tab with nothing in it stays on screen, marked as empty. LB and RB switch tabs, and the down arrow enters the content.
- **Epic Games and GOG accounts:** in Settings, Library, in both modes. Once you sign in, the Library also shows the games you have not installed, and Install opens the right store. You sign in on the store's own page.
- **One card per game:** a game you own in more than one store shows only once. When you install or play it, you choose the store.

### Improvements and fixes
- **Updating a Steam game:** the button is now just Update and starts the download right away, with the progress on the button itself. If a mod installed by Orbitals replaced game files, it opens the Steam queue so the mod is not undone. Files you replaced by hand go back to the original.
- **False update notice on recompilations:** the page checks right away whether RecompLauncher already updated the game, and the button goes away when the new version is installed.
- **Recompilation with its own installer:** the Update button opens RecompLauncher. Before, it showed an error.
- **Updating Orbitals:** checking recompilations no longer uses up all the GitHub requests. That made the app say the new version had no update package.

## [1.39.0-nightling.6] · 2026-12-23

### What's new
- **Update recompilations from Orbitals:** when a new version comes out, the game page shows an Update button. The download runs in the background, your saves and settings stay, and the old version comes back if something goes wrong.
- **Update all at once:** in Settings, Library, Recompilations, in both modes. You can also turn Compile after updating on or off there.
- **Fan Games:** a new shelf for fan-made games. In a local game's options menu, choose Move to Fan Games.
- **Updater per game:** for local games and Fan Games, choose the file that updates the game. The Update button appears on its page, with the date of the last time.
- **Update notices together:** several games with a new version become a single notice.
- **Live Steam downloads:** the screen shows percentage, speed, time left and free disk space. Finished games stay on the list with a Play button.
- **Uninstall a Steam game:** in the game options, in both modes. Orbitals shows how much space it frees, and Steam asks for the final confirmation.
- **PC stays awake while downloading:** the PC does not sleep while Steam downloads, and the screen can still turn off. You can turn this off in the Settings of the Downloads screen.

### Improvements and fixes
- **Game options menu in Console mode:** the menu scrolls with the controller, and every option shows on the ROG Ally screen.
- **Choosing a file in Local Games:** Add .exe and pointing to a game's new executable open the file window again.
- **Paused Steam download:** it no longer shows as downloading. The screen says why it stopped, such as no space or no internet, and shows the games in the queue.

## [1.39.0-nightling.5] · 2026-12-23

### What's new
- **Same Settings in both modes:** Console mode now has the same categories and options as Desktop mode, with the same names and in the same order.
- **Cleaner release notes window:** each item shows only the essentials. "View details" opens the full text and, on a controller, up and down scroll the notes.
- **Sound and notice when you take a screenshot:** with a game open, a screenshot plays the sound and shows "Capture saved" in the corner, even with Silence in game on. It also works for screenshots taken by other programs, such as Game Bar, in your capture source folders. If a screenshot from the Orbitals shortcut fails, it tells you.
- **Volume bar in Console mode:** when the device starts straight into Orbitals, changing the volume shows a bar with the level.

### Improvements and fixes
- **Scan now in Settings:** the progress window opens in front. If you close it, progress stays in the corner and the window comes back with the result at the end.
- **Settings in Console mode:** messages moved from the top to the bottom, and they go away by themselves.
- **Game captures in Console mode:** the picture opens with an arrow on each side, without the row of buttons below.
- **News in Console mode:** A enters the story and lands on Read full article. Left and right only move between the buttons, up and down scroll the text, and B goes back to the list. The outline of the selected story shows in full.
- **Collections in Console mode:** the header is now a thin strip, half as tall, without the Back button, with Edit and cover and Manage games in the corner of the card. B goes back to collections.
- **Store in Console mode:** the outline of the selected card shows in full.
- **Game page in the Store:** deals and upcoming games open full screen, with the Steam pictures to go through one by one and enlarge.

## [1.39.0-nightling.4] · 2026-12-23

### Improvements and fixes
- **M1 and M2 on the ROG Ally with Ctrl+Shift+G:** Orbitals now also writes the buttons to the controller if you use Ctrl+Shift+G in Guide button. Before, it only did so with F13.
- **M1 and M2 when starting in Console mode:** Orbitals writes the buttons again each time Armoury Crate opens or closes during startup.
- **Stick mode from the Guide:** picking Controller, Desktop or Automatic always sends the change to the controller, even if that mode already shows as active. Orbitals sends it again right after the Guide closes or a game opens.

## [1.39.0-nightling.3] · 2026-12-22

### What's new
- **New Home for everyone in Console mode:** the old Home is gone, along with the "New Home (beta)" option in Settings. Start opens your Profile and Select opens Settings.
- **Tabs only with LB/RB or a click:** the arrows no longer stop on tab buttons. Focus goes straight to the content below them. Inside Library, News, Store and Activity, LT/RT switches the inner tabs.
- **B goes back to Home:** from any section, B returns to Home. On Home, B takes you to the icons at the top (Friends, Notifications, Settings and Profile).
- **Game background fits the screen:** the image behind the game adapts to the device's resolution on Home and on the game page. When there is only a cover, it shows whole on the right instead of being blown up.

### Improvements and fixes
- **M1 and M2 on the ROG Ally no longer stop:** with "M1 e M2 do ROG Ally (F13)" picked in Guide button, Orbitals writes the buttons again when a game opens or closes, after sleep, when the Guide opens and when you come back to Orbitals. If the controller is slow to show up at boot, it tries again.
- **Volume on the ROG Ally works right away:** when starting in Console mode, the volume buttons work right after an update, without waiting for the next sign-in, and recover by themselves if they stop.
- **Activity icons in Console mode:** back to the right size in Overview, Retrospective and Recent sessions.
- **Scrollbar:** lists such as Notes use the thin Orbitals scrollbar.
- **Library stays on the same tab:** when a scan finishes, the screen no longer goes back to Platforms by itself.
- **Music:** YouTube Music recommendations and Spotify songs show up again.

## [1.39.0-nightling.2] · 2026-12-22

### Improvements and fixes
- **Open the game's local folder:** works again from the right-click menu. Console games open with the file selected, and Steam games open their install folder.
- **Notice when the folder can't be opened:** in Desktop mode, the error now shows in the corner of the screen with the game's name.

## [1.39.0-nightling.1] · 2026-12-22

### What's new
- **Library scan:** Orbitals checks your platforms from time to time and tells you how many games were added, how many were not found and how many are new on Steam but not installed. A small notice shows the progress; click it to see each platform.
- **Scan now and history:** start a scan whenever you want and see the balance of each one. Each account picks how often, in Settings, Library.
- **Cloud screen:** see the mods and saves stored in your account, by game and by device.
- **Trophies with a hunter level:** Platinum, Gold, Silver and Bronze redone on the Achievements screen.
- **Achievements open on click:** details with icon, rarity, date and the capture of the moment.
- **PC game achievements in the Quick Guide:** see the list without leaving the game.

### Improvements and fixes
- **Search in the Desktop Library:** now works in Platforms and Collections too.
- **Hours per platform:** Steam no longer stays at 0 h; the total adds up each game's sessions.
- **Right icons on achievements:** each achievement shows its own picture, and the platform shows its logo.
- **Deleting a mod or save:** it is now an icon, with a window that explains what happens first. Whatever is active shows in green.
- **Quicker first start:** the video recorder download now runs last and no longer delays the icons of local games.
- **New games in local folders:** the scan tells you, and you choose what goes into the library.

## [1.38.0] · 2026-12-22

### Highlights
- **Steam achievements announced right away:** the notice shows up as soon as Steam records the achievement, with its picture, trophy and rarity. Several at once come out in order, platinum last, with a single sound.
- **The portable installs itself:** when you open the portable, Orbitals installs on Windows, brings your data along and fixes the shortcuts. Your portable and its data stay where they are. On USB drives and SD cards it stays portable, as before.
- **New game and user profiles in Console mode:** title, stats and buttons at the top, with the trailer playing silently on the side. The Trailer button opens it full screen with sound.
- **Desktop Library rebuilt:** Platforms, Collections, Favorites, All games, Downloads and Repacks tabs, Grid or Showcase view, and a drawer to filter and sort.
- **Notes both ways with Orbitals Web:** what you write on the site shows up in the app and in the Guide, and the other way around. The newest edit wins.
- **Recording and a clip of the last 30 seconds:** their own shortcuts to record and save the clip, also without Explorer. Orbitals picks the best encoder for your graphics card by itself.

### Console mode
- **New Home (beta):** turn it on in Settings, Home. The focused game stands out with play time, sessions, save and achievements.
- **Settings redesigned:** new look, one option picker and smooth scrolling.
- **More accurate D-pad:** pressing down goes to the item right below, even when it is wide.
- **Controller buttons only in the hints footer**, now smaller.
- **3D opening per platform (off by default):** more consoles, with the media going into the machine before the game. Turn it on in Settings.

### Desktop mode
- **Covers are the same size on every screen**, fitted to the window width. Choose Small, Medium or Large in the Library's view menu.

### Guide
- **More compact Guide home**, with the game's notes and a Sync now button.
- **Pause freezes only the game:** with the Guide's Pause option, some PC games took the other open programs down with them. Fixed.
- **Holding R3 works in both modes**, and the open and close sound is softer.
- **Camera sound** for every saved screenshot.

### ROG Ally and Console boot
- **Stick mode in Orbitals:** choose Gamepad, Desktop or Automatic in the Guide or in Settings, without Armoury Crate.
- **Armoury Crate opens at boot and stays open.**
- **Volume buttons work without Explorer.** Takes effect from the next sign-in after the update.
- **M1 and M2 open the Guide without Armoury Crate:** pick "ROG Ally M1 and M2 (F13)" in Guide button. Orbitals writes both buttons to the controller itself, so they also respond in Console boot. While the option is on, they stop doing what they did in Armoury Crate, and with Orbitals closed they only go back to normal once Armoury Crate rewrites them.

### Games, saves and mods
- **Mods you already have:** Orbitals imports mods from r2modman, Thunderstore Mod Manager, Gale, Vortex and the ones already in the game folder, without touching any of them.
- **Mods from one device to another:** when you open a game's page, Orbitals asks whether to download the mods you uploaded from another device. For now, only for the owner's account.
- **Safer mod activation:** if something fails halfway, the game's files go back to what they were.
- **Memory Card on the game page (Desktop mode):** the tab lists the stored copies and lets you restore them.
- **Automatic Memory Card:** the saves it finds are copied from time to time when they change, and the backup waits until you close the game. Old copies are not deleted on their own.
- **Your own picture as the game background**, with automatic SteamGridDB search when Steam has no art.
- **Your account's Steam on every device:** friends show up without a key on each one.
- **Hours from another device:** sessions that arrived before the game was in your library now count toward its time.

### Startup and updates
- **Lighter startup:** several screens only load when you open them, and the portable shows a loading screen while it gets ready.
- **Opened from the desktop, Orbitals starts in Desktop mode.** Console boot stays full screen, and startup apps only open there.
- **Updates straight from GitHub**, with the site as a fallback.
- **An old version no longer takes over boot:** the old portable's shortcuts now point to the current version.

## [1.38.0-nightling.9] · 2026-12-15

### Lighter New Home, Library › Apps and translucent notifications
- **Lighter single-line New Home hero (`ui.homeFoco`):** softer typography (weight `600`/`500`, no horizontal stretch), title locked to 1 line with ellipsis so long names never shift the layout, platform-only eyebrow and a single translucent stats bar with dividers (**Play time · Sessions · Last session · Achievements** with trophy icon), positioned lower to give the backdrop more breathing room.
- **Always-rounded top tab selector:** thinner concentric pill focus ring (`1.5px`) with no square outline artifacts.
- **Music & Social moved to Library › Apps:** YouTube Music, Spotify, Discord and Advanced now live in the new **Apps** tab inside Library (Console and Desktop), removing the Music icon from the top bar.
- **Translucent notifications with user avatar:** Steam avatar CDN domains added to the toast CSP (with automatic initials fallback on load error) and toast surface updated to frosted translucent glass.

## [1.38.0-nightling.7] · 2026-12-14

### Armoury Crate opens on console boot
- **Armoury Crate stuck without a window:** launched right after sign-in, Armoury Crate started and hung without ever showing its window. Orbitals now waits for the window; if the process has no window (or Windows returns 0x80040900 or 0x8027025A), it closes only Armoury Crate, leaving its services alone, and tries again. Up to 3 attempts over about 2 minutes, each one logged.
- **First attempt a bit later:** on console boot, Microsoft Store apps open 30 s after the Orbitals window (`storeAppBootDelaySec` in `console-boot.json`). Lossless Scaling and other regular apps still open right away.
- **Does not steal your game:** if you already started a game meanwhile, Armoury Crate opens in the background instead of coming to the front.

### A faster, more predictable start
- **Opened from the desktop, Orbitals starts in Desktop Mode**, in a window. "Open Orbitals in" now applies only to that start and defaults to Desktop. The Windows console boot still starts in Console Mode.
- **Armoury Crate, Lossless Scaling and the other startup apps only open on the console boot.** Opened from the desktop, Orbitals no longer starts any of them.
- **Portable Orbitals shows a loading screen** while it gets ready, instead of several seconds with nothing on screen.
- The log now names the start step that was slow, for the next speed fixes.

### New Console Mode Home (beta)
- **New option in Settings, Home: "New Home (beta)".** The focused game is featured with play time, sessions, average session, last session, save, achievements and the last 14 days. Only the recently played row sits on the first screen; news and the rest are just below.
- With the option on, the profile sits at the top left and the sections in the center. **Start opens the Profile and Select opens Settings.** LB and RB switch only between Home, Library, News and Store; inside the Profile they switch its tabs.

### Cleaner Console Mode
- **Controller buttons only show in the hints footer**, never at the top or inside tabs and buttons.
- The hints footer is smaller.

## [1.38.0-nightling.6] · 2026-12-14

### Native recording hotkeys, AMD/Intel/NVIDIA encoder detection and ddagrab capture
- **Global recording hotkeys without Explorer:** configurable global shortcuts in Captures Settings to start/stop recording (`Ctrl+Shift+F11`) and save the last 30s replay clip (`Ctrl+Shift+F10`), with fullscreen toast feedback and live Guide status sync.
- **Automatic GPU encoder detection and Desktop Duplication (`ddagrab`):** probes `h264_nvenc` → `h264_amf` → `h264_qsv` → `libx264` once and caches the working encoder in `video-recorder.json`; captures via `ddagrab` (`hwdownload,format=bgra`) at ~60 fps on handhelds like the ROG Ally X with automatic fallback to `gdigrab`.
- **Balanced update modal layout:** tighter header, proportional brand mark and title, and cleaner footer button sizing in Console and Desktop modes.

## [1.36.4] · 2026-12-12

### Cleaner Desktop Home and Library
- **Featured now uses the same cover size as the Jump back in row**, with up to 6 games on the same grid.
- **The platform shows as an icon instead of a text tag:** on Home and in the Library (All tab), each cover shows the platform logo (Switch, PS2, 3DS, Steam, Recomp...). The name still shows on hover.

## [1.36.2] · 2026-12-10

### Armoury Crate really opens with console boot
- **Armoury Crate (ROG Ally) opens with Orbitals in console mode:** the Microsoft Store app is now opened through Windows' own activator, which works without Explorer. Orbitals checks that it stayed open and tries once more if it did not.

## [1.36.1] · 2026-12-09

### ROG Ally and small screens
- **Library bar on small screens:** on the Ally (and any ~1280 px screen) the tabs no longer squeeze or wrap onto several lines; Refresh and Museum show only their icon.
- **Armoury Crate and Lossless Scaling start with console boot:** when Orbitals boots in place of Windows, it finds these two apps and adds them, switched on, to *Apps that start together*, with nothing for you to pick. Remove one and it stays removed.
- **Apps in folders with spaces in the name** (like `C:\Program Files\...`) start with Orbitals again, and when going back to the Desktop.
- **3D Museum with a big collection no longer goes black:** the shelf widens to fit the screen's proportions, and the fog and camera follow its size.

## [1.36.0] · 2026-12-09

### Local Games: a library that looks after itself
- **Local Games screen redone in three tabs:** *Library* (your games, with a badge when one is missing or moved), *Folders* (watched folders and options) and *Library logs*.
- **Finds games moved to another folder or drive:** rename a game's folder or move it to another disk and Orbitals finds the new place and fixes the path, keeping play time and cover. When it is not sure, it suggests the match for you to confirm in **Fix games**, or you point to the `.exe` yourself.
- **Uninstalled:** a game you removed from the PC can be marked *Uninstalled*. It is greyed out, leaves the problem list and keeps play time and cover for when it comes back.
- **Weekly check:** once a week, in the background and never while a game is running, Orbitals checks that your games are still in place. Sure matches are fixed automatically; the rest becomes the notice *"X local games need attention"* with a **Fix** shortcut.
- **Library logs:** every check is recorded with the result for Local Games, each emulator and Steam (new, moved, fixed and missing). Also in *Settings › Library*.
- **A moved game no longer shows up as "new"** in the game search.

## [1.30.1] · 2026-12-07

### Settings fixes (Console and Desktop)
- **Always-visible feedback in Console Settings:** progress and status messages now stay pinned at the top of the screen instead of hidden at the bottom of the scroll list.
- **Check for updates in Console:** when a new version is found, it now opens the update modal directly (just like Desktop).
- **Refresh Steam games and Create shortcuts:** now always run and show clear feedback in both modes (including direct IPC fallback when the downloads module is not loaded and a clear message on the portable build).
- **No silent buttons:** Steam Downloads, Local Games, Memory Card, Profile switcher, Music, Changelog and Cloud Sync only close Settings when their target is ready and always show feedback if unavailable or signed out.

## [1.30.0] · 2026-12-07

### Complete onboarding and guided first run
- **Choose how Orbitals opens:** pick between **Console Mode** (full screen for TV and controller) or **Desktop Mode** (windowed for mouse and keyboard) right on the first screen, and Orbitals opens in your chosen mode when done.
- **Everything configured up front:** PC Games (stores, local game folders and RecompLauncher), Consoles & emulators, Accounts & Cloud (Orbitals Hub via code or email, Steam Web API and RetroAchievements), and Controller & Extras (button icons, achievement alert style, captures folder, automations and shortcuts).
- **Meet Orbitals:** a visual overview with real screenshots showing what each part of the app does, always available later in Settings.
- **Post-setup checklist & quick tips:** fresh installs get a dismissible Home checklist for optional items and quick first-visit tips across the 5 main areas (Guide, Library, Memory Card, Captures and Achievements).
- **Clear library loading feedback:** while building your library during setup, the wizard shows a spinner, progress bar and what is being scanned.

### Controller, sound and usability
- **Configurable Guide button:** new screen in Settings → Controller (both modes) and onboarding to choose which controller button/combo (R3, L3, View/Select, Start+View, LB+RB or Guide/Xbox button only — with live controller detection) and keyboard shortcut open the Guide Menu.
- **Real Xbox navigation sound:** the Xbox sound voice now plays crisp, dry tactile console clicks instead of falling back to the generic music-box voice.
- **Distinct Favorite button:** favorited games now show a filled golden star and amber highlight in both Console and Desktop modes.
- **Close Orbitals in Console Settings:** new option under System → Exit to quit the app straight from Settings.
- **Windows installer (.exe):** alongside the portable zip, builds now generate an installer where you choose the installation folder.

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
