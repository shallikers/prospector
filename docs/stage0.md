# Prospector: Stage 0 Requirements

Agreed with Steve, the product owner, on 19 December 2026. The full design for later stages is in docs/design.md; the stage 1 requirements are in docs/requirements.md.

## 1. Purpose and Scope

Stage 0 is Hack with an alternate combat system. It is a single run down 20 levels to fetch the Amulet of Yoblled, drawn as flat overhead tiles with every number shown. Its job is to get the rules and the balance right before the family game is built on top in stage 1.

Stage 0 is published as Prospector Classic, the flat game with the monster pictures, on itch.io and in the arcade. Stage 1 is the family game to come.

### 1.1 What Stage 0 Proves

1. The combat system plays well: opposed d100 rolls, base and learned skill, fumbles, open-ended rolls and criticals.
2. The dungeon is fair and varied: Hack-style levels 1 to 18, the Maze on 19 and the Temple on 20.
3. Monsters, weapons and levels are balanced against each other within the Hack canon.
4. The rules engine runs on its own, with no graphics, so Claude can play it and a 3D view can drop on top later.

### 1.2 How the Work Runs

1. Claude builds stage 0 to this spec, with the proposed numbers in the data files.
2. Claude learns to play it through the text play interface.
3. Scripted bots play many seeds to gather the numbers.
4. Claude proposes a balance in plain English, within the Hack canon. Steve plays it and decides.

The numbers in this spec are proposals. Final numbers come from step 4.

### 1.3 In and Out

| In stage 0 | Waits for stage 1 or later |
| --- | --- |
| One do-or-die run from level 1 to the amulet and the portal home | The hut, the family, heirs and the handover |
| Five stats, 14 skills and experience levels | Books for study, memoirs and the retirement rating |
| 13 weapons, shields and three weights of armour | The rescuer. Death ends the run, as in Hack |
| Potions, scrolls, wands, rings, gems, traps, health wells | Words mode. Every number is shown |
| Obelisks that teach skills | XYZZY, PLOVER, vaults and themed regions |
| The monster roster and the three guardians | The 3D view, sound and the series shell |
| Flat tile view in the browser and a text interface for Claude | Classes, elders and class guides |

Where this spec and the stage 1 requirements differ, this spec wins for stage 0.

## 2. Screens, Controls and the Play Interface

Stage 0 has one game, with two front ends: a flat tile view in the browser for Steve, and a text interface for Claude and the bots. Both send the same actions to the same rules engine.

### 2.1 The Tile View

The browser shows the level from directly above, one square per tile.

| Thing | How it is drawn |
| --- | --- |
| Rock | Near black |
| Wall | Dark grey stone |
| Floor, lit room | Light warm grey |
| Floor, dark room or passage | Mid grey |
| Door | Brown, open or shut; a secret door looks like wall until found |
| Stairs | A pale tile with a down or up chevron |
| Chasm | Black with a faint lighter rim |
| Portcullis | Grey bars across the square |
| Obelisk | A monolith: a tall black slab in the proportions 4 by 9, with a glowing pale edge that dims once it has been read |
| Health well | A blue circle |
| Trap, once found | A red mark |
| Items | Simple flat shapes in the item’s colour: a bottle, a scroll, a rod, a ring, a gem, a weapon. Weapons and ammunition are steel blue, and scrolls are parchment. Every weapon, ammunition, armour and shield has its own picture, the same on the map as in the bag |
| Monsters | A flat silhouette in a round badge, in their colour. A family shares one figure, such as the rats or the trolls. Options can show the Hack letters instead |
| The prospector | A white miner with a helmet lamp, a lantern and a pick, or the @ sign with letters on. Weapons and scrolls are not white, so the common finds are never mistaken for the prospector |

- Squares in sight are drawn in full colour. Remembered squares are drawn dim and colourless, but never darker than a set least brightness, so a remembered passage stays visible against unseen rock. Unseen squares are black.
- No pixel art. Tiles are drawn as shapes, so they are sharp at any size.
- The view scales to any window and keeps the prospector in view.
- The same pictures are used in lunges and kills, and in the Journal's monster manual.

#### The 3D View

Options has a MAP choice: classic, the flat view above, or 3D. Both show the same game; only the map is drawn differently.

- The level is a low-poly board seen from the south, above and behind the prospector, like a board game on the table. The grid shows between the floor slabs.
- Walls stand as blocks; doors have frames; stairs, obelisks, wells, gates, altars and items are small models. Weapons, ammunition, armour and shields lie on the floor as their pictures.
- Squares in sight, remembered squares and unseen squares follow the same rules and colours as the classic view. The lantern warms the floor round the prospector.
- Creatures are stand-in figures: their picture, or letter, standing on a round base with a rim in their colour. Halos ring the base; Monster Lore's health bar floats above. Real figures come later, from references agreed first.
- Slides, teleport fades, lunges and kills play on the board. Words, flashes and the low-health pulse are the same as in the classic view.
- A tap picks the square of floor, or the figure, under the finger. Drag pans and pinch or the wheel zooms, as in the classic view.
- The 3D code is only downloaded when 3D is chosen. If a device cannot draw it, the classic view stays and the log says so.

#### Prospector Classic

Prospector Classic is the flat game on its own: the classic view with the monster pictures, and the letters option, but no 3D view. It is the edition published on itch.io. It is built from the same source with `npm run build:classic`, into `dist-classic`. That build has no MAP option, and leaves the 3D code, three.js and the look lab out of the download.

### 2.2 Screen Layout

- **Map:** the tile view, filling most of the window.
- **Status strip:** one line with health and maximum, and experience level and points. A NEW mark shows when the Character or Journal tab has something not yet looked at. A tap on the strip opens the Character tab. Depth and score are on the map's frame, and the turn count under the map.
- **Halos:** a monster with a condition wears a coloured ring round its letter, one colour per family: blue, it cannot act (asleep, paralysed or stunned); yellow, it is acting wildly (confused, blind or seeing things); purple, it is stuck (held or in a pit); red, it is losing health (bleeding); orange, it is running away. No word sits on the monster. Looking at it names the condition, and the first time a colour is seen, what the colour means. The Journal lists the colours learned this run.
- **Conditions:** the prospector's lasting conditions, such as BLIND or CONFUSED, show as tags in the bottom right of the map until they wear off. Words near the prospector are only ever passing ones.
- **Movement:** the prospector and every monster slide from square to square in about a tenth of a second, and the view glides after the prospector. A fast monster slides through each square it crosses. When walking or running, each slide fits inside one step. Teleports fade out and back in; stairs and falls snap. A monster stepping into view simply appears. Words and lunges wait until the slide ends. With reduced motion set on the device, moves are instant.
- **Discovery cards:** after drinking, reading or zapping something, and whenever an item is identified (by wielding or wearing it, a scroll of identify, smithing, or a stone sorted from glass), when a cursed item sticks, and when an obelisk is read, a card at the top of the map says what happened in plain words. LEARNED marks a kind identified for the first time. When a drink or read shows nothing, the card says "Nothing obvious happened." and offers to name the kind if one is still carried. The card does not stop play: it stays until tapped or the next action, and sits above the bag when the bag is open.
- **Feedback on the map:** as things happen, short words appear over the square and fade. Words about a monster rise above it; words about the prospector sink below the @, so the two never mix.
    - A blow is named by the share of the victim's most health it took. The prospector's blows are GRAZE, HIT, HARD HIT or BRUTAL, in gold. Blows against the prospector say what they cost: SCRATCH, WOUND, BAD WOUND or SAVAGE, in red. A miss shows no word: the lunge with nothing after it says so. BLOCKED and a larger CRITICAL also show, as do conditions such as POISONED.
    - In melee the attacker's letter lunges part of the way to its target and back, so whose blow it was is seen before any word is read. In an exchange of blows, each lunge plays just before its word, in turn.
    - The status strip shakes when the prospector is hurt.
    - A struck monster flashes white, and the prospector flashes red when hurt. A killed monster shrinks away with KILLED.
    - Experience gained rises from the status strip, and LEVEL UP fills the middle of the map.
    - Below a third of health, the map's frame pulses red.
    - Once Monster Lore has told the prospector a monster's health, a thin health bar shows under its letter.
    - Only squares in sight and on screen get words. With reduced motion set on the device, words fade in place, and the frame's pulse, the lunge and the shake are off.
    - On Android phones, the strongest thing in a turn gives one short vibration: being hit, a critical against you, dropping below a third of health, levelling up, or your own critical or kill. A Vibration switch is in Options on phones that can vibrate. iPhones do not let web pages vibrate, so they get none.
- **Message log:** the last few messages, in words, such as “You hit the hill orc.” The Messages tab shows each with its rolls. On a phone the log shows four lines, so a message that wraps can still be read. Each message starts on a new line, with no mark before it. A tap on the log opens the Messages tab, where the whole run's log scrolls back.
- **The Bag, Character, Journal and Messages screen:** one screen with four tabs, described under The Inventory below.
- **Look:** the ; key, or hovering the mouse, describes any square in one line, including a monster’s full numbers.
- **Death or victory screen:** the cause, the depth, the turn count, the seed and a run summary.

### 2.3 Controls

All input goes through one input layer. Game code asks for actions, never keys.

The game is designed to be played with taps or clicks. The keyboard is a second way in, mainly for Claude to test with.

The rule everywhere: **a tap does the obvious thing; a long press gives the options.** With a mouse, a click is a tap and a right-click is a long press.

#### The Map

| Tap or click | What it does |
| --- | --- |
| Tap a square next to the prospector | Step there, or attack what is there |
| Tap a square further away | Walk there by the shortest known path. The walk stops if a monster comes into view |
| Tap the prospector | Wait a turn and search around. On an item, pick it up. On stairs, take them |
| Tap an obelisk next to the prospector | Read it |
| Long press any square | Options for that square: look, walk there, throw or zap at it |
| Long press the prospector | Options: pick up, stairs, rest |

#### The Direction Pad

A 3 by 3 pad sits at the far right of the console, after the action bar, as an alternative to tapping the map. The console plates use the full width of the screen, so the status and message log get as much room as possible. The eight outer buttons move one square that way, or attack a monster standing there. The centre button waits and searches, like Space. Each button shows its keyboard key (q w e, a s d, z x c). On a phone the pad sits at the bottom right, under the thumb, with the action bar to its left.

#### The Action Bar

Nine buttons in a 3 by 3 block sit beside the direction pad, so the console has no more than three rows of keys. Weapons, armour and rings are changed in the bag, and searching is the pad's middle key.

| Row | Buttons |
| --- | --- |
| Top | Potion, Scroll, Wand |
| Middle | Throw, Fire, Bag |
| Bottom | Look, Rest, Menu |

| Button | Hack command | Tap | Long press |
| --- | --- | --- | --- |
| Potion | q, quaff | List every potion carried. Tap one to drink it, and the list goes | The same |
| Scroll | r, read | List every scroll. Tap one to read it | The same |
| Wand | z, zap | List every wand. Tap one, then tap the target | The same |
| Throw | t, throw | Throw the item shown, then tap the target | List everything throwable |
| Fire | f, fire | Fire the ammunition shown from the sling or bow | List the ammunition |
| Bag | i, inventory | Open the Bag tab |  |
| Look | ;, look | Move a cursor to describe any square |  |
| Rest | 20s, rest | Rest for 10 turns to heal. The button shows the snore risk: Safe, Risky or Very risky |  |
| Menu |  | Character, journal, message history, zoom, how to play, options, new run |  |

The potion, scroll and wand buttons show how many are carried. A button with nothing to use is greyed out. The throw and fire buttons show one item of their kind: the one used last, or the first one found. Choosing an item from a long-press list uses it, and makes it the item that button shows from then on.

#### The Inventory

The inventory is one screen with four tabs: Bag, Character, Journal and Messages. The Bag button opens it at the Bag tab, a tap on the status strip opens it at the Character tab, and a tap on the message log opens it at the Messages tab. Tap a tab, or press the left and right arrows, to change tab. The screen stays open until it is closed with Close, Escape or a tap outside it.

- **Bag.** Everything carried, in groups. Tap an item to see what is known about it and its numbers, with buttons for what can be done with it: drink, read, zap, wield, put away, wear, take off, put on, remove, fire, throw, drop or name. Everything done in the bag keeps it open, drinking and reading included, and the turn's messages show at the bottom. Only zapping, throwing and firing close it, as they need a square on the map to aim at. A scroll of identify asks which item, then the bag comes back.
- **Character.** Level, experience, health and the deepest level. The five stats, attack and defence as base and learned, and armour. Every skill as base, learned and total. What has improved since the run began is shown in gold, with how much. In stage 1, the books read sit here beside the skill each taught.
- **Journal.** The kinds of item identified this run, each as its appearance and what it is, such as "clear potion: potion of healing", then the kinds the player has named. Then the monster manual: each kind of monster gets an entry when it is first seen, with its letter and the level it was met on. Killing one adds how it fights, in words, and its specials. Each entry also shows how much that kind has hurt the prospector this run. In stage 1 the journal belongs to the family, and adds the family history.

- **Messages.** Every message this run, oldest first, opened at the newest.

Anything new since the player last looked at the Character or Journal tab is marked: a dot on the tab, NEW beside each new journal entry, and NEW on the status strip.

#### The Keyboard

| Action | Keys |
| --- | --- |
| Move or attack | Arrow keys; number pad 1 to 9; or the letter square q w e, a d, z x c |
| Run | Shift with an arrow or number pad key |
| Wait and search | Space, s, full stop or number pad 5 |
| Rest | h |
| Pick up | g or comma |
| Use an item | u, then the item |
| Wield or wear, take off, drop | Shift W, Shift T, Shift D |
| Throw, fire | t, f |
| Name an item type | Shift C |
| Inventory: Bag, Character, Journal, Messages | i, Shift K, Shift J, Ctrl P |
| Stairs down, up | > and < |
| Look | l or ; |
| New game | Shift N |

The letter square is laid out like the keys themselves:

The whole game can be played with taps or clicks alone, or with the keyboard alone.

#### Console Keys

The action bar and the direction pad sit in sunken console plates, like the status and the message log. Each button is a raised console key with a dark lip and no border of its own, in the style of the era. A key pushes in when clicked or tapped and comes back up on release.

#### The Start Screen and the Attract

Under the title, the start screen reads “Gather gems. Fetch the Amulet of Yoblled. Get rich.” Its menu is a column of the same console keys on a plate at the left of the play window: New Run, Seed, How to Play, Options and High Scores, with Carry on at the top when a run is saved. It is kept to one side so the attract can play in the window. The attract replays recorded runs of Claude playing the game, one after another: some winning, some dying, each labelled with its run, seed and ending. The console plays the recording too. Left alone, the start screen works as a screen saver. Recordings are run logs, replayed from their seeds and commands, so they cost no video.

### 2.4 Ready for a Finger

Stage 0 targets desktop browsers. It is designed so a phone version played with one finger, in portrait, can follow without reworking the game.

- **Nothing needs hover or right-click.** Hover and right-click are shortcuts. A long press does what a right-click does, and the Look button does what hovering does.
- **Nothing needs a keyboard.** Every action has a button or a click.
- **Big targets.** Buttons and inventory rows are at least 44 by 44 pixels at phone size.
- **The layout reflows.** In a wide window, the side panel sits beside the map. In a tall, narrow window, the map sits on top, with the status line, the message log and the button row stacked below it, all within thumb reach.
- **The map can pan and zoom,** following the prospector by default.

Touch input itself is built with the phone version, after stage 1.

```
q  w  e      north-west  north   north-east
a  s  d      west        wait    east
z  x  c      south-west  south   south-east
```

### 2.5 The Play Interface for Claude

Claude plays the same game as Steve through a command-line front end. It cannot do anything a player cannot.

- **Start:** `npm run play -- --seed 4127` starts a game from a seed. With no seed, a random seed is chosen and shown.
- **Each turn it prints:** the visible map in letters, Hack style; the status line; new messages with their rolls; and what lies underfoot.
- **Commands:** the action names of the input layer, such as `move north`, `attack east`, `drink b`, `zap c north`, `read obelisk`, `look 12 30`. Several commands can be sent at once, one per line.
- **Save and resume:** the game is saved after every command, so a session can stop and carry on.
- **Run log:** every command, roll and event is written to a log file with the seed, so any run can be replayed exactly.
- **Bots:** the same engine can be driven by a script with no screen, for scripted runs across many seeds. These run only when Steve asks for the full test.

The letter map uses Hack’s symbols: `#` passage, `|` and `-` walls, `.` floor, `+` door, `>` and `<` stairs, `^` trap once found, `{` health well, `0` obelisk, `!` potion, `?` scroll, `/` wand, `=` ring, `*` gem or glass, `)` weapon, `[` armour or shield, `"` the amulet.

## 3. Architecture

The rules engine holds the whole game and knows nothing about screens. Front ends send it actions and draw the typed events it sends back, like signals in Godot.

| Part | What it does | Talks to |
| --- | --- | --- |
| Rules engine | Game state, the turn loop, combat, generation, monsters, items, skills. Plain TypeScript, no three.js | Data files; sends events out |
| Data files | Every tuning number: monsters, weapons, armour, items, combat, levels, experience | Read by the rules engine |
| Input layer | Turns keys, clicks or text commands into actions such as “move north” | Sends actions to the rules engine |
| Map views | Draw the state and events in the browser: the classic flat tiles, or the 3D board. Both offer the same small interface, so the rest of the browser game does not know which is in use | Reads state, listens to events |
| Text front end | Prints the state and events as letters for Claude | Reads state, listens to events |
| Bot runner | Plays many seeds with a script and writes a report | Sends actions, reads events |

### 3.1 Rules

- One seeded random generator drives everything. The same seed and the same actions give the same game.
- Each game object, such as the prospector, a monster or an item, is a plain object with parts, not a deep class tree.
- The engine reports what happened as typed events: `attacked`, `hit`, `missed`, `critical`, `fumbled`, `died`, `picked up`, `identified`, `levelled up`, `skill improved`, `obelisk read`, and so on. Every roll is in the event.
- The existing level code, sight, shadowcasting, pathfinding and monster data are reused.
- The themed level generators stay in the code and the level lab, unused by stage 0.
- The game state saves to the browser’s local storage and to a file for the text front end.

### 3.2 Data Files

| File | Holds |
| --- | --- |
| combat.json | The learned multiplier, fumble and open-ended thresholds, critical margins and effects |
| prospector.json | Stat rolls, starting kit, health, experience table, level-up gains, skill growth |
| weapons.json | The 13 weapons and their numbers |
| armour.json | Armour and shields |
| items.json | Potions, scrolls, wands, rings, gems, glass, traps, wells and their rarity by depth |
| monsters.json | Every monster in words, as now |
| monsterScales.json | How monster words become numbers, as now, with the stage 0 values in section 9, and how monsters are placed and woken |
| levelGen.json | Level size, rooms, loops, doors, stairs, chasms, obelisks, by depth |
| tiles.json | The map's colours, how remembered squares are dimmed, and which figure each monster is drawn with |
| board3d.json | The 3D view's camera, heights, lights and figure sizes |
| feedback.json | Feedback on the map: the strength words, colours, timings, vibration patterns and halo colours |
| browser.json | How the browser view feels: walking pace, the replay's pace, hold times and how far a run or walk goes |
| tuning.json | Sight: how far the lantern's light reaches past its edge, and the furthest sight |
| attract.json | The recorded runs the start screen replays |
| letters.json | The shapes of the display letters |
| levels/maze.json, levels/temple.json | The hand-drawn special levels |

Rebalancing anything is a data change. A few fixed limits still live in code, such as the zoom limits, the depths of the special levels and the pause before the end screen; they are logged on the tracker to move into the data files.

## 4. The Dungeon

Levels 1 to 18 come from one new Hack-style generator: rooms joined by passages, with loops. Level 19 is the Maze and level 20 is the Temple, both already built. Every level is made from the game’s seed and stays the same for the whole run.

The same generator makes the levels for the 3D view in stage 1, so balance found in stage 0 carries over. Every level it makes must be drawable in 3D: each passage has rock or wall on both sides, and passages and rooms never touch except through a door.

### 4.1 Levels 1 to 18

1. **Size.** The map is square: 56 squares a side on level 1, growing to 64 by level 18.
2. **Rooms.** Place rooms with no overlaps and at least one square of rock between them. Most are rectangles from 3 by 3 to 12 by 8 inside. About one in eight is cross-shaped or round.
3. **Connect.** Join every room once with a minimum spanning tree, so no room is stranded.
4. **Loops.** Add extra passages where two rooms are close on the map but far apart on foot, as Brogue does.
5. **Dig passages.** Passages are one square wide and wind a little, as if dug. A door sits where a passage meets a room. Some doors are secret.
6. **Dead ends.** Prune most dead ends. One or two are left, and each one usually hides something: an item, a trap or the obelisk.
7. **Stairs.** One stairs up where the prospector arrives. One to three stairs down, far from the stairs up. Each lands somewhere different on the next level.
8. **Light.** Mark some rooms lit and the rest dark.
9. **Features.** Place the obelisk, chasms, traps and health wells.
10. **Populate.** Place monsters, gems, glass and items, as in sections 8 and 9.

Proposed numbers, set in levelGen.json:

| Setting | Level 1 | Level 9 | Level 18 |
| --- | --- | --- | --- |
| Map side, in squares | 56 | 60 | 64 |
| Rooms | 7 to 9 | 9 to 11 | 10 to 13 |
| Irregular rooms | 1 in 10 | 1 in 8 | 1 in 5 |
| Extra loops | 1 to 2 | 2 to 4 | 4 to 6 |
| Lit rooms | 90% | 65% | 40% |
| Secret doors, share of doors | 5% | 10% | 15% |
| Stairs down | 1 | 1 to 2 | 1 to 3 |
| Chance of a chasm | none | 20% | 30% |
| Traps | 1 | 3 | 5 |
| Chance of a health well | 30% | 30% | 30% |
| Monster groups | 4 | 6 | 9 |

Values between the columns are filled in evenly.

### 4.2 Obelisks

Every level from 1 to 20 has one obelisk.

- On levels 1 to 18 it stands in a small walled shrine, 3 by 3 inside, or 5 by 5 one time in four, with a door.
- Where no shrine fits, and on the Maze and the Temple, a lone obelisk stands at the end of a dead end.
- What an obelisk does is in section 8.

### 4.3 Level 19: The Maze

The Maze is the existing generator: a 59 by 59 maze of passages, with portcullises worked by levers on the wall.

- The minotaur roams the whole level.
- One weapon somewhere in the Maze is especially deadly against it.
- Stairs down lead to the Temple.

### 4.4 Level 20: The Temple

The Temple is the existing hand-made map, the same in every game, 56 squares a side. The amulet lies on the altar behind a portcullis. The three guardians and the portal home wait behind locked iron doors. Section 10 covers the escape.

### 4.5 Ways Down

A way down is always found or earned.

- **Stairs** go down and up. Going up and down again returns to the same level, as it was left.
- **Chasms** drop the prospector to a random free square on the level below, for 1d6 damage per level fallen. Levitation floats over them. Chasms only lead down.
- **The pick** digs sideways through rock and walls. Digging one square takes 5 turns, less with Mining skill. It cannot dig down.
- **A wand of digging** digs down in stages, one charge each: a small pit, a bigger pit, a hole, then a drop to the level below. A half-dug pit can trip a chasing monster.
- The Maze’s outer walls and the whole Temple cannot be dug.

### 4.6 Sight and Memory

The prospector sees what is lit and in line of sight, worked out by shadowcasting on the grid.

- A lit room is seen in full once the prospector is inside it or looking in through a door.
- In the dark, the lantern lights 2 squares around the prospector. A potion of night sight raises it to 5 for the potion’s length.
- Squares once seen are remembered and drawn dim, but never so dim that a remembered passage is lost against rock.
- Leaving a level and coming back keeps only part of the memory. Each remembered square survives with a chance of 50%, plus the Cartography skill’s total, up to 100%.
- A scroll of amnesia wipes the memory of the current level. The memory moth wipes a random patch.

## 5. The Prospector

The prospector has five stats, 14 skills and an experience level from 1 to 14, as in Hack. Stats give reliability, skills grow with use, and levels add health.

Showing every number does not mean knowing everything. Where a skill decides what the prospector knows, such as Monster Lore or Gem Knowledge, the skill still decides. What is known is shown as numbers.

### 5.1 Stats

Each stat is rolled as 4d6, keeping the best three, so it runs from 3 to 18. A stat’s bonus is (stat − 10) × 3, so 14 gives +12 and 8 gives −6.

| Stat | What it does |
| --- | --- |
| Strength | Adds its bonus to attack base with strength weapons. Adds 0.4 damage for each point over 10. Sets the bag’s size: 16 + Strength slots |
| Dexterity | Adds its bonus to attack base with dexterity weapons and thrown items. Adds its bonus to defence base |
| Constitution | Sets starting health and health per level. Resists poison with a chance of 3% per point, up to 95% |
| Intelligence | Wands. A wand misfires with a chance of 30% − Intelligence, at least 1%. A wand’s bolt attacks with Intelligence’s bonus + 40 as its base |
| Wisdom | Obelisks. An obelisk’s gain is multiplied by 1 + (Wisdom − 10) ÷ 20 |

A stat’s total is its roll, plus gains from levels, plus potions and rings while they last. It never goes below 3 and has no ceiling: every point counts, past 18 too.

**The bag.** Nothing has a carry weight. The bag holds 16 + Strength slots, one per letter, so Strength 10 gives Hack’s 26, a to z. Each point of Strength adds or takes away a slot; past z, slots carry on with A to Z. Things of the same kind stack in one slot: 3 rocks, 2 fizzy blue potions, 15 arrows, or several gems of one kind. Unknown stones stack only with their own kind: a red gem and a piece of red glass take two slots, even before the prospector knows which is which. Worn and wielded things use slots too. If Strength falls, for example when a potion wears off, nothing is dropped, but nothing new can be picked up until the bag is back within its slots.

### 5.2 Health

- Starting health is 6 + Constitution.
- Each level up adds 1d8 + 0.5 for each point of Constitution over 10, at least 1.
- Health does not return by itself. The prospector heals by resting, and only up to half the maximum. Above half, health comes back only from potions, health wells, level ups and the ring of regeneration. There is no food, so the half limit stops resting forever. A level up heals the health it adds.
- **Waiting** passes one turn and searches the squares next to the prospector. It does not heal.
- **Resting** takes 10 turns and heals the prospector’s Constitution as a percentage of the maximum health: Constitution 10 heals 10%, Constitution 16 heals 16%. It stops early if a monster comes into view or the prospector is hit, and then heals only for the turns rested. While the prospector rests, awake monsters keep moving and late arrivals can come.
- At 0 health the prospector dies and the run ends.

**Snoring.** The first rest is safe. Each further rest in a row has a chance of a snore: 10% for the second, 20% for the third, 30% for the fourth, and so on, less 1% for every 10 points of Sneaking’s total, at least 2%. After 20 turns of doing anything else, resting is safe again. A snore wakes every sleeping monster within 10 squares, and awake monsters within 20 squares head for the sound. The message log says “You snore loudly.” The Rest button shows the risk of the next rest in words: Safe, Risky (under 30%) or Very risky (30% or more), with the chance when numbers are on. Only resting can cause a snore.

### 5.3 Skills

Each skill has a base and a learned value, as the combat rules need. Its total is base plus learned.

| Skill | What it does | Starts at, base + learned |
| --- | --- | --- |
| Blades | Attack with dagger, short sword, broadsword, two-handed sword | 5 + 0 |
| Axes and Picks | Attack with axe, pick, battle-axe | 15 + 10 |
| Maces and Hammers | Attack with mace, war hammer | 5 + 0 |
| Spears and Staves | Attack with spear, staff | 5 + 0 |
| Missiles | Attack with sling and bow | 5 + 0 |
| Shields | Adds its learned value to defence learned while a shield is held. Adds its total ÷ 4 to the shield’s block chance | 0 + 0 |
| Throwing | Attack with thrown items, such as daggers, potions, glass and rocks | 5 + 0 |
| Sneaking | A sleeping monster within 6 squares wakes each turn with chance 25% × (100 − Sneaking total) ÷ 100. Medium armour multiplies that by 1.5 and heavy armour by 2 | 5 + 0 |
| Intuition | Each turn, the chance to spot a hidden trap or secret door next to the prospector, in percent. Also the chance to sense a trap monster within 3 squares | 5 + 0 |
| Gem Knowledge | On picking up a gem or glass, the chance in percent to tell which it is | 10 + 0 |
| Mining | Digging one square takes 5 − Mining total ÷ 25 turns, at least 1 | 20 + 0 |
| Smithing | On picking up a weapon, armour or shield, the chance in percent to learn its quality and enchantment. Otherwise they are learned by wielding or wearing it | 5 + 0 |
| Monster Lore | On looking at a monster, the chance in percent to see its health and specials. Otherwise only its name, attack and defence show | 5 + 0 |
| Cartography | Adds its total to the chance of remembering a square after leaving a level | 0 + 0 |

### 5.4 How Skills Grow

- **Use ticks a skill.** A hit ticks the weapon’s skill. A block ticks Shields. A spotted trap ticks Intuition. A sorted gem ticks Gem Knowledge, and so on.
- **Ticked skills are rolled at a level up, and on reaching a new deepest level.** For each ticked skill, roll a d100. If it is over the skill’s learned value, learned rises by 1d6. The tick is then cleared. Low skills grow faster, as in Call of Cthulhu.
- **Obelisks raise base.** See section 8.
- **Use raises stats.** At a level up, if the prospector landed 30 or more hits with strength weapons since the last level up, Strength rises by 1 with a chance of 25%. The same applies to Dexterity with dexterity weapons and thrown items. Gains from use stop at 16. A stat rolled above 16 does not grow by use. Boosts from potions, rings and obelisks add on top and can go higher.

### 5.5 Experience and Levels

Experience levels follow Hack’s table up to level 14. There is no cap: after 14, each level needs another 40,000, the same step as from 13 to 14.

| Level | Experience needed |
| --- | --- |
| 2 | 20 |
| 3 | 40 |
| 4 | 80 |
| 5 | 160 |
| 6 | 320 |
| 7 | 640 |
| 8 | 1,280 |
| 9 | 2,560 |
| 10 | 5,120 |
| 11 | 10,000 |
| 12 | 20,000 |
| 13 | 40,000 |
| 14 | 80,000 |

Experience comes from:

- **Kills:** 5 × the monster’s level × its toughness multiplier, plus 5 for each special, as in monsterScales.json.
- **A new deepest level:** 10 × that level.
- **Reading an obelisk:** 20.
- **Identifying an item type by using it:** 5.

Each level up adds health, rolls ticked skills, and checks for stat gains from use. Levels past 14 keep giving all three.

### 5.6 Starting Kit

| Item | Notes |
| --- | --- |
| A plain pick | Wielded |
| Light armour | Worn |
| A lantern | Always lit. It never runs out in stage 0 |
| One unknown potion | Chosen at random from the potions in section 8 |
| Three rocks | For throwing |

## 6. Combat

Combat replaces Hack’s to-hit roll with an opposed d100 roll. Everything else follows Hack: turn based, on the grid, and walking into a monster attacks it. Monsters use exactly the same rules as the prospector.

### 6.1 The Attack Roll

The attacker and the defender each roll. The attack hits if the attacker’s total is higher.

```latex
\begin{aligned}
\text{Attack} &= B_a + \text{d100} \times \frac{100 + 1.5\,L_a}{100} \\
\text{Defence} &= B_d + \text{d100} \times \frac{100 + 1.5\,L_d}{100}
\end{aligned}
```

| Term | The prospector | A monster |
| --- | --- | --- |
| Attack base | The weapon’s stat bonus + the weapon skill’s base + boosts | From monsterScales.json |
| Attack learned | The weapon skill’s learned value + the weapon’s quality + its enchantment | From monsterScales.json |
| Defence base | 10 + Dexterity bonus + armour + shield + boosts | From monsterScales.json |
| Defence learned | Half the wielded weapon’s skill learned, + Shields learned if a shield is held | From monsterScales.json |

The 1.5 is the learned multiplier, a tuning dial.

### 6.2 Special Rolls

- **Fumble.** The plain d100 is checked before it is scaled. An attacker’s 1 to 4 always misses. On a 1, a melee attacker hits themselves for half damage.
- **Defender’s fumble.** A defender’s 1 to 4 counts as base only, with no roll.
- **Open-ended roll.** A d100 of 96 to 100 adds another d100 before scaling. Another 96 or more rolls again, with no limit, as in Rolemaster. This applies to attack and defence.
- **Helpless defender.** A sleeping, paralysed, stunned or held defender rolls nothing: its defence is base only.
- **Unseen attacker.** Attacking a monster that has not noticed the prospector adds 20 to attack base, or 40 with a dagger.

### 6.3 Damage

Damage = the weapon’s dice + Strength’s damage bonus + the weapon’s enchantment, multiplied by the critical, less the defender’s armour reduction. A hit always does at least 1. The engine keeps fractions: health and damage are held to one decimal place and never rounded inside the rules. The screen shows health rounded up, so a prospector on 0.4 shows 1 and is still alive; death comes at 0 or below. With numbers on, the message log shows damage to one decimal place.

- Monsters roll their damage dice from monsterScales.json. They have no armour reduction of their own: their toughness is in their defence and health.
- A two-handed weapon cannot be used with a shield.

### 6.4 Criticals

The winning margin, the attack total less the defence total, sets the critical’s level. The weapon’s kind sets what it does.

| Margin | Level | Damage |
| --- | --- | --- |
| 50 to 74 | Light | × 1.5 |
| 75 to 99 | Hard | × 2 |
| 100 or more | Severe | × 3 |

| Kind | Light | Hard | Severe |
| --- | --- | --- | --- |
| Slash | Bleeds 1 a turn for 3 turns | Bleeds 2 a turn for 4 turns | Bleeds 3 a turn for 5 turns |
| Crush | Knocked back 1 square, or stunned 1 turn if there is no room | Stunned 2 turns | Knocked back 1 square and stunned 3 turns |
| Pierce | Ignores half the armour reduction | Ignores all armour reduction | Ignores armour, and bleeds 1 a turn for 3 turns |

Weapon stats deepen the effect:

- Each point of sharpness over 2 adds 1 turn of bleeding.
- Each point of weight over 3 adds 1 turn of stun.
- Bleeding from several hits adds up. A bleed stops early if the bleeder drinks healing.

### 6.5 Turns and Speed

- Each turn every creature gains its speed in action points. It acts once for each whole point. The prospector’s speed is 1.
- Moving one square, attacking, picking up, drinking, reading or zapping each takes one action.
- Wielding a weapon, putting on a shield or a ring takes one action. Putting on or taking off armour takes 5.
- Nothing may move diagonally into or out of a doorway, as in Hack. Fighting in a doorway matters.

### 6.6 Ranged Attacks

- **Slings and bows** use Missiles and Dexterity. They need ammunition: stones, glass or gems for the sling, arrows for the bow.
- **Throwing** uses Throwing and Dexterity for daggers, spears, rocks, glass and potions.
- **Range:** sling 8 squares, bow 12, thrown 6. Beyond half range, attack base drops by 10.
- Missed ammunition lands near the target and can be picked up. Arrows break on a fumble.
- A thrown potion that hits shatters, and its effect lands on the target. This identifies it if the effect is visible.

### 6.7 Worked Example

A new prospector with Strength 14 swings a plain pick at a sewer rat on level 1.

- Attack base: Strength bonus 12 + Axes and Picks base 15 = 27. Learned: 10 + quality 0 = 10. Scale: (100 + 15) ÷ 100 = 1.15.
- The rat’s defence base is 23 and learned 2. Scale: 1.03.
- The prospector rolls 62: 27 + 62 × 1.15 = 98. The rat rolls 40: 23 + 40 × 1.03 = 64.
- Margin 34: a hit, no critical. The pick does 1d6 + 1.6 for Strength.

## 7. Weapons, Shields and Armour

There are 13 weapons in five families, three shields and three weights of armour. Damage dice start from Hack’s.

### 7.1 Weapons

| Weapon | Family | Hands | Kind | Suits | Damage | Weight | Sharp | Balance | Feature | First found |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Dagger | Blades | One | Pierce | Dex | 1d4 | 1 | 3 | 4 | +40 attack base on an unseen monster. Throws with no range penalty | 1 |
| Short sword | Blades | One | Slash | Dex | 1d6 | 2 | 3 | 3 | The all-rounder | 1 |
| Broadsword | Blades | One | Slash | Str | 2d4 | 3 | 3 | 2 | Heavy hitter | 3 |
| Two-handed sword | Blades | Two | Slash | Str | 1d12 | 5 | 3 | 1 | Hardest-hitting blade | 6 |
| Axe | Axes and Picks | One | Slash | Str | 1d6 | 3 | 2 | 2 | Criticals start at a margin of 40, not 50 | 1 |
| Battle-axe | Axes and Picks | Two | Slash | Str | 1d8 + 1d4 | 5 | 3 | 1 | Criticals start at a margin of 40 | 6 |
| Pick | Axes and Picks | One | Pierce | Str | 1d6 | 3 | 2 | 2 | Digs sideways. The prospector’s tool | 1 |
| Mace | Maces and Hammers | One | Crush | Str | 1d6 + 1 | 4 | 0 | 2 | A light critical stuns 1 turn instead of knocking back | 1 |
| War hammer | Maces and Hammers | One | Crush | Str | 1d6 | 4 | 0 | 2 | A hard critical also knocks back 1 square | 3 |
| Spear | Spears and Staves | One | Pierce | Dex | 1d6 | 2 | 3 | 3 | Reaches 2 squares in a straight line. Can be thrown | 1 |
| Staff | Spears and Staves | Two | Crush | Dex | 1d6 | 2 | 0 | 4 | +10 defence base while wielded | 1 |
| Sling | Missiles | One | Crush | Dex | By shot | 1 | 0 | 3 | Fires stones, glass or gems, 1d3 each. Range 8 | 1 |
| Bow | Missiles | Two | Pierce | Dex | By arrow | 1 | 0 | 3 | Fires arrows, 1d6 each. Range 12 | 2 |

Weight here is the weapon’s heft, not what it costs to carry. Nothing in the game has a carry weight.

How the weapon stats work:

- **Balance** adds 3 × (balance − 2) to attack base.
- **Sharpness** adds 1 damage for each point over 3, and deepens bleeding (section 6.4).
- **Weight** lengthens stuns (section 6.4). A weapon needs Strength of 8 + 2 × weight. Each point short takes 5 off attack base.
- **Quality** adds to attack learned: crude −5, plain 0, fine +5, masterwork +10.
- **Enchantment** runs from −3 to +5. Each point adds 5 to attack learned and 1 to damage. A weapon with negative enchantment is cursed and cannot be put down until a scroll of remove curse is read.

Ammunition: arrows come in bundles of 5 to 15, and stack in one slot. Strength’s damage bonus applies to melee and thrown weapons, not to slings or bows.

### 7.2 Quality by Depth

| Depth | Crude | Plain | Fine | Masterwork |
| --- | --- | --- | --- | --- |
| 1 to 4 | 30% | 60% | 10% | none |
| 5 to 9 | 20% | 55% | 22% | 3% |
| 10 to 14 | 10% | 45% | 35% | 10% |
| 15 to 20 | 5% | 35% | 40% | 20% |

Enchantment on a found weapon: 75% are 0, 15% are +1 to +3, and 10% are −1 to −3 and cursed.

### 7.3 Armour

| Armour | Defence base | Damage reduction | Noise | First found |
| --- | --- | --- | --- | --- |
| Light | +10 | 0 | Normal | 1 |
| Medium | +15 | 1 | Sneaking wake chance × 1.5 | 3 |
| Heavy | +20 | 2 | Sneaking wake chance × 2 | 7 |

Armour enchantment runs from −3 to +5. Each point adds 3 to defence base. Negative armour is cursed.

### 7.4 Shields

A shield adds to defence base. When a blow lands, the shield also has a chance to block it outright, for no damage. Each block ticks Shields.

| Shield | Defence base | Block chance | Drawback | First found |
| --- | --- | --- | --- | --- |
| Light | +5 | 10% | None | 1 |
| Medium | +8 | 15% | None | 3 |
| Heavy | +12 | 25% | −5 attack base | 7 |

The Shields skill adds its total ÷ 4 to the block chance. A shield cannot be used with a two-handed weapon or a bow.

### 7.5 Improving Gear

- **Enchant Weapon** adds 1 to enchantment. At +5 or more, reading another has a 1 in 3 chance of destroying the weapon, as in Hack.
- **Honing** adds 1 sharpness, up to 6.
- **Balancing** adds 1 balance, up to 6.
- **Enchant Armour** adds 1 to the worn armour, or to the shield if no armour is worn. The same limit of +5 applies.
- **Remove Curse** lifts curses from everything worn or wielded. The enchantment stays as it is: a −2 axe stays −2, but can now be put down.
- Rust and corrosion take 1 off a weapon’s enchantment, down to −3. They also lower armour.

## 8. Items and Identification

Every magic item is unknown until it is tried, as in Hack. Appearances are shuffled once per game from the seed.

### 8.1 Identification

- Drinking, reading, zapping or wearing an item identifies its type if the effect is obvious.
- Throwing a potion at a monster, or zapping a wand at one, identifies it if the effect is seen.
- A scroll of identify names one item type, or all carried items one time in five. It is known from the start of every run, and a scroll of amnesia never forgets it, so reading one asks which item to name when there is an unknown one.
- The player can give any unknown type their own name, as in NetHack.
- Unknown items show their appearance only: “a fizzy blue potion”, “a scroll labelled XOR FEB”, “an oak wand”, “a jade ring”.
- Weapon and armour quality and enchantment are found by Smithing or by wielding or wearing (section 5.3).

### 8.2 Potions

How common says how often each turns up among potions.

| Potion | Effect | How common | First found |
| --- | --- | --- | --- |
| Healing | Heals 6d4 and stops bleeding. +1 maximum health if it overheals | 20 | 1 |
| Greater healing | Heals 12d4 and stops bleeding. +2 maximum health if it overheals | 6 | 6 |
| Strength | Strength +3 for 200 turns | 6 | 1 |
| Dexterity | Dexterity +3 for 200 turns | 6 | 1 |
| Speed | Speed 2 for 30 turns | 6 | 3 |
| Night sight | Lantern reaches 5 squares for 300 turns | 6 | 1 |
| Detect monsters | Shows every monster on the level for that turn | 6 | 1 |
| Detect gems | Shows every gem and piece of glass on the level, not which is which | 6 | 1 |
| Levitation | Floats for 50 turns: crosses chasms, avoids pits, cannot pick up or take stairs down | 5 | 4 |
| Poison | 1d6 damage and Strength −1 for 200 turns, unless Constitution resists | 8 | 1 |
| Confusion | Each move goes in a random direction half the time, for 2d10 turns | 8 | 1 |
| Sleep | Asleep for 2d10 turns | 7 | 1 |
| Blindness | Sees nothing beyond touch for 50 + 1d50 turns | 5 | 2 |
| Hallucination | Monsters and items show as random ones for 100 + 1d100 turns | 5 | 3 |

### 8.3 Scrolls

Scrolls are used up when read.

| Scroll | Effect | How common | First found |
| --- | --- | --- | --- |
| Identify | Names one item type, or all carried items one time in five | 25 | 1 |
| Light | Lights the room, or 5 squares around in a passage | 10 | 1 |
| Mapping | Shows the whole level, secret doors included | 8 | 2 |
| Teleport | Moves the prospector to a random free square on the level | 8 | 1 |
| Scare monsters | Every monster within 8 squares flees for 20 turns | 6 | 2 |
| Remove curse | Lifts curses from everything worn or wielded | 6 | 2 |
| Enchant weapon | +1 enchantment to the wielded weapon | 8 | 1 |
| Honing | +1 sharpness to the wielded weapon, up to 6 | 5 | 3 |
| Balancing | +1 balance to the wielded weapon, up to 6 | 5 | 3 |
| Enchant armour | +1 enchantment to worn armour, or the shield | 7 | 1 |
| Recharging | +1d4 charges to a wand. A wand recharged twice explodes for 2d6 | 4 | 5 |
| Aggravate monsters | Wakes every monster on the level | 5 | 1 |
| Summon monster | 1d3 monsters from this level appear next to the prospector | 5 | 2 |
| Fire | 2d4 fire damage to the reader and everything next to them | 4 | 3 |
| Amnesia | Forgets the map of this level and one identified item type | 3 | 4 |

### 8.4 Wands

A bolt wand attacks with the opposed roll: base Intelligence bonus + 40, learned 0. A wand misfires on a low roll (section 5.1).

| Wand | Effect | Charges | How common | First found |
| --- | --- | --- | --- | --- |
| Striking | A force bolt at one target: 2d12 | 4 to 8 | 15 | 1 |
| Fire | A bolt 8 squares long: 6d6 to each creature it hits. Burns scrolls on the floor | 4 to 8 | 6 | 6 |
| Cold | As fire: 6d6, and slows each creature hit for 10 turns | 4 to 8 | 6 | 6 |
| Lightning | As fire: 6d6, bounces off walls. Blinds the prospector for 1d10 turns if it hits them | 4 to 8 | 5 | 8 |
| Sleep | A ray 8 squares long: every creature hit sleeps for 1d50 turns | 4 to 8 | 8 | 3 |
| Digging | Tunnels 8 squares through rock, or digs down one stage (section 4.5) | 4 to 8 | 8 | 2 |
| Teleport other | Sends the first creature hit to a random square on the level | 4 to 8 | 8 | 4 |
| Slow monster | Halves one creature’s speed for the rest of the level | 4 to 8 | 10 | 1 |
| Light | Lights the room or 5 squares around | 11 to 15 | 15 | 1 |
| Speed monster | Doubles one creature’s speed for the rest of the level | 4 to 8 | 9 | 1 |

A wand with no charges can be zapped once more with a 1 in 121 chance of working, as in Hack, then crumbles.

### 8.5 Rings

Rings work while worn. Two can be worn, one on each hand.

| Ring | Effect | Cursed version | How common | First found |
| --- | --- | --- | --- | --- |
| Strength | Strength +1 to +3 | 15% are −1 to −3 | 15 | 3 |
| Dexterity | Dexterity +1 to +3 | 15% are −1 to −3 | 15 | 3 |
| Protection | Defence base +5 to +15 | 15% are −5 to −10 | 15 | 3 |
| Regeneration | Heals 1 health every 2 turns, whatever the prospector is doing, past half health too | 10% are cursed: they still work but cannot be taken off | 10 | 6 |
| Searching | Intuition +25 while worn | 10% are cursed: they still work but cannot be taken off | 15 | 2 |

A cursed ring cannot be taken off until a scroll of remove curse is read. Smithing does not judge rings, so an unknown ring is always a gamble; a scroll of identify is the safe way.

### 8.6 Gems and Glass

Each gem has a glass look-alike of the same colour. Gems are part of the score in stage 0 (section 10.4).

| Gem | Colour | Value | First found |
| --- | --- | --- | --- |
| Garnet | Red | 700 | 1 |
| Amethyst | Violet | 600 | 1 |
| Aquamarine | Cyan | 1,500 | 3 |
| Topaz | Yellow | 900 | 3 |
| Emerald | Green | 2,500 | 6 |
| Sapphire | Blue | 3,000 | 8 |
| Ruby | Red | 3,500 | 10 |
| Diamond | White | 4,000 | 12 |

- Garnet and ruby are both red, so a red stone is never a sure thing.
- Glass is 30% of the stones found on level 1, rising evenly to 60% on level 20.
- Gem Knowledge may tell them apart on pick-up. A **touchstone**, a grey stone found with a 5% chance on each level from 3, tells them apart for certain. It works automatically: while one is in the bag, every gem and piece of glass is named the moment it is picked up, and any stones already carried are named when the touchstone is found. There is no rub command.
- A gem is identified for the rest of the game once sorted.

### 8.7 Traps

Traps are hidden until spotted by Intuition, searching, or stepping on them.

| Trap | Effect | First found |
| --- | --- | --- |
| Pit | 1d6 damage. Climbing out takes 1d4 + 1 turns | 1 |
| Dart | 1d3 damage and poison, unless Constitution resists | 2 |
| Alarm | A loud squeak wakes every monster within 20 squares | 1 |

Waiting searches every square next to the prospector, with Intuition’s total + 25 as the chance. Each wait takes one turn.

### 8.8 Health Wells

A health well gives 2 to 4 drinks. Each drink heals 2d8 + the level number. When the last drink is taken, the well visibly dries up.

### 8.9 Obelisks

Standing beside an obelisk and reading it gives a gift. Each obelisk can be read once. A gift is never harmful, but it is not always useful.

| Gift | Chance | Effect |
| --- | --- | --- |
| A skill | 60% | A random skill’s base rises by 1d6 + 4. It may be a skill the prospector never uses |
| A stat | 25% | A random stat rises by 1 |
| Knowledge | 15% | The map of the level, or one unknown item type carried, at random |

Wisdom (section 5.1) shapes the gift. Its multiplier is 1 + (Wisdom − 10) ÷ 20.

- **Skill gift:** the rise is multiplied, rounding up.
- **Stat gift:** always exactly +1. Instead, Wisdom raises its chance: 25% × the multiplier, taken from the skill share. Wisdom 10 gives a stat 25% and a skill 60%; Wisdom 20 gives a stat 37.5% and a skill 47.5%. Knowledge stays at 15%.
- **Knowledge gift:** not changed by Wisdom.

Reading an obelisk gives 20 experience the first time.

### 8.10 Items per Level

Each level from 1 to 18 gets these loose items, placed on floor squares. Values between the columns are filled in evenly.

| Item | Level 1 | Level 9 | Level 18 |
| --- | --- | --- | --- |
| Potions | 1 to 3 | 1 to 3 | 2 to 4 |
| Scrolls | 1 to 2 | 1 to 3 | 2 to 3 |
| Chance of a wand | 30% | 50% | 70% |
| Chance of a ring | 10% | 20% | 35% |
| Weapons | 1 | 1 to 2 | 1 to 2 |
| Chance of armour or a shield | 40% | 50% | 60% |
| Ammunition: a bundle of arrows or stones | 50% | 50% | 50% |
| Gems and glass | 3 | 5 | 8 |
| Rocks | 2 to 4 | 2 to 4 | 2 to 4 |

Each item type is picked by its weight among the types first found at or above that level. The Maze has the level 18 amounts. The Temple has only what its map holds.

## 9. Monsters

Stage 0 uses the 83 monsters already in monsters.json, including the three guardians, with each one’s band, behaviour and specials as they stand. The giant eel and river crab, which need water, and the stray dwarf, which needs the Mushroom Forest, wait for stage 1. The mushroom-mad special is dropped: it is a story tag with no effect. Stage 1 may give it a real one.

### 9.1 From Words to Numbers

Each monster is described in words: size, toughness, attack, defence, damage, speed and pack. monsterScales.json turns the words, and the level the monster is met on, into combat numbers. The formulas stay as they are. Stage 0 changes two health values, so big monsters are tough but beatable:

| Setting | Now | Stage 0 |
| --- | --- | --- |
| Health for a medium monster | 12 | 10 |
| Health for a large monster | 24 | 18 |
| Health for a huge monster | 48 | 30 |
| Health growth per level | 8% | 5% |

A quick simulation of a typical prospector at each depth against these numbers gave the curve below. Section 11 replaces it with real play.

| Depth | Fight | Prospector wins |
| --- | --- | --- |
| 1 | Sewer rat, jackal | Almost always |
| 5 | Hill orc | Almost always, losing about 5 health |
| 10 | Wolf, soldier ant | Almost always, losing 10 to 12 health |
| 10 | Troll | About half the time, toe to toe |
| 15 | Owlbear, black pudding | About 9 times in 10 |
| 20 | Iron golem | About 3 times in 4 |
| 20 | Young dragon, gem golem | About half the time, toe to toe |
| 20 | Jabberwock | Almost never, toe to toe |

The deep monsters are meant to be beaten with wands, terrain and tactics, not a straight fight.

### 9.2 Placing Monsters

- Monsters are placed when a level is made. Later ones come only as late arrivals (below) or by summoning.
- A level has 4 monster groups on level 1, rising evenly to 9 on level 18, plus 1 to 3 neutral groups.
- Each group is a monster whose band holds the level. One group in 20 comes from up to 3 levels deeper, as in Hack.
- Group sizes come from the pack word, growing deeper in the band.
- No group starts within 7 steps of the stairs up.
- 60% of monsters start asleep. A sleeping monster wakes by Sneaking’s rule (section 5.3), when hit, or when an alarm sounds.
- **Fighting is noisy.** Each turn with fighting in a room, every sleeping monster in that room wakes with a chance of 15%. In a passage the same chance applies to sleeping monsters within 5 squares. Attacks by either side count, hits and misses alike. Sneaking and armour make no difference. The chance and the passage distance are in monsterScales.json.
- **Late arrivals.** Each turn, with a chance of 1 in 70, a new monster suited to the depth appears somewhere on the level out of the prospector’s sight. It arrives awake. The rate is in monsterScales.json, with the other placement numbers.
- Monsters do not leave their level.

### 9.3 Behaviours

Each monster has one behaviour, so it can be learned.

| Behaviour | What it does |
| --- | --- |
| Angered | Once it notices the prospector, within 10 squares and in sight, it comes straight at them |
| Pack | Moves with its group, flocking. Tries to surround: members spread to free squares next to the prospector |
| Thrower | Keeps 3 to 6 squares away and throws while it has a clear line. Closes in when it has nothing left to throw |
| Clever | Waits beside doors and at junctions it can see the prospector must pass. Retreats to heal below half health |
| Loner | Avoids other monsters. Wanders slowly. Fights only when cornered or attacked |
| Dark dweller | Stays in dark squares. Will not follow the prospector into a lit room |
| Hoarder | Stays within 5 squares of its hoard or the gems it carries. Fights hard to keep them |
| Trap | Never moves from its spot, except to strike next to it |
| Friendly | Leaves the prospector alone until attacked. Then warns its kin within 10 squares, who turn hostile |

Any monster except a trap, a berserker or a guardian flees when its health drops below a quarter. It comes back when its health is over half.

### 9.4 Specials

| Special | Rule |
| --- | --- |
| Poison | On a hit, 1d6 more damage and Strength −1 for 200 turns, unless Constitution resists |
| Sleep bite | On a hit, asleep for 1d10 turns, unless Constitution resists |
| Paralysing gaze | Hitting it in melee while not blind paralyses the attacker for 2d20 turns |
| Sticky | On a hit, holds the prospector. Each turn, the chance to break free is 4% per point of Strength, up to 95% |
| Stinging touch | Each melee hit on it costs the attacker 1d4 |
| Spreads | Every 50 turns, a 10% chance a copy grows on an empty square next to it |
| Corrodes weapons | Each hit on it with a metal weapon has a 1 in 4 chance of −1 enchantment |
| Rusts metal | Each touch has a 1 in 2 chance of −1 to metal armour, or the weapon if no armour is worn |
| Steals gems / items | On a hit, takes one stack of gems, or one item not wielded or worn, then teleports away |
| Teleports | Teleports away below half health |
| Digs, through rock | Moves through rock. Digs leave a passage; through rock leaves none. Digging one square of rock or wall takes 5 of the digger's moves, the same as the prospector's pick, so a digger walks round when the way round is quicker. The message log says when a digger in sight starts digging, such as “The gnome starts digging.” Through rock costs no time |
| Throws | Throws at range 6 with its own attack and damage |
| Flies | Crosses chasms and pits |
| Erratic | One move in three goes in a random direction |
| Straight lines only | Never moves or attacks diagonally |
| Warns kin | When attacked, wakes and turns hostile every one of its kind within 10 squares |
| Neutral | Does not attack until attacked |
| Leads | Its group gets +10 attack base while it lives |
| Heals others | Every 3 turns, heals a hurt ally in sight by 1d8 |
| Webs | Every 10 turns, spins a web on a square next to it. A web holds like sticky |
| Grabs | On a hit, holds the prospector and does its damage again each turn while holding |
| Engulfs, swallows | On a hit, swallows the prospector: 1d6 damage a turn, or 2d6 for the purple worm. The swallower’s defence is base only from inside. Killing it frees them |
| Drains memory | On a hit, forgets the map within 8 squares |
| Regenerates | Heals 3 a turn. At 0 health it falls, and gets up after 1d10 turns at half health unless struck again while down |
| Splits | A hit with a metal weapon splits off a copy with half its current health, if it has 2 or more |
| Eats gems | On a hit, eats one gem the prospector carries |
| Fire, cold or lightning breath | Every 1d6 + 4 turns, a line 8 squares long: 6d6. It attacks with base 50 + 2 × its level against defence base only. Shields cannot block it |
| Fire touch | Each hit does 1d6 more fire damage |
| Never surprised | No unseen-attack bonus against it. Sneaking past within 3 squares always wakes it |
| Ignores sleep and slow | Wands, potions and bites that sleep or slow do nothing to it |
| Wanders | Roams the whole level |
| Bane weapon | One weapon somewhere on its level does double damage to it |
| Dims lantern | While it lives, the lantern reaches 1 square within 10 squares of it |
| Shuns light | Cannot enter a lit square or the lantern’s light. Strikes from the edge |
| Drains health | Heals by the damage it deals |
| Scatters | Below half health it scatters for 5 turns, then regroups |
| Drops from ceiling | Hidden until the prospector is next to it. Its first strike gets +20 attack base |
| Poses as floor / item | Shown as floor or as an item until touched or found by searching |
| Summons | Every 10 turns calls 1d3 of its kind, no more than 6 in all |
| Berserk | +10 attack base for each quarter of its health lost. Never flees |
| Carries gems | Carries 1d2 stones half the time, dropped when it dies |
| Guards hoard | Never moves more than 5 squares from its hoard |
| Guardian | Waits behind a locked door on level 20 until the amulet is taken |

### 9.5 The Roster

Numbers are shown at the first level of each band. Health grows 5% a level, attack and defence base 2.5 a level, and damage +1 every 4 levels. Speed is moves per prospector turn.

| Monster | Letter | Levels | Behaviour | Health | Attack base | Defence base | Damage | Speed | Comes | Specials |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Gnome | `G` | 1 to 8 | Friendly | 5 | 12 | 14 | 1d4 | normal | small group | Neutral, warns kin, digs, carries gems |
| Goblin | `o` | 1 to 5 | Angered | 5 | 12 | 14 | 1d4 | normal | pair | — |
| Grid bug | `x` | 1 to 3 | Angered | 2 | 8 | 4 | 1d2 | normal | small group | Straight lines only |
| Jackal | `d` | 1 to 5 | Pack | 5 | 12 | 22 | 1d4 | fast | pack | — |
| Lichen | `F` | 1 to 4 | Trap | 5 | 12 | 4 | 1d2 | very slow | alone | Sticky |
| Newt | `:` | 1 to 3 | Loner | 2 | 8 | 10 | 1d2 | slow | alone | — |
| Sewer rat | `r` | 1 to 4 | Pack | 2 | 12 | 22 | 1d2 | normal | small group | — |
| Floating eye | `e` | 2 to 8 | Loner | 5 | 10 | 7 | none | very slow | alone | Paralysing gaze, flies |
| Hobgoblin | `o` | 2 to 6 | Angered | 11 | 20 | 17 | 1d6 | normal | pair | — |
| Kobold | `k` | 2 to 6 | Thrower | 5 | 15 | 17 | 1d4 | normal | small group | Throws |
| Gnome lord | `G` | 3 to 9 | Friendly | 7 | 22 | 20 | 1d6 | normal | alone | Neutral, warns kin, leads, carries gems |
| Yellow mould | `F` | 3 to 8 | Trap | 7 | 18 | 10 | 1d2 | very slow | alone | Stinging touch, spreads |
| Acid blob | `b` | 4 to 9 | Loner | 5 | 20 | 12 | 1d4+1 | slow | alone | Corrodes weapons |
| Coyote | `d` | 4 to 8 | Pack | 5 | 25 | 30 | 1d4+1 | fast | pack | — |
| Giant rat | `r` | 4 to 8 | Pack | 5 | 25 | 22 | 1d4+1 | normal | small group | — |
| Homunculus | `i` | 4 to 8 | Clever | 5 | 25 | 30 | 1d4+1 | normal | alone | Sleep bite, flies |
| Large kobold | `k` | 4 to 8 | Thrower | 7 | 25 | 22 | 1d6+1 | normal | small group | Throws |
| Hill orc | `o` | 5 to 10 | Pack | 12 | 28 | 24 | 1d6+1 | normal | pack | — |
| Kobold chieftain | `k` | 5 to 9 | Thrower | 12 | 36 | 24 | 1d6+1 | normal | alone | Throws, leads |
| Leprechaun | `l` | 5 to 12 | Hoarder | 6 | 22 | 40 | 1d2+1 | very fast | alone | Steals gems, teleports |
| Mimic | `m` | 5 to 20 | Trap | 19 | 36 | 14 | 2d6+1 | very slow | alone | Poses as item |
| Cave orc | `o` | 6 to 10 | Pack | 13 | 30 | 27 | 1d6+1 | normal | pack | — |
| Dwarf gone bad | `h` | 6 to 13 | Hoarder | 13 | 38 | 27 | 1d6+1 | normal | small group | Digs, carries gems |
| Giant bat | `B` | 6 to 16 | Dark dweller | 6 | 30 | 43 | 1d4+1 | very fast | pair | Flies, erratic |
| Giant beetle | `a` | 6 to 10 | Angered | 20 | 30 | 22 | 2d6+1 | slow | alone | — |
| Killer bee | `a` | 6 to 12 | Pack | 2 | 30 | 43 | 1d2+1 | very fast | swarm | Poison, flies |
| Nymph | `n` | 6 to 12 | Loner | 10 | 25 | 43 | none | normal | alone | Steals items, teleports |
| Orc captain | `o` | 6 to 11 | Pack | 20 | 38 | 27 | 2d6+1 | normal | alone | Leads |
| Queen bee | `a` | 6 to 12 | Hoarder | 8 | 38 | 35 | 1d4+1 | fast | alone | Poison, flies, summons |
| Rust monster | `R` | 7 to 13 | Angered | 14 | 32 | 30 | none | fast | alone | Rusts metal |
| Scorpion | `s` | 7 to 11 | Trap | 14 | 32 | 30 | 1d6+1 | normal | alone | Poison |
| Soldier ant | `a` | 7 to 13 | Angered | 8 | 40 | 38 | 1d6+1 | very fast | small group | — |
| Giant spider | `s` | 8 to 16 | Trap | 25 | 43 | 40 | 2d6+2 | fast | alone | Poison, webs |
| Wolf | `d` | 8 to 12 | Pack | 14 | 43 | 40 | 1d6+2 | fast | pack | — |
| Gnoll | `g` | 9 to 14 | Pack | 14 | 38 | 34 | 1d6+2 | normal | pack | — |
| Gnoll chieftain | `g` | 9 to 14 | Pack | 39 | 46 | 34 | 2d6+2 | normal | alone | Leads |
| Gnoll shaman | `g` | 9 to 14 | Pack | 11 | 38 | 42 | 1d4+2 | normal | alone | Heals others |
| Plague rat | `r` | 9 to 13 | Pack | 9 | 38 | 34 | 1d4+2 | normal | small group | Poison |
| Fog cloud | `v` | 10 to 11 | Loner | 11 | 30 | 53 | 1d2+2 | slow | alone | Flies, engulfs |
| Gelatinous cube | `b` | 10 to 16 | Loner | 61 | 40 | 27 | 1d6+2 | slow | alone | Engulfs |
| Memory moth | `B` | 10 to 16 | Dark dweller | 7 | 40 | 53 | 1d2+2 | fast | pair | Drains memory, flies |
| Owlbear | `Y` | 10 to 15 | Angered | 40 | 48 | 32 | 2d6+2 | normal | alone | Grabs |
| Troll | `T` | 10 to 17 | Angered | 61 | 48 | 37 | 2d6+2 | normal | alone | Regenerates |
| Creeping mould | `F` | 11 to 14 | Trap | 23 | 42 | 30 | 1d4+2 | very slow | alone | Stinging touch, spreads, poison |
| Giant slug | `w` | 11 to 13 | Loner | 23 | 38 | 30 | 1d6+2 | very slow | alone | Sticky |
| Violet fungus | `F` | 11 to 14 | Trap | 16 | 42 | 30 | 1d4+2 | very slow | alone | Sticky |
| Dwarf berserker | `h` | 12 to 14 | Angered | 24 | 61 | 37 | 2d6+3 | fast | alone | Berserk |
| Dwarf captain | `h` | 12 to 13 | Hoarder | 24 | 53 | 50 | 2d6+3 | normal | alone | Leads |
| Ogre | `O` | 12 to 17 | Thrower | 43 | 53 | 37 | 2d6+3 | normal | alone | Throws |
| Black pudding | `P` | 13 to 18 | Angered | 67 | 56 | 34 | 2d6+3 | slow | alone | Splits, corrodes weapons |
| Piercer | `p` | 13 to 16 | Trap | 10 | 56 | 34 | 2d6+3 | very slow | alone | Drops from ceiling |
| Rock troll | `T` | 13 to 18 | Angered | 67 | 56 | 40 | 2d6+3 | normal | alone | Regenerates |
| Ice troll | `T` | 14 to 18 | Angered | 69 | 58 | 47 | 2d6+3 | fast | alone | Regenerates |
| Ogre lord | `O` | 14 to 18 | Thrower | 69 | 66 | 42 | 3d6+3 | normal | alone | Throws, leads |
| Xorn | `X` | 14 to 19 | Loner | 38 | 58 | 47 | 2d6+3 | slow | alone | Through rock, eats gems |
| Ettin | `H` | 15 to 20 | Angered | 118 | 60 | 50 | 3d6+3 | normal | alone | Never surprised |
| Hell hound | `d` | 15 to 20 | Pack | 26 | 60 | 58 | 2d6+3 | fast | pack | Fire breath |
| Stone giant | `H` | 15 to 20 | Thrower | 79 | 60 | 44 | 3d6+3 | normal | alone | Throws |
| Vampire bat swarm | `B` | 15 to 18 | Clever | 13 | 52 | 66 | 1d4+3 | very fast | alone | Drains health, scatters, flies |
| Wumpus | `q` | 15 to 19 | Loner | 47 | 60 | 50 | 2d6+3 | normal | alone | — |
| Iron golem | `'` | 16 to 20 | Angered | 73 | 71 | 42 | 3d6+4 | slow | alone | Ignores sleep and slow |
| Lamp-eater | `y` | 16 | Dark dweller | 18 | 55 | 68 | 1d4+4 | fast | alone | Dims lantern, flies |
| Lurker above | `t` | 16 to 18 | Trap | 49 | 63 | 42 | 2d6+4 | very slow | alone | Drops from ceiling, engulfs |
| The gloam | `v` | 16 | Dark dweller | 27 | 63 | 68 | 2d6+4 | normal | alone | Shuns light |
| The great spider | `S` | 16 | Hoarder | 122 | 71 | 60 | 3d6+4 | fast | alone | Poison, webs, guards hoard |
| Trapper | `t` | 16 to 18 | Trap | 49 | 63 | 42 | 2d6+4 | very slow | alone | Poses as floor, engulfs |
| Web weaver | `s` | 16 | Trap | 14 | 55 | 60 | 1d4+4 | fast | small group | Webs, poison |
| Fire dwarf | `h` | 17 to 18 | Hoarder | 28 | 66 | 54 | 2d6+4 | normal | small group | Fire touch, digs, carries gems |
| Fire giant | `H` | 17 to 20 | Thrower | 83 | 66 | 50 | 3d6+4 | normal | alone | Throws, fire touch |
| Fire imp | `i` | 17 to 19 | Pack | 8 | 58 | 70 | 1d4+4 | very fast | small group | Fire touch, flies |
| Fire imp conjurer | `i` | 17 to 19 | Clever | 18 | 66 | 62 | 1d6+4 | normal | alone | Summons, teleports, fire touch |
| Fire rat | `r` | 17 to 18 | Pack | 11 | 66 | 54 | 1d6+4 | fast | pack | Fire touch |
| Frost giant | `H` | 17 to 20 | Thrower | 83 | 66 | 50 | 3d6+4 | normal | alone | Throws |
| Purple worm | `w` | 17 to 20 | Trap | 125 | 74 | 44 | 3d6+4 | slow | alone | Swallows, through rock |
| Salamander | `:` | 17 to 19 | Angered | 28 | 66 | 62 | 2d6+4 | fast | small group | Fire touch |
| Young blue dragon | `D` | 17 to 20 | Hoarder | 83 | 74 | 54 | 3d6+4 | normal | alone | Lightning breath, flies, guards hoard |
| Young red dragon | `D` | 17 to 20 | Hoarder | 83 | 74 | 54 | 3d6+4 | normal | alone | Fire breath, flies, guards hoard |
| Young white dragon | `D` | 17 to 20 | Hoarder | 83 | 74 | 54 | 3d6+4 | normal | alone | Cold breath, flies, guards hoard |
| Jabberwock | `J` | 18 to 20 | Angered | 128 | 76 | 65 | 3d6+4 | very fast | alone | Flies |
| Minotaur | `H` | 19 | Angered | 88 | 78 | 60 | 3d6+4 | fast | alone | Wanders, bane weapon |
| Elder dragon | `D` | 20 | Hoarder | 135 | 81 | 70 | 3d6+5 | fast | alone | Guardian, fire breath, flies, guards hoard |
| Gem golem | `'` | 20 | Angered | 135 | 81 | 52 | 3d6+5 | slow | alone | Guardian, carries gems |
| The Collector | `@` | 20 | Clever | 30 | 73 | 78 | 2d6+5 | fast | alone | Guardian, steals gems, teleports |

The frost giant breathes no cold in the data. Its colour variant is kept for stage 1. Monsters listed in the old draft list but not in monsters.json, such as the wraith, the shade, the vampire and the lich, stay out of stage 0.

## 10. The Amulet and the End of a Run

A run ends in one of two ways: the prospector escapes through the portal with the amulet, or dies.

### 10.1 The Amulet Escape

Level 20 is a sealed set piece. The escape happens across that level, not up all 20 levels.

1. The amulet lies on the altar behind a let-down portcullis. Its lever is on the wall beside it.
2. The iron doors on level 20 are visible but locked. They cannot be dug, forced or opened.
3. Taking the amulet opens every iron door at once. The gem golem, the elder dragon and the Collector wake and hunt the amulet.
4. The portal home wakes at the same moment. It stands behind its own iron door, with two routes to it.
5. Stepping onto the portal while carrying the amulet wins the run.
6. The stairs up from level 20 stay open, but leaving the Temple with the amulet does not win. Only the portal does.

A player who maps the level while it is quiet can plan the escape before taking the amulet.

### 10.2 No Way Home

Stage 0 is do or die. There is no going home without the amulet: the stairs up from level 1 are sealed, and the only way out is the portal home on the Temple level.

### 10.3 Death

At 0 health the prospector dies and the run ends. There is no rescue in stage 0. The death screen names the cause, such as “killed by a hill orc on level 6”, as Hack’s tombstone does.

### 10.4 Score

| Source | Points |
| --- | --- |
| Deepest level reached | 1,000 × the level, so 20,000 at the Temple |
| Each real gem carried at the end | Its full value from section 8.6, whether the prospector wins or dies |
| Glass | None |
| Escaping with the amulet | 50,000 |

Death carries no extra penalty: ending the run is penalty enough. Skills, stats, experience and speed earn no points. Skills and stats are tools that already show up as depth, and scoring them would reward grinding. They are shown on the end screen instead. In stage 1 the retirement rating rewards a well-built prospector.

### 10.5 The End Screen

Every run ends on a summary screen, and the same summary is written to the run log:

- how the run ended, the turn count and the seed
- the deepest level, the experience level and the score
- kills by monster, and damage taken by monster
- items identified, obelisks read and skills improved
- each final stat and skill
- each level’s turn count and the health on leaving it

The seed and the run log let any run be replayed exactly.

## 11. Balancing After the Build

Balancing starts once stage 0 is built and playable. Claude plays first to learn, bots then gather the numbers, and Steve decides on a plain-English proposal.

### 11.1 The Method

1. **Claude learns.** Claude plays at least 10 full runs through the text interface, with thought, as a new player would. Each run’s log is kept.
2. **Bots measure.** Three simple bots each play 500 seeds: a cautious bot that fights in doorways and retreats when hurt, a fighter that attacks everything, and a diver that heads for the stairs.
3. **Compare with Hack.** Results are checked against the targets below and against Hack’s own figures for depth, experience level and the monsters that kill.
4. **Propose.** Claude writes a balance report in plain English: what is off, why, and the data changes proposed. Every change stays within the Hack canon.
5. **Steve plays and decides.** Approved changes go into the data files as one small change. Steps 2 to 5 repeat until Steve is happy.

### 11.2 Targets

| Measure | Target |
| --- | --- |
| Deaths on levels 1 to 3 | Rare, and only from ignoring a lesson such as hitting the floating eye |
| Median deepest level, cautious bot | 6 to 9 |
| Median deepest level, diver bot | Deeper than the cautious bot, with more deaths on the way |
| Beginner runs that escape with the amulet (the bots stand in) | Almost never |
| Skilled runs that escape with the amulet: knows the rules, plays carefully | 1 in 20 to 1 in 10 |
| Very skilled runs that escape with the amulet: near-perfect play | 1 in 5 to 1 in 3 |
| Any play style’s win rate | No more than 1 in 2: bad luck can always end a run |
| Experience level on reaching level 20 | 10 to 12, as in Hack |
| Any one monster’s share of deaths | No more than 1 in 8 |
| Weapon families | Each one can win a run. None is always best |
| Shields against two-handed weapons | Both are good choices at every depth |
| Wands and tactics | Needed to beat the deep monsters, never optional at level 20 |
| Obelisks | Read by most players, and worth a detour |

These are the first generation’s odds. Hack itself is far harder: well under 1% of public games are won. Stage 1’s books and memoirs make each generation stronger, so the base game will probably need toughening as those features arrive. Play testing continues through stage 1 to keep the odds in range. Claude’s early runs count as skilled; its later runs, once what works is written down, count as very skilled. Steve’s runs are a check on both.

### 11.3 Tuning Dials

Every dial lives in a data file and can change without touching code.

- The learned multiplier, 1.5.
- Fumble and open-ended thresholds, 4 and 96.
- Critical margins, 50, 75 and 100, and their effects.
- Stat bonus per point, 3.
- Starting health, health per level and regeneration.
- Starting skills, skill growth per roll, 1d6, and the stat gain from use.
- The experience table and experience for each source.
- Every weapon, armour and shield number.
- Every item’s effect, weight, charges and first level.
- Monster words, monsterScales.json values, bands, packs and specials.
- Level size, rooms, loops, light, doors, traps, wells, chasms and monster groups by depth.
- Items per level and quality by depth.
- Obelisk gifts and their chances.

## 12. Scope, Acceptance and Decisions

### 12.1 Out of Scope

Anything not in this spec is out of stage 0. In particular:

- the hut, the family, heirs, books for study, memoirs and the retirement rating
- the rescuer and the risk warnings
- words mode, the 3D view, sound, the series shell and touch controls
- themed regions, XYZZY, PLOVER, vaults and shops
- classes, elders, class guides, traits and genetics
- food and hunger, corpses, prayer and spellbooks

### 12.2 Acceptance

Stage 0 is built when all of these hold:

- A run can be played from level 1 to the amulet and out through the portal, in the browser and through the text interface. In the browser it can be played with the keyboard alone or the mouse alone.
- The same seed and the same commands always give the same game.
- Every weapon, shield, armour, potion, scroll, wand, ring, gem, trap, well and obelisk in this spec appears and works as written.
- Every monster in the roster appears in its band and behaves as its behaviour and specials say.
- Every number in this spec lives in a data file.
- The unit tests cover the combat roll, criticals, skill growth, level generation and identification. A short scripted play runs on every pull request.
- The game runs in the browser from GitHub Pages without errors.

Stage 0 is finished when the balancing in section 11 is done and Steve approves the balance.

### 12.3 Decisions

Claude filled in these points to make the spec complete. Steve approved each one on 19 December 2026.

- [x] Levels 1 to 18 are square, 56 to 64 squares a side, rather than Hack’s 80 by 21. Approved: stage 0 and stage 1 share one map size and one generator, so the play test is fair.
- [x] Stats are rolled 4d6 keeping the best three, with a bonus of 3 per point from 10. Approved: every point counts, with no ceiling, and the engine keeps fractions.
- [x] Starting health is 6 + Constitution, and 1d8 + a Constitution bonus per level. Approved: resting heals only to half. Changed on 19 December 2026: health returns only by resting, a 10-turn action that heals Constitution as a percentage of maximum health; waiting is searching; the first rest is safe and each further rest in a row risks a snore, safe again after 20 turns.
- [x] The experience table follows Hack to level 14. Approved: no cap, each level after 14 needs another 40,000, and stat gains from use stop at 16, with boosts on top.
- [x] Knowledge skills, such as Monster Lore, Smithing and Gem Knowledge, still decide what is known, even with numbers shown.
- [x] Weapon damage starts from Hack’s. Approved: no carry weight; the bag holds 16 + Strength slots, and weight is only a weapon’s heft.
- [x] Nothing moves diagonally through a doorway, as in Hack.
- [x] Cursed items and a scroll of remove curse are added.
- [x] The rings. Approved: five rings, strength, dexterity, protection, regeneration and searching, each with cursed versions. No ring of teleportation.
- [x] The eight gems and their values, with garnet and ruby both red.
- [x] Obelisk gifts. Approved: a skill 60%, a stat 25%, knowledge 15%. Wisdom multiplies the skill gift; the stat gift is always +1, and Wisdom raises its chance instead.
- [x] Monster health. Approved: medium 10, large 18, huge 30, growing 5% a level, as in section 9.1.
- [x] The giant eel, the river crab and the stray dwarf wait for stage 1, and the mushroom-mad special is dropped. Approved.
- [x] Sleep and waking. Approved: 60% of monsters start asleep; late arrivals at 1 in 70 turns, awake; fighting gives each sleeper in the room, or within 5 squares in a passage, a 15% chance a turn to wake.
- [x] The score. Approved: do or die; 1,000 per level reached, full gem values win or die, 50,000 for the amulet; no points for skills, stats or experience, which show on the end screen instead.
- [x] The balance targets in section 11.2. Approved, with three skill levels: skilled wins 1 in 20 to 1 in 10, very skilled 1 in 5 to 1 in 3, no style above 1 in 2.
- [x] Unknown stones of one colour. Approved on 19 December 2026: they stack only with their own kind, so a gem and glass of one colour take two slots before they are sorted.

All are agreed. Stage 0 is ready to build.
