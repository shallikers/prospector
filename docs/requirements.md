# Prospector: Stage 1 Requirements

Dec 14, 2026 · @Stephen Shalliker

## 1. Purpose and Scope

Stage 1 is the first playable version of Prospector. It is modelled on Hack: a hut above a 20-level basement dungeon, with the Amulet of Yoblled on level 20. Its job is to prove that the core loop is fun before any other system is added.

The core loop to be proven:

1. Go down from the hut into the basement.
2. Fight, find gems, books and magic items, and learn what they do by trying them.
3. Get rescued when things go wrong, at a cost.
4. Retire, and hand the hut, the journal and the library to an heir.
5. Repeat until the amulet comes home.

The full design is in the Prospector Design Notes doc. This document covers stage 1 only. Where the two differ, this document wins for stage 1.

The following are not in stage 1: the village, the surface world, partners, cousins, traits, tiredness and mental health. They are listed in full near the end of this document.

## 2. Working Model

The working model is the one used for Space Protector. Steve directs and plays, and Claude writes everything.

### 2.1 Roles

- **Steve** owns the design. He sets the priority of each issue and judges the game by playing it. He does not read the code.
- **Claude** writes every line: code, shaders, tests and documentation.
- **The reviewer** is a separate Claude instance that has not seen the work being written. It reviews the code.

People review outcomes, and agents review code.

### 2.2 Tech Stack

Prospector uses the Space Shards tech stack, which is the standard for these games: TypeScript, three.js, Vite, Vitest, Playwright, GitHub Actions and GitHub Pages.

- The shared parts from the series are reused where they fit: the shell (menu, options, controls, credits and pause), the input layer, the sound engine, the mesh approach and the letters.
- Each merge deploys the latest build to GitHub Pages, and Steve plays it in the browser.
- A release to itch.io stays Steve's decision.

A fix to a shared part reaches every game in the series.

### 2.3 Automation

GitHub does the merging, so Steve never has to.

- A pull request merges automatically once the light gate passes and the reviewer has no must-fix findings.
- Main stays protected. Direct pushes, force pushes and deletion are refused.

The merge is made by GitHub's rules, not by Claude's judgement.

### 2.4 Testing

Testing is kept light during development, so the design can keep moving.

| Tier | When it runs | What it covers | Blocks a merge |
| --- | --- | --- | --- |
| Light gate | Every change | The game builds, starts and runs a short scripted play without errors | Yes |
| Full cycle | Overnight, and whenever Steve says "run the full test" | Rules engine tests, scripted runs across many seeds, the reviewer's full pass and debugging | No. Each problem found becomes an issue |

Every dungeon is built from a seed, so any bug can be replayed exactly.

## 3. Look Lab

The look lab is built before stage 1 proper. It lets Steve settle the look and the HUD by experiment, and the settings he locks become requirements.

### 3.1 What the Look Lab Is

The look lab is one hand-made test level in the browser. It holds a lit room, a dark room, corridors, a chasm, a health well, a few monsters, some items and a gem.

- The prospector can walk around it with the real controls.
- A settings panel changes the look live, with no reload.
- Settings can be saved as named presets and compared.

The look lab stays in the build as a developer tool after the look is settled.

### 3.2 Live Controls

The settings panel covers the choices still open.

| Control | Range or options |
| --- | --- |
| Camera | Straight top-down, or tilted at a fixed angle from about 30 to 70 degrees, with or without perspective |
| Wall height | Full, half or low, and whether walls near the prospector fade |
| Grid | Tile gaps on or off, grid line strength, and highlights for reach and targeting |
| Ambient light | Brightness of lit rooms, and how dark corridors and dark rooms are |
| Lantern radius | How far the prospector sees in the dark |
| Remembered areas | How dim and colourless they are |
| Colour palette | Three to five suggested palettes to choose from |
| HUD layout | Classic side panel and message log, modern overlay, or hybrid |
| Letter overlay | Shows the classic letter on each monster, such as "r" for a rat |

Claude suggests the palettes. Steve chooses between them.

### 3.3 Fixed Rules for the Look

Some rules are already decided and are not experiments.

- The style is low-poly 3D with the grid still visible.
- Dynamic lighting is kept to a minimum. Room light is baked when a level is generated.
- Line of sight is worked out on the grid by shadowcasting. Visible areas are bright, remembered areas are dim and unexplored areas are black.
- Gems are the best-looking objects on screen. They glint.
- Animation is simple tweening: hops to move, lunges to attack, recoils when hit and a collapse on death.

The look should feel modern while playing like Rogue.

## 4. Architecture

The game is built from loosely coupled components. The rules engine knows nothing about the screen, so the look, or even the engine, can change later without touching the rules.

### 4.1 Components

Each component has one job.

| Component | Job |
| --- | --- |
| Rules engine | Holds the game state and runs the turn loop, combat, generation, monster behaviour, items and the family. Plain TypeScript with no three.js |
| Data files | Define every monster, weapon, armour, potion, scroll, wand, ring, book and gem, plus every tuning dial |
| Seeded random numbers | Every random choice comes from a seed, so any game can be replayed |
| Event stream | The rules engine reports what happened as events, such as "attack hit with a margin of 62" |
| Presentation | Turns events into words or numbers, depending on the setting |
| Renderer | Draws the state with three.js, using the look lab settings |
| HUD and screens | The hut, the handover screens, inventory, journal and messages |
| Input layer | The shared input layer from the series |
| Save system | Stores the family between sessions |

Adding or rebalancing a monster or item is a data change, not a code change.

### 4.2 Saves

A family is saved as it goes, with no way to undo a bad decision.

- One save slot holds one family.
- The game saves automatically at the hut and on arriving at each new level.
- There is no reloading of an earlier save, as in Hack.
- Saves are stored in the browser, with an option to export a save file and import it again, so a family can move between computers.

The family history and the final score are kept after the family ends.

## 5. The Hut and the Family

The hut is level 1 and the whole of the meta game in stage 1. It is where gains are recorded and passed down.

### 5.1 The Hut

The hut is a single screen with a few places to use.

| Place | What it does |
| --- | --- |
| Gem stash | Holds the family's gems. Their value is the family wealth |
| Weapon store | Holds weapons and armour between runs |
| Library | Holds every recovered book. Books can be read here for a temporary skill on the next run |
| Journal | Lists every item the family has identified, and the family history |
| Bed | Resting brings down the rescuer's frustration |
| Trapdoor | Goes down into the basement |
| Retire | Ends the current prospector's career and starts the heir handover |

The hut can be returned to by the stairs up from level 1, by being rescued, or through the portal on level 20.

### 5.2 The Journal

Item appearances stay the same for the whole family. Once an item is identified, it stays known to every later heir.

- In stage 1 the journal records identifications automatically.
- Gems sorted from glass are recorded too, by appearance.
- The journal also holds the family history, with one line per generation.

Literacy rules for the journal come in a later stage.

### 5.3 Heir Handover

Retirement is the normal end of a career. The heir keeps what the family has built and loses what the parent earned personally.

| Kept by the heir | Lost at handover |
| --- | --- |
| The hut and the gem stash | Level and experience |
| Stored weapons and armour | Career stat gains |
| The journal | Learned weapon skills |
| The library | Items carried that were not stored |

A newly generated basement is made for each heir. The amulet, if it was home, returns to level 20.

### 5.4 Childhood Study

The heir chooses library books they studied growing up. This is the stage 1 version of school.

- Each book chosen gives a starting skill.
- The mix of books gives a simple class label. For example, three weapon books make a Fighter and three books on gems make a Gem Hunter.
- The number of books the heir can study is set by the parent's retirement rating.

A family that brings home more books gives each heir a wider start.

### 5.5 Retirement Rating

Each career earns a rating when the prospector retires. The rating goes into the family history and sets the heir's study slots.

- The rating is based on depth reached, gems banked, books recovered and whether the amulet came home.
- The rating is shown in words with a title, such as "A Modest Career" or "A Legend of the Deep".
- The family score is the running total of every rating.

Retiring at a high point beats limping on.

### 5.6 Handover Screens

The handover runs as five screens, in this order:

1. The retirement rating and its line in the family history.
2. The heir's stats, rolled with some variation.
3. Choosing books for childhood study.
4. Choosing weapons and armour from the store.
5. Going down into the new basement.

The whole handover should take under a minute.

## 6. The Basement Dungeon

The basement has 20 levels below the hut. Each heir gets a newly generated basement, and its levels stay the same for that prospector's whole career.

### 6.1 Generation

Stage 1 uses one generator, built on Hack-style rooms and passages with loops.

1. Place the rooms. Mostly rectangles of mixed sizes, with the odd cross-shaped or round room. No overlaps.
2. Connect every room once, using a minimum spanning tree, so no room is stranded.
3. Add loops where two places are close on the map but far apart on foot, as Brogue does.
4. Dig the passages. Tunnels wind a little, as if dug. Doors sit where passages meet rooms, and a few are secret.
5. Prune most dead ends. The ones left usually hide something.
6. Place one to three stairs down, far from the stairs up. They land in different places on the next level.
7. Mark some rooms as lit and the rest as dark.

Deeper levels are bigger, with more loops and more irregular rooms.

### 6.2 Chasms

A chasm is a hole in the floor that looks down into the level below.

- The level below shows faintly through the chasm.
- Jumping in drops the prospector to the level below and costs some health.
- Levitation floats the prospector over a chasm.
- Chasms only lead down.

Chasms are an extra route down, never the only one.

### 6.3 Ways Down and Digging

A route down is always found or earned, never free.

- Stairs and chasms are the normal ways down.
- The pick digs sideways only, through rock and walls. It cannot dig down.
- A wand of digging digs down in stages, one charge per stage: a small pit, a bigger pit, a small hole, then a drop to the level below.
- A half-dug pit stays on the map and can trip a chasing monster.

Stairs up lead back towards the hut.

### 6.4 Sight and Memory

The prospector sees what is lit and in line of sight.

- Lit rooms are seen in full once the prospector is inside or looking in.
- In the dark, the prospector sees as far as the lantern reaches.
- Line of sight is worked out on the grid by shadowcasting.
- Remembered areas are drawn dim and colourless.
- The Memory stat sets how well a level is remembered after leaving and coming back.
- A scroll of amnesia wipes the map memory of the current level.

The map is the player's main tool, so memory loss should be felt but rare.

## 7. Stats, Skills and Levelling

Stage 1 has a small set of stats and skills. Genetics and education arrive in later stages, so in stage 1 every heir's stats are rolled fresh with some variation.

### 7.1 Stats

Four stats are proposed for stage 1.

| Stat | What it does |
| --- | --- |
| Strength | Weapon fit for strength weapons, damage, and how much can be carried |
| Dexterity | Weapon fit for dexterity weapons, and defence |
| Constitution | Health, and resistance to poison |
| Memory | How well a level is remembered after leaving it |

Each stat's actual value is its rolled value, plus career gains from levels, plus temporary boosts from potions and rings.

### 7.2 Skills

Each skill has a base value and a learned value, as the combat rules need.

| Skill | What it does |
| --- | --- |
| One skill per weapon type | Eleven skills, one for each weapon type |
| Throwing | Thrown items, including potions and glass |
| Sneaking | Moving quietly and getting past monsters |
| Intuition | How clear the rescuer's warning is. Senses traps and ambushes |
| Gem Knowledge | Sorting gems from glass |
| Mining | Digging speed and safety with the pick |
| Smithing | Judging weapons, in words such as "better balanced than your mace" |
| Monster Lore | Shows a monster's condition and what it is about to do |

The learning skills, Maths, Languages and Magic, come with the village in a later stage.

### 7.3 How Skills Grow

Skills grow by use and by books.

- A skill used successfully is ticked.
- At a level-up, or on reaching a new deepest level, each ticked skill is rolled against with a d100. A roll above the skill improves it, so low skills improve faster, as in Call of Cthulhu.
- A book read during a run gives a temporary skill boost for that run.
- A book chosen for childhood study adds to the heir's starting base skill.

All skill growth is based on use, apart from books.

### 7.4 Levels and Experience

Experience is gained from killing things and from doing things.

- Experience comes from kills, reaching a new deepest level, reading a book for the first time and identifying an item.
- Levels raise health and give small stat gains.
- Heavy use can raise a stat at the next level-up. Swinging a heavy mace a lot can give a strength bonus.
- Level gains last the whole career and are not passed on.

Levels change stats and health. Items change fighting.

## 8. Combat

Combat is turn based on the grid. Walking into a monster attacks it. The rules below are published in the game's README for players who want the detail.

### 8.1 The Attack Roll

Every attack is an opposed roll. The attack hits if the attacker's total is higher than the defender's.

```latex
\begin{aligned}
\text{Attack} &= B_a + \text{d100} \times \frac{100 + 1.5\,L_a}{100} \\
\text{Defence} &= B_d + \text{d100} \times \frac{100 + 1.5\,L_d}{100}
\end{aligned}
```

B is base skill and L is learned skill.

- Base for an attack is the stat the weapon suits, plus the weapon skill's base, plus temporary boosts.
- Learned for an attack is the weapon skill's learned value, plus the weapon's quality.
- Defence uses dexterity, armour and the defender's own skills in the same way.
- The 1.5 multiplier is a tuning dial.

Genetics, and in stage 1 the rolled stats, make a fighter dependable. Learning makes them dangerous.

### 8.2 Fumbles and Open-Ended Rolls

The plain d100 is checked before it is scaled.

- A d100 of 04 or under always misses. A fumble usually has no other effect, but at worst the prospector hits themselves.
- A d100 of 96 or over adds an extra d100 to the total, as in Rolemaster. Another 96 or over rolls again.

Fumbles stay at 4% and open-ended rolls at 5% for everyone.

### 8.3 Criticals

The winning margin sets the critical's level, and the weapon decides what kind of critical it is.

| Margin | Level | In words |
| --- | --- | --- |
| 50 or more | Light | "A telling blow" |
| 75 or more | Hard | "A brutal hit" |
| 100 or more | Severe | "A devastating strike" |

How the weapon shapes a critical:

- Slashing weapons cause bleeding. Sharpness deepens it.
- Crushing weapons stun or knock back. Weight lengthens the effect.
- Piercing weapons stick in or bypass armour. The point and quality decide how much.

The margins and effect sizes are tuning dials.

### 8.4 Damage and Health

Damage comes from the weapon, with player and weapon modifiers. Health is a number inside the rules engine.

- Health is shown as hearts or words by default, and as numbers when that setting is on.
- Monsters follow the same combat rules as the prospector.
- Monsters do not respawn. Each level has one set of monsters.

At zero health the prospector collapses, and the rescue rules apply.

## 9. Weapons and Armour

Weapons have several stats, so no two feel quite the same. A player knows what feels better, and a min-maxer can match a weapon to an heir.

### 9.1 Weapon Types

There are eleven weapon types, each with its own skill. The kind sets the critical effect, and the stat it suits sets the weapon fit.

| Weapon | Kind | Suits | Feature |
| --- | --- | --- | --- |
| Pick | Pierce | Strength | Digs sideways as well as fights. The prospector's tool |
| Dagger | Pierce | Dexterity | Quick. Strong against a monster that has not seen you |
| Short sword | Slash | Dexterity | All-rounder |
| Broadsword | Slash | Strength | Heavy hitter |
| Axe | Slash | Strength | Big, bloody criticals |
| Mace | Crush | Strength | Stuns |
| War hammer | Crush | Strength | Knocks back |
| Spear | Pierce | Dexterity | Reaches two squares |
| Staff | Crush | Dexterity | Helps defence |
| Sling | Crush, ranged | Dexterity | Fires stones, glass or gems |
| Bow | Pierce, ranged | Dexterity | Long range |

The sling and bow need ammunition: stones and glass for the sling, arrows for the bow.

### 9.2 Weapon Stats

Every weapon carries the same set of stats.

| Stat | Effect |
| --- | --- |
| Weight | Hits harder. Suits strength |
| Sharpness | More damage, and deeper bleeding on a critical |
| Balance | Easier to hit with. Suits dexterity |
| Quality | How well it is made. Adds to learned skill |

Quality shows in words: crude, plain, fine and masterwork. Better weapons are found deeper.

### 9.3 Improving Weapons

Weapons are improved with scrolls in stage 1.

- Enchant Weapon raises quality.
- Honing raises sharpness.
- Balancing raises balance.
- The Smithing skill describes a weapon in words and compares it with the one in hand.

Upgrades, sockets and the weapon rack come in stage 2.

### 9.4 Armour

Armour comes in three weights. Heavier armour blocks more but is louder, which matters for sneaking.

- Light armour.
- Medium armour.
- Heavy armour.

Armour is improved with the Enchant Armour scroll.

## 10. Items and Identification

Everything magical is unknown until it is tried. Appearances are randomised once per family, so a fizzy blue potion means the same thing to every heir.

### 10.1 Identification

An item is identified by using it, by watching it work, or with a scroll of identify.

- Drinking a potion, reading a scroll, zapping a wand or wearing a ring identifies it if the effect is obvious.
- Throwing a potion at a monster, or zapping a wand at one, identifies it by watching.
- A scroll of identify names one item.
- Once identified, an item type is recorded in the journal for the whole family.
- Unidentified items show only their appearance, such as "a bottle of fizzy blue stuff" or "a scroll labelled XOR FEB".

The player can also give an unknown item type their own name, as in NetHack.

### 10.2 Potions

There are about 14 potion types.

- Good: healing, greater healing, strength, dexterity, speed, night sight, detect monsters, detect gems and levitation.
- Bad: poison, confusion, sleep, blindness and hallucination.

Stat potions give temporary boosts only.

### 10.3 Scrolls

There are about 13 scroll types.

- Good: light, mapping, teleport, identify, scare monsters, enchant armour and recharging.
- Weapon improvement: Enchant Weapon, Honing and Balancing.
- Bad: aggravate monsters, summon monster, fire and amnesia.

A scroll is used up when it is read.

### 10.4 Wands

There are ten wand types. Wands have limited charges, shown in words such as "a few left" unless numbers are switched on.

| Wand | Effect |
| --- | --- |
| Striking | A force bolt that hits one target |
| Fire | A bolt of fire that can set things alight |
| Cold | A bolt of cold that slows what it hits |
| Lightning | A bolt that bounces off walls, so careless aim can hit the prospector |
| Sleep | Puts monsters in a line to sleep |
| Digging | Tunnels through rock, and digs down in stages |
| Teleport Other | Sends a monster elsewhere on the level |
| Slow Monster | Halves a monster's speed |
| Light | Lights up the area |
| Speed Monster | Speeds up whatever it hits |

The scroll of recharging adds charges to a wand.

### 10.5 Other Finds

The rest of the stage 1 finds are simple.

- **Rings.** A few types, such as strength and dexterity. They work while worn.
- **Books.** Read in a run for a temporary skill, or brought home to the library for childhood study. Each teaches one skill. Titles are book jokes, such as Falling Off the Cliff by Irene Dover.
- **Gems and glass.** About eight gem types, each with a glass look-alike. Gems are banked at the hut as family wealth.
- **Touchstone.** A rare find that tells gems from glass. The Gem Knowledge skill also sorts them.
- **Health wells.** Drinking heals. Each well gives a few drinks and then visibly dries up.
- **Traps.** Pits, darts and alarms. Intuition helps spot them.

There is no food, because there is no hunger in stage 1.

### 10.6 Rarity by Depth

Rarity follows a few simple rules, with the details as tuning dials.

- Common items appear on every level. Rare items mostly appear deeper.
- Gem value rises with depth, and so does the share of glass among the gem finds.
- Weapon and armour quality rises with depth.
- Every level holds at least one book or magic item.

The player should feel that going deeper pays.

## 11. Monsters

Stage 1 has 40 monsters across the 20 levels, plus three guardians on level 20. The full list, with levels, behaviours and notes, is the [Stage 1 Monsters](https://claude.ai/artifact/XM9kz9Emj4zxR878m8Pym4#d303f7f1-2962) tab of the design notes.

### 11.1 Spawning

Monsters are placed when a level is generated. No new monsters appear during a run.

- Each monster has a band of levels where it normally appears.
- Packs and war bands grow larger deeper down.
- Colour variants appear deeper and are tougher, as in Moria.
- A small chance of a monster from deeper down is allowed, as in Hack. The rescuer's warning reflects it.

Monster stats are set from their level band and tuned in playtesting.

### 11.2 Behaviour

Monster behaviour is varied but consistent, so players can learn it. Each monster has one behaviour type.

| Type | Behaviour |
| --- | --- |
| Throwers | Throw their weapons when the prospector is in range |
| The weak or scared | Run away when hurt or frightened. This applies to every type unless its notes say otherwise |
| Angered | Move towards the prospector once they notice them |
| Clever | Wait beside doors and at junctions |
| Pack | Move together with boids-style flocking |
| Loner | Avoid other creatures |
| Dark dweller | Prefer the dark and do not chase into the light |
| Hoarder | Stay close to their loot |
| Trap | Strike from a hide but do not roam |
| Friendly creatures | Warn nearby creatures of their kind when attacked |

Where a behaviour can be deterministic rather than random, it is.

### 11.3 Models

Monster models are generated in code at first, in the low-poly style.

- Colour variants use the same model with a different colour.
- References from the asset reference library are gathered before each model is made.
- A model can later be swapped for an asset pack or hand-made model without touching the rules.
- The look lab's letter overlay shows each monster's classic letter.

Each monster should be recognisable from its outline alone.

## 12. Rescue, Death and the Amulet

The rescuer and the amulet escape give stage 1 its jeopardy. A family can only end through a gamble the player was warned about.

### 12.1 Rescue

At zero health the prospector collapses. Usually the rescuer drags them home.

- The rescuer takes some, but not all, of the gear the prospector was carrying.
- Each rescue raises the rescuer's frustration.
- Resting in the hut bed brings some of the frustration back down.
- Deeper levels are riskier, so the rescuer is less willing to go there.
- Whether the rescuer comes depends on the depth, the frustration and a roll.

The rescuer is a comic character in the spirit of Del Boy. The name and dialogue are still to be written.

### 12.2 Warnings

Each time the prospector goes down a level, the rescuer's mood warns of the risk. The Intuition skill makes the warning clearer and more reliable.

| Risk | Example warning |
| --- | --- |
| Low | "He'll grumble but he'll come." |
| Rising | "He's getting fed up with you." |
| High | "He's had enough of you." |
| Certain | "Nobody's coming down here for you." |

The warning also reminds the player of the benefits of retiring.

### 12.3 True Death

True death happens when the rescuer does not come. In stage 1, a true death ends the family.

- The family history and final score are shown and kept.
- A new family can then be started.

There are no cousins in stage 1.

### 12.4 The Amulet Escape

Level 20 is a sealed set piece. The escape happens across that level, not up all 20 levels.

- Locked doors are visible on level 20 before the amulet is taken, but cannot be opened.
- A town portal sits elsewhere on the level, well away from the amulet, with more than one route to it where the layout allows.
- Taking the amulet activates the portal and opens every locked door, releasing the level 20 guardians.
- The amulet must reach the hut through the portal to count.
- If the prospector collapses while carrying the amulet, the rescuer will not touch it, and it returns to its place on level 20.
- Bringing it home gives the top retirement rating.
- When that prospector retires or dies, the amulet returns to level 20 for the next generation.

A player who maps the level while it is quiet can plan the escape before taking the amulet.

## 13. Controls, HUD and Words

The game is played with the keyboard or the mouse. The HUD layout is chosen in the look lab.

### 13.1 Controls

Both keyboard and mouse play are supported from the start.

| Action | Keyboard | Mouse |
| --- | --- | --- |
| Move or attack | Arrow keys, number pad, or the Hack keys h, j, k, l, y, u, b and n | Click a square to walk there. Click a monster to attack it |
| Wait a turn | Full stop or number pad 5 | Click the prospector |
| Pick up | g or comma | Click an item underfoot |
| Inventory | i | Click the bag |
| Use an item | q to drink, r to read, z to zap, P to put on, w to wield, t to throw | From the inventory |
| Stairs | Greater-than and less-than signs | Click the stairs |
| Search for secrets | s | A button on the HUD |
| Journal | J | Click the book |

Keys can be remapped in the options. Touch controls come with the phone version, after stage 1.

### 13.2 HUD

The HUD shows what the player needs and no more.

- Health, shown as hearts or words.
- Current depth and the deepest level reached.
- The weapon in hand and the armour worn.
- A message log of what just happened.
- The inventory, opened on demand.

The layout, classic side panel or modern overlay, is settled in the look lab.

### 13.3 Words or Numbers

The game shows words by default, in keeping with the heritage principle. A setting switches on numbers.

| Shown | With words | With numbers on |
| --- | --- | --- |
| Health | Hearts, or "badly hurt" | Current and maximum health |
| A hit | "A brutal hit" | Damage dealt and the roll margin |
| A monster's state | "Bloodied" | Its health, if Monster Lore allows |
| Wand charges | "A few left" | The number of charges |
| A weapon | "A fine broadsword, well balanced" | Its stats |
| Gem wealth | "A modest stash" | Its value |

In later stages the Maths skill unlocks numbers in the game itself. In stage 1 the setting stands in for it, and also helps testing.

## 14. Tuning, Scope and Acceptance

This section lists what is tuned in play, what is left out and how stage 1 is judged finished.

### 14.1 Tuning Dials

These values live in the data files and are set in playtesting.

- The learned skill multiplier, starting at 1.5.
- The critical margins and effect sizes.
- Experience needed per level, and the gains from each level.
- The number of loops per level, room counts and level size by depth.
- How often chasms appear.
- Monster level bands, pack sizes and the chance of a monster from deeper down.
- Item and gem rarity by depth, and the share of glass.
- The rescuer's frustration per rescue, recovery per rest, and willingness by depth.
- The number of childhood study slots per retirement rating.
- Wand charges and health well drinks.

Every dial can be changed without touching code.

### 14.2 Out of Scope

These are planned for later stages and are not built in stage 1.

| Not in stage 1 | Planned for |
| --- | --- |
| Weapon rack, upgrades, sockets and magic weapons | Stage 2 |
| Monster behaviours beyond the ten types | Stage 2 |
| Village, plots, teachers, classes, Maths, Languages and Magic | Stage 3 |
| Genetic stats, family lore and traits | Stage 4 |
| Surface world, nexus, regions and counting systems | Stage 5 |
| Titles, legends, the king, court and story threads | Stage 6 |
| Mental health, tiredness, partners, cousins and scars | Stage 7 |
| Landmarks other than health wells, eating corpses, skeletons and ghosts | Later stages |
| Phone version and touch controls | After stage 1 |

Anything not listed in this document is out of scope for stage 1.

### 14.3 Acceptance

Stage 1 is finished when Steve has played it and these all hold:

- A family can play through several generations, with the hut, journal and library carried over each time.
- The amulet can be won and brought home through the portal on level 20.
- A warned-of true death ends the family and shows its history and score.
- Every item type can be found and identified, and identification is remembered for the family.
- All 40 monsters and the three guardians appear and behave as their type says.
- The game runs in the browser from GitHub Pages without errors.

The final test is simple: Steve wants to play one more generation.

## 15. Proposed Defaults to Approve

These points were filled in by Claude to complete the requirements. They have not yet been agreed, and each one can be ticked or changed.

- [ ] Four stats for stage 1: strength, dexterity, constitution and memory.
- [ ] The stage 1 skill list: one skill per weapon type, plus Throwing, Sneaking, Intuition, Gem Knowledge, Mining, Smithing and Monster Lore.
- [ ] The first prospector starts with a plain pick, light armour, a lantern and one unknown potion.
- [ ] Health is a hidden number, shown as hearts or words.
- [ ] Controls support both the Hack keys and click-to-move.
- [ ] Words are shown by default, with a setting to show numbers.
- [ ] Saves cannot be reloaded, but can be exported and imported.
- [ ] Whether the rescuer comes depends on depth, frustration and a roll.
- [ ] The rescuer will not carry the amulet. If the prospector collapses with it, it returns to level 20.
- [ ] Retirement ratings are shown as words and a title, such as "A Legend of the Deep".
- [ ] Monster stats are set from each monster's level band.

Once these are agreed, the requirements are ready for Claude Code to start with the look lab.
