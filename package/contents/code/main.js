// Mac-style Fullscreen for KWin (Plasma 6)
// https://github.com/do4Mother/kwin-mac-fullscreen
//
// Ctrl+Alt+F toggles a window between its normal size and "Mac fullscreen":
// the window covers the whole screen but stays a normal window, so apps keep
// their own tabs, address bars and toolbars (unlike real fullscreen, which
// hides them). While such a window is the front window on its screen, every
// panel on that screen (top, bottom or side) is switched to auto-hide, so
// hovering the screen edge reveals it like the macOS menu bar. Working on
// another monitor doesn't bring them back; raising another window on that
// screen, or toggling off, puts the panels back to how they were.

const HIDE_PANELS = readConfig("HidePanels", true);

const state = {}; // internalId -> { win, geo, max }
const connected = {}; // internalId -> true once outputChanged is hooked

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
        if (!w.normalWindow || w.minimized || !w.output || !onCurrentDesktop(w)) continue;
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

// --- Windows -----------------------------------------------------------------
function onOutputChanged(w) {
    const s = state[key(w)];
    if (!s || s.refitting) return;
    // Window was moved to another screen: fill that one instead.
    s.refitting = true;
    w.frameGeometry = screenArea(w);
    s.refitting = false;
    update();
}

function enable(w) {
    const max = w.maximizeMode; // 0 none, 1 vertical, 2 horizontal, 3 full
    if (max) w.setMaximize(false, false);
    const s = { win: w, geo: Object.assign({}, w.frameGeometry), max: max };
    state[key(w)] = s;
    if (!connected[key(w)]) {
        connected[key(w)] = true;
        w.outputChanged.connect(function () { onOutputChanged(w); });
        w.minimizedChanged.connect(update);
    }
    w.frameGeometry = screenArea(w);
}

function disable(w) {
    const s = state[key(w)];
    if (!s) return;
    delete state[key(w)];
    w.frameGeometry = s.geo;
    if (s.max) w.setMaximize(s.max === 1 || s.max === 3, s.max === 2 || s.max === 3);
}

workspace.windowActivated.connect(update);
if (workspace.stackingOrderChanged) workspace.stackingOrderChanged.connect(update);
workspace.currentDesktopChanged.connect(update);
workspace.windowRemoved.connect(function (w) {
    delete state[key(w)];
    delete connected[key(w)];
    update();
});

registerShortcut(
    "Mac Fullscreen Toggle",
    "Mac-style fullscreen (fill screen, hide panels, keep app toolbars)",
    "Ctrl+Alt+F",
    function () {
        const w = workspace.activeWindow;
        if (!w || !w.normalWindow || w.fullScreen) return;
        if (state[key(w)]) disable(w); else enable(w);
        update();
    }
);

// Restore any panels left auto-hidden by a previous run (e.g. KWin restart).
setPanels([]);
