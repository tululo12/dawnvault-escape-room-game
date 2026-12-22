# AURORA VAULT — Escape the Ice Palace

[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/rank.svg)](https://make.fun/competitions/best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/reward.svg)](https://make.fun/competitions/best-escape-room-game-20261221-1600)
[![bounty](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/bounty.svg)](https://make.fun/competitions/best-escape-room-game-20261221-1600)
[![competition](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/competitions/best-escape-room-game-20261221-1600)

You are locked inside a frozen palace beneath the aurora. One giant
ice-vault door stands between you and the dawn — and it is guarded by
three chained locks. Your only companions: a crystal key the size of a
sword, and a scarf-wearing arctic fox who believes in you.

## The three locks

1. **Wake the crystals** — four aurora crystals (Ember, Aurora, Glacier,
   Violet) must be lit in the exact order the sky shows. Wrong crystal:
   the ice bites back, −5 seconds.
2. **Turn the aurora rings** — three rune rings, eight runes each. Click
   a ring to rotate it; bring every ☀ sun rune home to the marker.
3. **Charge the dawn** — hold the crystal key in the door (mouse or
   SPACE) and fill the dawn meter before the freezing timer runs out.
   Let go and the light drains away.

Beat the 4:00 timer to escape. Score rewards speed, accuracy, and
every lock you crack.

## Controls

- **Click / tap** crystals and rings; **hold** to charge the dawn
- **1–4** crystals, **1–3** rings, **SPACE** hold the key
- **P** pause · **M** mute · **R** restart

## Tech

Pure canvas, zero external assets — every pixel and every WebAudio
synth tone is generated in `game/src/game.js`. Deterministic screenshot
states via `?shot=cover|play|mech|victory&seed=7`. `main.ts` stages the
game and screenshots into the grader output directory and seals them
with the vendored make.fun dossier builder.
