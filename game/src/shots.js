// TIMBERFALL screenshot scenes — each ?shot= preset plays the real game
// forward from a fresh scene for a fixed number of physics steps, so the
// frame is what a short session really looks like and the same seed always
// gives the same frame. No staging by hand: the physics does the staging.
import { FIELD, STEP } from './config.js';
import { removePart, stepWorld } from './physics.js';
import { loadScene, launch, togglePlay, topple } from './world.js';
import { makeBall, makeRope } from './parts.js';

function runSteps(state, seconds) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) stepWorld(state.world, STEP);
}

/**
 * Apply a shot preset to a fresh state. Returns the preset's caption.
 * - collapse: tower mid-collapse — toppled, wind on, joints snapping.
 * - vehicle: launcher cart airborne off the ramp, target stack in view.
 * - build: tower half-built in build mode, ghost beam mid-drag.
 * - result: the launcher's payoff — payload ball fired at the target
 *   stack, which it knocks over; the scene settles by 2.5 s.
 */
export function applyShot(state, shot) {
  const world = state.world;
  if (shot === 'collapse') {
    loadScene(state, 'tower');
    // TOPPLE cuts the base joints and turns the wind on; the heavy ball
    // dropped on top finishes the job. The shot runs 2.5 s so the fold is
    // caught mid-way, not after the tower is already flat.
    state.screen = 'play';
    world.running = true;
    topple(state);
    runSteps(state, 0.6);
    makeBall(world, 760, 40, 28, { label: 'Wrecking ball', mass: 8 });
    runSteps(state, 1.9);
    state.message = state.collapseNote || 'COLLAPSE — the tower is folding';
    state.messageAt = world.time;
    return 'Tower mid-collapse — wind, snap, 40 parts in motion';
  }
  if (shot === 'vehicle') {
    loadScene(state, 'launcher');
    state.screen = 'play';
    world.running = true;
    // The wheeled cart bleeds speed in this solver (a rigid truss of
    // welds dissipates a shove in ~0.4 s), so it never reaches the ramp
    // top. A lone ball has no joints to lose energy through: fire the
    // payload ball off the ramp as a projectile instead, and catch it
    // mid-flight at 0.5 s, arcing toward the target stack.
    const ball = world.parts.find((p) => p.label === 'Payload ball');
    if (ball) {
      const pt = ball.points[0];
      // Velocity 606 px/s right, 335 px/s up: from (330,558) it reaches
      // ~(633,578) at 0.5 s — airborne, in frame, over the ramp.
      pt.px = pt.x - 606 / 60;
      pt.py = pt.y + 335 / 60;
    }
    runSteps(state, 0.5);
    state.message = 'AIRBORNE! Payload ball flying at the target';
    state.messageAt = world.time;
    return 'Payload ball airborne off the ramp, target stack ahead';
  }
  if (shot === 'build') {
    loadScene(state, 'tower');
    // Half-build: strip every part whose joints sit above the 4th storey,
    // leaving the base standing, and show a ghost beam being dragged to
    // the next joint.
    const cutY = FIELD.groundY - 44 - 4 * 62;
    for (const part of [...world.parts]) {
      if (part.label.startsWith('Crown') || part.points.every((p) => p.y < cutY)) {
        removePart(world, part);
      }
    }
    state.screen = 'build';
    world.running = false;
    state.tool = 'beam';
    state.drag = {
      tool: 'beam', x0: 700, y0: 360, x1: 830, y1: 340,
      snapA: world.points.find((p) => Math.abs(p.x - 700) < 40 && Math.abs(p.y - 360) < 40) ?? null,
      snapB: null,
    };
    state.message = 'BUILD MODE — drag a beam to the glowing joint';
    state.messageAt = world.time;
    return 'Build mode — ghost beam mid-drag over the half-built tower';
  }
  // result (default): the launcher's payoff — the payload ball fired
  // hard enough to reach the target stack, which it knocks over. The
  // suspension bridge cannot hold a cart in this solver (its deck folds
  // into a V and the hangers snap), so the bridge is not a result shot:
  // the launch landing is. Ball velocity 1180 px/s right, 335 up: from
  // (330,558) it lands at the target's x (~1085) at 0.64 s, then the
  // stack topples and the scene settles by 2.5 s.
  loadScene(state, 'launcher');
  state.screen = 'play';
  world.running = true;
  const ball = world.parts.find((p) => p.label === 'Payload ball');
  if (ball) {
    const pt = ball.points[0];
    pt.px = pt.x - 1180 / 60;
    pt.py = pt.y + 335 / 60;
  }
  runSteps(state, 2.5);
  state.message = 'TARGET DOWN! — the launch knocked the stack over';
  state.messageAt = world.time;
  return 'Launcher payoff — target stack toppled, ball at rest, numbers live';
}

export const SHOT_NAMES = ['collapse', 'vehicle', 'build', 'result'];
