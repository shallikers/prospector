# Prospector 0.5.1

- Date: 2026-12-21. Prospector Classic fix for the itch.io page.
- What changed since 0.5.0: in a narrow console panel (itch.io's 960 by 640 box, a phone held sideways) the HP, LV and XP strip runs onto a second line instead of cutting off its end. Wide windows and phones held upright are unchanged.
- Checks: type check, unit tests, browser tests, and the strip measured at seven window sizes with start-of-game and late-game numbers: nothing cut off.

# Prospector 0.5.0

- Date: 2026-12-21. Approved by Steve as Prospector Classic, for the Prospector Classic cabinet and itch.io.
- Prospector Classic is the flat game with the monster pictures and the letters option, and no 3D view ("It feels like a complete game"). It is built with `npm run build:classic` into dist-classic. The full build keeps the 3D view as an option, for the main Prospector cabinet once Steve approves it.
- What changed since 0.4.0: monster pictures in the classic view (0.4.1); the optional 3D view (0.4.2); the review fixes (0.4.3); the Classic edition and its itch.io release job (0.5.0).
- Checks: see the Versions row in the Prospector tracker.

# Prospector 0.4.3 work in progress

- Date: 2026-12-21. The overnight job's result: on the test cabinet only, waiting for Steve's review. The main cabinet stays at 0.4.0.
- What changed since 0.4.0: monster pictures (0.4.1) and the 3D view (0.4.2), as below, plus the fixes from an independent review of all of it:
    - A monster fading out of sight in 3D no longer leaves its health bar, or a tappable spot, where it went (must-fix).
    - A device with no WebGL leaves no stray canvas behind; the Options screen no longer saves 3D back on after it failed; a failed download says so and can be tried again.
    - Lunges in 3D move the attacker itself, found by who struck rather than by square. Kills from the old level stop on the stairs. The health bar sits just above the figure.
    - Lights, the look cursor's reach and the lunge's timing are dials in the data files. Unused code and a duplicate helper are gone.
    - Unit tests for the map switch: loading, letting go, a slow load dropped, and both kinds of failure.
- Checks on 2026-12-21: type check passed. 371 unit tests passed. Browser tests: 26 passed; the 5 light-gate failures are the missing favicon, as since 0.1.0. The six recorded runs replay unchanged.

# Prospector 0.4.2 work in progress

- Date: 2026-12-21. Overnight job, stage 2 of 2: on the test cabinet only, not approved.
- What changed since 0.4.1:
    - A 3D view, chosen in Options (MAP: classic or 3D). The level is a low-poly board seen from the south, above and behind the prospector. It shows exactly what the classic view shows: squares in sight, remembered squares dim, monsters only while seen.
    - Creatures are stand-in figures on round bases, showing their classic pictures (or letters). Halos ring the base; Monster Lore's health bar floats above.
    - Slides, teleport fades, the camera glide, lunges and kills play on the board. Floating words, flashes and the low-health pulse work as in the classic view. A tap picks the square of floor, or the figure, under the finger.
    - The 3D code and three.js load only when the 3D view is chosen. If the device cannot run it, the classic view stays and the log says so.
    - The 3D view's dials are in src/data/board3d.json.
- Checks on 2026-12-21: type check passed. 367 unit tests passed. Browser tests: 26 passed, including a new 3D test; the 5 light-gate failures are the missing favicon, as since 0.1.0. A 3D turn takes about 3 ms, and slides hold 60 frames a second even in software rendering.

# Prospector 0.4.1 work in progress

- Date: 2026-12-21. Overnight job, stage 1 of 2: on the test cabinet only, not approved.
- What changed since 0.4.0:
    - Monsters and the prospector are drawn as flat silhouettes in their coloured badges, on the map, in lunges and kills, and in the Journal's monster manual. 49 figures cover all 86 monsters; a family shares one and differs by colour.
    - Options has MONSTERS: pictures or letters, so the Hack letters can still be chosen.
    - Options has MAP: classic or 3D. The 3D view is not built yet.
- Checks on 2026-12-21: type check passed. 367 unit tests passed. Browser tests: 25 passed; the 5 light-gate failures are the missing favicon, as since 0.1.0.

# Prospector 0.4.0 snapshot

- Date: 2026-12-21. Approved by Steve for the main cabinet.
- What changed since 0.3.1:
    - Everything slides from square to square and the view glides; teleports fade out and in.
    - A miss shows no word; the lunge shows the swing.
    - Discovery cards: drinking, reading, zapping, identifying an item by any means, a cursed item sticking, and reading an obelisk. LEARNED for a first identification. They tell only what the action did.
    - The bag stays open for everything but zapping, throwing and firing; identify from the bag asks which item and returns to the bag.
    - A picture for every weapon, ammunition, armour and shield, on the map and in the bag.
    - Obelisks are black monoliths with a glowing edge that dims once read.
- Checks on 2026-12-21: type check passed. 363 unit tests passed. Every stage 0 browser test passes; the five light-gate failures are the missing favicon, as since 0.1.0. The six recorded runs replay unchanged.
- Approval review: one must-fix (a card could blame the item for what a monster did that turn; the card now tells only the action's own events) and the should-fixes, all fixed: stale slides on a level change, pop-ups placed by the settled view, card announcements, a line for wield and wear cards, cached map paths, the identify list cancelled from the bag.

# Prospector 0.3.1 snapshot

- Date: 2026-12-20. Approved by Steve for the main cabinet.
- What changed since 0.3.0:
    - Whose hit it was: the melee attacker lunges at its target, each lunge just before its word. Blows against the prospector say SCRATCH, WOUND, BAD WOUND or SAVAGE in red; the prospector's blows stay gold. The status strip shakes when hurt.
    - The bag's buttons come straight after the item's name; on phones the detail box has no height cap.
    - The scroll of identify is known from the start of every run and is never forgotten, so reading one asks which item to name.
    - A stunned monster's halo is blue: it cannot act.
- Checks on 2026-12-20: type check passed. 351 unit tests passed. Every stage 0 browser test passes. The six recorded runs end the same; one passes an obelisk that now names a different item, as identify is already known.
- Approval review: one must-fix (both lunges of an exchange played at once, now in turn) and five should-fixes, all fixed.
- Runs carried on from 0.3.0 may play slightly differently, as identify is now known from the start.

# Prospector 0.3.0 snapshot

- Date: 2026-12-20. Approved by Steve for the main cabinet.
- What changed since 0.2.1:
    - Feedback on the map: words rise over monsters and sink below the prospector (GRAZE, HIT, HARD HIT, BRUTAL, MISS, BLOCKED, CRITICAL, KILLED, conditions). Flashes, kills shrinking away, +XP and LEVEL UP, a red pulse below a third of health.
    - Vibration on Android phones, at most one a turn, with a switch in Options on phones that can vibrate.
    - Health bars under monsters once Monster Lore has told the player.
    - Halos: a coloured ring for a monster's condition, by family. Look names the conditions and, the first time, what the colour means. The Journal lists learned colours.
    - The prospector's conditions are tags in the bottom right of the map. The log shows words; the Messages tab keeps the rolls.
    - On phones the whole bag scrolls as one, with the chosen item's details pinned at the foot.
- Checks on 2026-12-20: type check passed. 346 unit tests passed. Browser tests: every stage 0 test passes; six fail in this session's Chrome only for the missing favicon, as since 0.1.0. The six recorded runs replay unchanged.
- Independent approval review: one must-fix (words could land outside the map, now clipped to it) and the should-fixes fixed. Left as notes: learned halos are not kept over a reload; words do not follow the map during a walk or a zoom.

# Prospector 0.2.1 snapshot

- Date: 2026-12-20
- What changed since 0.2.0:
    - Messages is a fourth tab. A tap on the log, Ctrl P or the menu opens it. Only the page scrolls, so the tabs stay in view.
    - The phone's message log is one line taller, and the > before each message is gone.
    - Gnomes and dwarves take 5 moves to dig a square of rock or wall, and walk round when that is quicker. "The gnome starts digging." shows when one is in sight.
- Checks on 2026-12-20: type check passed. 336 unit tests passed. All stage 0 browser tests passed. The six recorded runs replay unchanged. Two independent reviews: all findings fixed except optional extra tests for the digger's route choice.

# Prospector 0.2.0 snapshot

- Date: 2026-12-20
- Built from Prospector 0.1.0 (Drive zip of 2026-12-20).
- What changed:
    - The phone console has no more than three rows of keys. Nine buttons sit in a 3 by 3 block beside the pad: Potion, Scroll, Wand / Throw, Fire, Bag / Look, Rest, Menu. The Weapon, Armour, Ring and Search keys are gone.
    - Potion, Scroll and Wand always open a list. A tap on an item uses it, and the list closes.
    - The status panel is a one-line strip: health, level, experience and any condition. A tap on it opens the Character tab. NEW shows when there is something not yet looked at.
    - The bag is now one screen with three tabs: Bag, Character and Journal. Changes of gear keep the bag open.
    - Character shows the stats and skills as base plus learned, with what has improved this run in gold.
    - Journal shows the kinds of item identified or named, and a monster manual of every kind met this run.
    - Remembered passages stay visible in the fog. Weapons are steel blue and scrolls parchment, so neither is mistaken for the prospector.
- Checks on 2026-12-20:
    - Type check passed. 332 unit tests passed.
    - Browser tests: 23 of 29 passed in this session's Chrome. The other 6 failed only because the browser asked for a favicon.ico the game does not have, which the tests count as an error. The 0.1.0 baseline fails the same way here.
    - The six recorded attract runs replay to the same ending and score as in 0.1.0, so the rules change does not alter the game.
    - Independent review: one must-fix (naming from the keyboard lost focus) and seven should-fixes, all fixed. Not fixed: the journal's per-draw cost (cheap for now).
- To build: npm ci, then npm run build. The playable build is in dist.
- 2026-12-20: CLAUDE.md points to the ShalliGames method skill.
