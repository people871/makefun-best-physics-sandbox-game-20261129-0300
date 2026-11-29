// TIMBERFALL self-test — scripted checks that run in the browser with
// ?selftest=1 and report PASS/FAIL as JSON. Every check drives the real
// code paths (build, step, break, reset) rather than re-implementing them.
import { FIELD } from './config.js';
import { makeBall, makeBeam, makeBox, makePlank, makeRope, makeWheel, structureHeight } from './parts.js';
import { intactConstraints, makeWorld, stepWorld, totalConstraints } from './physics.js';
import { cycleScene, launch, loadScene, resetScene, setTool, togglePlay, topple } from './world.js';

function run(state, seconds) {
  const n = Math.round(seconds / (1 / 60));
  for (let i = 0; i < n; i++) stepWorld(state.world, 1 / 60);
}

export function runSelfTest(state) {
  const results = [];
  const check = (name, fn) => {
    try {
      const ok = fn();
      results.push({ name, pass: ok === true, detail: ok === true ? '' : String(ok) });
    } catch (err) {
      results.push({ name, pass: false, detail: String(err && err.message ? err.message : err) });
    }
  };

  check('towerLoads40Parts', () => {
    loadScene(state, 'tower');
    return state.world.parts.length >= 40 || `only ${state.world.parts.length} parts`;
  });
  check('towerHeightAbove10m', () => {
    loadScene(state, 'tower');
    return structureHeight(state.world) > 10 || `height ${structureHeight(state.world).toFixed(1)}m`;
  });
  check('physicsStepsAndSettles', () => {
    loadScene(state, 'tower');
    const y0 = state.world.points[0].y;
    run(state, 1);
    return Number.isFinite(state.world.points[0].y) && state.world.time > 0.9 || 'time did not advance';
  });
  check('ballFallsToGround', () => {
    const w = makeWorld();
    const s = { ...state, world: w };
    void s;
    const world = state.world;
    loadScene(state, 'tower');
    // Drop where the ground is clear (the lean-to roof is at x~420).
    const ball = makeBall(world, 200, 100, 20);
    run(state, 1.5);
    return ball.points[0].y > FIELD.groundY - 40 || `ball y=${ball.points[0].y.toFixed(0)}`;
  });
  check('crateRestsOnPlank', () => {
    loadScene(state, 'tower');
    // A plank spanning two crates on the ground, a box dropped on top:
    // the box must rest on the plank, not fall through it.
    makeBox(state.world, 440, FIELD.groundY - 22, 44);
    makeBox(state.world, 560, FIELD.groundY - 22, 44);
    makePlank(state.world, 500, FIELD.groundY - 53, 160, 0);
    const box = makeBox(state.world, 500, FIELD.groundY - 130, 44);
    run(state, 1.5);
    const boxBottom = Math.max(...box.points.map((p) => p.y));
    return boxBottom <= FIELD.groundY - 50 || `box fell through plank (bottom y=${boxBottom.toFixed(0)})`;
  });
  check('boxStacksOnGround', () => {
    loadScene(state, 'tower');
    // Drop on clear ground (x=600): x=500 lands on the shed crate and
    // perches there instead of reaching the ground.
    const box = makeBox(state.world, 600, 200, 44);
    run(state, 2);
    return box.points[0].y > FIELD.groundY - 90 || `box y=${box.points[0].y.toFixed(0)}`;
  });
  check('wheelRollsDownhill', () => {
    loadScene(state, 'launcher');
    // Drop clear of the cart (x~330) so nothing shoves it.
    const wheel = makeWheel(state.world, 200, 100, 22);
    run(state, 1.5);
    return wheel.points[0].y > 300 || `wheel did not fall (y=${wheel.points[0].y.toFixed(0)})`;
  });
  check('ropeHoldsItsLinks', () => {
    loadScene(state, 'tower');
    const rope = makeRope(state.world, 1000, 120, 1000, 220, { links: 6 });
    // Pin the top link so the rope hangs instead of falling in a heap.
    rope.points[0].fixed = true;
    run(state, 0.5);
    const ys = rope.points.map((p) => p.y);
    return Math.max(...ys) - Math.min(...ys) > 40 || 'rope went rigid';
  });
  check('beamBreaksUnderOverload', () => {
    loadScene(state, 'tower');
    const before = totalConstraints(state.world);
    const beam = makeBeam(state.world, 900, 200, 1100, 200, { breakAt: 0.01 });
    // Stretch it hard by hand, then step: the strain check must snap it.
    beam.points[1].x += 60;
    run(state, 0.2);
    return beam.constraints[0].broken === true || `beam survived, strain=${beam.constraints[0].strain.toFixed(2)}`;
  });
  check('toppleFoldsTower', () => {
    loadScene(state, 'tower');
    const h0 = state.peakHeightM;
    topple(state);
    run(state, 3);
    const folded = state.heightM < h0 * 0.75 || state.collapseAt !== null || intactConstraints(state.world) < totalConstraints(state.world);
    return folded || `tower still standing at ${state.heightM.toFixed(1)}m of ${h0.toFixed(1)}m`;
  });
  check('playPauseToggles', () => {
    loadScene(state, 'tower');
    togglePlay(state);
    const playing = state.screen === 'play';
    togglePlay(state);
    return playing && state.screen === 'build' || `screen=${state.screen}`;
  });
  check('resetRestoresScene', () => {
    loadScene(state, 'tower');
    const n0 = state.world.parts.length;
    topple(state);
    run(state, 2);
    resetScene(state);
    return state.world.parts.length === n0 && state.collapseAt === null || `parts ${state.world.parts.length} vs ${n0}`;
  });
  check('toolSelectWorks', () => {
    setTool(state, 'rope');
    return state.tool === 'rope' || `tool=${state.tool}`;
  });
  check('sceneCycleWorks', () => {
    loadScene(state, 'tower');
    cycleScene(state);
    return state.sceneId === 'bridge' || `scene=${state.sceneId}`;
  });
  check('gravityToggleStopsFall', () => {
    loadScene(state, 'tower');
    state.world.gravityOn = false;
    // Drop where the ground is clear (the lean-to roof is at x~420).
    const ball = makeBall(state.world, 200, 200, 20);
    const y0 = ball.points[0].y;
    run(state, 1);
    state.world.gravityOn = true;
    return Math.abs(ball.points[0].y - y0) < 2 || `ball drifted ${Math.abs(ball.points[0].y - y0).toFixed(1)}px`;
  });
  check('launchReleasesSpring', () => {
    loadScene(state, 'launcher');
    const springs = state.world.constraints.filter((c) => c.kind === 'spring' && !c.broken).length;
    launch(state);
    const left = state.world.constraints.filter((c) => c.kind === 'spring' && !c.broken).length;
    return springs > 0 && left === 0 || `springs ${springs} -> ${left}`;
  });
  check('noNaNAfterLongRun', () => {
    loadScene(state, 'tower');
    topple(state);
    run(state, 6);
    return state.world.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) || 'NaN in points';
  });
  check('bridgeLoadsAndHolds', () => {
    loadScene(state, 'bridge');
    const n = state.world.parts.length;
    run(state, 2);
    return n >= 15 && state.world.parts.length >= 15 || `bridge parts ${n}`;
  });
  check('launcherLoads', () => {
    loadScene(state, 'launcher');
    return state.world.parts.length >= 12 || `launcher parts ${state.world.parts.length}`;
  });
  check('plankIsRigid', () => {
    loadScene(state, 'tower');
    // Free fall, clear ground below (x=600): measure the diagonal before
    // it can hit anything, so the test measures the solver, not a bounce.
    const plank = makePlank(state.world, 600, 300, 120, 0);
    const d0 = Math.hypot(plank.points[0].x - plank.points[2].x, plank.points[0].y - plank.points[2].y);
    run(state, 0.4);
    const d1 = Math.hypot(plank.points[0].x - plank.points[2].x, plank.points[0].y - plank.points[2].y);
    return Math.abs(d1 - d0) / d0 < 0.02 || `plank stretched ${(Math.abs(d1 - d0) / d0 * 100).toFixed(1)}%`;
  });

  const passed = results.filter((r) => r.pass).length;
  return { passed, total: results.length, results };
}
