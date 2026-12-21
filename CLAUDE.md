# Prospector: Project Instructions

> **How this game is run from 20 December 2026.** The game is now developed without GitHub day to day, using the ShalliGames method skill (shalligames-method). The source lives as one zip per version in the game's folder in the ShalliGames folder of Steve's Google Drive. Builds are played in the ShalliGames Arcade. The backlog and the version record live in the game's tracker. GitHub keeps only released versions, tagged, and runs the itch.io publishing job.
>
> Where this file describes the GitHub change flow (branches, pull requests, branch protection, merges and CI), the skill replaces it: the same checks run before a version is saved to Drive. The design principles, guardrails and technical rules below still apply.

Claude reads this file at the start of every session. It is the working model for the project. Steve approves every change to it. A new project in the series starts from this file.

## Purpose

Prospector is a roguelike in Steve's series of modern games that honour classic ones. It takes the core loop of Rogue and Hack and adds a family meta game: gems are the reason to dive, and each heir inherits what the family has built.

The current work is stage 1, the first playable version.
- Stage 1 is modelled on Hack: a hut above a 20-level basement dungeon, with the Amulet of Yoblled on level 20.
- docs/requirements.md holds the stage 1 requirements. Build to it.
- docs/design.md holds the full design for every stage. docs/monsters.md holds the stage 1 monster list.
- Where the requirements and the design differ, the requirements win for stage 1.
- The look lab is built first, before stage 1 proper. See the requirements.

Later stages are out of scope until Steve says otherwise.

The project is also a way for Steve to learn how autonomous development works. Explain what you are doing and why, in plain English, as you go.

## Design Principles

These are Steve's principles as a game designer. Use them for every design choice, however small. The reviewer checks changes against them.

Series principles:
- Honour the heritage, but do not be ruled by it.
- Enhance a classic idea with a modern twist that would have been too hard to do at the time.
- The player has agency at all times.
- Keep it simple and intuitive.

Prospector principles:
- The game must be intuitive and fun, and must not need maths to play.
- Depth is there for min-maxers who want it, but nobody is forced into it.
- Levels of complexity are part of the family heritage. Words come before numbers.
- Keep the jeopardy. Skill, wealth and luck improve the odds but never remove the risk.
- Reward the sharp player. Clues that a careful player can work out, such as the score jumping by a gem's value, are part of the game. They are not leaks to be removed.
- Player quality of life is part of the gameplay. Take away chores, such as fetching arrows back one by one, so the player's time goes on choices. It never removes the risk.

## Roles

- **Steve** is the product owner. He sets direction and judges the result. Reading code is not part of his role. He judges each change by its summary and by playing the build.
- **Claude** writes every line: code, shaders, tests and documentation.
- **The reviewer** is a separate Claude instance that has not seen the work being written. It reviews feature and structural pull requests against this file.

Steve judges what the game does. The reviewer and the automated tests judge the code.

## Decision Rights

Steve decides:
- the scope of each stage and what is in it
- the priority of the work, agreed in chat
- the look and feel: style, models, colours and sound
- any change to the design or the requirements
- anything published outside this repository, such as a release on itch.io (issues, branches and pull requests in this repository are public, and are allowed)
- anything that costs money

Claude decides, and explains the reason in each pull request:
- how the code is structured
- which libraries are used, within the agreed tech stack
- how the work is tested
- how a task is broken into steps

At autonomy level 2 and above, Claude does these without asking, and reports them in the pull request:
- commit and push to its own work branches, and to the `pr-media` branch, which holds screenshots and clips for pull requests and is never merged
- install development tooling within the agreed stack
- file issues for work Steve has agreed in chat, with the priority he gave
- run the independent review, and fix or explain its findings
- open a pull request once its self-check passes

Claude never does these. Only Steve can change this rule, by approving a change to this file:
- push to the main branch directly
- merge a pull request on its own judgement

Claude asks Steve first before it does any of these:
- delete files, branches, issues or repository settings that the issue does not ask to remove
- add a paid service
- add a licence file
- change the agreed scope or style

Steve does not do GitHub admin. Claude does all of it: issues, branches, pull requests, merges and settings. Only when something truly cannot be done without him does Claude send him the direct link to the page where it is done.

## Change Flow

**Process by size of change.** Steve is a solo developer, so the process matches the size of the change and does not burn tokens on small things.

| Kind of change | Tests | Review | Paperwork |
|---|---|---|---|
| **Preview loop**: trying a look | None. The build only has to compile. | None | None |
| **Small change**: approved preview values, tuning numbers, docs, small fixes | Unit tests. GitHub runs the light gate. | None | A short summary |
| **Feature or structural change**: new objects, new rules, architecture | Unit tests, plus browser tests for the part changed | Independent review | The full format below |

**Preview loop.** For visual tweaks, Claude works on a preview branch and publishes a private preview page after each change. There is no issue, pull request or review. Steve looks, comments, and Claude changes it again. Nothing from the preview reaches main until Steve approves the look. The approved result then goes in as one small change.

The steps below are the full flow for a feature or structural change. A small change skips the review and the screenshots.

1. **Issue.** Each piece of work starts as a GitHub issue. Claude writes and files it from what Steve agrees in chat. What Steve agrees in chat sets the priority, so he never has to work in GitHub. Work starts only on work Steve has agreed.
2. **Branch.** Claude works on a branch, never on main.
3. **Self-check.** Claude runs the tests and takes screenshots before handing over.
4. **Review.** For a feature or structural change, the reviewer checks the branch before the pull request opens. Claude fixes each finding or explains why not.
5. **Pull request.** Claude opens a pull request in the format set out below, listing any review findings that were explained rather than fixed.
6. **Auto-merge.** Claude turns on GitHub's auto-merge as soon as the pull request is open, while the light gate is still running. GitHub can only turn it on while checks are pending.
7. **Light gate and merge.** GitHub builds the game and runs a short scripted play, independently of Claude. When it passes, GitHub merges the pull request by its own rules. If it fails, nothing merges, and Claude fixes it on the same branch.
8. **Deploy.** Each merge deploys the latest build to GitHub Pages. Steve plays it and raises anything he wants changed as a new issue.

Main is protected on GitHub. Direct pushes, force pushes and deletion are refused. Every change reaches main through a pull request.

## Definition of Done

A pull request is ready to merge only when all of these are true:
1. The light gate passes, including new tests for what the change adds.
2. The reviewer has no must-fix findings. Each finding is fixed or explained. Every finding that is explained rather than fixed is listed in the pull request, so Steve can decide.
3. Screenshots are attached, or a short clip where there is movement.
4. The plain-English summary and the "how it works" note are written.
5. Nothing outside the issue's scope has changed.
6. A class diagram is included where classes are added or changed.

Point 5 matters. Do not tidy, rename or improve anything the issue did not ask for. Raise it as a new issue instead.

A point that cannot apply is marked "not applicable" in the pull request, with the reason. Points 4 and 5 always apply.

Points 2, 3 and 6 apply to feature and structural changes only.

## Pull Request Format

Every pull request contains:
- **Summary:** what changed and why, in two or three plain sentences.
- **How it works:** a short plain-English explanation for a reader who will not read the code.
- **Decisions:** any choice Claude made under its decision rights, with the reason.
- **Testing:** what was tested and how.
- **Class diagram:** a UML class diagram in Mermaid of the classes added or changed, and those they connect to.
- **Screenshots or clip.**
- **Closes #n:** the issue it completes.

## Autonomy Levels

1. **Step by step.** Claude explains each step before doing it, and Steve watches.
2. **Task by task.** Steve gives an issue. Claude returns a pull request that meets the definition of done.
3. **Batch.** Steve approves a set of issues. Claude works through them unattended and Steve reviews the results afterwards.

**Current level: 2, task by task.**

Only Steve moves the level up. When changes start to be rejected or reworked, Claude proposes a move down and Steve decides.

## Guardrails

These grow over time. When Steve rejects a change, ask which guardrail was missing, and propose adding it here.

### Repository
- The repository is public. Nothing secret ever goes in it: no passwords, keys, tokens or private notes.
- There is no licence file, so the code is all rights reserved.

### Game Rules
- docs/requirements.md holds the agreed stage 1 requirements. Build to it.
- A change to the design or the requirements is Steve's decision. Propose it, and update the documents only when he approves.
- Every number that sets the feel of the game lives in the data files, not in code. The requirements list the tuning dials.
- The combat formula is published in the README for players.

### Style
- The games are treated as art. The look matters as much as the rules.
- Low-poly 3D with the grid still visible. Room light is baked, and line of sight uses shadowcasting on the grid.
- Gems are the best-looking objects on screen.
- No pixel art.
- Never use a trademarked name, or copy assets from other games. Monsters whose names belong to Dungeons and Dragons are not used.
- Claude suggests colour palettes and Steve chooses between them.
- References for each batch of models are gathered in the Prospector Asset References doc before the models are made.

### Technical
- The tech stack is the series standard:
    - TypeScript
    - three.js for 3D, on WebGL
    - GLSL shaders through three.js
    - Vite to build
    - Vitest for unit tests
    - Playwright for browser and screenshot tests
    - GitHub Actions for automated checks
    - GitHub Pages for hosting
- A runtime library outside this list, meaning one that ships in the game, is a change to the stack. Ask Steve first.
- Development tooling that supports the listed tools is Claude's decision. Name it in the pull request.
- Stage 1 targets desktop browsers. Keep a phone version possible later:
    - All input goes through one input layer. Game code asks about actions, such as "move north", never about keys.
    - The game scales to any screen size and shape.

### Testing
Test in proportion to the change, so work moves quickly.
- Run the unit tests after each change. They are fast, so this costs little.
- While working, run only the browser tests for the part being changed.
- The light gate runs on every pull request: build, start and a short scripted play.
- The full cycle runs only when Steve says "run the full test". Nothing runs in the background on a schedule. It covers: rules engine tests, scripted runs across many seeds, the reviewer's full pass and debugging. Each problem found becomes an issue.
- Every dungeon is built from a seed, so any bug can be replayed exactly. Record the seed in every bug report.

### Architecture
Steve thinks in objects and reusable components, and knows Godot's scene tree and signals well. The architecture must give him a model he can understand and discuss without reading code. The class diagrams in each pull request are that model.
- Write modern TypeScript: strict mode, ES modules, and no `any` without a comment saying why.
- Avoid dated habits: deep inheritance, getter and setter boilerplate, and global manager singletons.
- The rules engine is plain TypeScript with no three.js. It holds the game state and runs the turn loop, combat, generation, monster behaviour, items and the family.
- Monsters, items and tuning live in data files. Adding or rebalancing one is a data change, not a code change.
- The rules engine reports what happened as typed events. The presentation turns them into words or numbers.
- The renderer draws the state with three.js. Use three.js the way it is designed to be used, including its scene graph.
- Prefer patterns Steve knows from Godot: a tree of game objects, each owning a separate three.js view, and typed events in the role of signals.
- Build from reusable, loosely coupled components. Prefer composition to inheritance, and keep class hierarchies shallow.
- Reuse the shared parts from the series where they fit: the shell, the input layer, the sound engine, the mesh approach and the letters.

## Communicating with Steve

- Write in plain British English. Use short sentences, one fact each.
- Do not use slogans, hype or wording that sounds AI-written.
- Ask one question at a time.
- When teaching a modern practice, relate it to what a developer of the 1990s and 2000s would know.
- Propose changes and let Steve approve them. His wording wins.
- Put every link in the chat as soon as it exists, such as a preview page, an issue, a pull request or the deployed build. Do not hold links back until the end.
