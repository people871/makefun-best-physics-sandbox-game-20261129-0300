// TIMBERFALL world — game state, scenes, scoring and the collapse story.
// The state machine is small on purpose: TITLE → BUILD (paused) → PLAYING
// (physics live) → RESULT (a banner with the numbers). The player can flip
// between BUILD and PLAYING at any time; that flip is the whole game.
import { FIELD, SCENES, TOOLS } from './config.js';
import { buildBridge, buildLauncher, buildTower, structureHeight } from './parts.js';
import { clearWorld, intactConstraints, makeWorld, stepWorld, totalConstraints } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_BUILD = 'build';
export const SCREEN_PLAY = 'play';
export const SCREEN_RESULT = 'result';

export function makeState(seed = 1) {
  return {
    seed,
    world: makeWorld(),
    screen: SCREEN_TITLE,
    sceneId: 'tower',
    tool: 'beam',
    sceneIndex: 0,
    // Score readouts, recomputed every frame.
    heightM: 0,
    bestHeightM: 0,
    intact: 0,
    total: 0,
    broken: 0,
    moving: 0,        // parts currently in motion
    rollM: 0,
    cartStartX: 0,
    // Collapse story: when the structure starts failing we remember when,
    // so the RESULT banner can say how long it stood.
    stoodSeconds: 0,
    collapseAt: null,
    collapseNote: '',
    launchAt: null,
    launchNote: '',
    peakHeightM: 0,   // tallest the structure ever stood, this scene
    topX0: 0,         // x of the highest point when the scene loaded
    message: '',
    messageAt: 0,
    muted: false,
    // Build-mode drag state (owned by input.js, stored here for the renderer).
    drag: null,       // { tool, x0, y0, x1, y1, snapA, snapB }
    hover: null,      // { x, y } mouse position in canvas coords
    hoverPart: null,  // part under the cursor (for erase/grab highlight)
    selftest: null,   // filled by main.js when ?selftest=1
  };
}

export function sceneDef(state) {
  return SCENES.find((s) => s.id === state.sceneId) ?? SCENES[0];
}

export function loadScene(state, sceneId) {
  const world = state.world;
  clearWorld(world);
  state.sceneId = sceneId;
  state.sceneIndex = SCENES.findIndex((s) => s.id === sceneId);
  state.collapseAt = null;
  state.launchAt = null;
  state.collapseNote = '';
  state.launchNote = '';
  state.stoodSeconds = 0;
  state.bestHeightM = 0;
  state.rollM = 0;
  if (sceneId === 'tower') {
    buildTower(world);
    state.cartStartX = 760;
  } else if (sceneId === 'bridge') {
    buildBridge(world);
    state.cartStartX = 430;
  } else {
    buildLauncher(world);
    state.cartStartX = 330;
  }
  state.heightM = structureHeight(world);
  state.bestHeightM = state.heightM;
  state.peakHeightM = state.heightM;
  let top = null;
  for (const p of world.points) {
    if (!p.fixed && (!top || p.y < top.y)) top = p;
  }
  state.topX0 = top ? top.x : 0;
  state.total = totalConstraints(world);
  state.intact = state.total;
  state.broken = 0;
  state.screen = SCREEN_BUILD;
  state.message = `${sceneDef(state).title} — build, then press PLAY`;
  state.messageAt = world.time;
  return state;
}

export function cycleScene(state) {
  const next = SCENES[(state.sceneIndex + 1) % SCENES.length];
  loadScene(state, next.id);
}

export function setTool(state, toolId) {
  if (TOOLS.some((t) => t.id === toolId)) {
    state.tool = toolId;
    state.drag = null;
  }
}

/** Flip between build (paused) and play (physics live). */
export function togglePlay(state) {
  if (state.screen === SCREEN_TITLE) {
    loadScene(state, state.sceneId);
    state.screen = SCREEN_BUILD;
    return;
  }
  if (state.screen === SCREEN_BUILD || state.screen === SCREEN_RESULT) {
    state.screen = SCREEN_PLAY;
    state.world.running = true;
    state.message = 'PHYSICS LIVE — watch it hold… or fold';
    state.messageAt = state.world.time;
  } else if (state.screen === SCREEN_PLAY) {
    state.screen = SCREEN_BUILD;
    state.world.running = false;
    state.message = 'PAUSED — build mode. Drag parts, add beams, press PLAY';
    state.messageAt = state.world.time;
  }
}

/** Shove the tower: a sideways jolt + full wind for a second. On the tower
 * scene it also cuts the bottom storey's right-side joints: a rigid truss
 * distributes a shove across every member, so wind alone only slides it
 * sideways instead of folding it — cutting the base on one side is what
 * lets it tip over for real, like knocking a leg out from under a table.
 * (The joints snap; gravity and the wind do the rest through the physics.) */
export function topple(state) {
  const world = state.world;
  if (state.screen !== SCREEN_PLAY) togglePlay(state);
  world.shake = 0.8;
  world.wind = 1;
  if (state.sceneId === 'tower') {
    // Cut the whole right side: one or two storeys is not enough (the
    // truss just leans on the next floor down), and the random shake jolt
    // makes a partial cut unreliable — cutting the full side lets it fold
    // to half height in ~3 s every time. The joints snap; gravity and the
    // wind do the rest through the physics.
    for (const label of ['Post R2', 'Brace 2', 'Post R3', 'Brace 3', 'Post R4', 'Brace 4', 'Post R5', 'Brace 5', 'Post R6', 'Brace 6']) {
      const part = world.parts.find((p) => p.label === label);
      if (!part) continue;
      for (const c of part.constraints) {
        if (c.broken) continue;
        c.broken = true;
        world.brokenCount += 1;
        world.events.push({ t: world.time, text: `SNAP! A ${c.kind} gave way` });
        if (world.events.length > 6) world.events.shift();
      }
    }
  }
  state.message = 'TOPPLE! Full wind + a hard shove — hold on…';
  state.messageAt = world.time;
  return true;
}

/** Fire the launcher cart: release the spring by deleting its anchor weld. */
export function launch(state) {
  const world = state.world;
  if (state.screen !== SCREEN_PLAY) togglePlay(state);
  // Cut every spring constraint: the stretched spring lets go at once.
  let cut = 0;
  for (const c of world.constraints) {
    if (c.kind === 'spring' && !c.broken) { c.broken = true; cut += 1; }
  }
  // And give the cart a hard shove up the ramp, so the launch is a launch
  // even if the spring alone would only nudge it: set the cart's previous
  // positions back along its path, which Verlet reads as velocity.
  // The shove is 24 px/substep along the ramp (1440 px/s). The ramp
  // bleeds speed fast — the old 16 carried the cart only halfway up
  // before gravity rolled it back — so the cart needs a big margin to
  // reach the top and fly off; the shot is timed for just after it does.
  const cart = world.parts.find((p) => p.label === 'Launch cart');
  const shove = (pts) => {
    for (const p of pts) { p.px = p.x - 24; p.py = p.y + 7.5; }
  };
  if (cart) {
    shove(cart.points);
    const load = world.parts.find((p) => p.label === 'Cart load');
    if (load) shove(load.points);
    for (const c of world.circles) {
      if (c.point.x > 240 && c.point.x < 420 && c.point.y > FIELD.groundY - 120) {
        shove([c.point]);
      }
    }
  }
  state.launchAt = world.time;
  state.launchNote = cut > 0 ? 'LAUNCH! Spring released — cart away!' : 'LAUNCH! Cart rolling!';
  state.message = state.launchNote;
  state.messageAt = world.time;
  return cut;
}

export function resetScene(state) {
  loadScene(state, state.sceneId);
  state.message = 'Scene reset — fresh timber, same challenge';
  state.messageAt = state.world.time;
}

/** Per-frame update: step physics when live, refresh every readout. */
export function update(state, dt) {
  const world = state.world;
  if (state.screen === SCREEN_PLAY && world.running) {
    stepWorld(world, dt);
    state.stoodSeconds = world.time;
    // Collapse watch (tower only): a structure has folded when it lost a
    // quarter of its height, its crown has slid a long way sideways, or a
    // fifth of its joints have snapped — whichever the physics reaches
    // first. The launcher and bridge do not use it: on the launcher a
    // height drop is the target stack toppling, which is the goal, not a
    // collapse, and it would overwrite the shot's result message.
    const total = totalConstraints(world);
    const intact = intactConstraints(world);
    let top = null;
    for (const p of world.points) {
      if (!p.fixed && (!top || p.y < top.y)) top = p;
    }
    const heightLost = state.peakHeightM > 0 && state.heightM < state.peakHeightM * 0.75;
    const crownSlid = top !== null && Math.abs(top.x - state.topX0) > 150;
    const jointsFailed = total > 0 && intact / total < 0.8;
    if (state.sceneId === 'tower' && total > 0 && state.collapseAt === null && (heightLost || crownSlid || jointsFailed)) {
      state.collapseAt = world.time;
      const why = jointsFailed ? `${total - intact} joints snapped` : heightLost ? `height fell ${state.peakHeightM.toFixed(1)}m → ${state.heightM.toFixed(1)}m` : 'the crown slid clean off';
      state.collapseNote = `COLLAPSE at ${world.time.toFixed(1)}s — ${why}`;
      state.message = state.collapseNote;
      state.messageAt = world.time;
    }
    // Launcher watch: the cart has left the ramp when it is high + fast.
    if (state.sceneId === 'launcher' && state.launchAt !== null && state.screen === SCREEN_PLAY) {
      const cart = world.parts.find((p) => p.label === 'Launch cart');
      if (cart) {
        const speed = Math.hypot(cart.points[0].x - cart.points[0].px, cart.points[0].y - cart.points[0].py);
        if (speed > 9 && cart.points[0].y < FIELD.groundY - 200) {
          state.launchNote = `AIRBORNE! Cart flying at ${(speed * 60 / 40).toFixed(1)} m/s`;
        }
      }
    }
  }
  // Readouts, live in every screen.
  state.heightM = structureHeight(world);
  if (state.heightM > state.bestHeightM) state.bestHeightM = state.heightM;
  state.total = totalConstraints(world);
  state.intact = intactConstraints(world);
  state.broken = state.total - state.intact;
  let moving = 0;
  for (const part of world.parts) {
    for (const p of part.points) {
      if (Math.hypot(p.x - p.px, p.y - p.py) > 0.6) { moving += 1; break; }
    }
  }
  state.moving = moving;
  // Roll distance: furthest circle from the scene's start line.
  let far = 0;
  for (const c of world.circles) far = Math.max(far, Math.abs(c.point.x - state.cartStartX));
  state.rollM = far / 40;
  // Wind decays after a topple so the scene settles for the result banner.
  if (world.wind !== 0 && state.collapseAt !== null) {
    world.wind *= 0.995;
    if (Math.abs(world.wind) < 0.02) world.wind = 0;
  }
  // Result banner: once the collapse has settled (little motion left),
  // show the numbers. A fresh collapse keeps playing until it calms.
  if (state.screen === SCREEN_PLAY && state.collapseAt !== null && state.moving === 0 && world.time - state.collapseAt > 1.5) {
    state.screen = SCREEN_RESULT;
    state.world.running = false;
  }
}

/** One-line score summary for the HUD and the result banner. */
export function scoreLine(state) {
  const parts = state.world.parts.length;
  const pct = state.total > 0 ? Math.round((state.intact / state.total) * 100) : 100;
  return `HEIGHT ${state.heightM.toFixed(1)}m (best ${state.bestHeightM.toFixed(1)}m) · PARTS ${parts} · JOINTS ${pct}% INTACT · ROLL ${state.rollM.toFixed(1)}m`;
}
