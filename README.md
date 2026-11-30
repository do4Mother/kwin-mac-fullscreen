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
| Panels come back when you switch to another window | ❌ | ✅ |

## How it works

- **Ctrl+Alt+F** on a window: it is resized to cover the entire screen, the
  areas normally taken by the panels included. Press it again to go back to
  the previous size (re-maximized if it was maximized before).
- While that window is **focused**, every panel on its screen (top, bottom or
  side) switches to *auto-hide*. Move the mouse to the screen edge to bring a
  panel up, like the macOS menu bar.
- Focus a different window, or toggle off, and the panels go back to exactly
  how you had them. Panels that were already auto-hiding are never touched.
- Multi-monitor aware: only the panels on the window's own screen hide. Move
  the window to another screen and it refills that screen instead.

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
  Mac-style Fullscreen → ⚙*. Turn off panel hiding there if you only want
  the window resized.

## Known limitations

- Windows that are in Mac-style fullscreen go back to normal behaviour if KWin
  restarts (for example after logging out). Panels are restored automatically
  the next time the script loads.
- Apps that are already in real fullscreen (F11) are left alone.
- Panels are changed through Plasma's scripting interface, so the panel
  settings dialog briefly shows "Auto Hide" while a window is in this mode.

## License

MIT, see [LICENSE](LICENSE).
