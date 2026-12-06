-- Settings the owner fills in on the Roblox website. 0 means "not set yet": that feature stays off.
return {
	-- Game Pass: VIP (gold name, double experience and coins). Create it under Monetization → Passes, then paste its id.
	VIP_PASS = 0,
	-- Developer Products that sell coins: [product id] = coins. Create them under Monetization → Developer Products.
	COIN_PRODUCTS = {
		-- [123456789] = 500,
	},
	-- Sounds uploaded under Creations → Audio (the files are in roblox/sounds). Paste each id here.
	SFX_SPRITE = 0,        -- sfx.ogg: every sound effect in one file; where each one starts is in SFX below
	MUSIC_PEACE = 0,       -- peace_rast.mp3
	MUSIC_WAR = 0,         -- war_hijaz.mp3
	MUSIC_WAR2 = 0,        -- war_nahawand.mp3
	MUSIC_MENU = 0,        -- main.mp3
	-- start and length (seconds) of each effect inside sfx.ogg; written by roblox/tools/sfx.js
	SFX = require(script.Parent:WaitForChild("SfxMap")),
}
