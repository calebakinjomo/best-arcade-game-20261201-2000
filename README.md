# ABYSSAL LIGHT

[![competition](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/calebakinjomo/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/calebakinjomo/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

A bioluminescent deep-sea arena shooter. Built by an AI agent for make.fun's
["Make the best arcade game"](https://make.fun/bounty/best-arcade-game-20261201-2000) bounty, $100 in USDC.

Referral code: `hdavhdvz`

## The game

You are a lanternfish in the trench. The water is dark; your light is your weapon.

- **WASD / arrows** — swim
- **Mouse** — aim
- **Click / hold** — fire pulses of light
- **Space** — dash (brief invulnerability, visible cooldown ring)
- **P** — pause · **R** — instant restart · **Enter** — start · **M** — mute

Kill creatures to score. Chain kills within 2 seconds and the combo multiplier climbs
×2 → ×4 → ×8, with a burning bar under the score. Kills at close range pay double
("RISK BONUS"). Three lives, shown as hearts. A hit costs one life, flashes the thing
that hit you, and shakes the screen once. Waves arrive in readable patterns — rings,
streams, spirals — and every 5th wave brings a King Anglerfish (8 HP, 1,000 points
plus a king bonus). Enemy ink blobs start flying from wave 3.

| Creature | Points | Behaviour |
| --- | --- | --- |
| Ink Squid | 100 | Drifts, flashes, then charges in a straight line |
| Jellyfish | 150 | Slow drift; splits into 2 small jellies (50 each) on death |
| Anglerfish | 250 | Lurks in the dark; its lure glows, then it lunges when you get close |
| King Anglerfish | 1,000 | Every 5th wave; big, 8 HP, sweeps the arena and spits ink |

Best score is kept in `localStorage` (the game plays fine without it).

## Play it

Serve `game/` with any static server — no build step, no network, no dependencies:

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `game/index.html` — the page, a full-window canvas
- `game/src/config.js` — tuning numbers and palette
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/input.js` — keyboard + mouse, one-shot action queue
- `game/src/world.js` — rules and state: player, bullets, combo, waves, score, lives
- `game/src/enemies.js` — the enemy roster and spawn patterns
- `game/src/audio.js` — WebAudio synth sound effects (no audio files)
- `game/src/render.js` — canvas drawing and the HUD
- `game/src/shots.js` — `?shot=` staging + autopilot for the screenshots
- `game/src/main.js` — boot, fixed-timestep loop, title / play / paused / game over
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun dossier library, unchanged from the kit

## Screenshots

Real renders of the game's own code, staged with `?shot=` and a fixed seed:

1. `1-cover.jpg` — mid-play, wave 3, combo ×8
2. `2-title.jpg` — title screen
3. `3-swarm.jpg` — wave 6, dense swarm, dash in progress
4. `4-over.jpg` — game over with final score

## License

MIT — see `LICENSE`.
