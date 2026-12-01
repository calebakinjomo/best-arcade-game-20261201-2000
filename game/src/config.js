// Every tuning number and colour for ABYSSAL LIGHT, in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const LIVES = 3;

/** Seconds a kill chain stays open; a kill inside the window raises the combo. */
export const COMBO_WINDOW = 2.0;
/** Kills closer than this many pixels to the player pay double ("RISK BONUS"). */
export const RISK_RANGE = 150;
/** Points for clearing a wave. */
export const WAVE_BONUS = 250;
/** The wave banner shows this long; the breather between waves lasts this long. */
export const WAVE_BANNER = 1.1;
export const WAVE_BREATHER = 1.5;

export const PLAYER = {
  radius: 16,
  speed: 350,
  accel: 2600,
  friction: 5.2,
  fireInterval: 0.13,
  bulletSpeed: 760,
  bulletRadius: 5,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.5,
  invulnerable: 1.6,
  knockback: 340,
};

/** Points per enemy kind. */
export const SCORES = {
  squid: 100,
  jelly: 150,
  smallJelly: 50,
  angler: 250,
  king: 1000,
  kingBonus: 500,
};

export const ENEMY = {
  squid: { radius: 20, hp: 1, driftSpeed: 70, chargeSpeed: 460, telegraph: 0.55 },
  jelly: { radius: 24, hp: 2, driftSpeed: 46 },
  smallJelly: { radius: 12, hp: 1, driftSpeed: 95 },
  angler: { radius: 22, hp: 3, driftSpeed: 55, lungeSpeed: 520, lungeRange: 260, lureRange: 340 },
  king: { radius: 58, hp: 8, sweepSpeed: 130 },
  /** Ink blobs start flying from this wave on. */
  inkFromWave: 3,
  inkSpeed: 210,
  inkRadius: 7,
};

/** How many things can exist at once; pools are allocated once, at boot. */
export const POOL = { enemies: 48, bullets: 96, enemyBullets: 64, particles: 320, popups: 24, bubbles: 40 };

export const PALETTE = {
  deep: '#020617',
  waterTop: '#04122e',
  waterBottom: '#010409',
  ray: 'rgba(56, 189, 248, 0.08)',
  player: '#7df9ff',
  playerCore: '#e0feff',
  lure: '#ffd166',
  bullet: '#a5f3fc',
  squid: '#f472b6',
  squidInk: '#c084fc',
  jelly: '#67e8f9',
  smallJelly: '#a5f3fc',
  angler: '#fb7185',
  king: '#f43f5e',
  ink: '#a78bfa',
  particle: '#7dd3fc',
  text: '#eaf6ff',
  muted: '#7fa8c9',
  heart: '#fb7185',
  heartEmpty: '#334155',
  combo: '#facc15',
  danger: '#f87171',
  banner: '#bae6fd',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'abyssal-light.best';
