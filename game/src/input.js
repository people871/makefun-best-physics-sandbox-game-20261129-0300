// TIMBERFALL input — mouse drag-to-build on the canvas, hotkeys, and the
// toolbar buttons. Placement snaps beam/rope/spring ends to nearby joints so
// structures actually connect instead of floating past each other.
import { FIELD, TOOLS, VIEW } from './config.js';
import { makeAnchor, makeBall, makeBeam, makeBox, makePlank, makeRope, makeSpring, makeWheel, nearestPoint, weld } from './parts.js';
import { removePart } from './physics.js';
import { cycleScene, launch, loadScene, resetScene, setTool, togglePlay, topple } from './world.js';
import { allButtons } from './render.js';
import { blip, snapSound } from './audio.js';

function canvasPos(evt, canvas) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((evt.clientX - r.left) / r.width) * VIEW.width,
    y: ((evt.clientY - r.top) / r.height) * VIEW.height,
  };
}

function partAt(state, x, y, radius = 18) {
  let best = null;
  let bestD = radius;
  for (const part of state.world.parts) {
    for (const p of part.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = part; }
    }
    for (const c of part.circles) {
      const d = Math.hypot(c.point.x - x, c.point.y - y) - c.r;
      if (d < bestD) { bestD = d; best = part; }
    }
  }
  return best;
}

function inField(x, y) {
  return x > FIELD.left + 4 && x < FIELD.right - 4 && y > FIELD.top + 4 && y < FIELD.groundY - 4;
}

/** Commit the drag the player just finished into a real part. */
function commitDrag(state) {
  const d = state.drag;
  if (!d) return;
  const world = state.world;
  const len = Math.hypot(d.x1 - d.x0, d.y1 - d.y0);
  const a = d.snapA;
  const b = d.snapB;
  let part = null;
  switch (d.tool) {
    case 'beam':
      if (len < 12) break;
      part = makeBeam(world, a ? a.x : d.x0, a ? a.y : d.y0, b ? b.x : d.x1, b ? b.y : d.y1);
      break;
    case 'plank':
      if (len < 24) break;
      part = makePlank(world, (d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, len, Math.atan2(d.y1 - d.y0, d.x1 - d.x0));
      break;
    case 'rope':
      if (len < 20) break;
      part = makeRope(world, a ? a.x : d.x0, a ? a.y : d.y0, b ? b.x : d.x1, b ? b.y : d.y1);
      break;
    case 'spring':
      if (len < 20) break;
      part = makeSpring(world, a ? a.x : d.x0, a ? a.y : d.y0, b ? b.x : d.x1, b ? b.y : d.y1);
      break;
    default:
      break;
  }
  if (part) {
    // Weld snapped ends to the joints they landed on, so the new part
    // hangs from the structure instead of sliding off it.
    if (a && part.points[0]) weld(world, part, part.points[0], a);
    if (b && part.points[part.points.length - 1]) weld(world, part, part.points[part.points.length - 1], b);
    blip(state, 660);
  }
  state.drag = null;
}

function placeClick(state, x, y) {
  const world = state.world;
  const snap = nearestPoint(world, x, y, 26);
  switch (state.tool) {
    case 'box':
      makeBox(world, x, y, 44);
      blip(state, 520);
      break;
    case 'ball':
      makeBall(world, x, y, 20);
      blip(state, 420);
      break;
    case 'wheel':
      makeWheel(world, x, y, 22);
      blip(state, 480);
      break;
    case 'anchor':
      makeAnchor(world, x, y);
      blip(state, 760);
      break;
    case 'erase': {
      const part = partAt(state, x, y, 26);
      if (part) { removePart(world, part); snapSound(state); }
      break;
    }
    case 'grab': {
      const part = partAt(state, x, y, 30);
      if (part) state.drag = { tool: 'grab', part, x0: x, y0: y, x1: x, y1: y, snapA: null, snapB: null };
      break;
    }
    default:
      break;
  }
  if (snap && (state.tool === 'box' || state.tool === 'ball' || state.tool === 'wheel')) {
    // A dropped part that lands almost exactly on a joint gets welded to
    // it, so crates can sit on a plank and ride it. Only when it is
    // already touching (gap < 10 px): a rest-0 weld across a wide gap
    // would yank both parts on the first frame.
    const placed = world.parts[world.parts.length - 1];
    if (placed && placed.points[0] && Math.hypot(placed.points[0].x - snap.x, placed.points[0].y - snap.y) < 10) {
      weld(world, placed, placed.points[0], snap);
    }
  }
}

function handleButton(state, id) {
  const world = state.world;
  if (id.startsWith('scene:')) { loadScene(state, id.slice(6)); return true; }
  if (id.startsWith('tool:')) { setTool(state, id.slice(5)); return true; }
  switch (id) {
    case 'play': togglePlay(state); return true;
    case 'topple': topple(state); return true;
    case 'launch': launch(state); return true;
    case 'gravity':
      world.gravityOn = !world.gravityOn;
      state.message = world.gravityOn ? 'Gravity back ON — everything remembers its weight' : 'ZERO-G! Parts float — wind is your only friend now';
      state.messageAt = world.time;
      return true;
    case 'wind':
      world.wind = world.wind === 0 ? 0.7 : world.wind > 0 ? -0.7 : 0;
      state.message = world.wind === 0 ? 'Wind calm' : world.wind > 0 ? 'Wind blowing → (east)' : 'Wind blowing ← (west)';
      state.messageAt = world.time;
      return true;
    case 'reset': resetScene(state); return true;
    default: return false;
  }
}

export function bindInput(canvas, state) {
  canvas.addEventListener('mousedown', (evt) => {
    const { x, y } = canvasPos(evt, canvas);
    if (state.screen === 'title') {
      // Title screen: click a scene card, or anywhere to start.
      const idx = Math.floor((x - 290) / 240);
      if (y > 330 && y < 440 && idx >= 0 && idx < 3) loadScene(state, ['tower', 'bridge', 'launcher'][idx]);
      else loadScene(state, state.sceneId);
      return;
    }
    // Toolbar / control buttons first.
    for (const b of allButtons(state)) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        handleButton(state, b.id);
        return;
      }
    }
    if (!inField(x, y)) return;
    state.hoverPart = partAt(state, x, y, 26);
    if (state.tool === 'erase') { placeClick(state, x, y); state.drag = { tool: 'erase', x0: x, y0: y, x1: x, y1: y, snapA: null, snapB: null }; return; }
    if (state.tool === 'grab') { placeClick(state, x, y); return; }
    if (state.tool === 'box' || state.tool === 'ball' || state.tool === 'wheel' || state.tool === 'anchor') {
      placeClick(state, x, y);
      return;
    }
    // Drag tools: beam / plank / rope / spring.
    state.drag = {
      tool: state.tool, x0: x, y0: y, x1: x, y1: y,
      snapA: nearestPoint(state.world, x, y, 26),
      snapB: null,
    };
  });

  canvas.addEventListener('mousemove', (evt) => {
    const { x, y } = canvasPos(evt, canvas);
    state.hover = { x, y };
    const d = state.drag;
    if (!d) {
      state.hoverPart = inField(x, y) ? partAt(state, x, y, 26) : null;
      return;
    }
    d.x1 = x;
    d.y1 = y;
    if (d.tool === 'grab' && d.part) {
      // Shove the grabbed part: drag its nearest joint toward the cursor.
      let joint = d.part.points[0];
      let best = Infinity;
      for (const p of d.part.points) {
        const dist = Math.hypot(p.x - d.x0, p.y - d.y0);
        if (dist < best) { best = dist; joint = p; }
      }
      joint.x = x;
      joint.y = y;
      joint.px = x - (x - d.x0) * 0.2;
      joint.py = y - (y - d.y0) * 0.2;
      d.x0 = x;
      d.y0 = y;
      return;
    }
    if (d.tool === 'erase') {
      const part = partAt(state, x, y, 26);
      if (part) removePart(state.world, part);
      return;
    }
    d.snapB = nearestPoint(state.world, x, y, 26);
  });

  canvas.addEventListener('mouseup', () => {
    if (state.drag && state.drag.tool !== 'grab' && state.drag.tool !== 'erase') commitDrag(state);
    state.drag = null;
  });
  canvas.addEventListener('mouseleave', () => {
    if (state.drag && state.drag.tool !== 'grab' && state.drag.tool !== 'erase') commitDrag(state);
    state.drag = null;
  });

  window.addEventListener('keydown', (evt) => {
    if (evt.repeat) return;
    const k = evt.key.toLowerCase();
    const tool = TOOLS.find((t) => t.key === k);
    if (tool) { setTool(state, tool.id); return; }
    switch (k) {
      case ' ': evt.preventDefault(); togglePlay(state); break;
      case 't': topple(state); break;
      case 'l': launch(state); break;
      case 'g':
        state.world.gravityOn = !state.world.gravityOn;
        state.message = state.world.gravityOn ? 'Gravity ON' : 'ZERO-G!';
        state.messageAt = state.world.time;
        break;
      case 'w': {
        const w = state.world;
        w.wind = w.wind === 0 ? 0.7 : w.wind > 0 ? -0.7 : 0;
        break;
      }
      case 'r': resetScene(state); break;
      case 'm': state.muted = !state.muted; break;
      case 'c': cycleScene(state); break;
      case 'escape':
        if (state.screen !== 'title') state.screen = 'title';
        break;
      default: break;
    }
  });
}
