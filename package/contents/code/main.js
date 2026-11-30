// Mac-style Fullscreen for KWin (Plasma 6)
// https://github.com/do4Mother/kwin-mac-fullscreen
//
// "Mac fullscreen": a window covers the whole screen but stays a normal window,
// so apps keep their own tabs, address bars and toolbars (unlike real
// fullscreen, which hides them). Each such window gets its own Space (virtual
// desktop) and the panels on its screen auto-hide, like the macOS menu bar.
//
// Ctrl+Alt+F toggles *fullscreen mode* for the screen you're on: every window
// on that screen, and every window opened there while the mode is on, goes Mac
// fullscreen. Other screens are independent, like displays on macOS. Press
// again to put that screen back. (Setting "AllWindows" = false makes Ctrl+Alt+F toggle only
// the focused window instead; that action also has its own shortcut.)

const HIDE_PANELS = readConfig("HidePanels", true);
const OWN_SPACE = readConfig("OwnSpace", true);
const ALL_WINDOWS = readConfig("AllWindows", true);
const SPACE_PREFIX = "\u26F6 "; // "⛶ " marks desktops this script created

const state = {}; // internalId -> { win, geo, max }
const connected = {}; // internalId -> true once outputChanged is hooked
let modeScreens = {}; // output name -> true while that screen is in fullscreen mode
let pinned = {};      // output name -> its window shown on the other screens' Spaces
let followers = {};   // internalId -> { win, desktops } windows we put on all desktops

function key(w) { return String(w.internalId); }

function screenArea(w) {
    return workspace.clientArea(KWin.ScreenArea, w.output, workspace.currentDesktop);
}

// --- Panels (plasmashell scripting over D-Bus) -------------------------------
// Auto-hides every panel on the screens containing the points in `pts` and
// restores all others. Panels we changed remember their original mode in their
// own config (group "MacFullscreen", key "saved"), so restoring never touches a
// panel the user configured themselves and survives KWin/plasmashell restarts.
function setPanels(pts) {
    const js =
        "var pts=" + JSON.stringify(pts) + ";" +
        "panels().forEach(function(p){" +
        "  var g=screenGeometry(p.screen);" +
        "  var here=pts.some(function(pt){return pt.x>=g.x && pt.x<g.x+g.width && pt.y>=g.y && pt.y<g.y+g.height;});" +
        "  p.currentConfigGroup=['MacFullscreen'];" +
        "  var saved=p.readConfig('saved','');" +
        "  if(here && saved==='' && p.hiding!=='autohide'){p.writeConfig('saved',p.hiding);p.hiding='autohide';}" +
        "  else if(!here && saved!==''){p.hiding=saved;p.writeConfig('saved','');}" +
        "  p.currentConfigGroup=[];" +
        "});";
    callDBus("org.kde.plasmashell", "/PlasmaShell", "org.kde.PlasmaShell", "evaluateScript", js);
}

// KWin's own popups (Alt+Tab switcher, OSDs) and other helper windows. They must
// not count as "the window in front", or opening Alt+Tab would flip the panels
// and disturb the switcher.
function isAppWindow(w) {
    if (!w || !w.normalWindow || w.skipSwitcher || w.skipTaskbar || w.specialWindow) return false;
    const rc = String(w.resourceClass || "");
    return rc !== "kwin" && rc !== "kwin_wayland" && rc.indexOf("org.kde.kwin") !== 0;
}

function onCurrentDesktop(w) {
    return w.onAllDesktops || w.desktops.indexOf(workspace.currentDesktop) !== -1;
}

// A screen keeps its panels hidden while its top-most normal window is in
// Mac-style fullscreen, no matter which screen has keyboard focus (like macOS
// with separate Spaces per display).
let lastPanelKey = "";
function update() {
    if (!HIDE_PANELS) return;
    const top = {}; // output name -> top-most window on it
    const order = workspace.stackingOrder; // bottom -> top
    for (let i = 0; i < order.length; i++) {
        const w = order[i];
        if (!isAppWindow(w) || w.minimized || !w.output || !onCurrentDesktop(w)) continue;
        top[w.output.name] = w;
    }
    const pts = [];
    for (const name in top) {
        const w = top[name];
        if (!state[key(w)]) continue;
        const g = w.output.geometry;
        pts.push({ x: Math.round(g.x + g.width / 2), y: Math.round(g.y + g.height / 2) });
    }
    pts.sort(function (a, b) { return a.x - b.x || a.y - b.y; });
    const k = JSON.stringify(pts);
    if (k === lastPanelKey) return; // nothing changed, skip the D-Bus call
    lastPanelKey = k;
    setPanels(pts);
}

// --- Spaces (one virtual desktop per Mac-fullscreen window) -----------------
// KWin's virtual desktops span every monitor, while macOS gives each display
// its own Spaces. relink() emulates per-display Spaces: whatever a screen
// should keep showing is also put on the Spaces that belong to *other* screens:
//  * a screen without fullscreen windows: its normal windows;
//  * a screen with fullscreen windows: the one you used last there ("pinned").
// So moving between one screen's Spaces never changes the other screens.

function isSpace(d) { return d && d.name.indexOf(SPACE_PREFIX) === 0; }

function baseDesktop() {
    const ds = workspace.desktops;
    for (let i = 0; i < ds.length; i++) if (!isSpace(ds[i])) return ds[i];
    return ds[0];
}

function movable(x) {
    return (x.normalWindow || x.dialog) && !x.onAllDesktops && !x.skipTaskbar;
}

function eligible(w) {
    return w && w.normalWindow && !w.skipTaskbar && !w.fullScreen && !w.minimized &&
           !w.transient && !w.specialWindow && w.output;
}

function sameDesktops(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (b.indexOf(a[i]) === -1) return false;
    return true;
}

function enterSpace(w, s, switchTo) {
    const cur = workspace.currentDesktop;
    s.origDesktop = isSpace(cur) ? baseDesktop() : cur;
    const fol = followers[key(w)];
    if (fol) {
        // On all desktops only because of us: its real desktops are the saved ones.
        delete followers[key(w)];
        s.origDesktops = fol.desktops.slice();
        s.origAllDesktops = false;
    } else {
        s.origDesktops = w.desktops.filter(function (d) { return !isSpace(d); });
        s.origAllDesktops = w.onAllDesktops;
    }

    const pos = workspace.desktops.indexOf(cur) + 1;
    const name = SPACE_PREFIX + (w.resourceClass || w.caption || "Fullscreen");
    workspace.createDesktop(pos, name);
    const space = workspace.desktops[pos];
    if (!space) return;
    s.space = space;

    w.desktops = [space];
    if (switchTo && w.output) pinned[w.output.name] = w; // the app you're going to is this screen's current one
    relink(); // other screens' windows join the Space before we slide over
    if (switchTo) {
        workspace.currentDesktop = space; // KWin's desktop-switch effect animates this
        workspace.activeWindow = w;
    }
}

function leaveSpace(w, s, closing, quiet) {
    const space = s.space;
    if (!space) return;
    s.space = null;
    let back = s.origDesktop;
    if (workspace.desktops.indexOf(back) === -1) back = baseDesktop();
    // Closing an app in fullscreen mode: go to the neighbouring Space, like macOS.
    let goTo = closing ? back : landing(w.output ? w.output.name : "");
    if (closing && w.output && modeScreens[w.output.name]) {
        const i = workspace.desktops.indexOf(space);
        goTo = workspace.desktops[i - 1] || workspace.desktops[i + 1] || back;
    }

    if (!closing) {
        if (s.origAllDesktops) w.onAllDesktops = true;
        else {
            const keep = s.origDesktops.filter(function (d) { return workspace.desktops.indexOf(d) !== -1; });
            w.desktops = keep.length ? keep : [back];
        }
    }
    // Everything else on the Space goes back where it came from (windows opened
    // while in the Space land on the original desktop).
    workspace.stackingOrder.forEach(function (x) {
        if (x === w || x.desktops.indexOf(space) === -1) return;
        const rest = x.desktops.filter(function (d) { return d !== space; });
        x.desktops = rest.length ? rest : [back];
    });
    relink();
    if (!quiet && workspace.currentDesktop === space) workspace.currentDesktop = goTo;
    workspace.removeDesktop(space);
    if (!closing && !quiet) workspace.activeWindow = w;
}

// Where to land after leaving a Space: another screen's pinned Space if one is
// in fullscreen, so its current app stays visible, else the normal desktop.
function landing(exceptName) {
    for (const n in pinned) {
        const st = state[key(pinned[n])];
        if (n !== exceptName && st && st.space) return st.space;
    }
    return baseDesktop();
}

// Remember (in Plasma's config, next to the saved panel modes) which windows we
// put on all desktops, so a reload of this script can put them back.
let lastFollowersKey = "";
function saveFollowers() {
    const ids = Object.keys(followers).sort();
    const k = JSON.stringify(ids);
    if (k === lastFollowersKey) return;
    lastFollowersKey = k;
    callDBus("org.kde.plasmashell", "/PlasmaShell", "org.kde.PlasmaShell", "evaluateScript",
        "var p=panels()[0];if(p){p.currentConfigGroup=['MacFullscreen'];p.writeConfig('followers'," + JSON.stringify(k) + ");}");
}

function restoreFollowers() {
    callDBus("org.kde.plasmashell", "/PlasmaShell", "org.kde.PlasmaShell", "evaluateScript",
        "var p=panels()[0];if(p){p.currentConfigGroup=['MacFullscreen'];print(p.readConfig('followers','[]'));}",
        function (out) {
            let ids = [];
            try { ids = JSON.parse(String(out || "[]")); } catch (e) { ids = []; }
            const base = baseDesktop();
            workspace.stackingOrder.forEach(function (x) {
                if (ids.indexOf(key(x)) !== -1 && x.onAllDesktops && !followers[key(x)]) x.desktops = [base];
            });
            saveFollowers();
        });
}

function nonSpace(ds) { return ds.filter(function (d) { return !isSpace(d); }); }

function relink() {
    if (!OWN_SPACE) return;
    const order = workspace.stackingOrder; // bottom -> top
    const spacesOf = {};                   // output name -> Spaces of its fullscreen windows
    const all = [];
    for (const k in state) {
        const st = state[k];
        if (!st.space || !st.win.output) continue;
        const n = st.win.output.name;
        (spacesOf[n] = spacesOf[n] || []).push(st.space);
        all.push(st.space);
    }
    // Keep valid pins; otherwise pin the top-most fullscreen window of that screen.
    const np = {};
    for (const n in pinned) {
        const w = pinned[n];
        if (state[key(w)] && state[key(w)].space && w.output && w.output.name === n) np[n] = w;
    }
    for (let i = order.length - 1; i >= 0; i--) {
        const w = order[i];
        if (state[key(w)] && state[key(w)].space && w.output && !np[w.output.name]) np[w.output.name] = w;
    }
    pinned = np;

    const base = baseDesktop();
    order.forEach(function (x) {
        const fk = key(x);
        if (followers[fk]) {
            // Currently on all desktops because of us: keep it there only while
            // its screen has no Spaces and other screens do.
            if (x.output && !spacesOf[x.output.name] && all.length) return;
            const saved = followers[fk].desktops.filter(function (d) { return workspace.desktops.indexOf(d) !== -1; });
            delete followers[fk];
            x.desktops = saved.length ? saved : [base];
            if (!movable(x) || !x.output) return;
        }
        if (!movable(x) || !x.output) return;
        const n = x.output.name;
        const others = all.filter(function (d) { return (spacesOf[n] || []).indexOf(d) === -1; });
        let desks;
        const st = state[key(x)];
        if (st && st.space) {
            desks = [st.space];
            if (pinned[n] === x) desks = desks.concat(others);
        } else if (!spacesOf[n]) {
            // Screen without fullscreen windows: its windows stay put while you move
            // between other screens' Spaces. "All desktops" (not a list of
            // desktops) so the slide animation leaves them still.
            desks = nonSpace(x.desktops);
            if (!desks.length) desks = [base];
            if (others.length) {
                followers[fk] = { win: x, desktops: desks };
                x.onAllDesktops = true;
                return;
            }
        } else {
            // Screen has fullscreen windows: normal windows stay on their own desktops.
            desks = nonSpace(x.desktops);
            if (!desks.length) desks = [base];
        }
        if (!sameDesktops(x.desktops, desks)) x.desktops = desks;
    });
    saveFollowers();
}

// After a KWin restart the Spaces we made are orphaned: fold them back.
function cleanupSpaces() {
    const base = baseDesktop();
    workspace.desktops.slice().forEach(function (d) {
        if (!isSpace(d)) return;
        workspace.stackingOrder.forEach(function (x) {
            if (x.desktops.indexOf(d) === -1) return;
            const rest = x.desktops.filter(function (o) { return o !== d; });
            x.desktops = rest.length ? rest : [base];
        });
        if (workspace.currentDesktop === d) workspace.currentDesktop = base;
        workspace.removeDesktop(d);
    });
}

// --- Windows -----------------------------------------------------------------
// Keep the window exactly covering its screen. KWin can shift it while the
// panels still reserve space (e.g. right after unmaximizing, or when the panel
// switches to auto-hide), and some apps answer a resize late, so re-check on
// every geometry/screen change and once more shortly after entering.
function differs(a, b) {
    // Fractional scaling makes apps round their size by up to ~1px; don't chase that.
    return Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 2 ||
           Math.abs(a.width - b.width) > 2 || Math.abs(a.height - b.height) > 2;
}

function fit(w) {
    const s = state[key(w)];
    if (!s || s.fitting || w.move || w.resize) return;
    const target = screenArea(w);
    if (!differs(w.frameGeometry, target)) return;
    s.fitting = true;
    w.frameGeometry = target;
    s.fitting = false;
}

// Like fit(), but for a window that ignored an earlier resize (e.g. it was on
// a hidden desktop): KWin treats a repeat of the same size as already pending,
// so ask for a 1px-smaller size first, then the real one.
function refit(w) {
    const s = state[key(w)];
    if (!s || s.fitting || w.move || w.resize) return;
    const target = screenArea(w);
    if (!differs(w.frameGeometry, target)) return;
    s.fitting = true;
    w.frameGeometry = { x: target.x, y: target.y, width: target.width, height: target.height - 1 };
    s.fitting = false;
    later(60, function () { fit(w); });
}

function later(ms, fn) {
    const t = new QTimer();
    t.singleShot = true;
    t.interval = ms;
    t.timeout.connect(fn);
    t.start();
}

function enable(w, switchTo) {
    const max = w.maximizeMode; // 0 none, 1 vertical, 2 horizontal, 3 full
    if (max) w.setMaximize(false, false);
    const s = { win: w, geo: Object.assign({}, w.frameGeometry), max: max };
    state[key(w)] = s;
    if (!connected[key(w)]) {
        connected[key(w)] = true;
        w.outputChanged.connect(function () { fit(w); relink(); update(); });
        w.frameGeometryChanged.connect(function () { fit(w); });
        w.minimizedChanged.connect(update);
    }
    if (OWN_SPACE) enterSpace(w, s, switchTo);
    w.frameGeometry = screenArea(w);
    later(150, function () { fit(w); });
    later(600, function () { fit(w); });
}

function disable(w, quiet) {
    const s = state[key(w)];
    if (!s) return;
    delete state[key(w)];
    if (s.space) leaveSpace(w, s, false, quiet);
    w.frameGeometry = s.geo;
    if (s.max) w.setMaximize(s.max === 1 || s.max === 3, s.max === 2 || s.max === 3);
}

// --- Fullscreen mode (per screen) ---------------------------------------------
function currentOutput() {
    const a = workspace.activeWindow;
    return (a && a.output) ? a.output : workspace.activeScreen;
}

function modeEnable(output) {
    modeScreens[output.name] = true;
    const active = workspace.activeWindow;
    const wins = workspace.stackingOrder.filter(function (w) {
        return eligible(w) && w.output === output && onCurrentDesktop(w) && !state[key(w)];
    });
    // Active window last, so we end up on its Space.
    wins.sort(function (a, b) { return (a === active) - (b === active); });
    wins.forEach(function (w, i) { enable(w, i === wins.length - 1); });
    relink();
}

function modeDisable(output) {
    delete modeScreens[output.name];
    const active = workspace.activeWindow;
    for (const k in state) {
        const w = state[k].win;
        if (w.output === output) disable(w, true);
    }
    relink();
    workspace.currentDesktop = landing(output.name);
    if (active && workspace.stackingOrder.indexOf(active) !== -1) workspace.activeWindow = active;
}

workspace.windowAdded.connect(function (w) {
    if (!w || !(w.normalWindow || w.dialog) || w.skipSwitcher || w.popupWindow) return; // e.g. Alt+Tab itself
    // Give the app a moment to map and settle (dialogs/transients are skipped).
    later(30, function () {
        if (workspace.stackingOrder.indexOf(w) === -1) return;
        if (!state[key(w)] && eligible(w) && modeScreens[w.output.name]) enable(w, true);
        relink();
        update();
    });
});

workspace.windowActivated.connect(function (w) {
    if (w && !isAppWindow(w)) return;
    if (w && state[key(w)] && w.output && pinned[w.output.name] !== w) {
        pinned[w.output.name] = w;
        relink();
    }
    update();
});
if (workspace.stackingOrderChanged) workspace.stackingOrderChanged.connect(update);
// Apps on a desktop you're not looking at may ignore a resize until shown, so
// re-fit the fullscreen windows of a Space when you arrive on it.
workspace.currentDesktopChanged.connect(function () {
    for (const k in state) {
        const w = state[k].win;
        if (w.desktops.indexOf(workspace.currentDesktop) !== -1) {
            refit(w);
            later(300, function () { refit(w); });
        }
    }
    update();
});
workspace.windowRemoved.connect(function (w) {
    if (w && !state[key(w)] && !followers[key(w)] && !isAppWindow(w)) return; // e.g. Alt+Tab closing
    const s = state[key(w)];
    delete state[key(w)];
    delete connected[key(w)];
    delete followers[key(w)];
    if (s && s.space) leaveSpace(w, s, true, false); // closing the app closes its Space
    relink();
    update();
});

function toggleWindow() {
    const w = workspace.activeWindow;
    if (!w || !w.normalWindow || w.fullScreen) return;
    if (state[key(w)]) disable(w, false); else enable(w, true);
    relink();
    update();
}

function toggleMode() {
    const o = currentOutput();
    if (!o) return;
    if (modeScreens[o.name]) modeDisable(o); else modeEnable(o);
    update();
}

registerShortcut(
    "Mac Fullscreen Toggle",
    "Mac-style fullscreen (fill screen, hide panels, keep app toolbars)",
    "Ctrl+Alt+F",
    function () { if (ALL_WINDOWS) toggleMode(); else toggleWindow(); }
);

registerShortcut(
    "Mac Fullscreen Toggle Window",
    "Mac-style fullscreen: focused window only",
    "",
    toggleWindow
);

// Clean up after a previous run (e.g. KWin restart): orphaned Spaces and
// panels left auto-hidden.
cleanupSpaces();
restoreFollowers();
setPanels([]);
