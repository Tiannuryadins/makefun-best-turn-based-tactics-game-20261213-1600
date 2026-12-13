# EMBERLINE: five heroes, three burning maps — initiative turn order, flank-and-forecast strikes, cover and high ground, ember ground that spreads into forest, mark/pierce/shieldwall/ignite/mend combos, boon drafts between maps, a hold-the-shrine defence, and an Ember Warlord boss

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Tiannuryadins/makefun-best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Tiannuryadins/makefun-best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game for the [Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) bounty on make.fun. A Warlord took the ember crown and set the valley alight. Lead five heroes — Warden, Lancer, Archer, Pyromancer, Mender — across three maps, and use the fire itself as a weapon: **ember ground burns whoever ends a turn in it and spreads into forest every round, so the map you fight on is a wall you draw.**

## The systems (all visible in the screenshots)

- **Initiative turn order** — speed decides who acts, heroes and foes interleaved, shown as a portrait bar with HP that greys out the fallen. Swift Blood boon literally moves you earlier in it.
- **Move ranges with terrain costs** — blue flood-fill over forest (2), hills (2), mud (3), bridges, walls and blackwater, with a dotted path preview and undo before you act.
- **Flanking and facing** — units face where they last moved or struck. Side attacks +15% hit/+2 damage, back attacks +25%/+4 with 35% crits. Stingers hunt your back; Sable the Lancer lives there.
- **A forecast that explains itself** — every strike previews hit %, damage, crit, lethal, and the counterattack, with the reasons spelled out ("BACK attack · +25 backstab · +4 marked", "-25 cinderwood cover"). A miss always tells you why.
- **Cover, height, and lanes** — forest and ruins cut accuracy, hills add hit and +1 bow range, walls block shots, mud and bridges funnel the fight.
- **Ember that spreads** — Odile ignites a 3×3 patch; burning ground deals 3 to whoever ends a turn in it, applies Burn, and at round end spreads into adjacent forest while yesterday's ember turns to ash.
- **Combos, not just attacks** — Wren's Pinning Mark (+4 damage taken, movement halved), Sable's Piercing Rush through a line, Brann's Shieldwall, Mira's Mend-and-cleanse, each on a cooldown.
- **Five enemy kinds with answers** — Husk Brutes slam you into ember, Stingers flurry from behind, Spitters poison from range, Aegis shield their cluster, and the Ember Warlord ignites the throne room around him. Their AI scores damage, kills, flanks, cover and fear of fire — and the purple Danger overlay (D) telegraphs exactly the tiles they can hit next.
- **Three maps, three objectives** — rout the raiders at the Cinder Ford, hold the Shrine of the Last Ember for 3 rounds, then defeat the Warlord. Draft 1 of 3 stacking boons after each map (Cinder Heart, Ashrunner Boots, Keen Eyes, Dawn Ward…), heal half, and march on. Hard mode included.

## How to play

`node serve.ts`, then open http://localhost:8080. Click or press Enter to begin. On a hero's turn: click a blue tile to move, then **1**/Attack and click a red-rimmed enemy (read the forecast first), **2** for the ability, **Space** to wait, **U** to undo the move, **D** for the danger overlay, **H** for help. Arrow keys/WASD move the cursor, Enter confirms. No files, no network, synthesized WebAudio blips.

## Files

- `game/index.html` — the page and canvas.
- `game/src/data.js` — hero classes, enemy kinds, terrain, the three maps, boons, statuses.
- `game/src/rules.js` — movement flood-fill, facing/flanking, the damage forecast, status ticks, ember spread, initiative.
- `game/src/ai.js` — enemy scoring (damage, kills, flanks, cover, fear of ember) and the danger telegraph.
- `game/src/art.js` — every terrain tile and unit silhouette drawn in code.
- `game/src/render.js` — board and overlays, turn-order bar, forecast panel, title/boon/victory screens.
- `game/src/main.js` — campaign and turn loop, input, abilities, boons, sound, staged screenshot scenes (`?shot=battle|ember|boon|boss`).
- `main.ts` — hands the game in (copies `game/` and `screenshots/`, writes `dossier.json` with the vendored `vendor/makefun-game.ts`, copied unchanged from the kit).
- `shots.json` — the four screenshot scenes.
