// The enemy roster and the spawn patterns, with no drawing and no browser in it. Each enemy
// is a plain object in a pool; updateEnemy advances one fixed step given a context the world
// supplies (player position, a random source, and callbacks to fire ink or burst particles).

import { ENEMY, FIELD } from './config.js';

export const KIND_SQUID = 0;
export const KIND_JELLY = 1;
export const KIND_SMALL_JELLY = 2;
export const KIND_ANGLER = 3;
export const KIND_KING = 4;

export const KIND_NAMES = ['squid', 'jelly', 'smallJelly', 'angler', 'king'];

/** Fresh enemy object, inactive, for the pool. */
export function blankEnemy() {
  return {
    active: false, kind: KIND_SQUID, x: 0, y: 0, vx: 0, vy: 0, hp: 1, radius: 20,
    t: 0, state: 0, stateT: 0, angle: 0, flash: 0, seed: 0, inkT: 0, chargeX: 0, chargeY: 0,
  };
}

const TUNING = {
  [KIND_SQUID]: ENEMY.squid,
  [KIND_JELLY]: ENEMY.jelly,
  [KIND_SMALL_JELLY]: ENEMY.smallJelly,
  [KIND_ANGLER]: ENEMY.angler,
  [KIND_KING]: ENEMY.king,
};

/** Fill an inactive enemy in as `kind` at (x, y), scaled a little by wave. */
export function armEnemy(enemy, kind, x, y, wave, random) {
  const tune = TUNING[kind];
  enemy.active = true;
  enemy.kind = kind;
  enemy.x = x;
  enemy.y = y;
  enemy.hp = tune.hp;
  enemy.radius = tune.radius;
  enemy.t = 0;
  enemy.state = 0;
  enemy.stateT = 0.5 + random() * 1.2;
  enemy.angle = random() * Math.PI * 2;
  enemy.flash = 0;
  enemy.seed = random() * Math.PI * 2;
  enemy.inkT = 1.5 + random() * 2;
  const speedScale = 1 + Math.min(0.6, (wave - 1) * 0.05);
  enemy.vx = (random() - 0.5) * tune.driftSpeed * speedScale;
  enemy.vy = (random() - 0.5) * tune.driftSpeed * speedScale;
}

/**
 * One wave's spawn plan: an ordered list of {kind, x, y, delay}. Wave N fields N+2 enemies
 * (plus the King on every 5th wave) in readable patterns — a ring around the arena, a stream
 * pouring in from one edge, or a spiral — picked by wave number so each wave reads differently.
 */
export function buildWave(wave, random) {
  const plan = [];
  const count = wave + 2;
  const pattern = wave % 3;
  const margin = 60;
  let delay = 0;
  const push = (kind, x, y) => {
    plan.push({ kind, x, y, delay });
    delay += 0.35 + random() * 0.25;
  };

  if (wave % 5 === 0) {
    push(KIND_KING, FIELD.width / 2, -80);
  }
  for (let i = 0; i < count; i += 1) {
    // Roster shifts as waves climb: jellies from wave 2, anglers from wave 3.
    let kind = KIND_SQUID;
    const roll = random();
    if (wave >= 3 && roll < 0.3) kind = KIND_ANGLER;
    else if (wave >= 2 && roll < 0.55) kind = KIND_JELLY;
    if (pattern === 0) {
      // Ring: enemies arrive around the arena's edge.
      const a = (i / count) * Math.PI * 2 + random() * 0.4;
      push(kind, FIELD.width / 2 + Math.cos(a) * 560, FIELD.height / 2 + Math.sin(a) * 300);
    } else if (pattern === 1) {
      // Stream: a line pouring in from a random edge.
      const edge = Math.floor(random() * 4);
      const along = margin + random() * (FIELD.width - margin * 2);
      const across = margin + random() * (FIELD.height - margin * 2);
      if (edge === 0) push(kind, along, -40);
      else if (edge === 1) push(kind, along, FIELD.height + 40);
      else if (edge === 2) push(kind, -40, across);
      else push(kind, FIELD.width + 40, across);
    } else {
      // Spiral: positions winding in from the edge toward the middle.
      const a = i * 2.4;
      const r = 420 - i * 26;
      push(kind, FIELD.width / 2 + Math.cos(a) * r, FIELD.height / 2 + Math.sin(a) * r * 0.66);
    }
  }
  return plan;
}

/** Steer (x, y) toward (tx, ty) at `speed`, writing into out. */
function seek(e, tx, ty, speed, dt) {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy) || 1;
  e.vx = (dx / d) * speed;
  e.vy = (dy / d) * speed;
  e.x += e.vx * dt;
  e.y += e.vy * dt;
}

/**
 * Advance one enemy one fixed step. `ctx` carries the player, the wave, the random source, and
 * two callbacks: ctx.fireInk(x, y, vx, vy) and ctx.burst(x, y, color, n) for ink and particles.
 * Returns nothing; the world reads e.state / e.flash to draw telegraphs.
 */
export function updateEnemy(e, ctx, dt) {
  const { player, wave, random } = ctx;
  const tune = TUNING[e.kind];
  const speedScale = 1 + Math.min(0.6, (wave - 1) * 0.05);
  e.t += dt;
  if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;

  if (e.kind === KIND_SQUID) {
    // Drift, then telegraph (flash) and charge in a straight line at the player's spot.
    if (e.state === 0) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.state = 1;
        e.stateT = tune.telegraph;
        e.flash = tune.telegraph;
        e.chargeX = player.x;
        e.chargeY = player.y;
      }
    } else if (e.state === 1) {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.state = 2;
        const cx = e.chargeX - e.x;
        const cy = e.chargeY - e.y;
        const d = Math.hypot(cx, cy) || 1;
        e.vx = (cx / d) * tune.chargeSpeed * speedScale;
        e.vy = (cy / d) * tune.chargeSpeed * speedScale;
        e.stateT = 0.9;
      }
    } else {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.state = 0;
        e.stateT = 1.2 + random() * 1.4;
        e.vx = (random() - 0.5) * tune.driftSpeed * speedScale;
        e.vy = (random() - 0.5) * tune.driftSpeed * speedScale;
      }
    }
  } else if (e.kind === KIND_JELLY || e.kind === KIND_SMALL_JELLY) {
    // Slow pulsing drift toward the player; small jellies are quicker and bolder.
    const speed = tune.driftSpeed * speedScale * (0.7 + 0.6 * Math.abs(Math.sin(e.t * 2 + e.seed)));
    seek(e, player.x, player.y, speed, dt);
  } else if (e.kind === KIND_ANGLER) {
    // Lurk in the dark, lure glowing; when the player comes close, lunge.
    if (e.state === 0) {
      e.x += e.vx * dt * 0.4;
      e.y += e.vy * dt * 0.4;
      if (dist < tune.lungeRange) {
        e.state = 1;
        e.stateT = 0.4;
        e.flash = 0.4;
      }
    } else if (e.state === 1) {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.state = 2;
        e.vx = (dx / dist) * tune.lungeSpeed * speedScale;
        e.vy = (dy / dist) * tune.lungeSpeed * speedScale;
        e.stateT = 0.7;
      }
    } else {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.stateT -= dt;
      if (e.stateT <= 0) {
        e.state = 0;
        e.vx = (random() - 0.5) * tune.driftSpeed;
        e.vy = (random() - 0.5) * tune.driftSpeed;
      }
    }
  } else if (e.kind === KIND_KING) {
    // Sweeps across the arena in a wide sine, spitting ink; its bulk is the telegraph.
    e.angle += dt * 0.9;
    const targetX = FIELD.width / 2 + Math.sin(e.angle) * (FIELD.width / 2 - 120);
    const targetY = 180 + Math.sin(e.angle * 2.3) * 170;
    seek(e, targetX, targetY, tune.sweepSpeed * speedScale, dt);
    e.inkT -= dt;
    if (e.inkT <= 0 && wave >= ENEMY.inkFromWave) {
      e.inkT = 1.1 + random() * 0.6;
      ctx.fireInk(e.x, e.y + e.radius * 0.5, (dx / dist) * ENEMY.inkSpeed, (dy / dist) * ENEMY.inkSpeed);
    }
  }

  // Squids spit an ink blob now and then, from wave 3 on.
  if ((e.kind === KIND_SQUID || e.kind === KIND_ANGLER) && wave >= ENEMY.inkFromWave) {
    e.inkT -= dt;
    if (e.inkT <= 0 && dist < 520) {
      e.inkT = 2.6 + random() * 1.8;
      ctx.fireInk(e.x, e.y, (dx / dist) * ENEMY.inkSpeed, (dy / dist) * ENEMY.inkSpeed);
    }
  }

  // Soft walls: enemies bounce off the arena edge instead of leaving it.
  if (e.x < e.radius) { e.x = e.radius; e.vx = Math.abs(e.vx); }
  if (e.x > FIELD.width - e.radius) { e.x = FIELD.width - e.radius; e.vx = -Math.abs(e.vx); }
  if (e.y < e.radius) { e.y = e.radius; e.vy = Math.abs(e.vy); }
  if (e.y > FIELD.height - e.radius) { e.y = FIELD.height - e.radius; e.vy = -Math.abs(e.vy); }
}
