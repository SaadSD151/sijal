# Sijal on Roblox (first version)

A Roblox version of Sijal, written from scratch in Luau. The web game is not used here.

**What it has:**
- The Arab world map (380x205 tiles)
- 30 bots plus the players
- 12 seconds to pick a starting place, then a 5-minute war
- Taking 80% of the land wins at once; otherwise the most land wins when time runs out
- Tap a realm to attack it, or tap free land to expand. The 20/40/60/80% buttons set how many troops each tap sends
- Arabic and English: Arabic if the player's language is Arabic, and the ع/EN button switches

**Stage 2:**
- Gold that grows with land and cities.
- Buildings:
  - 🏙️ City: more troops.
  - 🏰 Fort: land near it costs 2.5x more to take.
  - 🚀 Missile silo.
  - 🛡️ Dome: stops one missile in its reach, then recharges for 12 s.
- 💣 Rocket and ☢️ nuke: fired from the nearest ready silo, they burn the land where they hit.
- Bots build too, and late in the match they fire at the leader.
- The map picture only re-sends the part that changed (the frame-drop fix).

**Files:**
- `src/shared/Sim.lua`: the rules. Pure Lua, so it can be tested outside Roblox.
- `src/shared/MapData.lua`: the map, made by `node roblox/tools/map.js` from `src/realmaps.js`.
- `src/shared/Strings.lua`: on-screen words in Arabic and English.
- `src/server/SijalServer.server.lua`: the match loop, the bots, and sending map changes to players.
- `src/client/SijalClient.client.lua`: the screen. It draws the map into an EditableImage; drag moves the map, the wheel or a pinch zooms.
- `sijal.rbxlx`: everything in one place file, made by `node roblox/tools/build.js`.

**To try it:**
1. Open `sijal.rbxlx` in Roblox Studio and press Play.
2. To test with several players: Test tab → Clients and Servers → Start.

**Live editing (optional):** with Rojo installed, run `rojo serve` from this folder (`default.project.json`).

**Note:** EditableImage in a published game may need the owner's account to be ID-verified (13+). Check this before publishing.
