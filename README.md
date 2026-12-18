# sigilclash

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/skyleradi/sigilclash/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/skyleradi/sigilclash/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

SIGILCLASH — Duel of the Five Sigils. A complete card duel that runs in a desktop browser from
static files with no build step and no network request: 8000 Vitality, five elements, Wardens
summoned in attack or defence position, Sigils and face-down Wards, and a heuristic opponent
you can read off its board.

## Run it

```sh
node serve.ts          # http://localhost:8080
```

## Layout

- `game/index.html`, `game/css/table.css` — the page shell and every card frame and motion
- `game/src/cards.js` — the card pool: five elements, ten Wardens, five Sigils, three Wards
- `game/src/engine.js` — the rules as pure functions over one duel object
- `game/src/ai.js` — the Hollow Warden's heuristics and the Read panel
- `game/src/state.js` — the store, selectors and the fixed screenshot scenes
- `game/src/render.js` — DOM builders for the table, the hands, the HUDs and the banners
- `game/src/fx.js` — WebAudio sounds, floating numbers, shake and confetti
- `game/src/main.js` — boot, input, the turn machine and the `?shot=` hooks
- `main.ts` — copies `game/` and `screenshots/` to the output and writes `dossier.json`

Screenshots are real renders of the game's own code: `index.html?shot=table|title|win|lose`.

License: MIT (see `LICENSE`).
