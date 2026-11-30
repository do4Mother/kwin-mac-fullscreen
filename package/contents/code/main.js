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
const OWN_SPACE = readConfig("OwnSpace", true);
const SPACE_PREFIX = "\u26F6 "; // "⛶ " marks desktops this script created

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

// --- Spaces (one virtual desktop per Mac-fullscreen window) -----------------
// KWin's virtual desktops span every monitor, while macOS gives each display
// its own Spaces. So windows on the *other* monitors join the new Space too,
// and only the fullscreen window's screen visibly changes.

function isSpace(d) { return d && d.name.indexOf(SPACE_PREFIX) === 0; }

function movable(x) {
    return (x.normalWindow || x.dialog) && !x.onAllDesktops && !x.skipTaskbar;
}

function enterSpace(w, s) {
    const cur = workspace.currentDesktop;
    s.origDesktop = cur;
    s.origDesktops = w.desktops.slice();
    s.origAllDesktops = w.onAllDesktops;

    const pos = workspace.desktops.indexOf(cur) + 1;
    const name = SPACE_PREFIX + (w.resourceClass || w.caption || "Fullscreen");
    workspace.createDesktop(pos, name);
    const space = workspace.desktops[pos];
    if (!space) return;
    s.space = space;

    // Windows on other screens follow into the Space so those monitors stay put.
    workspace.stackingOrder.forEach(function (x) {
        if (x === w || !movable(x) || !x.output || x.output === w.output) return;
        if (x.desktops.indexOf(cur) === -1) return;
        x.desktops = x.desktops.concat([space]);
    });

    w.desktops = [space];
    workspace.currentDesktop = space; // KWin's desktop-switch effect animates this
    workspace.activeWindow = w;
}

function leaveSpace(w, s, closing) {
    const space = s.space;
    if (!space) return;
    s.space = null;
    let back = s.origDesktop;
    if (workspace.desktops.indexOf(back) === -1) back = workspace.desktops[0];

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
    if (workspace.currentDesktop === space) workspace.currentDesktop = back;
    workspace.removeDesktop(space);
    if (!closing) workspace.activeWindow = w;
}

// After a KWin restart the Spaces we made are orphaned: fold them back.
function cleanupSpaces() {
    workspace.desktops.slice().forEach(function (d) {
        if (!isSpace(d)) return;
        const i = workspace.desktops.indexOf(d);
        const back = workspace.desktops[i > 0 ? i - 1 : 1] || workspace.desktops[0];
        workspace.stackingOrder.forEach(function (x) {
            if (x.desktops.indexOf(d) === -1) return;
            const rest = x.desktops.filter(function (o) { return o !== d; });
            x.desktops = rest.length ? rest : [back];
        });
        if (workspace.currentDesktop === d) workspace.currentDesktop = back;
        workspace.removeDesktop(d);
    });
}

// --- Windows -----------------------------------------------------------------
// Keep the window exactly covering its screen. KWin can shift it while the
// panels still reserve space (e.g. right after unmaximizing, or when the panel
// switches to auto-hide), and some apps answer a resize late, so re-check on
// every geometry/screen change and once more shortly after entering.
function differs(a, b) {
    return Math.abs(a.x - b.x) > 0.5 || Math.abs(a.y - b.y) > 0.5 ||
           Math.abs(a.width - b.width) > 0.5 || Math.abs(a.height - b.height) > 0.5;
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

function fitLater(w, ms) {
    const t = new QTimer();
    t.singleShot = true;
    t.interval = ms;
    t.timeout.connect(function () { fit(w); });
    t.start();
}

function enable(w) {
    const max = w.maximizeMode; // 0 none, 1 vertical, 2 horizontal, 3 full
    if (max) w.setMaximize(false, false);
    const s = { win: w, geo: Object.assign({}, w.frameGeometry), max: max };
    state[key(w)] = s;
    if (!connected[key(w)]) {
        connected[key(w)] = true;
        w.outputChanged.connect(function () { fit(w); update(); });
        w.frameGeometryChanged.connect(function () { fit(w); });
        w.minimizedChanged.connect(update);
    }
    if (OWN_SPACE) enterSpace(w, s);
    w.frameGeometry = screenArea(w);
    fitLater(w, 150);
    fitLater(w, 600);
}

function disable(w) {
    const s = state[key(w)];
    if (!s) return;
    delete state[key(w)];
    if (s.space) leaveSpace(w, s, false);
    w.frameGeometry = s.geo;
    if (s.max) w.setMaximize(s.max === 1 || s.max === 3, s.max === 2 || s.max === 3);
}

workspace.windowActivated.connect(update);
if (workspace.stackingOrderChanged) workspace.stackingOrderChanged.connect(update);
workspace.currentDesktopChanged.connect(update);
workspace.windowRemoved.connect(function (w) {
    const s = state[key(w)];
    delete state[key(w)];
    delete connected[key(w)];
    if (s && s.space) leaveSpace(w, s, true); // closing the app closes its Space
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

// Clean up after a previous run (e.g. KWin restart): orphaned Spaces and
// panels left auto-hidden.
cleanupSpaces();
setPanels([]);
