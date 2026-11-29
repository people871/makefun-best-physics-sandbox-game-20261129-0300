// TIMBERFALL render — everything the player sees is drawn here on one
// canvas: sky, ground, parts, the build toolbar, the HUD and the banners.
// The toolbar and HUD are drawn (not DOM) so a screenshot is exactly what
// the player sees, and the busiest moment is a real frame of play.
import { FIELD, PALETTE, SCENES, TOOLS, VIEW } from './config.js';
import { SCREEN_BUILD, SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE, sceneDef, scoreLine } from './world.js';

export { SCREEN_BUILD, SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE };

// Toolbar button geometry, shared with input.js hit-testing.
export function toolbarButtons(state) {
  const out = [];
  const x = 10;
  let y = FIELD.hudHeight + 8;
  // Scene switcher row at the top of the toolbar.
  for (const s of SCENES) {
    out.push({ id: `scene:${s.id}`, x, y, w: 156, h: 24, label: s.label, kind: 'scene', active: state.sceneId === s.id });
    y += 28;
  }
  y += 4;
  for (const t of TOOLS) {
    out.push({ id: `tool:${t.id}`, x, y, w: 156, h: 30, label: `${t.key} · ${t.label}`, kind: 'tool', active: state.tool === t.id });
    y += 33;
  }
  return out;
}

// Control buttons along the bottom of the toolbar. Their y is computed from
// the end of the tool list so the two groups can never overlap.
export function controlButtons(state) {
  const x = 10;
  const y = FIELD.hudHeight + 8 + SCENES.length * 28 + 4 + TOOLS.length * 33 + 8;
  const rows = [
    { id: 'play', label: state.screen === SCREEN_PLAY ? '❚❚ PAUSE (Space)' : '▶ PLAY (Space)', active: state.screen === SCREEN_PLAY },
    { id: 'topple', label: '💥 TOPPLE (T)' },
    { id: 'launch', label: '🚀 LAUNCH (L)' },
    { id: 'gravity', label: state.world.gravityOn ? '🌍 GRAVITY ON (G)' : '🌍 GRAVITY OFF (G)', active: state.world.gravityOn },
    { id: 'wind', label: `🌬 WIND ${state.world.wind > 0.05 ? '→' : state.world.wind < -0.05 ? '←' : '·'} (W)` },
    { id: 'reset', label: '↺ RESET (R)' },
  ];
  return rows.map((r, i) => ({ ...r, x, y: y + i * 32, w: 156, h: 28, kind: 'control' }));
}

export function allButtons(state) {
  return [...toolbarButtons(state), ...controlButtons(state)];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Low sun + drifting clouds, so even an empty field has depth.
  const t = state.world.time;
  ctx.fillStyle = 'rgba(255,214,130,0.9)';
  ctx.beginPath();
  ctx.arc(1120, 120, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + t * 6) % 1400) - 60;
    const cy = 90 + i * 42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint height ruler on the right edge (metres above the ground).
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '11px monospace';
  ctx.textAlign = 'right';
  for (let m = 2; m <= 12; m += 2) {
    const y = FIELD.groundY - m * 40;
    ctx.fillRect(VIEW.width - 40, y, 12, 1);
    ctx.fillText(`${m}m`, VIEW.width - 6, y + 4);
  }
}

function drawGround(ctx, state) {
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, FIELD.groundY, VIEW.width, VIEW.height - FIELD.groundY);
  ctx.fillStyle = PALETTE.groundTop;
  ctx.fillRect(0, FIELD.groundY, VIEW.width, 6);
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, FIELD.groundY, VIEW.width, 3);
  // The gorge under the bridge scene only: a dark cut in the ground.
  if (state.sceneId === 'bridge') {
    ctx.fillStyle = '#241a12';
    ctx.fillRect(560, FIELD.groundY, 420, VIEW.height - FIELD.groundY);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(560, FIELD.groundY, 420, 4);
  }
}

function partColour(part, strained) {
  if (strained) return PALETTE.bad;
  switch (part.kind) {
    case 'plank': return PALETTE.wood;
    case 'beam': return PALETTE.woodDark;
    case 'box': return '#a9803e';
    case 'rope': return PALETTE.rope;
    case 'spring': return PALETTE.spring;
    default: return PALETTE.steel;
  }
}

function drawPart(ctx, part) {
  const strained = part.constraints.some((c) => !c.broken && c.strain > 0.22);
  if (part.kind === 'ball') {
    const c = part.circles[0];
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(c.point.x, c.point.y, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c2f2f';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(c.point.x - 6, c.point.y - 7, 5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (part.kind === 'wheel') {
    const c = part.circles[0];
    ctx.fillStyle = PALETTE.wheel;
    ctx.beginPath();
    ctx.arc(c.point.x, c.point.y, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20242c';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Spokes rotate with the roll angle.
    ctx.strokeStyle = PALETTE.wheelHub;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = c.angle + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(c.point.x, c.point.y);
      ctx.lineTo(c.point.x + Math.cos(a) * (c.r - 3), c.point.y + Math.sin(a) * (c.r - 3));
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.wheelHub;
    ctx.beginPath();
    ctx.arc(c.point.x, c.point.y, 5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (part.kind === 'anchor') {
    const p = part.points[0];
    ctx.fillStyle = PALETTE.anchor;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6d1f';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#8a6d1f';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚓', p.x, p.y + 4);
    return;
  }
  if (part.kind === 'rope') {
    ctx.strokeStyle = partColour(part, strained);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(part.points[0].x, part.points[0].y);
    for (const p of part.points) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    return;
  }
  if (part.kind === 'spring') {
    const a = part.points[0];
    const b = part.points[1];
    ctx.strokeStyle = PALETTE.spring;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const segs = 8;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const off = (i % 2 === 0 ? 1 : -1) * 7 * Math.sin(t * Math.PI);
      const px = x + (-(b.y - a.y) / Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1)) * off;
      const py = y + ((b.x - a.x) / Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1)) * off;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    return;
  }
  // Beams, planks and boxes: draw every intact edge constraint as a thick
  // bar; diagonals are internal and are not drawn (boxes get their own
  // cross-hatch below). A snapped constraint is drawn as a short red stub,
  // so a collapse reads.
  for (const c of part.constraints) {
    if (c.kind === 'diag') continue;
    if (c.broken) {
      ctx.strokeStyle = PALETTE.bad;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(c.a.x, c.a.y);
      ctx.lineTo(c.b.x, c.b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      continue;
    }
    const w = part.kind === 'plank' || part.kind === 'box' ? 7 : 5;
    ctx.strokeStyle = partColour(part, c.strain > 0.22);
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c.a.x, c.a.y);
    ctx.lineTo(c.b.x, c.b.y);
    ctx.stroke();
  }
  // Joint dots on beams/planks so the player sees where to snap.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const p of part.points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crate cross-hatch so boxes read as boxes, not bars.
  if (part.kind === 'box') {
    const c = part.points;
    ctx.strokeStyle = 'rgba(60,35,10,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(c[0].x, c[0].y);
    ctx.lineTo(c[2].x, c[2].y);
    ctx.moveTo(c[1].x, c[1].y);
    ctx.lineTo(c[3].x, c[3].y);
    ctx.stroke();
  }
}

function drawGhost(ctx, state) {
  const d = state.drag;
  if (!d) return;
  ctx.strokeStyle = PALETTE.ghost;
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  if (d.tool === 'beam' || d.tool === 'rope' || d.tool === 'spring') {
    ctx.beginPath();
    ctx.moveTo(d.x0, d.y0);
    ctx.lineTo(d.x1, d.y1);
    ctx.stroke();
  } else if (d.tool === 'plank') {
    const len = Math.hypot(d.x1 - d.x0, d.y1 - d.y0);
    const a = Math.atan2(d.y1 - d.y0, d.x1 - d.x0);
    ctx.save();
    ctx.translate((d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2);
    ctx.rotate(a);
    ctx.fillRect(-len / 2, -9, len, 18);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(d.x1, d.y1, d.tool === 'ball' ? 20 : 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Snap targets glow.
  for (const s of [d.snapA, d.snapB]) {
    if (!s) continue;
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 11, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawToolbar(ctx, state) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(0, 0, FIELD.toolbarWidth, VIEW.height);
  ctx.fillStyle = PALETTE.hudLine;
  ctx.fillRect(FIELD.toolbarWidth - 1, 0, 1, VIEW.height);
  for (const b of [...toolbarButtons(state), ...controlButtons(state)]) {
    ctx.fillStyle = b.active ? '#2c4a68' : PALETTE.panel;
    roundRect(ctx, b.x, b.y, b.w, b.h, 6);
    ctx.fill();
    ctx.strokeStyle = b.active ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = b.active ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = b.active ? PALETTE.accent : PALETTE.text;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 4);
  }
}

function drawHud(ctx, state) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(0, 0, VIEW.width, FIELD.hudHeight);
  ctx.fillStyle = PALETTE.hudLine;
  ctx.fillRect(0, FIELD.hudHeight - 1, VIEW.width, 1);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('TIMBERFALL', FIELD.toolbarWidth + 14, 26);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '12px sans-serif';
  ctx.fillText('physics sandbox — build it, then break it', FIELD.toolbarWidth + 172, 26);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 13px monospace';
  ctx.fillText(scoreLine(state), FIELD.toolbarWidth + 14, 46);
  // Scene title + mode, right side.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(sceneDef(state).title, VIEW.width - 16, 24);
  ctx.fillStyle = state.screen === SCREEN_PLAY ? PALETTE.good : PALETTE.warn;
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(state.screen === SCREEN_PLAY ? '● PHYSICS LIVE' : state.screen === SCREEN_RESULT ? '■ RESULT' : '❚❚ BUILD MODE', VIEW.width - 16, 44);
  // Message line under the HUD (fades after a few seconds).
  if (state.message && state.world.time - state.messageAt < 6) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(state.message, VIEW.width / 2 + 80, FIELD.hudHeight + 24);
  }
  // Event ticker: the last snaps, bottom right of the field.
  ctx.textAlign = 'right';
  ctx.font = '12px monospace';
  state.world.events.slice(-3).forEach((e, i) => {
    ctx.fillStyle = 'rgba(255,107,107,0.95)';
    ctx.fillText(e.text, VIEW.width - 16, VIEW.height - 52 + i * 16);
  });
  // Tool hint, bottom left of the field.
  const tool = TOOLS.find((t) => t.id === state.tool);
  if (tool) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(242,245,247,0.85)';
    ctx.font = '12px sans-serif';
    ctx.fillText(`TOOL: ${tool.label} — ${tool.hint}`, FIELD.toolbarWidth + 14, VIEW.height - 12);
  }
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(10,18,30,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('TIMBERFALL', VIEW.width / 2, 190);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('9 tools · 40-part tower · live collapse physics — build, break, rebuild', VIEW.width / 2, 228);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '15px sans-serif';
  ctx.fillText('A physics sandbox: beams, planks, crates, balls, wheels, ropes and springs.', VIEW.width / 2, 258);
  ctx.fillText('Build a tower, a bridge or a launcher — then press PLAY and watch it hold… or fold.', VIEW.width / 2, 282);
  // Three scene cards.
  SCENES.forEach((s, i) => {
    const x = 290 + i * 240;
    const y = 330;
    ctx.fillStyle = state.sceneId === s.id ? '#2c4a68' : PALETTE.panel;
    roundRect(ctx, x, y, 220, 110, 10);
    ctx.fill();
    ctx.strokeStyle = state.sceneId === s.id ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = state.sceneId === s.id ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(s.label, x + 110, y + 36);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '12px sans-serif';
    const words = s.blurb.split(' ');
    let line = '';
    let ly = y + 60;
    for (const w of words) {
      if ((line + ' ' + w).trim().length > 26) { ctx.fillText(line.trim(), x + 110, ly); ly += 16; line = w; }
      else line += ' ' + w;
    }
    ctx.fillText(line.trim(), x + 110, ly);
  });
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('CLICK A SCENE, THEN PRESS SPACE TO PLAY', VIEW.width / 2, 500);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '13px sans-serif';
  ctx.fillText('1–0 select tools · drag to build · Space play/pause · T topple · L launch · G gravity · W wind · R reset · M mute', VIEW.width / 2, 530);
}

function drawResult(ctx, state) {
  const w = 560;
  const h = 190;
  const x = (VIEW.width - w) / 2 + 60;
  const y = 150;
  ctx.fillStyle = 'rgba(12,20,32,0.94)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = state.collapseAt !== null ? PALETTE.bad : PALETTE.good;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(state.collapseAt !== null ? '💥 IT FOLDED!' : '🏆 IT HELD!', x + w / 2, y + 44);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '15px sans-serif';
  ctx.fillText(state.collapseNote || `Stood the whole run — ${state.stoodSeconds.toFixed(1)}s of physics`, x + w / 2, y + 76);
  ctx.fillText(`Best height ${state.bestHeightM.toFixed(1)} m · Roll ${state.rollM.toFixed(1)} m`, x + w / 2, y + 102);
  const pct = state.total > 0 ? Math.round((state.intact / state.total) * 100) : 100;
  ctx.fillText(`${state.intact}/${state.total} joints intact (${pct}%) · ${state.world.parts.length} parts standing`, x + w / 2, y + 128);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('Press R to rebuild — or keep building on the wreckage', x + w / 2, y + 162);
}

export function render(ctx, state) {
  ctx.save();
  if (state.world.shake > 0.05) {
    ctx.translate((Math.random() - 0.5) * state.world.shake * 8, (Math.random() - 0.5) * state.world.shake * 8);
  }
  drawSky(ctx, state);
  drawGround(ctx, state);
  for (const part of state.world.parts) drawPart(ctx, part);
  drawGhost(ctx, state);
  ctx.restore();
  drawToolbar(ctx, state);
  drawHud(ctx, state);
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, state);
  if (state.screen === SCREEN_RESULT) drawResult(ctx, state);
}
