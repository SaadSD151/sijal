# Sijal on Roblox (full version)

A Roblox version of Sijal, written from scratch in Luau. The web game's code is not used here, but its rules are.

**What it has (the same as the web game):**
- The Arab world map (380x205 tiles) with terrain: plains, forest, desert, hills and mountains (harder ground costs more to take).
- 26 bots, 40 small tribes, plus the players. 15 s to pick a civilization and a start, then a 5-minute war.
- Win by:
  - holding 80% of the land,
  - having the most land when time runs out, or
  - keeping the 🏛️ Victory monument standing for 60 s.
- 6 civilizations, each with its own special power (⚡, 3 uses per match):
  - Hawks: blitz.
  - Bastion: wall.
  - Merchants: bribe.
  - Mariners: tsunami.
  - Scholars: sky beam.
  - Horde: levy.
- 4 eras (⏫). Each era unlocks more buildings and missiles.
- Buildings:
  - City, fort, port, factory, coastal gun, missile silo.
  - Dome: can be upgraded with ⬆️.
  - Victory monument.
- Missiles: rocket, nuke, doomsday bomb. The dome stops them.
- ⛵ Sea landings from your ports. Coastal guns sink boats.
- 🤝 Alliances (both sides must agree) and 😀 emojis over your realm.
- Profile, saved in a DataStore:
  - Level and XP.
  - Wins, games and coins.
  - A daily gift with a streak.
  - Land patterns bought with coins.
  - A top-10 wins board.
- VIP game pass: gold name, double XP and coins. Coin packs are Developer Products.
- The web game's sounds and music, Arabic and English (the ع/EN button), and a how-to-play window in the first game.

**Files:**
- `src/shared/Sim.lua`: all the rules. Pure Lua, so it can be tested outside Roblox.
- `src/shared/MapData.lua`: the map, made by `node roblox/tools/map.js`.
- `src/shared/Strings.lua`: on-screen words.
- `src/shared/Config.lua`: the ids the owner fills in (game pass, products, sounds). 0 = off.
- `src/shared/Profile.lua`: levels, the daily gift, patterns.
- `src/shared/SfxMap.lua` and `sounds/`: made by `node roblox/tools/sfx.js` from the web game's sounds.
- `src/server/SijalServer.server.lua`: the match loop, bots, saving, purchases.
- `src/client/SijalClient.client.lua`: the screen.
- `sijal.rbxlx`: everything in one place file, made by `node roblox/tools/build.js`.

**To set it up:**
1. Open `sijal.rbxlx` in Roblox Studio and press Play.
2. Sounds:
   1. Upload the 5 files in `sounds/` (Creator Hub → Audio).
   2. Paste their ids into `Config`.
3. Saving: publish the place, then Game Settings → Security → Enable Studio Access to API Services.
4. Sales:
   1. Create the VIP pass and the coin products.
   2. Paste their ids into `Config`.

**Note:** EditableImage in a published game may need the owner's account to be ID-verified (13+).
