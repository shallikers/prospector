# Prospector

A roguelike with a family meta game, in the spirit of Rogue and Hack, with modern low-poly graphics.

Each prospector dives for gems in the basement below the family hut. Gems, books and knowledge pass to the next heir. The Amulet of Yoblled waits on level 20.

Play the latest build: <https://shallikers.github.io/prospector/>

## How Combat Works

Every attack is an opposed roll. The attack hits if the attacker's total is higher than the defender's.

```
Attack  = Base + d100 × (100 + 1.5 × Learned) / 100
Defence = Base + d100 × (100 + 1.5 × Learned) / 100
```

- **Base** comes from your stats, your weapon's fit and your education. It makes you dependable.
- **Learned** comes from experience with the weapon, plus the weapon's quality. It makes you dangerous.
- A d100 of 04 or under always misses.
- A d100 of 96 or over adds another d100, and keeps going on further 96s.
- Winning by 50 is a light critical, by 75 a hard one, and by 100 or more a severe one. The weapon decides what kind.

You never need to know any of this to play. The game tells you how it went in words.

## The Project

- `CLAUDE.md`: the working model for the project.
- `docs/requirements.md`: the stage 1 requirements.
- `docs/design.md`: the full design for every stage.
- `docs/monsters.md`: the stage 1 monster list.

## Playing in Text

The same game can be played in a terminal, one command per line. This is how Claude plays it.

```bash
npm run play -- --seed 4127
```

Type `help` for the commands, such as `move north`, `drink c` or `look 12 30`. The run is saved after every command in `saves/current.jsonl`, and `npm run play` with no seed carries it on. A new seed while a run is saved needs `--new`, so a run is never lost by mistake. The save is the run log: the seed and every command, with what each one did. `npm run play -- --replay <file>` plays a log back and checks it still matches.

`npm run bots -- --seeds 1-50` plays many runs with two bots, one cautious and one that dives, for balancing.
