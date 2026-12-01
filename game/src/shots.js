// The screenshot scenes behind ?shot=cover|title|swarm|over. Each one plays the real rules
// forward from a fresh world with a fixed seed, steered by a simple autopilot (keep clear of
// the nearest threat, aim at the nearest enemy, fire always, dash out of trouble), so every
// frame is what a real game looks like and the same seed always gives the same frame.

import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER, PHASE_FIGHT } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Seconds each scene plays forward before the frame is taken. */
const TITLE_SECONDS = 6;
const COVER_SECONDS = 15;
const SWARM_SECONDS = 26;
const OVER_LIMIT_SECONDS = 300;

const SAMPLE = 1 / 30;

/** The autopilot's steering: away from the nearest threat, toward open water. */
function autopilotMove(state, careful) {
  const p = state.player;
  let mx = 0;
  let my = 0;
  let nearest = null;
  let nearestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < nearestD) { nearestD = d; nearest = e; }
  }
  for (const b of state.enemyBullets) {
    if (!b.active) continue;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < nearestD) { nearestD = d; nearest = b; }
  }
  if (careful && nearest !== null && nearestD < 260) {
    // Flee the threat, biased toward the arena centre so we do not corner ourselves.
    mx = (p.x - nearest.x) / nearestD + (FIELD.width / 2 - p.x) / 900;
    my = (p.y - nearest.y) / nearestD + (FIELD.height / 2 - p.y) / 900;
  } else if (careful) {
    // Drift toward the middle of the action, keeping a little distance.
    mx = (FIELD.width / 2 - p.x) / 900;
    my = (FIELD.height / 2 - p.y) / 900;
  }
  const len = Math.hypot(mx, my);
  if (len < 0.05) return { x: 0, y: 0 };
  return { x: mx / len, y: my / len };
}

/** Aim at the nearest enemy (or straight ahead when the arena is empty). */
function autopilotAim(state) {
  const p = state.player;
  let nearest = null;
  let nearestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < nearestD) { nearestD = d; nearest = e; }
  }
  if (nearest === null) return { x: p.x + 200, y: p.y };
  return { x: nearest.x, y: nearest.y };
}

function autopilotInput(state, careful, firing) {
  const p = state.player;
  let nearestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < nearestD) nearestD = d;
  }
  return {
    move: autopilotMove(state, careful),
    aim: autopilotAim(state),
    firing: firing !== false,
    dash: careful && nearestD < 110 && p.dashCd <= 0,
  };
}

/** Run the world forward `seconds` with the autopilot; stop early if the game ends. */
function playForward(world, seconds, careful, firing) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilotInput(world.state, careful, firing);
    if (world.step(STEP, input, false) & EVENT_OVER) return true;
  }
  return world.state.over;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score to
 * show. cover: mid-play on wave 3 with a combo burning. title: the title over drifting
 * creatures. swarm: a dense late wave. over: a careless run that ends on the game-over screen.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'title') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, best: 1240 };
  }
  if (name === 'cover') {
    // Play in short bursts until wave 3 starts fighting.
    let guard = 0;
    while (guard < 120 && !world.state.over) {
      playForward(world, 1, true);
      guard += 1;
      if (world.state.wave === 3 && world.state.phase === PHASE_FIGHT) break;
      if (world.state.wave > 3) break; // overshot: take the frame anyway
    }
    // Hold fire while the wave pours in, so the frame is busy; then open up to light the combo.
    if (!world.state.over && world.state.wave === 3) {
      playForward(world, 2.5, true, false);
      guard = 0;
      while (world.state.comboMult < 4 && guard < 10 && !world.state.over) {
        const active = world.state.enemies.filter((e) => e.active).length;
        if (world.state.phase !== PHASE_FIGHT || active < 3) break;
        playForward(world, 1, true);
        guard += 1;
      }
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'swarm') {
    // Play carefully through the early waves into a dense late wave, then wait until the
    // whole wave is on screen before taking the frame.
    playForward(world, SWARM_SECONDS, true);
    let guard = 0;
    while (world.state.wave < 6 && guard < 60 && !world.state.over) {
      playForward(world, 2, true);
      guard += 1;
    }
    guard = 0;
    while (guard < 40 && !world.state.over) {
      const s = world.state;
      const active = s.enemies.filter((e) => e.active).length;
      if (s.phase === PHASE_FIGHT && s.spawnQueue.length === 0 && active >= 6) break;
      // Hold fire while the wave pours in, so the frame is dense.
      playForward(world, 0.5, true, false);
      guard += 1;
    }
    // Open fire for a beat so bullets and particles are in the frame, then dash.
    if (!world.state.over) playForward(world, 0.6, true);
    const input = autopilotInput(world.state, true);
    input.dash = true;
    world.step(STEP, input, false);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // over: a careless diver — fires but never moves — so the trench catches them.
  const steps = Math.floor(OVER_LIMIT_SECONDS / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = { move: { x: 0, y: 0 }, aim: autopilotAim(world.state), firing: true, dash: false };
    if (world.step(STEP, input, false) & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, best: Math.max(world.state.score, 1240) };
}
