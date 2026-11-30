# Mac-style Fullscreen for KDE Plasma

A KWin script that brings macOS-style fullscreen to KDE Plasma 6.

Press **Ctrl+Alt+F** to turn on *fullscreen mode*: every window gets its own
Space, fills the whole screen, and the panels (top bar, dock or taskbar) get
out of the way. Press it again and everything goes back. Unlike KDE's normal
fullscreen, **the app keeps its own tabs, address bar and toolbars**. In
Chrome, Firefox, an editor and so on, you still see and use them.

| | KDE fullscreen | Mac-style Fullscreen |
|---|---|---|
| Window fills the whole screen | ✅ | ✅ |
| Panels / dock hidden | ✅ | ✅ (auto-hide, hover the edge to reveal) |
| One shortcut makes every app fullscreen | ❌ | ✅ |
| Browser tabs & address bar visible | ❌ | ✅ |
| Own "Space" (virtual desktop) you swipe to, like macOS | ❌ | ✅ |
| Other monitors keep their windows | ❌ | ✅ |

## How it works

- **Ctrl+Alt+F turns fullscreen mode on.** Every open window on the current
  desktop gets its own **Space**, a new virtual desktop named "⛶ <app>", and
  fills its entire screen, including the areas normally taken by the panels.
  You land on the Space of the window you were using.
- **New windows** opened while the mode is on get their own Space too. Dialogs
  and popups stay with their app.
- **Switching apps:** Alt+Tab, click the app in the dock, swipe on the
  touchpad, or press Ctrl+Meta+←/→. With KDE's Slide effect (on by default)
  this animates like on macOS.
- **Panels:** while you are in a Space, the panels on that screen are set to
  *auto-hide*. Move the mouse to the screen edge to reveal them, like the
  macOS menu bar. Panels that were already auto-hiding are never touched.
- **Closing an app** removes its Space and takes you to the neighbouring one.
- **Ctrl+Alt+F again turns the mode off.** Every window goes back to your
  original desktop at its previous size (re-maximized if it was maximized),
  the Spaces are removed, and the panels go back to how you had them.
- **Multiple monitors:** KDE's virtual desktops span every screen, while
  macOS gives each display its own Spaces. To match macOS, the app you used
  last on each screen keeps showing there while you move between the other
  screen's Spaces, so a monitor never goes blank.

### Only the focused window

If you prefer Ctrl+Alt+F to affect just the window you're in, untick
*Fullscreen mode* in the settings. There is also a separate shortcut, *"Mac-style
fullscreen: focused window only"*, with no key assigned by default, if you want
both. A single fullscreen window still gets its own Space (unless *Own Space*
is unticked), and windows on your other monitors follow into it.

## Requirements

- KDE Plasma 6 (tested on Plasma 6 / KWin 6.8, Wayland)

## Install

**From a release file:** download `mac-fullscreen-<version>.kwinscript`, then
open *System Settings → Window Management → KWin Scripts → Install from File…*
and enable **Mac-style Fullscreen**.

**From source:**

```sh
git clone https://github.com/do4Mother/kwin-mac-fullscreen
cd kwin-mac-fullscreen
make install        # installs for your user and enables it
```

`make build` creates the `.kwinscript` package and `make uninstall` removes it.

## Configuration

- **Shortcut:** *System Settings → Keyboard → Shortcuts → KWin →
  "Mac-style fullscreen…"*. The default is Ctrl+Alt+F.
- **Options:** *System Settings → Window Management → KWin Scripts →
  Mac-style Fullscreen → ⚙*:
  - *Fullscreen mode: all windows* (on by default; off = focused window only)
  - *Open each fullscreen window in its own Space* (on by default)
  - *Auto-hide panels* (on by default)

## Recommended: show apps from every Space

By default, KDE's task manager and Alt+Tab only list windows on the current
desktop. So once you are in a fullscreen Space, your other apps disappear from
them. To get the macOS behaviour, where the Dock and Cmd+Tab always show every
app:

- **Task manager / dock:** right-click it → *Configure Icons-only Task
  Manager…* → *Behavior* → *Show only tasks:* untick *From current desktop*.
- **Alt+Tab:** *System Settings → Window Management → Task Switcher* → set
  *Filter windows by: Virtual desktops* to *All other desktops* (or untick it).

Clicking an app that lives in another Space then slides you over to it.

## Known limitations

- If KWin restarts (for example after logging out), windows lose their
  Mac-style fullscreen state. The next time the script loads, it removes the
  Spaces it created (they are named "⛶ <app>") and restores the panels.
- Apps that are already in real fullscreen (F11) are left alone.
- Panels are changed through Plasma's scripting interface, so the panel
  settings dialog briefly shows "Auto Hide" while a window is in this mode.

## License

MIT, see [LICENSE](LICENSE).
