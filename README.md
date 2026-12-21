# Dawn Vault — Escape Room

[![make.fun](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/c/best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/rank.svg)](https://make.fun/c/best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/reward.svg)](https://make.fun/c/best-escape-room-game-20261221-1600)
[![bounty](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/bounty.svg)](https://make.fun/c/best-escape-room-game-20261221-1600)

You are locked inside the Dawn Vault with one giant golden key and
three mechanisms between you and sunrise. Crack them in order before
the 3-minute timer runs out — every second left is score.

## The three mechanisms

1. **Combination wheel** — the clue digits are carved above the dial.
   Turn with ◀ ▶ (or A/D, or click), lock each digit with ENTER.
2. **Laser mirror** — tilt the mirror with ▲ ▼ (or W/S, or click)
   until the beam bends onto the crystal and it blazes.
3. **Colour levers** — pull the four levers in the clue-dot order
   (click, or keys 1–4). A wrong pull resets the sequence.

Wrong moves cost 50 points. Each mechanism is worth 1000, each locked
digit / correct lever 150, and escaping pays 10 per second remaining.

## Controls & tech

- ENTER / click — start; P — pause; M — mute; R — restart.
- Pure canvas 1280×720, zero assets, WebAudio synth sound effects.
- Deterministic scenes for screenshots: `?shot=cover|play|mech|victory&seed=7`.
- Run the entry with `node main.ts`; it writes `dossier.json` to
  `$MAKEFUN_OUTPUT_DIR` (default `/output`) via the vendored
  `vendor/makefun-game.ts` dossier builder.
