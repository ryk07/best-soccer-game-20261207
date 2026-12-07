# Lantern League — Night Final

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ryk07/best-soccer-game-20261207/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ryk07/best-soccer-game-20261207/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

An original 8-a-side soccer game that plays offline in a desktop browser
from static files. You are the Ember Foxes (orange) against the Tide Whales
(blue) in a two-half night final under the lanterns, ends swapped at
half-time, with a scoreboard, a match clock and a full-time result screen.

## Play

Serve the game folder and open it in Chrome:

```
node serve.ts
# then open http://localhost:8080
```

Or hand the entry in the way the grader does:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

- **WASD / arrow keys** — move the player under the gold ring
- **Mouse** — aim passes and shots
- **Space** — pass to the teammate you are aiming at
- **E** — through ball into space ahead of a runner
- **Hold click (or L)** — charge a shot, release to strike; overcharge and it skies
- **F** — tackle, or call the second man to press while you contain
- **Q** — switch player · **Shift** — sprint (drains stamina)
- **P** — pause · **M** — mute

## What is in the match

Passing, pressing, shooting and stamina that reward shaping a move rather
than chasing the ball: the team block shifts with play, the first man
presses and the second screens, forwards bend runs off the last defender,
and the keeper guards his arc and dives. The ball travels, rises, bounces
and rings off the posts. Goals, throw-ins, corners, goal kicks, fouls and
free kicks, half-time with ends swapped, and a full-time statistics screen
(possession, shots, passes, tackles, corners, fouls). Every sound — crowd,
whistle, boot, post — is synthesised with Web Audio; there are no assets
and no network requests.

Match length (2, 4 or 6 real minutes for 90 match minutes) and difficulty
are chosen on the title screen.

## Layout

- `game/` — the playable game (`index.html` plus ES modules in `game/src/`)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output and writes the dossier with `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game
- `serve.ts` — local static server for play-testing

MIT licensed. Built for the make.fun best soccer game bounty:
https://make.fun/c/best-soccer-game-20261207-1600
