// Canvas drawing and the HUD: the deep-sea backdrop, every creature's silhouette, the
// lanternfish player, light pulses, particles, and the score / hearts / wave / combo readouts.
// One renderer owns the canvas; draw(state, screen, best) paints one frame.

import { FIELD, LIVES, PALETTE } from './config.js';
import { PHASE_BANNER, PHASE_BREATHER } from './world.js';
import { KIND_ANGLER, KIND_JELLY, KIND_KING, KIND_SMALL_JELLY, KIND_SQUID } from './enemies.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const HEART_R = 11;

function heartPath(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.3, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.3);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.3, y - r * 0.1, x, y + r * 0.9);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  // Keep the 1280x720 field at its true aspect in any window: letterbox, never stretch.
  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
    canvas.style.left = `${Math.floor((window.innerWidth - FIELD.width * scale) / 2)}px`;
    canvas.style.top = `${Math.floor((window.innerHeight - FIELD.height * scale) / 2)}px`;
  }
  window.addEventListener('resize', fit);
  fit();

  function glowCircle(x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawBackground(state) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.waterTop);
    g.addColorStop(1, PALETTE.waterBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // God rays from the surface, slowly swaying.
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 4; i += 1) {
      const x = 180 + i * 300 + Math.sin(state.time * 0.12 + i * 1.7) * 40;
      ctx.fillStyle = PALETTE.ray;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 90, 0);
      ctx.lineTo(x + 240, FIELD.height);
      ctx.lineTo(x + 60, FIELD.height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Marine snow.
    ctx.fillStyle = 'rgba(190, 227, 248, 0.35)';
    for (const s of state.snow) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rising bubbles.
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.35)';
    ctx.lineWidth = 1;
    for (const b of state.bubbles) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // The trench floor: a low hill with glowing coral dots and dark rocks.
    const floor = ctx.createLinearGradient(0, FIELD.height - 84, 0, FIELD.height);
    floor.addColorStop(0, 'rgba(10, 42, 66, 0)');
    floor.addColorStop(1, '#0a2a42');
    ctx.fillStyle = floor;
    ctx.fillRect(0, FIELD.height - 84, FIELD.width, 84);
    ctx.fillStyle = '#0d3550';
    ctx.beginPath();
    ctx.moveTo(0, FIELD.height);
    ctx.quadraticCurveTo(220, FIELD.height - 52, 480, FIELD.height - 26);
    ctx.quadraticCurveTo(760, FIELD.height - 6, 1020, FIELD.height - 34);
    ctx.quadraticCurveTo(1180, FIELD.height - 48, FIELD.width, FIELD.height - 18);
    ctx.lineTo(FIELD.width, FIELD.height);
    ctx.closePath();
    ctx.fill();
    // Coral glints along the floor.
    for (let i = 0; i < 14; i += 1) {
      const cx = ((i * 173.3) % FIELD.width) + 20;
      const cy = FIELD.height - 8 - ((i * 37.7) % 26);
      const hue = i % 3 === 0 ? '#f472b6' : i % 3 === 1 ? '#67e8f9' : '#ffd166';
      glowCircle(cx, cy, 7, hue, 0.5);
      ctx.fillStyle = hue;
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSquid(e) {
    const telegraph = e.state === 1;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(Math.atan2(e.vy, e.vx) + Math.PI / 2);
    const flash = e.flash > 0;
    const body = flash ? '#ffffff' : PALETTE.squid;
    glowCircle(0, 0, e.radius * 2.4, PALETTE.squid, telegraph ? 0.5 : 0.25);
    // Mantle.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -e.radius);
    ctx.quadraticCurveTo(e.radius * 0.9, -e.radius * 0.4, e.radius * 0.55, e.radius * 0.5);
    ctx.quadraticCurveTo(0, e.radius * 0.9, -e.radius * 0.55, e.radius * 0.5);
    ctx.quadraticCurveTo(-e.radius * 0.9, -e.radius * 0.4, 0, -e.radius);
    ctx.fill();
    // Eyes.
    ctx.fillStyle = '#0b1020';
    ctx.beginPath();
    ctx.arc(-e.radius * 0.28, -e.radius * 0.15, 3.4, 0, Math.PI * 2);
    ctx.arc(e.radius * 0.28, -e.radius * 0.15, 3.4, 0, Math.PI * 2);
    ctx.fill();
    // Tentacles, waving.
    ctx.strokeStyle = body;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i += 1) {
      const wave = Math.sin(e.t * 6 + i * 1.3) * 5;
      ctx.beginPath();
      ctx.moveTo(i * e.radius * 0.22, e.radius * 0.55);
      ctx.quadraticCurveTo(i * e.radius * 0.3 + wave, e.radius * 0.95, i * e.radius * 0.34 + wave * 1.4, e.radius * 1.25);
      ctx.stroke();
    }
    ctx.restore();
    if (telegraph) {
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 10 + Math.sin(e.t * 30) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawJelly(e, small) {
    const r = e.radius;
    const pulse = 1 + Math.sin(e.t * 3 + e.seed) * 0.08;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(pulse, 1 / pulse);
    const flash = e.flash > 0;
    const body = flash ? '#ffffff' : (small ? PALETTE.smallJelly : PALETTE.jelly);
    glowCircle(0, 0, r * 2.2, body, 0.3);
    // Dome.
    ctx.fillStyle = body;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0);
    ctx.quadraticCurveTo(r * 0.7, r * 0.35, 0, r * 0.2);
    ctx.quadraticCurveTo(-r * 0.7, r * 0.35, -r, 0);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Inner glow spot.
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.4, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    // Tentacles.
    ctx.strokeStyle = body;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i += 1) {
      const wave = Math.sin(e.t * 4 + i * 1.8 + e.seed) * 6;
      ctx.beginPath();
      ctx.moveTo(i * r * 0.32, r * 0.15);
      ctx.quadraticCurveTo(i * r * 0.32 + wave, r * 0.8, i * r * 0.4 + wave, r * 1.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAngler(e, king) {
    const r = e.radius;
    const lunge = e.state === 1;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(Math.atan2(e.vy, e.vx));
    const flash = e.flash > 0;
    const body = flash ? '#ffffff' : (king ? PALETTE.king : PALETTE.angler);
    glowCircle(0, 0, r * (king ? 2.6 : 2.0), body, lunge ? 0.5 : 0.22);
    // Body: a lopsided teardrop, mouth first.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.quadraticCurveTo(r * 0.4, -r * 0.95, -r * 0.7, -r * 0.55);
    ctx.quadraticCurveTo(-r * 1.05, 0, -r * 0.7, r * 0.55);
    ctx.quadraticCurveTo(r * 0.4, r * 0.95, r, 0);
    ctx.fill();
    // Belly.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.1, r * 0.35, r * 0.55, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    // Teeth.
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < (king ? 7 : 5); i += 1) {
      const tx = r * 0.82 - i * r * 0.1;
      const ty = -r * 0.42 + (i % 2) * r * 0.84;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - 7, ty + (i % 2 === 0 ? 5 : -5));
      ctx.lineTo(tx - 2, ty + (i % 2 === 0 ? 9 : -9));
      ctx.closePath();
      ctx.fill();
    }
    // Eye.
    ctx.fillStyle = '#0b1020';
    ctx.beginPath();
    ctx.arc(r * 0.35, -r * 0.3, king ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 0.35 + 1.5, -r * 0.32, 2, 0, Math.PI * 2);
    ctx.fill();
    // Tail fin.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, 0);
    ctx.lineTo(-r * 1.35, -r * 0.4);
    ctx.lineTo(-r * 1.35, r * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // The lure: a stalk with a glowing bulb, always drawn upright, brightest before a lunge.
    const lureX = e.x + Math.cos(e.angle || 0) * 0;
    const lureY = e.y - r * 0.9;
    ctx.save();
    ctx.strokeStyle = body;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y - r * 0.4);
    ctx.quadraticCurveTo(e.x + 8, e.y - r * 0.8, lureX, lureY);
    ctx.stroke();
    const lureGlow = lunge ? 0.9 : 0.45 + Math.sin(e.t * 5 + e.seed) * 0.2;
    glowCircle(lureX, lureY, king ? 34 : 22, PALETTE.lure, lureGlow);
    ctx.fillStyle = PALETTE.lure;
    ctx.beginPath();
    ctx.arc(lureX, lureY, king ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEnemy(e) {
    if (e.kind === KIND_SQUID) drawSquid(e);
    else if (e.kind === KIND_JELLY) drawJelly(e, false);
    else if (e.kind === KIND_SMALL_JELLY) drawJelly(e, true);
    else if (e.kind === KIND_ANGLER) drawAngler(e, false);
    else if (e.kind === KIND_KING) drawAngler(e, true);
  }

  function drawPlayer(state) {
    const p = state.player;
    // Invulnerability blink: dimmed, never fully gone, so the player stays readable.
    const flashing = p.invulnerable > 0 && Math.floor(state.time * 14) % 2 === 0;
    ctx.save();
    if (flashing) ctx.globalAlpha = 0.35;
    ctx.translate(p.x, p.y);
    glowCircle(0, 0, 90, PALETTE.player, 0.35);
    ctx.rotate(p.angle);
    // Tail.
    ctx.fillStyle = '#2dd4ee';
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(-30, -12);
    ctx.lineTo(-30, 12);
    ctx.closePath();
    ctx.fill();
    // Body: a glowing lanternfish.
    const grad = ctx.createLinearGradient(-16, 0, 18, 0);
    grad.addColorStop(0, '#0e7490');
    grad.addColorStop(0.6, PALETTE.player);
    grad.addColorStop(1, PALETTE.playerCore);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.quadraticCurveTo(8, -15, -14, -8);
    ctx.quadraticCurveTo(-20, 0, -14, 8);
    ctx.quadraticCurveTo(8, 15, 20, 0);
    ctx.fill();
    // Belly light spots.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(-6 + i * 8, 5 + (i % 2) * 2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Eye.
    ctx.fillStyle = '#082f49';
    ctx.beginPath();
    ctx.arc(11, -4, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Dorsal fin.
    ctx.fillStyle = '#0891b2';
    ctx.beginPath();
    ctx.moveTo(-2, -12);
    ctx.lineTo(6, -20);
    ctx.lineTo(10, -11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Lure stalk + bulb, swaying ahead of the fish.
    const lureX = p.x + Math.cos(p.angle) * 26 + Math.sin(state.time * 3) * 3;
    const lureY = p.y + Math.sin(p.angle) * 26 - 10;
    ctx.save();
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.angle) * 12, p.y + Math.sin(p.angle) * 12 - 6);
    ctx.lineTo(lureX, lureY);
    ctx.stroke();
    glowCircle(lureX, lureY, 26, PALETTE.lure, 0.6 + Math.sin(state.time * 4) * 0.15);
    ctx.fillStyle = PALETTE.lure;
    ctx.beginPath();
    ctx.arc(lureX, lureY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Dash cooldown ring under the player.
    if (p.dashCd > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = PALETTE.muted;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * (1 - p.dashCd / 1.5)));
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBullets(state) {
    for (const b of state.bullets) {
      if (!b.active) continue;
      glowCircle(b.x, b.y, 18, PALETTE.bullet, 0.7);
      ctx.fillStyle = '#ecfeff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of state.enemyBullets) {
      if (!b.active) continue;
      glowCircle(b.x, b.y, 20, PALETTE.ink, 0.55);
      ctx.fillStyle = '#c4b5fd';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4c1d95';
      ctx.beginPath();
      ctx.arc(b.x - 2, b.y - 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPopups(state) {
    ctx.textAlign = 'center';
    for (const p of state.popups) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.min(1, p.life * 1.6);
      ctx.font = `bold ${p.size}px ${'Trebuchet MS, sans-serif'}`;
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(state, best, screen) {
    // Score, big, top-centre; best score under it.
    ctx.textAlign = 'center';
    ctx.font = `bold 44px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.text;
    ctx.shadowColor = 'rgba(125, 249, 255, 0.7)';
    ctx.shadowBlur = 14;
    ctx.fillText(String(state.score), FIELD.width / 2, 52);
    ctx.shadowBlur = 0;
    ctx.font = `15px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`BEST ${Math.max(best, state.score)}`, FIELD.width / 2, 76);

    // Combo bar under the score, burning down while the chain is open.
    if (state.comboT > 0 && state.comboMult > 1) {
      const w = 180;
      const x0 = FIELD.width / 2 - w / 2;
      const y0 = 88;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.fillRect(x0, y0, w, 7);
      ctx.fillStyle = PALETTE.combo;
      ctx.fillRect(x0, y0, w * (state.comboT / 2.0), 7);
      ctx.font = `bold 17px ${'Trebuchet MS, sans-serif'}`;
      ctx.fillStyle = PALETTE.combo;
      ctx.fillText(`COMBO x${state.comboMult}`, FIELD.width / 2, y0 + 26);
    }

    // Wave, top-left.
    ctx.textAlign = 'left';
    ctx.font = `bold 26px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`WAVE ${state.wave}`, 28, 46);
    ctx.font = `15px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.muted;
    const alive = state.enemies.filter((e) => e.active).length + state.spawnQueue.length;
    ctx.fillText(screen === SCREEN_PLAY ? `${alive} creatures left` : 'dive deep, shine bright', 28, 70);

    // Lives as hearts, top-right.
    ctx.textAlign = 'right';
    ctx.font = `bold 15px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('LIVES', FIELD.width - 28, 30);
    for (let i = 0; i < LIVES; i += 1) {
      const x = FIELD.width - 40 - i * 30;
      const y = 52;
      ctx.fillStyle = i < state.lives ? PALETTE.heart : PALETTE.heartEmpty;
      ctx.shadowColor = i < state.lives ? 'rgba(251, 113, 133, 0.8)' : 'transparent';
      ctx.shadowBlur = i < state.lives ? 10 : 0;
      heartPath(ctx, x, y, HEART_R);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Wave banner / breather text.
    if (state.phase === PHASE_BANNER && screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.font = `bold 54px ${'Trebuchet MS, sans-serif'}`;
      ctx.fillStyle = PALETTE.banner;
      ctx.shadowColor = 'rgba(125, 249, 255, 0.8)';
      ctx.shadowBlur = 22;
      ctx.fillText(state.wave % 5 === 0 ? `WAVE ${state.wave} — KING ANGLERFISH` : `WAVE ${state.wave}`, FIELD.width / 2, FIELD.height / 2 - 60);
      ctx.shadowBlur = 0;
    } else if (state.phase === PHASE_BREATHER && screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.font = `bold 30px ${'Trebuchet MS, sans-serif'}`;
      ctx.fillStyle = PALETTE.banner;
      ctx.fillText('WAVE CLEAR — breathe…', FIELD.width / 2, FIELD.height / 2 - 60);
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(2, 10, 26, 0.78)';
    ctx.strokeStyle = 'rgba(125, 249, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.fill();
    ctx.stroke();
  }

  function drawTitle(state, best) {
    panel(FIELD.width / 2 - 360, 150, 720, 380);
    ctx.textAlign = 'center';
    ctx.font = `bold 72px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.player;
    ctx.shadowColor = 'rgba(125, 249, 255, 0.9)';
    ctx.shadowBlur = 26;
    ctx.fillText('ABYSSAL LIGHT', FIELD.width / 2, 240);
    ctx.shadowBlur = 0;
    ctx.font = `20px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('a bioluminescent deep-sea arena shooter', FIELD.width / 2, 282);
    ctx.font = `18px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WASD move  ·  mouse aim  ·  click fire  ·  SPACE dash', FIELD.width / 2, 340);
    ctx.fillText('chain kills for combo  ·  close kills pay double  ·  P pause  ·  R restart', FIELD.width / 2, 370);
    if (best > 0) {
      ctx.font = `bold 20px ${'Trebuchet MS, sans-serif'}`;
      ctx.fillStyle = PALETTE.combo;
      ctx.fillText(`BEST SCORE  ${best}`, FIELD.width / 2, 420);
    }
    ctx.font = `bold 24px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.player;
    ctx.fillText('press ENTER or click to dive in', FIELD.width / 2, 486);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(1, 4, 9, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(FIELD.width / 2 - 260, 250, 520, 200);
    ctx.textAlign = 'center';
    ctx.font = `bold 48px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', FIELD.width / 2, 330);
    ctx.font = `19px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P or ENTER to keep diving  ·  R to restart', FIELD.width / 2, 372);
    ctx.fillText('M to mute', FIELD.width / 2, 402);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(1, 4, 9, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(FIELD.width / 2 - 340, 150, 680, 400);
    ctx.textAlign = 'center';
    ctx.font = `bold 64px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.danger;
    ctx.shadowColor = 'rgba(248, 113, 113, 0.8)';
    ctx.shadowBlur = 22;
    ctx.fillText('GAME OVER', FIELD.width / 2, 240);
    ctx.shadowBlur = 0;
    ctx.font = `19px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('the trench keeps your light', FIELD.width / 2, 276);
    ctx.font = `bold 22px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('FINAL SCORE', FIELD.width / 2, 330);
    ctx.font = `bold 64px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.player;
    ctx.shadowColor = 'rgba(125, 249, 255, 0.8)';
    ctx.shadowBlur = 18;
    ctx.fillText(String(state.score), FIELD.width / 2, 402);
    ctx.shadowBlur = 0;
    ctx.font = `bold 20px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = state.score >= best && state.score > 0 ? PALETTE.combo : PALETTE.muted;
    ctx.fillText(state.score >= best && state.score > 0 ? `NEW BEST!  ${best}` : `BEST  ${best}`, FIELD.width / 2, 442);
    ctx.font = `19px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`waves cleared: ${Math.max(0, state.wave - 1)}   ·   creatures lit: ${state.kills}`, FIELD.width / 2, 480);
    ctx.font = `bold 22px ${'Trebuchet MS, sans-serif'}`;
    ctx.fillStyle = PALETTE.player;
    ctx.fillText('press R to dive again', FIELD.width / 2, 522);
  }

  function draw(state, screen, best) {
    ctx.save();
    if (state.shake > 0) {
      const s = state.shake * 22;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    drawBackground(state);
    for (const e of state.enemies) if (e.active) drawEnemy(e);
    if (screen !== SCREEN_TITLE) drawPlayer(state);
    else drawPlayer(state);
    drawBullets(state);
    drawParticles(state);
    drawPopups(state);
    ctx.restore();

    // Red flash on a hit.
    if (state.hitFlash > 0) {
      ctx.fillStyle = `rgba(244, 63, 94, ${state.hitFlash * 0.28})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }

    drawHud(state, best, screen);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw };
}
