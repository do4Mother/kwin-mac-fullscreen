# Mac-style Fullscreen for KDE Plasma

A KWin script that brings macOS-style fullscreen to KDE Plasma 6.

Press **Ctrl+Alt+F** and the focused window fills the whole screen, and the
panels (top bar, dock or taskbar) get out of the way. Unlike KDE's normal
fullscreen, **the app keeps its own tabs, address bar and toolbars**. In
Chrome, Firefox, an editor and so on, you still see and use them.

| | KDE fullscreen | Mac-style Fullscreen |
|---|---|---|
| Window fills the whole screen | ✅ | ✅ |
| Panels / dock hidden | ✅ | ✅ (auto-hide, hover the edge to reveal) |
| Browser tabs & address bar visible | ❌ | ✅ |
| Own "Space" (virtual desktop) you swipe to, like macOS | ❌ | ✅ |
| Other monitors keep their windows | ❌ | ✅ |

## How it works

- **Ctrl+Alt+F** on a window: it gets its own **Space**, a new virtual
  desktop placed right after the current one, and KWin slides over to it. The
  window fills the entire screen, the areas normally taken by the panels
  included.
- Switch between the Space and your other desktops the usual KDE ways: Alt+Tab
  to the app, a touchpad swipe, or Ctrl+Meta+←/→. With the Slide effect
  enabled (the default) this animates like on macOS.
- Inside the Space, every panel on that screen (top, bottom or side) is set to
  *auto-hide*. Move the mouse to the screen edge to reveal it, like the macOS
  menu bar. Panels that were already auto-hiding are never touched, and
  panels go back to exactly how you had them when you leave.
- Press **Ctrl+Alt+F** again, or close the app, and the Space is removed. The
  window returns to its original desktop at its previous size (re-maximized if
  it was maximized before).
- **Multiple monitors:** KDE's virtual desktops span every screen, while
  macOS gives each display its own Spaces. To match macOS, windows on your
  *other* monitors follow into the Space, so only the fullscreen app's screen
  changes. Windows you open there while in the Space end up on your original
  desktop afterwards.

Prefer no extra desktop? Turn off *Open each fullscreen window in its own
Space* in the settings. The window then just fills its screen on the current
desktop, and the panels hide while it is the front window on that screen.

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
