# Clockwork Observatory — Escape Room

[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/rank.svg)](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/rank.svg)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/reward.svg)](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/reward.svg)
[![bounty](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/bounty.svg)](https://make.fun/badge/best-escape-room-game-20261221-1600/tululo12/dawnvault-escape-room-game/bounty.svg)
[![competition](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)

You wake on the marble floor of a clockwork observatory, three minutes before
dawn. The only way out is the great clock-door — a bronze portal three storeys
tall, sealed until its three mechanisms sing in order. In your hand: a glowing
star-key.

## How to play

Open `game/index.html` in any browser. No assets, no network — the whole hall
is painted in canvas code.

1. **Constellation rings** — click each brass ring (or press 1/2/3) to turn it
   until its golden star reaches the arrow at the top. All three stars home
   opens the first lock.
2. **The great gear** — the golden tooth sweeps past the marker faster after
   every catch. Click (or press Space) exactly as it crosses the top, three
   times.
3. **Star-runes** — five carved stones remember an order. Strike them in the
   dome's sequence (click, or keys 1–5); a wrong stone makes the dome forget.

Beat the 3:00 dawn deadline to escape. Score rewards speed and clean play.
`P` pauses, `M` mutes the synth chimes, `R` restarts.

## Screenshots

Deterministic poses via `?shot=cover|play|mech|victory&seed=7` (see
`shots.json`): the hall and star-key, the constellation rings, the great gear
and rune stones, and the dawn portal thrown open.

## Hand-in

`node main.ts` copies `game/` and `screenshots/` to the output directory
(`MAKEFUN_OUTPUT_DIR`, default `/output`) and writes `dossier.json` with the
vendored make.fun library in `vendor/`.

MIT licensed — see `LICENSE`.
