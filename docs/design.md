# Prospector Design Notes

Dec 14, 2026 · @Stephen Shalliker

## 1. Decisions So Far

Prospector is a roguelike variant. The core loop of Rogue, NetHack, Brogue, Omega and Dungeon Crawl Stone Soup is kept. A dynasty meta game is added between runs, and gems are the reason to dive. These points were agreed in the first design chat.

&#91;embedded content: core loop · 5 steps\]

The loop never closes completely, because each new region brings new things the family does not know.

### 1.1 Premise

The first prospector starts in a simple hut. There is no village and no education. Each generation dives for gems, and the gems are spent growing the village. The village in turn educates and equips the next generation.

- Gems are the currency used to grow the village.
- Gems also open harder dungeons.
- Specific gems are needed for specific steps in the progression.
- Winning means finding the Amulet of Yoblled, a nod to the Amulet of Yendor. A simple story with clues runs through the dungeon progression.

The meta game never ends because of one death.

### 1.2 Ignorance and Education

Characters start with no education. Ignorance is a game mechanic, not just a low stat.

- Maths level zero means the only numbers known are 1, 2 and many. Traders swindle the character.
- Languages level zero means the character cannot read.
- Magic level zero means the character cannot tell whether something is magical.
- Items are unknown until tried.
- Books can be found in the dungeon, but they have to be read.
- Learning can happen during a run, but it is not automatically passed to the descendant.
- A Lamarckian option is open: skills are passed down but fade from generation to generation.

Building the village is how the family solves ignorance over time.

### 1.3 Gems

Gems are mostly found lying around. Some sources are more specific.

- Relevant monsters carry specific gems.
- Digging is possible, as in Moria. It is a skill and it has consequences.
- Colour blindness changes how gems are seen.

Gems are the best-looking thing on screen, because they are the point of the game.

### 1.4 Family and Succession

The family continues after each prospector. How a career ends decides what passes on.

- On retirement or breakdown, a son or daughter takes over. They inherit the family traits, the wealth and the village.
- On permanent death, a cousin takes over. The cousin has slightly different stats and the family traits are reset.
- A partner is chosen, and the right skill makes their genetics less random. The partner also has a role in the village.
- Traits can be lost from generation to generation.
- Skill improves the odds but never guarantees the result. The jeopardy is kept.

Every trait is a trade-off. The hard-headed trait, for example, gives more resilience but makes the character hard to deal with for other people.

### 1.5 The Run and the Career

Two clocks are planned. Tiredness limits a single run. Mental health limits a whole career and replaces ageing. Neither is in the first playable version.

- Tiredness builds during a run. Camping and resting restore it.
- At zero health the prospector is dragged out by a rescuer, as in Stardew Valley. The rescuer helps themselves to some, but not all, of the gear.
- Every rescue damages mental health and makes the rescuer more frustrated.
- True death happens when the rescuer does not turn up. The rescuer stays away once the risk or their frustration reaches a certain level. It is not tied to regions.
- Each time the prospector goes down a level, the Intuition skill warns of the chance of true death and the benefits of retiring.
- Going home for a rest recovers some of the rescuer's frustration and some mental health.
- Retiring before being forced to has benefits.
- Slow, cautious progress is a valid strategy.

No calendar or seasons are needed.

### 1.6 The World

The world is fixed and the dungeons are not. The surface world must never get in the way of the core loop.

- The overworld is walked one turn at a time, as in Omega.
- Harder places lie further from the village, with some variation between games.
- A place must be found before it can be used. The king's daughter cannot be married until the castle is found.
- Every place of interest links back to the village through a nexus, which must be built and upgraded.
- Some places have fast travel links to small regions. Each region is a little random territory with a few dungeons.
- Regions have their own languages, counting systems, monsters and monster variants.
- The prospector can camp and rest.

Time and ageing on the surface are not needed, because mental health is the career clock.

### 1.7 Look and Tone

The game has a traditional feel with modern graphics. Movement stays turn based.

- The tone is comic, derivative and corny.
- Culture references to games of the 1980s are used, in the spirit of Zork and Ready Player One.
- References are there for fun. They are never needed to progress.

The name Yoblled is Del Boy backwards, and Yendor is Rodney backwards, so the two amulets are brothers.

### 1.8 Design Principles

Four rules sit above every mechanic. Each proposal in this document is tested against them.

- The game must be intuitive and fun, and must not need a lot of maths to play.
- Depth is there for min-maxers who want it, but nobody is forced into it.
- Levels of complexity are part of the family heritage. The game reveals more detail as the family learns more.
- The jeopardy is kept. Skill, wealth and breeding improve the odds but never remove the risk.

A Maths 0 prospector sees words such as "a few" and "many". An educated heir sees real numbers.

### 1.9 Technology

Prospector uses the Space Shards tech stack, which is the standard for these games.

- It runs on the web and is tested in the browser.
- Code lives on GitHub and builds are published to itch.io.
- The rules engine is kept separate from the drawing. Combat, generation, monsters and families are loosely coupled components with no screen code.

The look, or even the engine, can then change later without touching the rules.

### 1.10 Look, Lighting and Art

The look is low-poly 3D with the grid still visible. It is settled by experiment in a look lab, which is built before stage 1.

- The look lab is one hand-made test level with live controls for camera angle, wall height, grid strength, ambient light, lantern radius, colour palette and HUD layout.
- The settings chosen in the look lab go into the requirements.
- Dynamic lighting is kept to a minimum. Room light is baked when a level is generated.
- Line of sight is worked out on the grid by shadowcasting. Visible areas are bright, remembered areas are dim and unexplored areas are black.
- Monsters and items are defined as data, so the rules engine reads the data and the renderer draws whatever it says.
- Item models are generated in code. Monster models start generated and can be swapped later for asset pack or hand-made models.
- An asset pack reference library is kept, and references are gathered before any model is made. This runs as a background job.
- Animation is simple tweening: hops, lunges, recoils and collapses.

A model can be swapped without touching the game rules.

## 2. Combat and Levelling

Combat uses levels, experience and weapons with real stats, because people enjoy levelling up and seeing stats grow. The maths sits under the hood. The player sees words and feel until education reveals the numbers. The full formula is published in the README for those who want it.

### 2.1 Levels and Experience

Experience is gained from killing things and from doing things. Levels change stats, and items change fighting.

- Experience comes from kills and from actions such as digging, reading and reaching the bottom of a dungeon.
- Levels raise health and stats.
- Levels can also give temporary skill growth.
- Gains from levels last the whole career but are not passed on.
- Monsters do not respawn. Each level has one set of monsters.

A prospector grows stronger through a career, and the family grows stronger through the generations.

### 2.2 The Attack Roll

Every attack is an opposed roll. The attack hits if the attacker's total is higher than the defender's.

```latex
\begin{aligned}
\text{Attack} &= B_a + \text{d100} \times \frac{100 + 1.5\,L_a}{100} \\
\text{Defence} &= B_d + \text{d100} \times \frac{100 + 1.5\,L_d}{100}
\end{aligned}
```

B is base skill and L is learned skill. Each comes from different places.

- Base comes from genetics, career gains, education, weapon fit and temporary boosts.
- Learned comes from experience and training with that weapon type, plus the weapon's own quality.
- Base gives reliability. Learned widens the range of the roll, so it gives potential and big hits.
- The 1.5 multiplier is a tuning dial. At 1.5, training is worth roughly as much as genetics on average, with more big hits.

Genetics makes a fighter dependable. Learning makes them dangerous.

### 2.3 Fumbles and Criticals

The ends of the roll add drama. Their effects can be changed by weapons, traits and skills.

- The plain d100 is checked before it is scaled. A d100 of 04 or under always misses, so fumbles stay at a steady 4% for everyone.
- A fumble usually has no other effect. At worst, the prospector hits themselves.
- A d100 of 96 or over adds an extra d100 to the attack total, as in Rolemaster's open-ended rolls. Another 96 or over rolls again. A great roll can become a critical.
- The winning margin sets the critical's level, as in Rolemaster. A margin of 50 is light, 75 is hard and 100 or more is severe. In words they read as "a telling blow", "a brutal hit" and "a devastating strike".
- The weapon type sets the kind of critical, as in RuneQuest. Slashing weapons cause bleeding, crushing weapons stun or knock back, and piercing weapons stick in or bypass armour. The weapon's stats set how bad the effect is. Sharpness deepens bleeding, weight lengthens a stun or knockback, and the point and quality decide how much armour is bypassed.

The margins and effect sizes are set in playtesting.

### 2.4 Base Is Built in Layers

Base is made of layers that last for different lengths of time.

| Layer | Example | How long it lasts |
| --- | --- | --- |
| Genetic stat | Born strong | Inherited by children |
| Career gains | Level-ups, a well, eating something | The whole career, gone at handover |
| Temporary boosts | Strength potion, ring of strength | The run, or while worn |
| Education | Taught at the village school | The whole career |
| Weapon fit | A mace in a strong hand | While that weapon is held |

Only the genetic layer is passed on.

### 2.5 Skills Improve With Use

Skills grow during a single life, as in Omega and Dungeon Crawl Stone Soup.

- Each weapon type is its own skill.
- A skill used successfully is ticked.
- At a level-up, or at an event such as reaching the bottom of a dungeon, each ticked skill is rolled against. A roll above the skill improves it, so low skills improve faster, as in Call of Cthulhu.
- Heavy use can also raise a stat. Swinging a heavy mace a lot can give a strength bonus at the next level-up.

All skill growth is based on use.

### 2.6 Weapons

Weapons have several stats, so no two feel quite the same.

| Stat | Effect |
| --- | --- |
| Weight | Hits harder but tires more. Suits strength |
| Sharpness | More damage against soft targets |
| Balance | Easier to hit with. Suits dexterity |
| Quality | How well it is made. Adds to learned skill |
| Magic effects | Special powers. Can change which stat the weapon suits |

How weapons are used and kept:

- Each weapon type suits a stat. Maces suit strength and daggers suit dexterity.
- A magic weapon can suit a different stat, such as a broadsword that feels like a dagger.
- Damage comes from the weapon, with player and weapon modifiers.
- Weapons and items can be upgraded and socketed.
- A small weapon rack in the hut stores weapons, and the rack itself can be upgraded.
- The Smithing skill judges weapons, in words at first, such as "better balanced than your mace".

It is intuitive because a player knows what feels better. It rewards min-maxers because a heavy mace can be made for a strong heir, or a light spear for a dexterous one.

### 2.7 Tactics

Good play still comes from position and choices. Monster behaviour is covered later in this document.

- Fight in corridors and doorways so only one monster can reach you.
- Throw items. A potion thrown at a monster is also a way to identify it.
- Throw worthless glass to distract a monster.
- Bribe clever monsters with gems.
- Run away when the odds look bad.

A careful prospector can finish many runs without a real fight.

### 2.8 Rescue and Death

At zero health the prospector collapses and is usually rescued. Each rescue has a cost, so the player weighs the value of the haul against the risk.

- Each rescue damages mental health.
- Each rescue makes the rescuer more frustrated.
- True death happens when the rescuer does not turn up, because the risk or their frustration is too high. It can happen anywhere.
- On each descent, the Intuition skill warns of the chance of true death and the benefits of retiring.
- Going home for a rest recovers some of the rescuer's frustration and some mental health.

The player always knows the risk before taking it.

## 3. Identify by Use (Proposal)

The rule "you don't know what it is until you try it" is kept. Potions, scrolls, wands, rings and gems all start unknown. The proposal adds ways for the family to learn, so the mystery shrinks over generations but never disappears.

### 3.1 Ways to Find Out

There are several routes to knowing an item, from risky and free to safe and costly.

- Try it. Drink the potion, read the scroll, put on the ring. This is free but risky.
- Watch it work. Throw a potion at a monster, or let a monster use a wand.
- Pay an expert. The village jeweller, alchemist or reader identifies items for gems.
- Use a tool. A touchstone tells gems from glass, as in NetHack.
- Know it. Education reveals more as the family learns.

Each route should be quick to use and need no notes or maths.

### 3.2 Education Reveals Items Step by Step

Magic education changes what the player is told about an item. The same idea works for gems with gem knowledge.

| Magic level | What the prospector sees |
| --- | --- |
| 0 | "A bottle of fizzy blue stuff" |
| 1 | "There is something odd about it" when an item is magical |
| 2 | Whether it feels helpful or harmful |
| 3 | Its type, such as "some kind of healing" |
| 4 | Its exact name and strength |

A low-level family still finds and uses magic, but at more risk.

### 3.3 Gems and Glass

Gems are the centre of identification in Prospector. Real gems and worthless glass look the same to an untrained eye.

- An uneducated prospector carries everything home and lets the jeweller sort it, for a fee.
- The jeweller may pay peanuts for unknown stones, as NetHack's shopkeepers do. Gem knowledge stops this.
- A touchstone, bought for the village, tells glass from gems.
- A colour-blind prospector cannot tell a ruby from an emerald by colour, so has to use weight, sparkle or the touchstone.
- Prices are shown in words at Maths 0, such as "a few coins" or "a lot", and in numbers once the family can count.

Glass is never wasted. It can be thrown to distract monsters, fired from a sling, or sold to a gullible trader.

### 3.4 Knowledge Must Be Written Down

This is a proposal to tie identification to literacy and to the family heritage. What one prospector learns is not automatically known to the next.

- Items a prospector identifies are known to them for their whole career.
- At handover, knowledge only passes on if it was written in the family ledger.
- Writing needs Languages education. An illiterate family passes knowledge by word of mouth, and some of it is lost each generation.
- Word of mouth can also go wrong. Grandad's tale that "the green ones heal you" may not be true.

Item appearances stay the same for the whole family, so a note in the journal pays off for every later heir. A cousin who takes over after a true death gets a fresh set, because that branch never learned the family's secrets.

This makes literacy valuable in a way players will feel, and it fits the Lamarckian idea of skills that fade.

### 3.5 Books

Books found in the dungeon must be read. An illiterate prospector sees only squiggles.

- A book can be carried home and read aloud by the village reader, for a fee.
- Some books teach a skill, some hold story clues, and some are spells.
- Old books in ancient scripts need higher Languages levels.

Books are also a natural place for the Amulet of Yoblled clues.

## 4. Stats, Skills and Learning

There are no races. Every prospector is human. Differences come from genetics, education, class and experience.

### 4.1 Stats

Each stat has a genetic value and an actual value. The genetic value is what the prospector was born with.

- The genetic value is inherited.
- The actual value is the genetic value plus career gains and temporary boosts.
- A ring of strength raises strength while it is worn.
- A cousin can lose some of the family's genetic gains.
- A Memory stat decides how much of a dungeon is remembered on a return visit.

Stats feed the base part of every skill roll.

### 4.2 How Stats Grow

Stats can grow in several ways. Only genetic encoding is passed on.

| Method | Effect | Passed on? |
| --- | --- | --- |
| Potions, wells and monoliths | A gain for this prospector | No |
| Level-ups and heavy use | A career gain, such as strength from swinging a heavy mace | No |
| Eating monsters | A gain with diminishing returns | Chance of becoming genetic |
| Genetic encoding | One dose of the gain at birth | Yes |

The same gain cannot be stacked genetically. A strength potion of type X can be encoded once. A different source, such as potion type Y or a monster, can be encoded separately.

### 4.3 How Skills Are Learned

Skills are learned in several ways, from fleeting to permanent.

1. Temporary. A potion, or a book read during a run, or read aloud to the prospector.
2. School. A book brought home can be taught in the village, so the next heir learns it in childhood. This needs the right building and teacher.
3. Genetic. Eating, drinking or praying can encode a skill, if the prospector is lucky.
4. Family lore. A skill held in the family for enough generations no longer needs to be taught.
5. Use. Skills improve with use.
6. Passing on. A skill may pass to the next generation if the prospector retires with good mental health.

It is proposed that players see these as two simple ideas: blood, for what is born in, and lore, for what is taught.

### 4.4 Classes

Each heir studies in the village during their formative years. What they study sets their starting class and affects their stats.

- The classes on offer depend on the village buildings and teachers.
- A class is a starting point, not a cage. Any skill can be learned later.

A well-built village gives each new heir a better start.

### 4.5 Levels in Words

Each learning skill has five levels, from 0 to 4. Every level has a plain description instead of a number, and each one unlocks something the player can see or do.

| Level | Maths | Languages | Magic |
| --- | --- | --- | --- |
| 0 | 1, 2, many. Swindled by traders | Cannot read. Signs are squiggles | Cannot tell if anything is magical |
| 1 | Counts on fingers. Prices shown as rough words | Reads simple signs and labels | Senses that something is odd |
| 2 | Adds and takes away. Swindles mostly stop | Reads books in the local script. Can write the family journal | Feels if magic is helpful or harmful |
| 3 | Sees exact prices. Can haggle | Reads old scripts in other regions | Knows the type of magic |
| 4 | Sees the odds and the full numbers. The min-maxer's view | Reads ancient scripts and the deepest clues | Names items exactly. Can use gem magic |

A family that never reaches the top levels can still play and win, but with less information.

### 4.6 The Skill List

The list is kept short so it stays easy to follow.

| Group | Skill | What it does |
| --- | --- | --- |
| Learning | Maths | Prices, trading and, at the top, the numbers behind everything |
| Learning | Languages | Reading signs, books, clues and the family journal |
| Learning | Magic | Sensing, naming and later using magic |
| Learning | Monster Lore | Knowing what monsters will do and which gems they carry |
| Craft | Mining | Digging speed and safety. Reopening collapsed branches |
| Craft | Gem Knowledge | Telling gems from glass, and judging their quality |
| Craft | Smithing | Judging, upgrading and socketing weapons |
| Craft | Camping | Safer camps, better rest and fewer night raids |
| Fighting | One skill per weapon type | Pick, dagger, spear, mace, sling and so on |
| Body | Throwing | Thrown potions and distracting with glass |
| Body | Sneaking | Moving quietly and getting past monsters |
| Senses | Intuition | Warns of the risk level on each descent. Senses ambushes and traps |
| People | Haggling | Better prices, and a smaller cut for the rescuer |
| People | Charm | Village standing, and a wider choice of partners |

More skills are added later only if they earn their place.

### 4.7 Region-Specific Learning

Education is local, so it never solves everything. This keeps the late game from becoming generic.

- The village school teaches the local script. Other regions use different languages.
- Each region's magic is a different school, which must be learned separately.
- Traders in other regions count differently, using Roman numerals, base 8 or hexadecimal.
- With good enough Maths, the prospector translates the prices. Without it, they are bewildered and back to "few, some, many".

Every new region makes the family partly ignorant again, which keeps the core idea alive.

## 5. Traits (Proposal)

Every trait is a trade-off, never a pure bonus or a pure curse. Traits come in two kinds, as in Crusader Kings III: family traits that are inherited, and scars that are picked up during a career.

### 5.1 Family Traits

Family traits are passed to children and can fade over the generations. A cousin who takes over after a death starts with a fresh set.

| Trait | Upside | Downside |
| --- | --- | --- |
| Colour Blind | Better at spotting camouflaged monsters | Cannot tell gems apart by colour |
| Hard-Headed | Mental health drops more slowly | Worse prices, a bigger rescuer cut and a poor teacher |
| Eagle-Eyed | Spots gems and traps from further away | Dazzled by bright light |
| Night Owl | Sees further in the dark | Tires faster on the sunny overworld |
| Big-Boned | Carries more and digs faster | Slow and noisy |
| Wiry | Quick and quiet | Carries less |
| Gift of the Gab | Better prices and a smaller rescuer cut | Talks too much, and wakes things up |
| Bookish | Learns faster from books and teachers | Weaker in a fight |
| Lucky | Things tend to go their way | Skills grow slowly, because they never had to try |
| Jumpy | Rarely caught by surprise | Mental health drops faster |
| Gem Nose | Senses gems through rock | Gem fever: finds it hard to stop digging |
| Short-Sighted | Excellent at close work, such as judging gems | Cannot see far |
| Stubborn | Skills fade less when passed down | Slow to learn new things |
| Claustrophobic | Strong and steady on the overworld | Narrow tunnels drain mental health |
| Cheerful | Recovers mental health quickly between runs | Underrates danger, so threat warnings are vaguer |
| Large Family | More heirs to choose from | More mouths to feed in the village |

The heir is chosen from the children, so the player always has some say over which traits carry on.

### 5.2 Scars

Scars are picked up during a career and are not inherited. They work like Darkest Dungeon's quirks but with a lighter, comic tone.

| Scar | How it is gained | Effect |
| --- | --- | --- |
| Afraid of the Dark | Caught in the dark too long | Dark levels drain mental health, but the prospector never forgets the lantern |
| Potion Shy | A bad potion | Refuses to drink unknown potions |
| Old Wound | A near-death rescue | Aches in the cold. Monsters respect the scar |
| Gem Fever | A huge find | Wants to go back deeper than is wise |
| Grue-Touched | A narrow escape from the grue | Hears the grue coming |
| Rescuer's Debt | Rescued many times | The rescuer's cut grows |

Scars give each prospector a story the player will remember.

### 5.3 Traits and Partners

A partner brings their own family traits, which the children may inherit. The match is proposed to work like this:

- Possible partners are shown with their visible traits.
- The village matchmaker, a skill in Charm, reveals hidden traits and improves the odds.
- Two parents with the same trait make it more likely in the child, never certain.
- The partner also takes a role in the village, such as running the shop or teaching.

The jeopardy is kept: good matches shift the odds, but every child is still a surprise.

## 6. Dungeon Generation (Proposal)

Each kind of dungeon should feel different, and the easiest way to do that is a different generation algorithm for each. All the generators are proposed as interchangeable components behind one common interface. Each one takes a seed and a theme and returns a level, so new dungeon types can be added without touching the rest of the game.

### 6.1 One Algorithm per Dungeon Type

The table pairs each dungeon type with a well-known algorithm. Each is documented and widely used in roguelikes.

| Dungeon type | Algorithm | Why it fits |
| --- | --- | --- |
| Natural caves | Cellular automata, then a flood fill to join or remove cut-off pockets | Organic, irregular caverns. The classic cave look |
| Old mine workings | Tunnelling agents (a "drunkard's walk" with straight shafts) | Long winding tunnels, side galleries and dead ends, as miners would leave them |
| Ruins of an old empire | Binary space partitioning (BSP) into rooms and corridors | Orderly rooms, like Rogue. Suits a collapsed civilisation |
| Mixed dungeons | Room accretion with added loops, as in Brogue | Varied room shapes, always connected, with circular routes |
| Lakes, lava and chasms | Cellular automata blobs laid over another level, never blocking the way through | Adds hazards to any dungeon type, as Brogue does |
| Crypts and temples | Hand-made room templates placed on a grid, as in Spelunky | Symmetry and set pieces with random contents |
| Story dungeons | Cyclic generation, as in Unexplored | Lock-and-key puzzles, shortcuts and a sense of a designed level |
| Strange places | Wave function collapse from a small sample of tiles | Unusual themed layouts, such as a ruined town or a mansion |

A small number of these is enough for a first version. Natural caves and old mine workings fit the prospecting theme best.

### 6.2 Branches and Collapse

Each dungeon is a set of branches rather than one long stack of levels. Its hierarchy is kept, but each level is generated rather than designed.

- A level can have several routes down, which may or may not cross-connect.
- Levels stay the same for the whole career of one prospector, so a stash can be recovered.
- In the first version, a new dungeon is generated for each heir.
- In the full game, a permanent death collapses branches. This clears out skeletons and brings new variation.
- Story sites and entrances stay fixed, so clues are always where the story says.
- A skilled miner can dig into a collapsed branch, at a price.
- A prospector with a good Memory stat remembers more of a level on a return visit.

This gives the fixed world a living underground, and it stops a family farming one rich seam forever.

### 6.3 Gems by Place

Gems are tied to dungeon type and depth. This makes choosing a dungeon a real decision.

- Each dungeon type has its own gem table. Ice caves give sapphires, and fire caves give rubies.
- Deeper levels give rarer gems and more glass, so judgement matters more.
- Gem monsters live where their gem is found.

The village shopping list then points the player towards a dungeon, without any maths.

## 7. Monster Behaviour

Monster behaviour is varied but consistent, so players can learn it. Where something can be deterministic rather than random, it is.

### 7.1 How Monsters Act

Each kind of monster follows simple, readable rules.

| Type | Behaviour |
| --- | --- |
| Throwers | Throw their spears when the prospector is in range |
| The weak or scared | Run away when hurt or frightened |
| Angered monsters | Move towards the prospector |
| Clever monsters | Wait beside a door |
| Pack animals, such as jackals | Move together with boids-style flocking |
| Loners | Avoid other creatures |
| Dark dwellers | Prefer the dark and do not blindly chase into the light |
| Hoarders | Stay close to their loot |
| Trap spiders | Strike from their hide, but do not roam |
| Friendly creatures | Warn nearby creatures of their kind when attacked |

A player who watches carefully can predict what a monster will do next.

### 7.2 Monster Variety

Variety comes from variants and groups, not just more monster types.

- Colour variants of the same monster have different strengths, as in Moria.
- Hives hold killer bees and royal jelly, as in NetHack.
- Moulds or worms replicate, as in Omega.
- War bands have chieftains, followers and spellcasters that cooperate, like Brogue's goblin war bands.
- Regions have their own monsters and monster variants.
- The grue is an ordinary monster of dark rooms.

The same monster in a new colour tells the player something has changed.

## 8. Landmarks and Books

Landmarks give a level purpose and carry most of the references. Long lore tomes are avoided, so books teach something instead.

### 8.1 Landmarks

Wells, altars, monoliths and boulders appear on levels. Examining one can teach a skill, give an effect or reveal an engraving.

- Reading a monolith's engraving the first time teaches a skill. Each time, the chance grows that it becomes hereditary.
- Drinking from a well or eating a monster corpse works the same way.
- A boulder marked XYZZY gives a scroll of XYZZY. Reading the scroll returns the prospector to the boulder, with flashing lights. This is a nod to Colossal Cave Adventure.
- A monolith engraved PLOVER gives a scroll of PLOVER. Read beside another PLOVER monolith, it transports the prospector to a treasure vault.
- Maths and science jokes are welcome, such as an Argand river with imaginary figures on the far bank.

Landmarks are the main home for the culture references.

### 8.2 Books

Books teach something if the prospector can read the language, or has the right reader or teacher. The effect is in proportion to how the book was learned.

- Reading a book during a run gives a temporary skill.
- A book brought home can be taught at school, so the next heir learns it in childhood.
- Book jokes are used as titles, such as Falling Off the Cliff by Irene Dover.
- A journal in the hut records the family's gains.
- A library holds recovered books and builds the family's skill base.

The library grows into the family's real inheritance.

## 9. Village Development

Building sites are fixed in place, as in many games. Each building follows the same loop, and the loop doubles as a way to tell the story.

### 9.1 The Building Loop

A building is only as good as the person who runs it.

1. Find a skilled person, such as a good maths teacher.
2. Reveal the plot.
3. Buy the plot.
4. Find the materials, and have the right skills in the village to build.
5. Meet the person's demands, which often involve gems.
6. Bring them to the village.
7. Upgrade the building.

A school built without a teacher only teaches to a certain level.

### 9.2 Moves Have Consequences

When a person moves to the village, the place they left changes.

- Taking the maths teacher from another village leaves its people to focus on weapons and thieving.
- Taking the wizard from the tower lets tougher, more magical monsters into that region's dungeons, or opens a magically sealed dungeon.

The details of each consequence are still to be worked out.

### 9.3 Who Will Talk to You

Some people only deal with a prospector who has earned it. These rules are used to weave the story.

- Some people will not talk to a prospector who is not skilled enough in something.
- Some will only come to the village if someone else is already there.

The king's story shows how a thread can run:

1. A noble tells the prospector about the king.
2. The king will only talk to a noble.
3. Once noble, the prospector learns of the king's problem: clear a dungeon and find a tablet.
4. An archivist reads the tablet and tells of the amulet.
5. Stones with clues are found in ruins.
6. The clues lead to the dungeon, which is cleared to win the amulet.
7. The amulet impresses the king, and the heir marries his daughter.

Other threads can be built the same way.

## 10. Legends, Titles and Retirement

This is the meta game's achievement system. It gives each career a goal and each family a score.

### 10.1 Story Threads

A few story threads give different families different goals.

- The king and the Amulet of Yoblled.
- Gemcraft, ending as master gem crafter, a nod to the Gemcraft tower defence games.
- Becoming a great fighter, wizard or archer.

More threads can be added later.

### 10.2 The Legend System

Legends are the game's achievements, like PlayStation trophies.

- A family member becomes a legend by passing a high bar, such as mastering a profession or reaching a very high level.
- Heroes are a lower status, with easier criteria, for specific feats in the game.
- First-time achievements count too.
- The more legends in the family, the higher the overall score.
- Legendary family members also raise the family's standing.

Being a legend opens doors, including some marriages.

### 10.3 Titles

Titles are added to the character's name. This is a variant of the Mystic Wood board game, where every creature killed added to the hero's name.

- The full name, with every title, is announced on meeting the king.
- Some titles are hereditary, even to cousins. Others pass only down the direct line, which creates jeopardy.
- A title that is lost can never be regained.
- On retirement, all titles transfer.
- Titles count towards the final score.

A long name becomes a visible record of the family's deeds.

### 10.4 Retirement

Retirement is a goal in its own right, as in Omega. On retiring, the prospector gets a rating and a title, as in Civilization. Achieving several routes raises the rating.

| Route | Requirement |
| --- | --- |
| Marry the king's best daughter, with the son becoming heir to the throne | The Amulet of Yoblled |
| Marry a lesser daughter | Being a legend |
| Become a noble | High family wealth and a big enough house |
| Become a true master of a profession | The top level of a skill |
| Win favour | Donating gems |
| Rise in rank at court | A mid-to-late game goal |
| Build a fine estate | Wealth, house size and village rating |

More routes are proposed for discussion:

- Endow the village school or library in the family name.
- Become the village elder.
- Retire as a master teacher, which gives the next heir a better start.
- Become court jeweller.
- Have a statue raised in the village by donating a great gem.
- Open the family's own shop or workshop in the village.

Each route should be worth something on its own, so no single path is required.

### 10.5 Marriage and Court

Marriage is a choice with several options, some better than others.

- Several possible matches exist at any time.
- The family knows how it is perceived before choosing to marry.
- The matchmaker's level, family wealth, house size and village rating decide which matches are possible.
- Rank at court is a mechanic for the mid to late game.

The player is never forced into the king's family to score well.

### 10.6 The Amulet

The amulet never stays in the family for good. On death or retirement it returns to the dungeon, so every generation that wants it must win it again.

## 11. Other Suggestions

These ideas came up while the proposals were being written. Each one is offered for discussion, not as a decision.

### 11.1 The Village as a Map

The village should be something the player can see growing, from a single hut to a busy settlement. Each building fixes a problem the family has felt.

| Building | What it fixes |
| --- | --- |
| Hut | Somewhere to sleep. The starting point |
| Jeweller | Sorts gems from glass, for a fee. Later sells a touchstone |
| School | Teaches Maths |
| Reader's House, then Library | Reads found books aloud. Later teaches Languages and keeps the family ledger |
| Hedge Wizard's Tower | Teaches Magic and identifies items |
| Smithy | Better picks, weapons and armour |
| Tavern | Mental health recovers faster between runs |
| Matchmaker | Reveals partners' hidden traits |
| Stables and Waystation | Shorter trips to far dungeons |
| Portal Stone | The camp portal. Paid for with a specific gem |
| Family Graveyard | Ghosts of ancestors give hints |

Each building costs specific gems as well as general wealth. That is what sends the family to particular dungeons.

### 11.2 Gems Have Many Uses

Gems should never be just money. More uses make each find a choice.

- Currency for buying and building.
- Specific gems as materials for specific buildings.
- Keys that open harder dungeons.
- Magic foci once the family can use gem magic.
- Sling ammunition in an emergency.
- Bribes for clever monsters.

Spending a rare gem to survive a run should feel painful but possible.

### 11.3 The Rescuer

The rescuer is a natural comic character in the Del Boy spirit, but should be an original creation, not a copy.

- Always turns up, always has a story, and always "looks after" a few gems.
- Sells some of your own gear back to you later, as Stardew Valley's item recovery does.
- Takes a smaller cut from a prospector with Haggling or Gift of the Gab.
- Could become a village building later: a recovery service with a shop front.

The player should look forward to seeing them, even while being robbed.

### 11.4 The Family History

Each generation could be recorded in a family history book, read from the village. This borrows from Dwarf Fortress's generated legends.

- Who each prospector was, their traits and their partner.
- How their career ended, and their best find.
- A family tree that shows where traits came from.

The history doubles as the score, and it is the record the player will want to show people.

### 11.5 Accessibility

Colour blindness is a trait in the game, but some real players are colour-blind too. Every gem should have a distinct shape and sparkle as well as a colour, so the game stays fair for them. The colour-blind trait then removes colour on purpose, as a game effect.

### 11.6 Hunger

Omega's food made travel a chore. It is proposed that there is no hunger at all, because tiredness already limits a run. Camping can use simple supplies if a cost is needed.

## 12. Roadmap

The game is built in stages. Each stage adds one group of systems, which must prove fun before the next is added. This guards against bloat.

| Stage | What is built |
| --- | --- |
| 1. First playable | Modelled on Hack. Level 1 is the hut, where gains are recorded. Below it is a basement dungeon with an objective at the bottom. Combat, levelling, weapons and books, with a journal and a library. One dungeon generator. A new dungeon for each heir. Rescue. Death is death |
| 2. Weapons and monsters | Weapon stats, Smithing, the weapon rack, upgrades and sockets. Monster behaviours and variants |
| 3. Village | Plots, buildings, teachers and classes |
| 4. Blood and lore | Genetic stats, genetic encoding, family lore and traits |
| 5. Surface and regions | The overworld, the nexus, regions, languages and counting systems |
| 6. Story and legends | Titles, legends, the king, the amulet, retirement ratings and court |
| 7. Career and family | Mental health, tiredness, partners, cousins and scars |

The first playable version leaves out cousins, tiredness, mental health, partners and traits on purpose.

### 12.1 Stage 1: The Hut and the Basement

Stage 1 is modelled on Hack. The hut is level 1, where the family's gains are recorded. Below it is a basement dungeon of 20 levels, with the Amulet of Yoblled on level 20.

- Each heir gets a newly generated basement.
- Runs are kept shorter than NetHack's.
- There is no village, so the hut is the whole meta game.

Everything below this heading applies to stage 1 only.

### 12.2 Dungeon Generation

Stage 1 uses one generator, built on Hack-style rooms and passages with loops.

1. Place the rooms. Mostly rectangles of mixed sizes, with the odd cross-shaped or round room. No overlaps.
2. Connect every room once, using a minimum spanning tree, so no room is stranded.
3. Add loops where two places are close on the map but far apart on foot, as Brogue does. The number of loops is a tuning dial.
4. Dig the passages. Tunnels wind a little, as if dug. Doors sit where passages meet rooms, and a few are secret. Most dead ends are pruned, and the ones left usually hide something.
5. Place one to three stairs down, far from the stairs up. They land in different places on the next level, so routes down may or may not cross-connect.

Chasms are included. A chasm shows a glimpse of the level below, and jumping in is a quick way down that costs some health. Deeper levels are bigger, with more loops and more irregular rooms.

### 12.3 Ways Down and Digging

A route down is always found or earned, never free.

- Stairs and chasms are the normal ways down.
- The pick digs sideways only, through rock and walls. It cannot dig down, because that would shortcut too much.
- A wand of digging can dig down in stages: a small pit, then a bigger pit, then a small hole, then a drop to the level below.
- Each stage costs a charge, and monsters keep coming while the prospector digs.
- A half-dug pit stays on the map and can trip a chasing monster.

Digging down is a gamble that costs charges, not an easy exit.

### 12.4 What Can Be Found

Stage 1 has enough variety to feel full, so it avoids the empty feel of Brogue. Everything magical is unknown until it is tried.

#### Weapons

Eleven weapon types, each with its own skill. The kind sets the critical effect, and the stat it suits sets the weapon fit.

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

Better weapons are found deeper. Quality shows in words: crude, plain, fine and masterwork.

#### Potions

About 14 kinds, unknown until drunk.

- Good: healing, greater healing, strength, dexterity, speed, night sight, detect monsters, detect gems and levitation, which floats over a chasm.
- Bad: poison, confusion, sleep, blindness and hallucination.

Stat potions give temporary boosts only.

#### Scrolls

About 13 kinds, unknown until read.

- Good: light, mapping, teleport, identify, scare monsters, enchant armour and recharging.
- Weapon improvement: Enchant Weapon raises quality, Honing raises sharpness and Balancing raises balance.
- Bad: aggravate monsters, summon monster, fire and amnesia, which forgets the map.

The weapon scrolls are the main way to improve a favourite weapon.

#### Wands

Ten kinds, unknown until zapped. Zapping one at a monster and watching is the safe way to learn it.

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
| Speed Monster | Speeds up whatever it hits, which is bad if zapped at an enemy |

Wands have limited charges, shown in words such as "a few left" until Maths is good enough to show the number.

#### Other Finds

The rest of the stage 1 list is short.

- Armour: light, medium and heavy.
- Rings, such as a ring of strength, which works while worn.
- Books: read in a run for a temporary skill, or brought home to the library for childhood study. Titles are book jokes.
- Gems and glass that look the same. Gems are banked at the hut as family wealth and score.
- A rare touchstone that tells gems from glass. A Gem Knowledge book does the same.
- Health wells that heal. Each gives a few drinks and then visibly dries up.
- Traps: pits, darts and alarms.

Left out of stage 1 on purpose: other landmarks, eating corpses, skeletons and ghosts, keys, and food, since there is no hunger.

### 12.5 Rescue and Death

The rescuer is in play from stage 1. Mental health is not, so the cost of a rescue is gear and the rescuer's patience.

- At zero health, the rescuer drags the prospector home and takes some of their gear.
- Each rescue raises the rescuer's frustration. Resting at the hut brings some of it back down.
- Deeper levels are riskier, so the rescuer is less willing to go down there.
- On each descent, the rescuer's mood gives the warning, from "He'll grumble but he'll come" to "Nobody's coming down here for you".
- True death only happens when the rescuer refuses to come. In stage 1, a true death ends the family.

A family can only end through a gamble the player was warned about.

### 12.6 Heir Handover

Retirement is the normal end of a career. The player can retire at the hut at any time.

- The heir inherits the hut, the gem stash and the stored weapons.
- The journal keeps every item the family has identified. In stage 1 it records automatically.
- The library keeps every book the family has recovered.
- Level, experience, career stat gains and learned weapon skills are lost.
- The heir chooses a few library books they studied growing up. These set their starting skills and give a simple class label, such as Fighter for three weapon books.
- The parent's retirement rating sets how many books the heir can study. It is based on depth reached, gems banked, books recovered and whether the amulet came home.

The handover runs as five screens:

1. The retirement rating and a line in the family history.
2. The heir's stats, rolled with some variation.
3. Choosing books for childhood study.
4. Choosing weapons from the hut.
5. Going down into the new basement.

The family history doubles as the score, with one line per generation and a running total.

### 12.7 The Amulet Escape

Level 20 is a sealed set piece. The escape happens across that level, not up all 20 levels.

- Locked doors are visible on level 20 before the amulet is taken, but cannot be opened.
- A town portal sits elsewhere on the level, well away from the amulet.
- Taking the amulet activates the portal and opens every locked door, releasing the monsters behind them.
- The amulet must reach the hut through the portal to count.
- Bringing it home gives the top retirement rating.
- When that prospector retires or dies, the amulet returns to level 20 for the next generation.

A player who maps the level while it is quiet can plan the escape route before taking the amulet.

## 13. Open Questions

These points are still to be decided. They are listed roughly in the order they affect the first playable version.

- How many generations make a skill family lore?
- What role does the partner play in the village?
- How does magic work, and do gems power it?
- Does finding the Amulet of Yoblled end the game, or can the family carry on?
- How large is the first world, and how many regions does it need?

None of these blocks the first playable version.
