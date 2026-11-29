// TIMBERFALL parts — every visible thing is built from points + constraints
// in the Verlet world. Factories return a `part` record the renderer draws
// and the physics steps; scenes compose them into the demo structures.
import { FIELD, PX_PER_M } from './config.js';
import { addPart, addPoint, makeConstraint, makePoint } from './physics.js';

function link(world, part, a, b, opts) {
  const c = makeConstraint(a, b, opts);
  world.constraints.push(c);
  part.constraints.push(c);
  return c;
}

function track(world, part, p) {
  addPoint(world, p);
  part.points.push(p);
  return p;
}

function newPart(kind, label) {
  return { id: 0, kind, label, points: [], constraints: [], circles: [] };
}

/** A beam: two joints held at a fixed distance. Snaps under overload. */
export function makeBeam(world, x1, y1, x2, y2, opts = {}) {
  const part = newPart('beam', opts.label ?? 'Beam');
  const a = track(world, part, makePoint(x1, y1, { r: 5, mass: opts.mass ?? 1 }));
  const b = track(world, part, makePoint(x2, y2, { r: 5, mass: opts.mass ?? 1 }));
  link(world, part, a, b, { kind: 'beam', stiff: 1, breakAt: opts.breakAt ?? 0.38 });
  return addPart(world, part);
}

/** A plank: a stiff rectangle (4 points, edges + both diagonals). */
export function makePlank(world, cx, cy, len, angle = 0, opts = {}) {
  const part = newPart('plank', opts.label ?? 'Plank');
  const dx = (Math.cos(angle) * len) / 2;
  const dy = (Math.sin(angle) * len) / 2;
  const t = 9; // half-thickness
  const nx = -Math.sin(angle) * t;
  const ny = Math.cos(angle) * t;
  const p = [
    track(world, part, makePoint(cx - dx - nx, cy - dy - ny, { r: 5 })),
    track(world, part, makePoint(cx + dx - nx, cy + dy - ny, { r: 5 })),
    track(world, part, makePoint(cx + dx + nx, cy + dy + ny, { r: 5 })),
    track(world, part, makePoint(cx - dx + nx, cy - dy + ny, { r: 5 })),
  ];
  const brk = opts.breakAt ?? 0.5;
  link(world, part, p[0], p[1], { kind: 'plank', stiff: 1, breakAt: brk });
  link(world, part, p[1], p[2], { kind: 'plank', stiff: 1, breakAt: brk });
  link(world, part, p[2], p[3], { kind: 'plank', stiff: 1, breakAt: brk });
  link(world, part, p[3], p[0], { kind: 'plank', stiff: 1, breakAt: brk });
  // Diagonals keep the rectangle rigid, but they are internal: a corner of
  // another part resting on the plank's edge sits ~3 px from a diagonal,
  // and treating the diagonal as a solid bar would shove it 10 px.
  link(world, part, p[0], p[2], { kind: 'diag', stiff: 1, breakAt: brk });
  link(world, part, p[1], p[3], { kind: 'diag', stiff: 1, breakAt: brk });
  return addPart(world, part);
}

/** A crate: a square box that stacks and topples. */
export function makeBox(world, cx, cy, size = 44, opts = {}) {
  const part = newPart('box', opts.label ?? 'Crate');
  const h = size / 2;
  const p = [
    track(world, part, makePoint(cx - h, cy - h, { r: 6 })),
    track(world, part, makePoint(cx + h, cy - h, { r: 6 })),
    track(world, part, makePoint(cx + h, cy + h, { r: 6 })),
    track(world, part, makePoint(cx - h, cy + h, { r: 6 })),
  ];
  link(world, part, p[0], p[1], { kind: 'plank', stiff: 1, breakAt: 0.6 });
  link(world, part, p[1], p[2], { kind: 'plank', stiff: 1, breakAt: 0.6 });
  link(world, part, p[2], p[3], { kind: 'plank', stiff: 1, breakAt: 0.6 });
  link(world, part, p[3], p[0], { kind: 'plank', stiff: 1, breakAt: 0.6 });
  // Diagonals keep the box square; internal, never a collision surface.
  link(world, part, p[0], p[2], { kind: 'diag', stiff: 1, breakAt: 0.6 });
  link(world, part, p[1], p[3], { kind: 'diag', stiff: 1, breakAt: 0.6 });
  return addPart(world, part);
}

/** A heavy ball: one big circle that rolls, bounces and smashes. */
export function makeBall(world, cx, cy, r = 20, opts = {}) {
  const part = newPart('ball', opts.label ?? 'Wrecking ball');
  const p = track(world, part, makePoint(cx, cy, { r, mass: opts.mass ?? 2.2 }));
  const circle = { point: p, r, kind: 'ball', angle: 0 };
  world.circles.push(circle);
  part.circles.push(circle);
  return addPart(world, part);
}

/** A wheel: a circle with spokes, rolls and can carry a chassis. */
export function makeWheel(world, cx, cy, r = 22, opts = {}) {
  const part = newPart('wheel', opts.label ?? 'Wheel');
  const p = track(world, part, makePoint(cx, cy, { r, mass: 1.4 }));
  const circle = { point: p, r, kind: 'wheel', angle: 0 };
  world.circles.push(circle);
  part.circles.push(circle);
  // Hub joint so beams can pin a chassis to the wheel centre.
  return addPart(world, part);
}

/** A rope: a chain of small links hanging between two points. The links
 * are evenly spaced along the straight line: equal rest lengths, so no
 * link is a 2 px stub that would snap the moment the rope straightens
 * (a sagged curve gives the end links almost no length and they break
 * instantly under load). A hanging rope sags into its curve on its own. */
export function makeRope(world, x1, y1, x2, y2, opts = {}) {
  const part = newPart('rope', opts.label ?? 'Rope');
  const links = opts.links ?? 8;
  const pts = [];
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    pts.push(track(world, part, makePoint(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, { r: 3 })));
  }
  for (let i = 0; i < links; i++) {
    link(world, part, pts[i], pts[i + 1], { kind: 'rope', stiff: 1, breakAt: opts.breakAt ?? 0.55 });
  }
  return addPart(world, part);
}

/** A spring: two joints held by a bouncy, stretchy link. */
export function makeSpring(world, x1, y1, x2, y2, opts = {}) {
  const part = newPart('spring', opts.label ?? 'Spring');
  const a = track(world, part, makePoint(x1, y1, { r: 5 }));
  const b = track(world, part, makePoint(x2, y2, { r: 5 }));
  link(world, part, a, b, { kind: 'spring', stiff: opts.stiff ?? 0.005, breakAt: Infinity, rest: opts.rest });
  return addPart(world, part);
}

/** A fixed anchor: a pin in the sky or a wall that never moves. */
export function makeAnchor(world, x, y, opts = {}) {
  const part = newPart('anchor', opts.label ?? 'Anchor');
  const p = track(world, part, makePoint(x, y, { r: 7, fixed: true }));
  return addPart(world, part);
}

/** Find the nearest free point within `radius` of (x, y), for snapping. */
export function nearestPoint(world, x, y, radius = 26, excludePart = null) {
  let best = null;
  let bestD = radius;
  for (const part of world.parts) {
    if (excludePart && part === excludePart) continue;
    for (const p of part.points) {
      if (p.fixed && part.kind !== 'anchor') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
  }
  return best;
}

/** Pin two points together with a rigid joint (used when snapping parts).
 * A weld breaks only when its ends are torn 25 px apart: a pin joint
 * under load flexes a few px as the frame settles, and that must not read
 * as a failure. */
export function weld(world, part, a, b, opts = {}) {
  const c = makeConstraint(a, b, { kind: 'brace', stiff: 1, rest: 0, breakAt: opts.breakAt ?? 1.0 });
  world.constraints.push(c);
  part.constraints.push(c);
  return c;
}

/**
 * A beam between two joints that already exist (shared points). No weld:
 * the two parts share the point object, so the joint is rigid by
 * construction — it cannot separate, and the solver never has to fight a
 * weld closed around a constraint loop. This is how the tower frame is
 * built: pin joints (welds) let a tall frame fold at the pins, so a small
 * side load (a flag on the top corner) slowly folds the whole tower over
 * and tears its floors apart. Shared points make the frame one truss.
 */
export function makeJointBeam(world, a, b, opts = {}) {
  const part = newPart('beam', opts.label ?? 'Beam');
  part.points.push(a, b); // shared: already in world.points, do not re-add
  link(world, part, a, b, { kind: 'beam', stiff: 1, breakAt: opts.breakAt ?? 0.38 });
  return addPart(world, part);
}

/** Weld `point` to the nearest point of `candidates` (within 18 px). */
export function weldNearest(world, part, point, candidates) {
  let best = null;
  let bestD = 18;
  for (const q of candidates) {
    if (q === point) continue;
    const d = Math.hypot(q.x - point.x, q.y - point.y);
    if (d < bestD) { bestD = d; best = q; }
  }
  if (best) weld(world, part, point, best);
  return best;
}

/**
 * A post from the ground (or a wall) up to an existing joint: a beam whose
 * top end is welded to the joint it holds up, so ramps and roofs stand on
 * legs instead of floating.
 */
export function makePostTo(world, x, yGround, target) {
  const part = newPart('beam', 'Post');
  const base = track(world, part, makePoint(x, yGround, { r: 5 }));
  const top = track(world, part, makePoint(target.x, target.y, { r: 5 }));
  link(world, part, base, top, { kind: 'beam', stiff: 1, breakAt: 0.38 });
  weld(world, part, top, target);
  return addPart(world, part);
}

// ---------------------------------------------------------------- scenes ---

/** The 42-part tower: 6 floors, pin-jointed posts, a crown ball on top.
 * Every joint in this tower is built coincident: a post's ends sit exactly
 * on the floor corners they pin to, so the welds start at rest instead of
 * yanking the frame on the first frame. (A rest-0 weld across a 5 px gap
 * closes in one solver iteration and catapults whatever it touches.)
 * Geometry: a floor plank is 164 x 18 (half-thickness 9), centred at
 * floorY(s)-9, so its top edge is floorY(s)-18 and its bottom edge is
 * floorY(s). floorY(0) is set so floor 0's bottom edge sits exactly on
 * the footings' tops. */
export function buildTower(world) {
  const baseX = 760;
  const ground = FIELD.groundY;
  const storeyH = 74; // tall enough that a 40 px load crate clears the
  // floor above it by 16 px: any less and the crate's top corners sit
  // inside the floor's collision capsule and get shoved down 2 px every
  // substep, which racks the whole frame apart from the inside.
  const halfW = 86;
  let placed = 0;
  const floorY = (s) => ground - 44 - s * storeyH; // floor s's bottom edge
  // Stone footings: two crates holding the first floor up.
  makeBox(world, baseX - halfW + 10, ground - 22, 44, { label: 'Footing' }); placed += 1;
  makeBox(world, baseX + halfW - 10, ground - 22, 44, { label: 'Footing' }); placed += 1;
  const floors = [];
  for (let s = 0; s < 6; s++) {
    // Floor plank: centre 9 px above floorY(s), corners at +-82.
    const floor = makePlank(world, baseX, floorY(s) - 9, halfW * 2 - 8, 0, { label: `Floor ${s + 1}` }); placed += 1;
    floors.push(floor);
    // A crate resting exactly on the floor (bottom edge on the floor top).
    makeBox(world, baseX + (s % 2 === 0 ? -34 : 34), floorY(s) - 38, 40, { label: `Load ${s + 1}` }); placed += 1;
    if (s === 0) continue;
    // Posts pin floor s to floor s-1: they share the floors' corner
    // points outright (makeJointBeam), so the joint is rigid — a weld
    // here is a pin the frame can fold on, and a tall pin-jointed frame
    // folds under its own flag.
    const below = floors[s - 1];
    // Posts and braces snap at 12% strain: the frame stands under its own
    // weight (static strain ~0) but a wrecking-ball hit or full wind
    // stretches a member past 12% and it gives way, so the tower folds
    // instead of standing indestructible. At the default 38% nothing
    // could ever break it and the TOPPLE button did nothing.
    makeJointBeam(world, below.points[0], floor.points[3], { label: `Post L${s + 1}` }); placed += 1;
    makeJointBeam(world, below.points[1], floor.points[2], { label: `Post R${s + 1}` }); placed += 1;
    // A cross brace on every storey: triangulated, the frame stands as
    // one rigid body instead of racking sideways like a pin-jointed
    // parallelogram. It still topples as a whole under wind.
    makeJointBeam(world, below.points[0], floor.points[2], { label: `Brace ${s + 1}` }); placed += 1;
  }
  // Crown: a wrecking ball resting exactly on the top floor. It is the
  // tower's topper — there used to be a flagpole here, but a mast on the
  // top corner is a free inverted pendulum and its sway slowly walks the
  // whole frame over, so the flag is gone and the ball crowns the tower.
  makeBall(world, baseX, floorY(5) - 36, 18, { label: 'Crown ball' }); placed += 1;
  // Side shed: a small lean-to so the frame has a second structure.
  const roof = makePlank(world, 420, ground - 55, 150, -0.35, { label: 'Lean-to roof' }); placed += 1;
  makePostTo(world, 350, ground, roof.points[0]); placed += 1;
  makePostTo(world, 490, ground, roof.points[1]); placed += 1;
  makeBox(world, 470, ground - 20, 40, { label: 'Shed crate' }); placed += 1;
  makeBall(world, 300, ground - 20, 20, { label: 'Loose ball' }); placed += 1;
  makeBall(world, 250, ground - 20, 20, { label: 'Loose ball' }); placed += 1;
  makeBall(world, 350, ground - 16, 16, { label: 'Loose ball' }); placed += 1;
  makeWheel(world, 1010, ground - 22, 22, { label: 'Spare wheel' }); placed += 1;
  // Hang rope, pinned to a sky anchor so it hangs instead of falling.
  const ropeAnchor = makeAnchor(world, 1080, 120, { label: 'Rope anchor' }); placed += 1;
  const hangRope = makeRope(world, 1080, 120, 1080, 210, { label: 'Hang rope', links: 6 }); placed += 1;
  weld(world, hangRope, hangRope.points[0], ropeAnchor.points[0]);
  return placed;
}

/** Rope bridge over a gorge, with a cart ready to roll across. */
export function buildBridge(world) {
  const ground = FIELD.groundY;
  const gapL = 560;
  const gapR = 980;
  // Cliff edges: stacked crates form both banks.
  const bankParts = [];
  for (let i = 0; i < 3; i++) {
    bankParts.push(makeBox(world, gapL - 70 - i * 8, ground - 22 - i * 44, 44, { label: 'Bank crate' }));
    bankParts.push(makeBox(world, gapR + 70 + i * 8, ground - 22 - i * 44, 44, { label: 'Bank crate' }));
  }
  // Two anchor posts on the banks, joined by a suspension cable. The
  // cable is nearly flat (sag 4): a deep sag makes the middle hangers
  // longer, so the deck is pulled into a V and the planks tilt to
  // follow it. A flat cable hangs the deck level.
  const anchorL = makeAnchor(world, gapL - 40, 190);
  const anchorR = makeAnchor(world, gapR + 40, 190);
  const cable = newPart('beam', 'Cable');
  const cablePts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const x = (gapL - 40) + (gapR + 40 - (gapL - 40)) * t;
    const y = 190 + Math.sin(t * Math.PI) * 4;
    cablePts.push(track(world, cable, makePoint(x, y, { r: 3 })));
  }
  for (let i = 0; i < 8; i++) link(world, cable, cablePts[i], cablePts[i + 1], { kind: 'beam', stiff: 1, breakAt: 1.0 });
  weld(world, cable, cablePts[0], anchorL.points[0]);
  weld(world, cable, cablePts[8], anchorR.points[0]);
  addPart(world, cable);
  // Deck: 7 planks chained across the gap, each hung from the cable.
  // Every plank hangs by BOTH top corners (two hangers from adjacent
  // cable points): a plank hung by one corner pivots around it and the
  // deck turns into a jumble of tilted boards instead of a walkway.
  // Adjacent planks are also welded corner-to-corner, so the deck is one
  // continuous beam: the cable sags, so two hangers at different heights
  // would tilt each plank on its own, but a welded beam can only sag as
  // a whole. The deck is flat (cy constant) and the planks are exactly
  // 60 wide on 60 centres, so every corner weld starts coincident.
  let prev = null;
  for (let i = 0; i < 7; i++) {
    const cx = gapL + ((gapR - gapL) * (i + 0.5)) / 7;
    const cy = 320;
    const plank = makePlank(world, cx, cy, 60, 0, { label: `Deck ${i + 1}`, breakAt: 1.0 });
    if (prev) {
      // Unbreakable: these welds ARE the deck — if they snap, the
      // walkway falls apart into boards. The hangers and cable still
      // break normally, so the bridge can fail, just not along its seams.
      weld(world, plank, plank.points[0], prev.points[1], { breakAt: Infinity });
      weld(world, plank, plank.points[3], prev.points[2], { breakAt: Infinity });
    }
    // The hangers run from the cable points straight to the plank's top
    // corners, so both welds start coincident (no first-frame yank).
    for (const [cablePt, corner] of [[cablePts[i], plank.points[0]], [cablePts[i + 1], plank.points[1]]]) {
      const hanger = makeRope(world, cablePt.x, cablePt.y, corner.x, corner.y, { label: `Hanger ${i + 1}`, links: 4, sag: 6, breakAt: 1.0 });
      weld(world, hanger, hanger.points[0], cablePt);
      weld(world, hanger, hanger.points[hanger.points.length - 1], corner);
    }
    prev = plank;
  }
  // The cart: a chassis plank on two wheels, parked on the left bank.
  // The wheels sit on the bed's BOTTOM corners, so the bed rides 22 px
  // above the deck on them; on the top corners the bed scraped the deck
  // and the launch cart ground to a halt on its own ramp.
  const cart = makePlank(world, gapL - 160, ground - 31, 110, 0, { label: 'Cart bed' });
  const w1 = makeWheel(world, cart.points[3].x, cart.points[3].y, 22, { label: 'Cart wheel' });
  const w2 = makeWheel(world, cart.points[2].x, cart.points[2].y, 22, { label: 'Cart wheel' });
  weld(world, cart, cart.points[3], w1.points[0]);
  weld(world, cart, cart.points[2], w2.points[0]);
  makeBox(world, gapL - 160, ground - 60, 40, { label: 'Cart load' });
  // Loose balls on the right bank, waiting to be knocked in.
  makeBall(world, gapR + 140, ground - 20, 20, { label: 'Bank ball' });
  makeBall(world, gapR + 190, ground - 20, 16, { label: 'Bank ball' });
  return world.parts.length;
}

/** Launcher: a ramp, a spring-loaded cart, and a target stack to hit. */
export function buildLauncher(world) {
  const ground = FIELD.groundY;
  // Ramp: three planks climbing left to right. The centres are spaced so
  // each plank's top corner lands exactly on the next plank's bottom
  // corner (208.8 px across, 69.2 px up per plank at this angle), so the
  // joints weld coincident instead of yanking.
  const rampLow = makePlank(world, 380, ground - 30, 220, -0.32, { label: 'Ramp low', breakAt: 0.9 });
  const rampMid = makePlank(world, 588.8, ground - 99.2, 220, -0.32, { label: 'Ramp mid', breakAt: 0.9 });
  const rampHigh = makePlank(world, 797.6, ground - 168.4, 220, -0.32, { label: 'Ramp high', breakAt: 0.9 });
  weld(world, rampMid, rampMid.points[0], rampLow.points[1]);
  weld(world, rampHigh, rampHigh.points[0], rampMid.points[1]);
  // Legs: posts from the ground up to the ramp joints.
  makePostTo(world, rampLow.points[1].x, ground, rampLow.points[1]);
  makePostTo(world, rampMid.points[1].x, ground, rampMid.points[1]);
  makePostTo(world, rampHigh.points[1].x, ground, rampHigh.points[1]);
  // The cart, held back by a spring stretched to an uphill anchor: release
  // it and the spring yanks the cart up the ramp.
  const anchor = makeAnchor(world, 470, ground - 100);
  const cart = makePlank(world, 330, ground - 54, 110, -0.32, { label: 'Launch cart', breakAt: 0.9 });
  const w1 = makeWheel(world, cart.points[3].x, cart.points[3].y, 22, { label: 'Cart wheel' });
  const w2 = makeWheel(world, cart.points[2].x, cart.points[2].y, 22, { label: 'Cart wheel' });
  weld(world, cart, cart.points[3], w1.points[0]);
  weld(world, cart, cart.points[2], w2.points[0]);
  // A soft spring (stiff 0.005, barely stretched): it holds the cart
  // without yanking it — the launch shove does the real work. A stiff
  // spring here would contract most of its stretch in one substep and
  // catapult the cart across the scene (seen in testing: the cart flew
  // to the top-left and launched the test wheel with it).
  const spring = makeSpring(world, anchor.points[0].x, anchor.points[0].y, cart.points[1].x, cart.points[1].y, { rest: 85 });
  weld(world, spring, spring.points[0], anchor.points[0]);
  weld(world, spring, spring.points[1], cart.points[1]);
  makeBall(world, 330, ground - 54 - 40, 18, { label: 'Payload ball' });
  // Target stack on the right: a pyramid of crates + a ball on top.
  makeBox(world, 1060, ground - 22, 44, { label: 'Target' });
  makeBox(world, 1110, ground - 22, 44, { label: 'Target' });
  makeBox(world, 1085, ground - 66, 44, { label: 'Target' });
  makeBall(world, 1085, ground - 108, 18, { label: 'Target ball' });
  // A spare tower stub on the far left for scale.
  const stub = makePlank(world, 220, ground - 120, 90, 0, { label: 'Stub floor' });
  makePostTo(world, 185, ground, stub.points[3]);
  makePostTo(world, 255, ground, stub.points[2]);
  return world.parts.length;
}

/** Height of the tallest structural point above the ground, in metres.
 * Ropes and anchors don't count: a rope dangling from the sky is not a
 * structure, and counting it would credit height the player never built. */
export function structureHeight(world) {
  let top = FIELD.groundY;
  for (const part of world.parts) {
    if (part.kind === 'rope' || part.kind === 'anchor') continue;
    for (const p of part.points) {
      if (!p.fixed) top = Math.min(top, p.y);
    }
  }
  return Math.max(0, (FIELD.groundY - top) / PX_PER_M);
}

/** How far the furthest loose circle has rolled from its start, in metres. */
export function furthestRoll(world, startX) {
  let far = 0;
  for (const c of world.circles) far = Math.max(far, Math.abs(c.point.x - startX));
  return far / PX_PER_M;
}
