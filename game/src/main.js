// TIMBERFALL — boot, main loop and the self-test / screenshot hooks.
// Open game/index.html in desktop Chrome. ?shot=collapse|vehicle|build|result
// renders a deterministic screenshot scene; ?selftest=1 runs the scripted
// checks and writes the JSON result into document.title and #selftest.
import { VIEW } from './config.js';
import { makeState, loadScene, update } from './world.js';
import { bindInput } from './input.js';
import { render } from './render.js';
import { applyShot } from './shots.js';
import { runSelfTest } from './selftest.js';
import { chime, rumble } from './audio.js';

const params = new URLSearchParams(window.location.search);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const state = makeState(Number(params.get('seed') ?? 1) || 1);
loadScene(state, 'tower');
state.screen = 'title';
bindInput(canvas, state);

let last = performance.now();
let announcedCollapse = false;
let announcedHold = false;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const wasCollapse = state.collapseAt;
  update(state, dt);
  if (state.collapseAt !== null && !announcedCollapse) {
    announcedCollapse = true;
    rumble(state);
  }
  if (state.screen === 'result' && !announcedHold) {
    announcedHold = true;
    if (state.collapseAt === null) chime(state);
  }
  render(ctx, state);
  requestAnimationFrame(frame);
}

if (params.get('selftest') === '1') {
  // Headless run: no animation loop, just the checks + one render.
  const result = runSelfTest(state);
  state.selftest = result;
  document.title = `SELFTEST ${result.passed}/${result.total}`;
  const pre = document.getElementById('selftest');
  if (pre) pre.textContent = JSON.stringify(result, null, 2);
  render(ctx, state);
} else if (params.get('shot')) {
  const caption = applyShot(state, params.get('shot'));
  document.title = `SHOT ${params.get('shot')}: ${caption}`;
  // Refresh the HUD readouts from the stepped world, then render exactly
  // once: the shot frame is deterministic and must not drift live.
  update(state, 0);
  render(ctx, state);
} else {
  requestAnimationFrame(frame);
}
