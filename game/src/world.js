// The game's rules and state, with no drawing and no browser in it: the lanternfish player,
// the enemy pool, light pulses, ink blobs, particles, combo and waves, score, lives and the
// wave flow. step() advances one fixed step and returns what happened as bit flags, so the
// caller can react (sound, announcements) without the world knowing about screens or audio.
// Nothing here allocates after createWorld returns.

import {
  COMBO_WINDOW, ENEMY, FIELD, LIVES, PLAYER, POOL, RISK_RANGE,
  SCORES, STEP, WAVE_BANNER, WAVE_BONUS, WAVE_BREATHER,
} from './config.js';
import {
  KIND_ANGLER, KIND_JELLY, KIND_KING, KIND_NAMES, KIND_SMALL_JELLY, KIND_SQUID,
  armEnemy, blankEnemy, buildWave, updateEnemy,
} from './enemies.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE_CLEAR = 8;
export const EVENT_WAVE_START = 16;
export const EVENT_SHOOT = 32;
export const EVENT_DASH = 64;
export const EVENT_KING = 128;

export const PHASE_BANNER = 0;
export const PHASE_FIGHT = 1;
export const PHASE_BREATHER = 2;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, angle: 0,
    invulnerable: 0, dashT: 0, dashCd: 0, fireT: 0, dashX: 0, dashY: 0,
  };
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) enemies.push(blankEnemy());
  const bullets = [];
  for (let i = 0; i < POOL.bullets; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const enemyBullets = [];
  for (let i = 0; i < POOL.enemyBullets; i += 1) enemyBullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff' });
  const popups = [];
  for (let i = 0; i < POOL.popups; i += 1) popups.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '#fff', size: 16 });
  const bubbles = [];
  for (let i = 0; i < POOL.bubbles; i += 1) bubbles.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 1 + random() * 3, speed: 12 + random() * 26, wobble: random() * Math.PI * 2 });
  // Marine snow: faint specks drifting down through the water column, for depth.
  const snow = [];
  for (let i = 0; i < 70; i += 1) snow.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 0.8 + random() * 1.6, speed: 6 + random() * 14, phase: random() * Math.PI * 2 });

  const state = {
    player, enemies, bullets, enemyBullets, particles, popups, bubbles, snow,
    score: 0, lives: LIVES, wave: 1, kills: 0,
    comboChain: 0, comboMult: 1, comboT: 0,
    phase: PHASE_BANNER, phaseT: WAVE_BANNER, spawnQueue: [], spawnT: 0,
    shake: 0, hitFlash: 0, time: 0, over: false, ambient: false,
    // Last kill info, for the renderer / announcer: what died, where, and what it paid.
    lastKill: { kind: '', points: 0, risk: false, x: 0, y: 0 },
    lastHitBy: { kind: '', x: 0, y: 0 },
  };

  function free(list) {
    for (let i = 0; i < list.length; i += 1) if (!list[i].active) return list[i];
    return null;
  }

  function burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const a = random() * Math.PI * 2;
      const s = (0.3 + random() * 0.7) * speed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.maxLife = 0.4 + random() * 0.5;
      p.life = p.maxLife;
      p.size = 1.5 + random() * 3;
      p.color = color;
    }
  }

  function popup(x, y, text, color, size) {
    const p = free(popups);
    if (p === null) return;
    // Score popups must never drift over the top-centre HUD (score, best score, combo
    // bar): that band runs to about y = 128 in the centre column, and a popup rises
    // ~37 px over its 1.1 s life, so one spawned near the top would float straight into
    // the score text. Push any popup in that column down to clear the band for its
    // whole rise, so the score stays readable no matter where the kill happens.
    const HUD_FLOOR_Y = 170;
    const HUD_HALF_WIDTH = 220;
    if (Math.abs(x - FIELD.width / 2) < HUD_HALF_WIDTH && y < HUD_FLOOR_Y) y = HUD_FLOOR_Y;
    p.active = true;
    p.x = x;
    p.y = y;
    p.text = text;
    p.life = 1.1;
    p.color = color;
    p.size = size || 18;
  }

  function fireInk(x, y, vx, vy) {
    const b = free(enemyBullets);
    if (b === null) return;
    b.active = true;
    b.x = x;
    b.y = y;
    b.vx = vx;
    b.vy = vy;
    b.life = 4;
  }

  function spawnFromPlan(entry) {
    const e = free(enemies);
    if (e === null) return;
    armEnemy(e, entry.kind, entry.x, entry.y, state.wave, random);
  }

  function startWave() {
    state.spawnQueue = buildWave(state.wave, random);
    state.spawnT = 0;
    state.phase = PHASE_BANNER;
    state.phaseT = WAVE_BANNER;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    player.invulnerable = 0;
    player.dashT = 0;
    player.dashCd = 0;
    player.fireT = 0;
    for (const e of enemies) e.active = false;
    for (const b of bullets) b.active = false;
    for (const b of enemyBullets) b.active = false;
    for (const p of particles) p.active = false;
    for (const p of popups) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.kills = 0;
    state.comboChain = 0;
    state.comboMult = 1;
    state.comboT = 0;
    state.shake = 0;
    state.hitFlash = 0;
    state.time = 0;
    state.over = false;
    state.lastKill = { kind: '', points: 0, risk: false, x: 0, y: 0 };
    startWave();
  }

  function awardKill(e) {
    const base = SCORES[KIND_NAMES[e.kind]];
    const close = dist2(player.x, player.y, e.x, e.y) < RISK_RANGE * RISK_RANGE;
    if (state.comboT > 0) state.comboChain += 1;
    else state.comboChain = 1;
    state.comboT = COMBO_WINDOW;
    state.comboMult = Math.min(8, 2 ** (state.comboChain - 1));
    let points = base * state.comboMult;
    if (close) points *= 2;
    state.score += points;
    state.kills += 1;
    state.lastKill = { kind: KIND_NAMES[e.kind], points, risk: close, x: e.x, y: e.y };
    popup(e.x, e.y - e.radius - 6, `+${points}`, close ? '#facc15' : '#eaf6ff', close ? 22 : 18);
    if (close) popup(e.x, e.y + e.radius + 14, 'RISK BONUS', '#facc15', 13);
    const colors = { squid: '#f472b6', jelly: '#67e8f9', smallJelly: '#a5f3fc', angler: '#fb7185', king: '#f43f5e' };
    burst(e.x, e.y, colors[KIND_NAMES[e.kind]], e.kind === KIND_KING ? 40 : 16, e.kind === KIND_KING ? 320 : 220);
    if (e.kind === KIND_KING) {
      state.score += SCORES.kingBonus;
      popup(e.x, e.y - e.radius - 34, `KING BONUS +${SCORES.kingBonus}`, '#ffd166', 20);
      state.shake = Math.max(state.shake, 0.35);
    }
    // A jellyfish bursts into two small jellies.
    if (e.kind === KIND_JELLY) {
      for (let i = 0; i < 2; i += 1) {
        const s = free(enemies);
        if (s === null) break;
        armEnemy(s, KIND_SMALL_JELLY, e.x + (i === 0 ? -18 : 18), e.y, state.wave, random);
      }
    }
  }

  function hurtPlayer(kind, x, y) {
    if (player.invulnerable > 0 || player.dashT > 0) return 0;
    state.lives -= 1;
    player.invulnerable = PLAYER.invulnerable;
    state.shake = 0.45;
    state.hitFlash = 0.5;
    state.lastHitBy = { kind, x, y };
    state.comboChain = 0;
    state.comboMult = 1;
    state.comboT = 0;
    const dx = player.x - x;
    const dy = player.y - y;
    const d = Math.hypot(dx, dy) || 1;
    player.vx = (dx / d) * PLAYER.knockback;
    player.vy = (dy / d) * PLAYER.knockback;
    burst(player.x, player.y, '#7df9ff', 18, 260);
    if (state.lives <= 0) {
      state.over = true;
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  const ctx = {
    player,
    get wave() { return state.wave; },
    random,
    fireInk,
    burst: (x, y, color, n) => burst(x, y, color, n, 160),
  };

  /**
   * One fixed step. `input` is {move:{x,y}, aim:{x,y}, firing, dash} (ignored when harmless).
   * With `harmless` set (the title screen's backdrop) creatures drift, nothing touches the
   * player and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.time += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt);

    // Bubbles always rise, whatever the screen; snow always drifts down.
    for (const b of bubbles) {
      b.y -= b.speed * dt;
      b.wobble += dt * 2;
      b.x += Math.sin(b.wobble) * 12 * dt;
      if (b.y < -8) {
        b.y = FIELD.height + 8;
        b.x = random() * FIELD.width;
      }
    }
    for (const s of snow) {
      s.y += s.speed * dt;
      s.x += Math.sin(state.time * 0.5 + s.phase) * 6 * dt;
      if (s.y > FIELD.height + 4) {
        s.y = -4;
        s.x = random() * FIELD.width;
      }
    }
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
      else p.y -= 34 * dt;
    }

    if (harmless) {
      // Title backdrop: a few creatures drift through the dark; the player idles, lure lit.
      if (random() < dt * 0.5) {
        const e = free(enemies);
        if (e !== null) {
          const kind = random() < 0.5 ? KIND_JELLY : KIND_SQUID;
          armEnemy(e, kind, random() < 0.5 ? -40 : FIELD.width + 40, 80 + random() * 560, 1, random);
        }
      }
      for (const e of enemies) {
        if (!e.active) continue;
        e.x += e.vx * dt * 0.5;
        e.y += Math.sin(e.t * 1.5 + e.seed) * 14 * dt;
        e.t += dt;
        if (e.x < -80 || e.x > FIELD.width + 80) e.active = false;
      }
      player.angle = Math.sin(state.time * 0.6) * 0.3;
      return 0;
    }

    if (state.over) return 0;

    // --- Player ---
    const move = input.move;
    if (player.dashT > 0) {
      player.dashT -= dt;
      player.vx = player.dashX * PLAYER.dashSpeed;
      player.vy = player.dashY * PLAYER.dashSpeed;
    } else {
      player.vx += move.x * PLAYER.accel * dt;
      player.vy += move.y * PLAYER.accel * dt;
      const damp = Math.exp(-PLAYER.friction * dt);
      player.vx *= damp;
      player.vy *= damp;
      const speed = Math.hypot(player.vx, player.vy);
      if (speed > PLAYER.speed) {
        player.vx = (player.vx / speed) * PLAYER.speed;
        player.vy = (player.vy / speed) * PLAYER.speed;
      }
    }
    player.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, player.y + player.vy * dt));
    const aimDx = input.aim.x - player.x;
    const aimDy = input.aim.y - player.y;
    if (Math.hypot(aimDx, aimDy) > 4) player.angle = Math.atan2(aimDy, aimDx);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.dashCd > 0) player.dashCd = Math.max(0, player.dashCd - dt);
    if (input.dash && player.dashCd <= 0 && player.dashT <= 0) {
      player.dashT = PLAYER.dashTime;
      player.dashCd = PLAYER.dashCooldown;
      player.invulnerable = Math.max(player.invulnerable, PLAYER.dashTime + 0.05);
      const dx = move.x !== 0 || move.y !== 0 ? move.x : Math.cos(player.angle);
      const dy = move.x !== 0 || move.y !== 0 ? move.y : Math.sin(player.angle);
      const d = Math.hypot(dx, dy) || 1;
      player.dashX = dx / d;
      player.dashY = dy / d;
      burst(player.x, player.y, '#7df9ff', 10, 180);
      events |= EVENT_DASH;
    }

    // --- Firing ---
    player.fireT -= dt;
    if (input.firing && player.fireT <= 0) {
      const b = free(bullets);
      if (b !== null) {
        b.active = true;
        b.x = player.x + Math.cos(player.angle) * (PLAYER.radius + 6);
        b.y = player.y + Math.sin(player.angle) * (PLAYER.radius + 6);
        b.vx = Math.cos(player.angle) * PLAYER.bulletSpeed;
        b.vy = Math.sin(player.angle) * PLAYER.bulletSpeed;
        b.life = 1.1;
        player.fireT = PLAYER.fireInterval;
        events |= EVENT_SHOOT;
      }
    }

    // --- Combo clock ---
    if (state.comboT > 0) {
      state.comboT -= dt;
      if (state.comboT <= 0) {
        state.comboChain = 0;
        state.comboMult = 1;
      }
    }

    // --- Wave flow ---
    if (state.phase === PHASE_BANNER) {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        state.phase = PHASE_FIGHT;
        events |= EVENT_WAVE_START;
      }
    } else if (state.phase === PHASE_FIGHT) {
      state.spawnT -= dt;
      while (state.spawnQueue.length > 0 && state.spawnT <= 0) {
        const entry = state.spawnQueue.shift();
        spawnFromPlan(entry);
        state.spawnT += 0.35;
      }
      let alive = state.spawnQueue.length;
      for (const e of enemies) if (e.active) alive += 1;
      if (alive === 0) {
        state.score += WAVE_BONUS;
        popup(FIELD.width / 2, FIELD.height / 2 - 40, `WAVE CLEAR +${WAVE_BONUS}`, '#bae6fd', 24);
        state.phase = PHASE_BREATHER;
        state.phaseT = WAVE_BREATHER;
        events |= EVENT_WAVE_CLEAR;
      }
    } else {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        state.wave += 1;
        startWave();
      }
    }

    // --- Enemies ---
    for (const e of enemies) {
      if (!e.active) continue;
      updateEnemy(e, ctx, dt);
      // Touching the player hurts (unless the player is invulnerable or dashing).
      if (player.invulnerable <= 0 && player.dashT <= 0) {
        const rr = e.radius + PLAYER.radius - 4;
        if (dist2(e.x, e.y, player.x, player.y) < rr * rr) {
          e.flash = 0.3;
          events |= hurtPlayer(KIND_NAMES[e.kind], e.x, e.y);
          if (state.over) return events;
        }
      }
    }

    // --- Player bullets ---
    for (const b of bullets) {
      if (!b.active) continue;
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.active) continue;
        const rr = e.radius + PLAYER.bulletRadius;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          b.active = false;
          e.hp -= 1;
          e.flash = 0.12;
          burst(b.x, b.y, '#a5f3fc', 4, 120);
          if (e.hp <= 0) {
            e.active = false;
            const wasKing = e.kind === KIND_KING;
            awardKill(e);
            events |= EVENT_KILL;
            if (wasKing) events |= EVENT_KING;
          }
          break;
        }
      }
    }

    // --- Enemy ink ---
    for (const b of enemyBullets) {
      if (!b.active) continue;
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      if (player.invulnerable <= 0 && player.dashT <= 0) {
        const rr = ENEMY.inkRadius + PLAYER.radius - 4;
        if (dist2(b.x, b.y, player.x, player.y) < rr * rr) {
          b.active = false;
          events |= hurtPlayer('ink', b.x, b.y);
          if (state.over) return events;
        }
      }
    }

    return events;
  }

  reset();
  return { state, reset, step };
}
