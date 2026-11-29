// TIMBERFALL physics — a small Verlet engine written for this game.
// Points carry position + previous position (velocity is implicit); distance
// constraints hold parts together; circles collide with the ground, the walls
// and each other. Beams break when stretched past their limit, which is what
// makes a tower fold instead of hovering.
import { FIELD, GRAVITY, ITERATIONS, SUBSTEPS, WIND_MAX } from './config.js';

let nextPointId = 1;
let nextPartId = 1;

export function makePoint(x, y, opts = {}) {
  return {
    id: nextPointId++,
    x, y, px: x, py: y,
    fixed: !!opts.fixed,
    r: opts.r ?? 4,          // collision radius (beam ends are small)
    mass: opts.mass ?? 1,
    ground: opts.ground ?? false, // rests on the ground plane (balls/wheels)
  };
}

export function makeConstraint(a, b, opts = {}) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rest = opts.rest ?? Math.hypot(dx, dy);
  return {
    id: nextPartId++,
    a, b, rest,
    kind: opts.kind ?? 'beam',   // beam | plank | rope | spring | brace
    stiff: opts.stiff ?? 1,      // 1 = rigid, <1 = springy
    breakAt: opts.breakAt ?? 0.38, // strain at which it snaps (Infinity = unbreakable)
    broken: false,
    strain: 0,                   // |len-rest|/rest, updated each step
    partId: opts.partId ?? 0,    // the visible part this constraint belongs to
  };
}

export function makeWorld() {
  return {
    points: [],
    constraints: [],
    circles: [],      // { point, r, kind: 'ball'|'wheel', spin, angle }
    parts: [],        // visible parts: { id, kind, label, points, constraints, circles }
    time: 0,
    running: false,
    gravityOn: true,
    wind: 0,          // -1..1, set by the wind slider
    shake: 0,         // decaying screen shake (also a physical jolt)
    brokenCount: 0,
    bornCount: 0,     // parts ever placed (for the score line)
    events: [],       // { t, text } — collapse / launch / snap notices
  };
}

export function addPoint(world, p) { world.points.push(p); return p; }

export function addPart(world, part) {
  part.id = nextPartId++;
  for (const c of part.constraints) c.partId = part.id;
  world.parts.push(part);
  world.bornCount += 1;
  return part;
}

export function removePart(world, part) {
  world.parts = world.parts.filter((p) => p !== part);
  const cids = new Set(part.constraints.map((c) => c.id));
  world.constraints = world.constraints.filter((c) => !cids.has(c.id));
  // Points shared with a surviving part (the tower frame shares its corner
  // points between posts, braces and floors) stay in the world; only a
  // point no other part uses is dropped, along with its circle. Erasing
  // one beam must not delete the floor's corner out from under it.
  const stillUsed = new Set();
  for (const p of world.parts) for (const pt of p.points) stillUsed.add(pt.id);
  const dropping = new Set(part.points.filter((p) => !stillUsed.has(p.id)).map((p) => p.id));
  world.points = world.points.filter((p) => !dropping.has(p.id));
  world.circles = world.circles.filter((c) => !dropping.has(c.point.id));
}

export function clearWorld(world) {
  world.points.length = 0;
  world.constraints.length = 0;
  world.circles.length = 0;
  world.parts.length = 0;
  world.time = 0;
  world.brokenCount = 0;
  world.bornCount = 0;
  world.events.length = 0;
  world.shake = 0;
}

function integrate(world, dt) {
  const g = world.gravityOn ? GRAVITY : 0;
  const wind = world.wind * WIND_MAX;
  const jolt = world.shake > 0.01 ? (Math.random() - 0.5) * world.shake * 900 : 0;
  for (const p of world.points) {
    if (p.fixed) { p.px = p.x; p.py = p.y; continue; }
    const vx = (p.x - p.px) * 0.995;
    const vy = (p.y - p.py) * 0.995;
    p.px = p.x;
    p.py = p.y;
    // Wind is stronger aloft (real wind rises with height): a uniform push
    // only slides a rigid tower sideways, but a top-heavy push bends it
    // over — which is what makes the TOPPLE button actually topple it.
    const aloft = 0.5 + (1 - p.y / FIELD.groundY);
    p.x += vx + (wind * aloft + jolt) * dt * dt;
    p.y += vy + g * dt * dt;
  }
}

function solveConstraints(world) {
  // Strain is measured BEFORE the solver pulls lengths back to rest: that
  // pre-solve stretch is the real load on the joint. (Post-solve strain is
  // always ~0, because the solver just fixed it — measuring there would
  // mean nothing could ever snap.) A rest-0 weld has no length to divide
  // by, so its strain is its absolute stretch in units of 25 px: a weld
  // pulled 12 px apart is at its 0.5 limit. (Dividing by zero here used
  // to read as infinite strain, so every weld snapped on the first frame
  // and the tower fell apart standing still.)
  for (const c of world.constraints) {
    if (c.broken) continue;
    const len = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y);
    c.strain = c.rest > 0 ? Math.abs(len - c.rest) / c.rest : Math.abs(len - c.rest) / 25;
  }
  for (let it = 0; it < ITERATIONS; it++) {
    for (const c of world.constraints) {
      if (c.broken) continue;
      const { a, b } = c;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 0.0001;
      const diff = (len - c.rest) / len;
      const k = c.stiff * 0.5;
      dx *= diff * k;
      dy *= diff * k;
      const wa = a.fixed ? 0 : 1 / a.mass;
      const wb = b.fixed ? 0 : 1 / b.mass;
      const sum = wa + wb;
      if (sum === 0) continue;
      const fa = wa / sum;
      const fb = wb / sum;
      a.x += dx * fa * 2 * (c.stiff < 1 ? 1 : 1);
      a.y += dy * fa * 2;
      b.x -= dx * fb * 2;
      b.y -= dy * fb * 2;
      // NOTE: the *2 above cancels the 0.5 in k; kept explicit so the
      // stiffness factor reads as a plain per-iteration correction.
    }
  }
}

function collide(world) {
  const { groundY, left, right } = FIELD;
  for (const p of world.points) {
    if (p.fixed) continue;
    // Ground. Clamping also kills the vertical velocity (py = y): a point
    // placed with its centre on the ground line would otherwise be
    // launched upward by the clamp itself on the first substep.
    if (p.y + p.r > groundY) {
      p.y = groundY - p.r;
      p.py = p.y;
      // Ground friction: kill most of the sideways slide on contact.
      p.px = p.x - (p.x - p.px) * 0.4;
    }
    // Walls.
    if (p.x - p.r < left) { p.x = left + p.r; p.px = p.x; }
    if (p.x + p.r > right) { p.x = right - p.r; p.px = p.x; }
    // Ceiling.
    if (p.y - p.r < FIELD.top) { p.y = FIELD.top + p.r; p.py = p.y; }
  }
  // Circle vs circle (balls and wheels only — beams use their endpoints).
  const cs = world.circles;
  for (let i = 0; i < cs.length; i++) {
    for (let j = i + 1; j < cs.length; j++) {
      const A = cs[i];
      const B = cs[j];
      const dx = B.point.x - A.point.x;
      const dy = B.point.y - A.point.y;
      const min = A.r + B.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      if (!A.point.fixed) { A.point.x -= nx * push; A.point.y -= ny * push; }
      if (!B.point.fixed) { B.point.x += nx * push; B.point.y += ny * push; }
    }
  }
  // Circles vs beam endpoints, so a wrecking ball can shove a tower over.
  // The push is capped by the approach speed (a resting point is eased out
  // 2 px a substep, a fast ball gets its full stop) and the inward normal
  // velocity is removed, so a contact never becomes a launch.
  for (const c of cs) {
    for (const p of world.points) {
      if (p === c.point || p.fixed) continue;
      const dx = p.x - c.point.x;
      const dy = p.y - c.point.y;
      const min = c.r + p.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const vn = vx * nx + vy * ny;
      const approach = vn < 0 ? -vn : 0;
      const push = Math.min(min - d, Math.max(2, approach + 1));
      p.x += nx * push;
      p.y += ny * push;
      if (vn < 0) {
        p.px = p.x - (vx - vn * nx);
        p.py = p.y - (vy - vn * ny);
      } else {
        p.px += nx * push;
        p.py += ny * push;
      }
    }
  }
  // Points vs segments: the collision that makes stacking work. A crate's
  // corners rest on a plank's top edge, a post's foot rests on the floor
  // below it, a wheel rests on a ramp. Without this, parts fall straight
  // through each other and no structure can stand. A point never collides
  // with a segment it belongs to (its own part's edges), and springs are
  // not solid bars.
  // A plank's edge is a solid bar, but its collision capsule is thinner
  // than the drawn plank: a ball resting on it floats 4 px above the
  // visible edge instead of 7, and a crate stacked just under a floor
  // clears it instead of being shoved down every substep.
  const thick = { plank: 4, beam: 4, brace: 4, rope: 2 };
  // Circle centres (balls, wheels) roll — they get the push out of a
  // surface but no grip, or a wheel on a ramp would grind to a halt.
  const circleIds = new Set(world.circles.map((c) => c.point.id));
  for (const p of world.points) {
    if (p.fixed) continue;
    for (const c of world.constraints) {
      // Springs are not solid bars, and diagonals are internal bracing:
      // neither is a surface anything can rest on.
      if (c.broken || c.kind === 'spring' || c.kind === 'diag') continue;
      if (c.a === p || c.b === p) continue;
      const half = thick[c.kind] ?? 4;
      const min = half + p.r;
      const ax = c.a.x;
      const ay = c.a.y;
      const bx = c.b.x;
      const by = c.b.y;
      const abx = bx - ax;
      const aby = by - ay;
      const len2 = abx * abx + aby * aby;
      if (len2 === 0) continue;
      let t = ((p.x - ax) * abx + (p.y - ay) * aby) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      // Exactly on the segment (a joint shared by two parts, e.g. a brace
      // end sitting on a post end): touching, not a collision — pushing
      // it would teleport the joint out of its socket every substep.
      if (d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      // Capped by the approach speed: a point resting on a surface eases
      // out 2 px a substep instead of teleporting the full capsule depth
      // (which the solver would then fight, jittering the whole structure
      // apart). The inward normal velocity is removed so the contact
      // never becomes a launch; sliding along the surface is kept.
      const nx = dx / d;
      const ny = dy / d;
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const vn = vx * nx + vy * ny;
      const approach = vn < 0 ? -vn : 0;
      const push = Math.min(min - d, Math.max(2, approach + 1));
      p.x += nx * push;
      p.y += ny * push;
      if (vn < 0) {
        p.px = p.x - (vx - vn * nx);
        p.py = p.y - (vy - vn * ny);
      } else {
        p.px += nx * push;
        p.py += ny * push;
      }
      // Friction: a point in contact grips the surface instead of creeping
      // sideways on a barely-tilted plank. Without this a crate on a floor
      // slides off for no reason (no horizontal force, just the solver's
      // residual jitter), walks the tower's centre of mass sideways, and
      // the whole frame follows it over. Halve the slide each substep.
      // Balls and wheels are exempt: they roll, and gripping them would
      // stop a launch cart dead on its ramp.
      if (!circleIds.has(p.id)) {
        const tx = -ny;
        const ty = nx;
        const vt = (p.x - p.px) * tx + (p.y - p.py) * ty;
        p.px += tx * vt * 0.5;
        p.py += ty * vt * 0.5;
      }
    }
  }
}

function breakStrained(world) {
  for (const c of world.constraints) {
    if (c.broken || !Number.isFinite(c.breakAt)) continue;
    if (c.strain > c.breakAt) {
      c.broken = true;
      world.brokenCount += 1;
      world.events.push({ t: world.time, text: `SNAP! A ${c.kind} gave way` });
      if (world.events.length > 6) world.events.shift();
    }
  }
}

/** Advance the world by one 1/60 s frame (in substeps for stability). */
export function stepWorld(world, dt = 1 / 60) {
  const sub = dt / SUBSTEPS;
  for (let s = 0; s < SUBSTEPS; s++) {
    integrate(world, sub);
    solveConstraints(world);
    collide(world);
  }
  breakStrained(world);
  // Wheel spin follows sideways travel, so wheels visibly roll.
  for (const c of world.circles) {
    if (c.kind !== 'wheel') continue;
    const vx = c.point.x - c.point.px;
    c.angle += vx / Math.max(c.r, 1);
  }
  world.shake = Math.max(0, world.shake - dt * 1.4);
  world.time += dt;
}

/** Is any point of the part moving fast (used for the "in motion" readouts)? */
export function partSpeed(part) {
  let m = 0;
  for (const p of part.points) {
    m = Math.max(m, Math.hypot(p.x - p.px, p.y - p.py));
  }
  return m;
}

export function intactConstraints(world) {
  let n = 0;
  for (const c of world.constraints) if (!c.broken) n += 1;
  return n;
}
export function totalConstraints(world) { return world.constraints.length; }
