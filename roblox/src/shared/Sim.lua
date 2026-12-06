--!native
-- Sijal for Roblox: the game rules. Pure Lua (no Roblox calls), so it also runs in tests outside Roblox.
-- Tiles are numbered 1..N, row by row: i = y*W + x + 1. owner[i] is 0 for no one, else a nation id (1..250).
-- The server calls Sim.tick(s) 10 times a second. Tiles that change owner go to s.changed; things to show go to s.events.
local Sim = {}

Sim.TPS = 10
Sim.ROUND = 300            -- seconds in a match: the 5-minute battle
Sim.SPAWN = 15             -- seconds to pick a civilization and a starting place
Sim.WIN = 0.8              -- share of the land that wins at once
Sim.MAXN = 250
Sim.TRIBES = 40

local floor, sqrt, random, min, max = math.floor, math.sqrt, math.random, math.min, math.max

-- ── data ──
Sim.NAMES = {
	{"الغيم","Clouds"},{"الفهد","the Cheetah"},{"الياسمين","Jasmine"},{"الجبال الحمر","the Red Hills"},{"الوديان","the Valleys"},
	{"البرق","Lightning"},{"الكهرمان","Amber Sands"},{"الصنوبر","the Pines"},{"الشروق","Sunrise"},{"الغروب","Sunset"},
	{"الزمرد","Emerald"},{"الأمواج","the Waves"},{"الرعد","Thunder"},{"النخلة","the Palm"},{"الريح الشمالية","the North Wind"},
	{"الهضاب","the Plateaus"},{"الفضة","Silver"},{"السراب","the Mirage"},{"العقيق","Agate"},{"الشهب","Meteors"},
	{"الأرز","the Cedars"},{"الينابيع","the Springs"},{"القمم","the Peaks"},{"المها","the Oryx"},{"الغزلان","the Gazelles"},
	{"الجمر","Embers"},{"الضباب","the Mist"},{"الكثبان","the Dunes"},{"البحيرات","the Lakes"},{"النجمة الشمالية","the North Star"},
}
Sim.TRIBE = {
	ar = {{"قبيلة","بنو","آل","عشيرة","فرسان","أهل"},{"الصقر","الذئب","الأسد","النمر","الفهد","النسر","الحصان","الجمل","الغزال","الثعلب"},{"الأحمر","الأسود","الأبيض","الذهبي","الرمادي","الشمالي","الجنوبي","الشرقي","الغربي","العالي"}},
	en = {{"Tribe","Clan","House","Band","Riders","Folk"},{"Falcon","Wolf","Lion","Tiger","Cheetah","Eagle","Horse","Camel","Gazelle","Fox"},{"Red","Black","White","Golden","Grey","Northern","Southern","Eastern","Western","High"}},
}
Sim.COLORS = {
	{231,76,60},{52,152,219},{46,204,113},{155,89,182},{241,196,15},{230,126,34},{26,188,156},{236,112,160},
	{127,140,255},{149,165,60},{211,84,0},{94,214,214},{190,144,212},{255,165,120},{100,180,100},{170,120,80},
	{220,220,110},{90,120,200},{200,90,130},{22,160,133},{255,99,72},{106,137,204},{120,224,143},{246,185,59},
	{130,204,221},{183,21,64},{60,90,160},{96,163,188},{180,110,200},{240,140,40},
}
-- terrain: 0 sea, 2 plains, 3 forest, 4 desert, 5 hills, 6 mountains. How dear and how slow a tile is to take.
Sim.TCOST = {[2] = 1, [3] = 1.25, [4] = 1.1, [5] = 1.35, [6] = 2.8}
Sim.TSLOW = {[2] = 1, [3] = 1.25, [4] = 1.15, [5] = 1.3, [6] = 2.5}

-- the six civilizations of the web game: their strengths and one special power each
Sim.FAC = {
	hawks     = {spd = 1.33, ult = "blitz"},
	bastion   = {def = 1.35, ult = "wall"},
	merchants = {gold = 1.5, ult = "bribe"},
	mariners  = {boat = 1.9, port = 0.6, ult = "tsunami"},
	scholars  = {era = 0.65, msl = 0.65, ult = "beam"},
	horde     = {grow = 1.3, def = 0.88, ult = "levy"},
}
Sim.FKEYS = {"hawks", "bastion", "merchants", "mariners", "scholars", "horde"}
Sim.ULT = {
	blitz   = {cost = 200, t = 150},           -- attacks twice as fast and 30% cheaper for 15 s
	wall    = {cost = 200, t = 200},           -- your land costs twice as much to take for 20 s
	levy    = {cost = 250},                    -- 40% more troops at once
	bribe   = {cost = 400, tg = true},         -- take a quarter of a realm's troops
	tsunami = {cost = 400, tg = true, r = 13}, -- the coast near the target is washed clean
	beam    = {cost = 400, tg = true, r = 6},  -- a beam from the sky burns the land; no dome stops it
}
Sim.ULT_MAX, Sim.ULT_CD = 3, 900

Sim.ERA_COST = {0, 1500, 6000, 18000}
-- buildings: era needed, price (each more of a kind costs `mul` times the last), reach r
Sim.B = {
	city    = {era = 1, cost = 700,  mul = 1.4},
	fort    = {era = 1, cost = 400,  mul = 1.25, r = 7},
	port    = {era = 2, cost = 600,  mul = 1.35},
	factory = {era = 2, cost = 1100, mul = 1.3},
	coast   = {era = 2, cost = 600,  mul = 1.25, r = 11},
	silo    = {era = 3, cost = 2000, mul = 1.3},
	dome    = {era = 3, cost = 1500, mul = 1.3},
	mon     = {era = 4, cost = 15000, mul = 1},
}
Sim.BKEYS = {"city", "fort", "port", "factory", "coast", "silo", "dome", "mon"}
-- missiles: `stop` is the dome level that can shoot it down
Sim.M = {
	rocket = {era = 3, cost = 1200,  r = 4,  speed = 2.2, stop = 1},
	nuke   = {era = 4, cost = 6000,  r = 10, speed = 1.5, stop = 2},
	doom   = {era = 4, cost = 18000, r = 20, speed = 1.1, stop = 5},
}
Sim.MKEYS = {"rocket", "nuke", "doom"}
Sim.SILO_CD = 60
Sim.MON_HOLD = 600         -- ticks: hold a monument this long and you win
Sim.EMO = {"😀","😂","😎","🤔","😢","😱","😡","😈","🤡","💀","👍","👎","👏","🙏","💪","🤝","🏳️","⚔️","🔥","☢️","👑","💔","👀","67"}

-- ── the map ──
local function hash(x, y, s)
	local h = (x * 374761393 + y * 668265263 + s * 1013904223) % 2147483648
	h = (h * 1103515245 + 12345) % 2147483648
	return (h % 10007) / 10007
end
local function vnoise(x, y, sc, s)
	local gx, gy = x / sc, y / sc
	local x0, y0 = floor(gx), floor(gy)
	local fx, fy = gx - x0, gy - y0
	fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
	local a, b = hash(x0, y0, s), hash(x0 + 1, y0, s)
	local c, d = hash(x0, y0 + 1, s), hash(x0 + 1, y0 + 1, s)
	local top, bot = a + (b - a) * fx, c + (d - c) * fx
	return top + (bot - top) * fy
end

function Sim.decodeMap(md)
	local W, H = md.W, md.H
	local land = {}
	local i, v = 1, 0
	for s in string.gmatch(md.rle, "[^,]+") do
		local n = tonumber(s, 36)
		for k = i, i + n - 1 do land[k] = v end
		i = i + n
		v = 1 - v
	end
	for k = i, W * H do land[k] = 0 end
	-- terrain made the same way on every computer: a greener north, deserts in the middle, mountain chains from noise
	local ter = {}
	for k = 1, W * H do
		if land[k] == 1 then
			local x, y = (k - 1) % W, floor((k - 1) / W)
			local m = vnoise(x, y, 14, 1) * 0.65 + vnoise(x, y, 5, 2) * 0.35
			local wet = vnoise(x, y, 22, 3) + max(0, 0.45 - y / H) * 1.2
			local t = 4
			if m > 0.74 then t = 6 elseif m > 0.63 then t = 5
			elseif wet > 0.98 then t = 3 elseif wet > 0.66 then t = 2 end
			ter[k] = t
		else
			ter[k] = 0
		end
	end
	return W, H, land, ter
end

function Sim.new(md)
	local W, H, land, ter = Sim.decodeMap(md)
	local s = {W = W, H = H, N = W * H, land = land, ter = ter, owner = {}, nations = {}, attacks = {}, boats = {}, changed = {}, events = {},
		tick = 0, landCount = 0, phase = "spawn", over = nil, builds = {}, bAt = {}, missiles = {}, bid = 0, ally = {}, req = {}, coastAt = {}}
	for i = 1, s.N do
		s.owner[i] = 0
		if land[i] == 1 then s.landCount = s.landCount + 1 end
	end
	-- coastal land (touches the sea): ports, coastal guns and landings need it
	for i = 1, s.N do
		if land[i] == 1 then
			local x = (i - 1) % W
			if (x > 0 and land[i - 1] == 0) or (x < W - 1 and land[i + 1] == 0) or (i > W and land[i - W] == 0) or (i <= s.N - W and land[i + W] == 0) then s.coastAt[i] = true end
		end
	end
	return s
end

local function ev(s, e) s.events[#s.events + 1] = e end

-- ── owners ──
local function setOwner(s, i, o)
	local p = s.owner[i]
	if p == o then return end
	local W = s.W
	local x, y = (i - 1) % W, floor((i - 1) / W)
	if p ~= 0 then
		local n = s.nations[p]
		n.tiles = n.tiles - 1; n.sx = n.sx - x; n.sy = n.sy - y
	end
	if o ~= 0 then
		local n = s.nations[o]
		n.tiles = n.tiles + 1; n.sx = n.sx + x; n.sy = n.sy + y
		if x < n.x0 then n.x0 = x end
		if x > n.x1 then n.x1 = x end
		if y < n.y0 then n.y0 = y end
		if y > n.y1 then n.y1 = y end
	end
	s.owner[i] = o
	s.changed[#s.changed + 1] = i
	-- a building belongs to whoever holds its tile; burnt land destroys it
	local b = s.bAt[i]
	if b then
		if o == 0 then b.dead = true; s.bAt[i] = nil
		else
			b.owner = o; b.since = s.tick
			if b.type == "city" and p ~= 0 then ev(s, {"capture", o, x, y}) end
		end
		s.bdirty = true
	end
end
Sim.setOwner = setOwner

local function nbrs(s, i, out)
	local W = s.W
	local x = (i - 1) % W
	local c = 0
	if x > 0 then c = c + 1; out[c] = i - 1 end
	if x < W - 1 then c = c + 1; out[c] = i + 1 end
	if i > W then c = c + 1; out[c] = i - W end
	if i <= s.N - W then c = c + 1; out[c] = i + W end
	return c
end
Sim.nbrs = nbrs

local function allied(s, a, b)
	return a ~= 0 and b ~= 0 and s.ally[a] ~= nil and s.ally[a][b] == true
end
Sim.allied = allied

-- ── realms ──
function Sim.addNation(s, o)
	local id = nil
	for k = 1, Sim.MAXN do
		if not s.nations[k] then id = k; break end
	end
	if not id then return nil end
	local c = o.color or Sim.COLORS[(id - 1) % #Sim.COLORS + 1]
	local n = {id = id, name = o.name, nameEn = o.nameEn or o.name, bot = o.bot, minor = o.minor, uid = o.uid, r = c[1], g = c[2], b = c[3],
		fac = o.fac or Sim.FKEYS[random(1, #Sim.FKEYS)], pat = o.pat or "", vip = o.vip, level = o.level,
		troops = 0, gold = 300, era = 1, tiles = 0, sx = 0, sy = 0, alive = true, spawned = false,
		x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, next = 0, ultN = 0, ultAt = -1e9, blitz = 0, wall = 0, emoAt = -1e9,
		agg = 0.35 + random() * 0.55, trust = 0.3 + random() * 0.6,
		cities = 0, factories = 0, forts = {}, domes = {}, silos = {}, ports = {}, coasts = {}}
	s.nations[id] = n
	s.ally[id] = {}
	return n
end
function Sim.fac(n) return Sim.FAC[n.fac] or {} end

-- claim a small round patch of free land around tile i (or the nearest free land)
function Sim.spawn(s, n, i, rad)
	if n.spawned or s.phase ~= "spawn" then return false end
	local W, H = s.W, s.H
	local x0, y0 = (i - 1) % W, floor((i - 1) / W)
	local best, bd = nil, 1e18
	for dy = -12, 12 do
		for dx = -12, 12 do
			local x, y = x0 + dx, y0 + dy
			if x >= 0 and x < W and y >= 0 and y < H then
				local j = y * W + x + 1
				if s.land[j] == 1 and s.owner[j] == 0 and s.ter[j] ~= 6 then
					local d = dx * dx + dy * dy
					if d < bd then bd = d; best = j end
				end
			end
		end
	end
	if not best then return false end
	rad = rad or 3
	x0, y0 = (best - 1) % W, floor((best - 1) / W)
	for dy = -rad, rad do
		for dx = -rad, rad do
			local x, y = x0 + dx, y0 + dy
			if dx * dx + dy * dy <= rad * rad + 1 and x >= 0 and x < W and y >= 0 and y < H then
				local j = y * W + x + 1
				if s.land[j] == 1 and s.owner[j] == 0 then setOwner(s, j, n.id) end
			end
		end
	end
	if n.tiles == 0 then return false end
	n.spawned = true
	n.troops = n.minor and (300 + random() * 500) or 1500
	return true
end

function Sim.randomSpawn(s, n, rad)
	local W = s.W
	local best, bs = nil, -1
	for t = 1, 60 do
		local i = random(1, s.N)
		if s.land[i] == 1 and s.owner[i] == 0 then
			local x, y = (i - 1) % W, floor((i - 1) / W)
			local dmin = 1e9
			for _, m in pairs(s.nations) do
				if m.spawned and m.tiles > 0 and (not m.minor or n.minor) then
					local d = (m.sx / m.tiles - x) ^ 2 + (m.sy / m.tiles - y) ^ 2
					if d < dmin then dmin = d end
				end
			end
			if dmin > bs then bs = dmin; best = i end
		end
	end
	if best then return Sim.spawn(s, n, best, rad) end
	return false
end

function Sim.cap(n)
	if n.minor then return 600 + n.tiles * 30 end
	return (3000 + n.tiles * 45 + n.cities * 6000) * (1 + 0.1 * (n.era - 1))
end

-- ── attacks over land ──
local function cost(s, a, d, i)
	local A = s.nations[a]
	local brake = 1 + 2.5 * A.tiles / s.landCount
	local tc = Sim.TCOST[s.ter[i]] or 1
	if d == 0 then return 3 * brake * tc end
	local n = s.nations[d]
	local dens = n.troops / max(1, n.tiles)
	local c = (4 + dens * 1.1) * brake * tc * (Sim.fac(n).def or 1)
	if A.blitz > s.tick then c = c * 0.7 end
	if n.wall > s.tick then c = c * 2 end
	c = c * (1 - 0.08 * min(3, A.factories))
	if #n.forts > 0 then
		local W = s.W
		local x, y = (i - 1) % W, floor((i - 1) / W)
		local r2 = Sim.B.fort.r ^ 2
		for _, f in ipairs(n.forts) do
			if (f.x - x) ^ 2 + (f.y - y) ^ 2 <= r2 then c = c * 2.5; break end
		end
	end
	return c
end

local function frontier(s, a, d)
	local n = s.nations[a]
	local W, H = s.W, s.H
	local q, c = {}, 0
	local nb = {}
	local owner, land = s.owner, s.land
	for y = max(0, n.y0 - 1), min(H - 1, n.y1 + 1) do
		local row = y * W
		for x = max(0, n.x0 - 1), min(W - 1, n.x1 + 1) do
			local i = row + x + 1
			if owner[i] == d and land[i] == 1 then
				local k = nbrs(s, i, nb)
				for j = 1, k do
					if owner[nb[j]] == a then c = c + 1; q[c] = i; break end
				end
			end
		end
	end
	return q, c
end

local function addAttack(s, a, d, t, q, c)
	for _, k in ipairs(s.attacks) do
		if k.a == a and k.d == d then
			k.troops = k.troops + t
			for j = 1, c do k.qn = k.qn + 1; k.q[k.qn] = q[j] end
			return k
		end
	end
	local k = {a = a, d = d, troops = t, q = q, qn = c, slow = 0}
	s.attacks[#s.attacks + 1] = k
	return k
end

function Sim.attack(s, a, d, ratio)
	local n = s.nations[a]
	if not n or not n.alive or not n.spawned or s.phase ~= "play" or d == a then return false end
	if d ~= 0 then
		local m = s.nations[d]
		if not m or not m.alive or allied(s, a, d) then return false end
	end
	ratio = max(0.05, min(1, ratio or 0.4))
	local t = floor(n.troops * ratio)
	if t < 10 then return false end
	for idx, k in ipairs(s.attacks) do
		if k.a == a and k.d == d then
			n.troops = n.troops - t; k.troops = k.troops + t
			return true
		end
		-- two armies coming at each other meet at the border and cancel out
		if k.a == d and k.d == a then
			if k.troops >= t then
				n.troops = n.troops - t; k.troops = k.troops - t
				return true
			end
			n.troops = n.troops - k.troops; t = t - k.troops
			table.remove(s.attacks, idx)
			break
		end
	end
	local q, c = frontier(s, a, d)
	if c == 0 then return false end
	n.troops = n.troops - t
	addAttack(s, a, d, t, q, c)
	if d ~= 0 then s.nations[d].angry = a end
	return true
end

local function stepAttack(s, k, nb)
	local n = s.nations[k.a]
	if not n.alive then return true end
	if k.d ~= 0 and (not s.nations[k.d].alive or allied(s, k.a, k.d)) then n.troops = n.troops + k.troops; return true end
	local sp = sqrt(k.troops) / 6 * (Sim.fac(n).spd or 1) * (1 + 0.2 * min(3, n.factories))
	if n.blitz > s.tick then sp = sp * 2 end
	local speed = min(18, max(2, sp))
	local owner, land, ter = s.owner, s.land, s.ter
	local budget = speed + k.slow
	local refilled = false
	while budget >= 1 do
		if k.qn == 0 then
			if refilled then break end
			refilled = true
			k.q, k.qn = frontier(s, k.a, k.d)
			if k.qn == 0 then n.troops = n.troops + k.troops; return true end
		end
		local r = random(1, k.qn)
		local i = k.q[r]
		k.q[r] = k.q[k.qn]; k.q[k.qn] = nil; k.qn = k.qn - 1
		if owner[i] == k.d and land[i] == 1 then
			local c = nbrs(s, i, nb)
			local touch = false
			for j = 1, c do if owner[nb[j]] == k.a then touch = true; break end end
			if touch then
				local price = cost(s, k.a, k.d, i)
				if k.troops < price then n.troops = n.troops + k.troops; return true end
				k.troops = k.troops - price
				if k.d ~= 0 then
					local m = s.nations[k.d]
					m.troops = max(0, m.troops - price * 0.5)
				end
				setOwner(s, i, k.a)
				budget = budget - (Sim.TSLOW[ter[i]] or 1)
				for j = 1, c do
					local t = nb[j]
					if owner[t] == k.d and land[t] == 1 then k.qn = k.qn + 1; k.q[k.qn] = t end
				end
			end
		end
	end
	k.slow = max(0, min(1, budget))
	return false
end

function Sim.kick(s, a, d)
	for idx, k in ipairs(s.attacks) do
		if k.a == a and k.d == d then
			if stepAttack(s, k, {}) then table.remove(s.attacks, idx) end
			return
		end
	end
end

-- ── boats: from your nearest port, across the sea, onto any coast ──
local function seaPath(s, from, goal)
	local W, N, land = s.W, s.N, s.land
	local prev, q, h, t = {}, {}, 1, 0
	local nb = {}
	local c = nbrs(s, from, nb)
	for j = 1, c do
		local w = nb[j]
		if land[w] == 0 and not prev[w] then prev[w] = -1; t = t + 1; q[t] = w end
	end
	local goalSet, any = {}, false
	c = nbrs(s, goal, nb)
	for j = 1, c do if land[nb[j]] == 0 then goalSet[nb[j]] = true; any = true end end
	if not any then return nil end
	local found = nil
	while h <= t do
		local i = q[h]; h = h + 1
		if goalSet[i] then found = i; break end
		local x = (i - 1) % W
		if x > 0 and land[i - 1] == 0 and not prev[i - 1] then prev[i - 1] = i; t = t + 1; q[t] = i - 1 end
		if x < W - 1 and land[i + 1] == 0 and not prev[i + 1] then prev[i + 1] = i; t = t + 1; q[t] = i + 1 end
		if i > W and land[i - W] == 0 and not prev[i - W] then prev[i - W] = i; t = t + 1; q[t] = i - W end
		if i <= N - W and land[i + W] == 0 and not prev[i + W] then prev[i + W] = i; t = t + 1; q[t] = i + W end
	end
	if not found then return nil end
	local rev = {}
	local i = found
	while i and i ~= -1 do rev[#rev + 1] = i; i = prev[i] end
	local path = {}
	for k = #rev, 1, -1 do path[#path + 1] = rev[k] end
	return path
end

function Sim.boat(s, a, i, ratio)
	local n = s.nations[a]
	if not n or not n.alive or s.phase ~= "play" then return false, "cant" end
	if n.era < 2 then return false, "era" end
	if #n.ports == 0 then return false, "needPort" end
	if s.land[i] ~= 1 or s.owner[i] == a or allied(s, a, s.owner[i]) then return false, "cant" end
	local W = s.W
	if not s.coastAt[i] then
		-- the nearest coast to where the player tapped
		local x0, y0 = (i - 1) % W, floor((i - 1) / W)
		local best, bd = nil, 1e9
		for dy = -8, 8 do for dx = -8, 8 do
			local x, y = x0 + dx, y0 + dy
			if x >= 0 and x < W and y >= 0 and y < s.H then
				local j = y * W + x + 1
				if s.coastAt[j] and s.owner[j] ~= a and dx * dx + dy * dy < bd then bd = dx * dx + dy * dy; best = j end
			end
		end end
		if not best then return false, "coast" end
		i = best
	end
	local tx, ty = (i - 1) % W, floor((i - 1) / W)
	local ports = {}
	for _, p in ipairs(n.ports) do ports[#ports + 1] = p end
	table.sort(ports, function(p, q) return (p.x - tx) ^ 2 + (p.y - ty) ^ 2 < (q.x - tx) ^ 2 + (q.y - ty) ^ 2 end)
	local path = nil
	for k = 1, min(3, #ports) do
		path = seaPath(s, ports[k].i, i)
		if path then break end
	end
	if not path then return false, "noSea" end
	local t = floor(n.troops * max(0.05, min(1, ratio or 0.4)))
	if t < 50 then return false, "cant" end
	n.troops = n.troops - t
	local spd = 1.6 * (Sim.fac(n).boat or 1)
	s.bid = s.bid + 1
	local b = {a = a, troops = t, path = path, pos = 1, spd = spd, target = i, id = s.bid}
	s.boats[#s.boats + 1] = b
	-- the screen gets every third water tile of the way
	local pts = {}
	for k = 1, #path, 3 do pts[#pts + 1] = path[k] end
	pts[#pts + 1] = path[#path]
	ev(s, {"boat", b.id, a, pts, #path / spd / Sim.TPS})
	return true
end

local function landBoat(s, b)
	local n = s.nations[b.a]
	local i = b.target
	local o = s.owner[i]
	if not n.alive then return end
	if o ~= b.a then
		if allied(s, b.a, o) then n.troops = n.troops + b.troops; return end
		local price = cost(s, b.a, o, i) * 1.5
		if b.troops < price then
			if o ~= 0 then s.nations[o].troops = max(0, s.nations[o].troops - b.troops * 0.5) end
			return
		end
		b.troops = b.troops - price
		setOwner(s, i, b.a)
	end
	-- the beach is ours: march inland against whoever lives there
	local nb = {}
	local c = nbrs(s, i, nb)
	local targets = {}
	for j = 1, c do
		local t = nb[j]
		local ow = s.owner[t]
		if s.land[t] == 1 and ow ~= b.a and not allied(s, b.a, ow) then
			targets[ow] = targets[ow] or {}
			table.insert(targets[ow], t)
		end
	end
	local d = nil
	if o ~= b.a and targets[o] then d = o else for k in pairs(targets) do d = k; break end end
	if d then addAttack(s, b.a, d, b.troops, targets[d], #targets[d]) else n.troops = n.troops + b.troops end
	ev(s, {"land", b.id, b.a, (i - 1) % s.W, floor((i - 1) / s.W)})
end

local function stepBoats(s)
	if #s.boats == 0 then return end
	local keep = {}
	local W = s.W
	for _, b in ipairs(s.boats) do
		b.pos = b.pos + b.spd
		local here = b.path[min(#b.path, floor(b.pos))]
		local hx, hy = (here - 1) % W, floor((here - 1) / W)
		-- coastal guns shoot enemy boats that pass near them
		local sunk = false
		for _, m in pairs(s.nations) do
			if m.alive and m.id ~= b.a and not allied(s, m.id, b.a) and #m.coasts > 0 then
				for _, g in ipairs(m.coasts) do
					if g.cd <= s.tick and (g.x - hx) ^ 2 + (g.y - hy) ^ 2 <= Sim.B.coast.r ^ 2 then
						g.cd = s.tick + 30; sunk = true
						ev(s, {"sink", b.id, hx, hy, g.x, g.y})
						break
					end
				end
			end
			if sunk then break end
		end
		if not sunk then
			if b.pos >= #b.path then landBoat(s, b) else keep[#keep + 1] = b end
		end
	end
	s.boats = keep
end

-- ── buildings ──
function Sim.price(s, n, t)
	local b = Sim.B[t]
	local c = 0
	for _, x in ipairs(s.builds) do
		if not x.dead and x.owner == n.id and x.type == t then c = c + 1 end
	end
	local p = b.cost * b.mul ^ c
	if t == "port" then p = p * (Sim.fac(n).port or 1) end
	return floor(p)
end
function Sim.mprice(n, t) return floor(Sim.M[t].cost * (Sim.fac(n).msl or 1)) end
function Sim.eprice(n) if n.era >= 4 then return nil end return floor(Sim.ERA_COST[n.era + 1] * (Sim.fac(n).era or 1)) end
function Sim.uprice(level) return 1200 * level end
function Sim.domeR(level) return 12 + 2 * level end
function Sim.domeCD(level) return 150 - 20 * level end

local function refreshBuilds(s)
	for _, n in pairs(s.nations) do n.forts = {}; n.domes = {}; n.silos = {}; n.ports = {}; n.coasts = {}; n.cities = 0; n.factories = 0; n.mon = nil end
	local keep = {}
	for _, b in ipairs(s.builds) do
		if not b.dead then
			keep[#keep + 1] = b
			local n = s.nations[b.owner]
			if b.type == "fort" then n.forts[#n.forts + 1] = b
			elseif b.type == "dome" then n.domes[#n.domes + 1] = b
			elseif b.type == "silo" then n.silos[#n.silos + 1] = b
			elseif b.type == "port" then n.ports[#n.ports + 1] = b
			elseif b.type == "coast" then n.coasts[#n.coasts + 1] = b
			elseif b.type == "city" then n.cities = n.cities + 1
			elseif b.type == "factory" then n.factories = n.factories + 1
			elseif b.type == "mon" then n.mon = b end
		end
	end
	s.builds = keep
	s.bdirty = false
	s.bver = (s.bver or 0) + 1
end
Sim.refreshBuilds = refreshBuilds

function Sim.build(s, a, t, i)
	local n = s.nations[a]
	local B = Sim.B[t]
	if not B or not n or not n.alive or s.phase ~= "play" then return false, "cant" end
	if n.era < B.era then return false, "era" end
	if s.owner[i] ~= a or s.land[i] ~= 1 then return false, "pickOwn" end
	if (t == "port" or t == "coast") and not s.coastAt[i] then return false, "coast" end
	if t == "mon" and n.mon then return false, "cant" end
	local W = s.W
	local x, y = (i - 1) % W, floor((i - 1) / W)
	for _, b in ipairs(s.builds) do
		if not b.dead and (b.x - x) ^ 2 + (b.y - y) ^ 2 < 9 then return false, "near" end
	end
	local price = Sim.price(s, n, t)
	if n.gold < price then return false, "noGold" end
	n.gold = n.gold - price
	s.bid = s.bid + 1
	local b = {id = s.bid, type = t, owner = a, i = i, x = x, y = y, cd = 0, level = 1, since = s.tick}
	s.builds[#s.builds + 1] = b
	s.bAt[i] = b
	refreshBuilds(s)
	ev(s, {"build", t, a, x, y})
	if t == "mon" then ev(s, {"mon", a}) end
	return true
end

-- a dome can be raised to level 5: wider and quicker to recharge; only level 5 stops the doomsday bomb
function Sim.upgrade(s, a, i)
	local n = s.nations[a]
	local b = s.bAt[i]
	if not n or not b or b.owner ~= a or b.type ~= "dome" then return false, "pickDome" end
	if b.level >= 5 then return false, "cant" end
	local p = Sim.uprice(b.level)
	if n.gold < p then return false, "noGold" end
	n.gold = n.gold - p
	b.level = b.level + 1
	s.bver = (s.bver or 0) + 1
	ev(s, {"build", "dome", a, b.x, b.y})
	return true
end

function Sim.era(s, a)
	local n = s.nations[a]
	if not n or not n.alive or s.phase ~= "play" then return false, "cant" end
	local p = Sim.eprice(n)
	if not p then return false, "cant" end
	if n.gold < p then return false, "noGold" end
	n.gold = n.gold - p
	n.era = n.era + 1
	ev(s, {"era", a, n.era})
	return true
end

-- ── missiles ──
function Sim.launch(s, a, t, i)
	local n = s.nations[a]
	local M = Sim.M[t]
	if not M or not n or not n.alive or s.phase ~= "play" then return false, "cant" end
	if n.era < M.era then return false, "era" end
	if i < 1 or i > s.N or s.owner[i] == a then return false, "pickTarget" end
	if allied(s, a, s.owner[i]) then return false, "ally" end
	local price = Sim.mprice(n, t)
	if n.gold < price then return false, "noGold" end
	local W = s.W
	local tx, ty = (i - 1) % W, floor((i - 1) / W)
	local best, bd = nil, 1e18
	for _, b in ipairs(n.silos) do
		if not b.dead and b.cd <= s.tick then
			local d = (b.x - tx) ^ 2 + (b.y - ty) ^ 2
			if d < bd then bd = d; best = b end
		end
	end
	if not best then return false, "needSilo" end
	n.gold = n.gold - price
	best.cd = s.tick + Sim.SILO_CD
	local dur = max(10, floor(sqrt(bd) / M.speed))
	s.missiles[#s.missiles + 1] = {a = a, type = t, sx = best.x, sy = best.y, tx = tx, ty = ty, t1 = s.tick + dur}
	ev(s, {"launch", t, best.x, best.y, tx, ty, dur / Sim.TPS, a, s.owner[i]})
	local v = s.owner[i]
	if v ~= 0 then s.nations[v].angry = a end
	return true
end

local function burn(s, a, cx, cy, R, onlyCoast)
	local W, H = s.W, s.H
	for dy = -R, R do
		for dx = -R, R do
			local x, y = cx + dx, cy + dy
			local d2 = dx * dx + dy * dy
			if d2 <= R * R and x >= 0 and x < W and y >= 0 and y < H then
				local j = y * W + x + 1
				local o = s.owner[j]
				if o ~= 0 and o ~= a and not allied(s, a, o) and (not onlyCoast or s.coastAt[j] or d2 * 4 < R * R) then
					local v = s.nations[o]
					v.troops = max(0, v.troops - v.troops / max(1, v.tiles) * 1.5)
					setOwner(s, j, 0)
				end
			end
		end
	end
end

local function stepMissiles(s)
	if #s.missiles == 0 then return end
	local keep = {}
	for _, m in ipairs(s.missiles) do
		if s.tick >= m.t1 then
			local need = Sim.M[m.type].stop
			local stop = nil
			for _, n in pairs(s.nations) do
				if n.alive and n.id ~= m.a and not allied(s, n.id, m.a) then
					for _, d in ipairs(n.domes) do
						if not d.dead and d.level >= need and d.cd <= s.tick and (d.x - m.tx) ^ 2 + (d.y - m.ty) ^ 2 <= Sim.domeR(d.level) ^ 2 then stop = d; break end
					end
				end
				if stop then break end
			end
			if stop then
				stop.cd = s.tick + Sim.domeCD(stop.level)
				ev(s, {"stop", m.type, m.tx, m.ty, stop.x, stop.y, Sim.domeR(stop.level)})
			else
				local R = Sim.M[m.type].r
				burn(s, m.a, m.tx, m.ty, R, false)
				ev(s, {"boom", m.type, m.tx, m.ty, R})
			end
		else
			keep[#keep + 1] = m
		end
	end
	s.missiles = keep
end

-- ── special powers ──
function Sim.ult(s, a, i)
	local n = s.nations[a]
	if not n or not n.alive or s.phase ~= "play" then return false, "cant" end
	local key = Sim.fac(n).ult
	local U = Sim.ULT[key]
	if n.ultN >= Sim.ULT_MAX then return false, "ultMax" end
	if s.tick - n.ultAt < Sim.ULT_CD then return false, "ultWait" end
	if n.gold < U.cost then return false, "noGold" end
	local W = s.W
	local tx, ty = -1, -1
	if U.tg then
		if not i or i < 1 or i > s.N then return false, "pickTarget" end
		tx, ty = (i - 1) % W, floor((i - 1) / W)
	end
	if key == "bribe" then
		local d = s.owner[i]
		if d == 0 or d == a or allied(s, a, d) then return false, "pickTarget" end
		local m = s.nations[d]
		local take = m.troops * 0.25
		m.troops = m.troops - take; n.troops = n.troops + take
	elseif key == "tsunami" then burn(s, a, tx, ty, U.r, true)
	elseif key == "beam" then burn(s, a, tx, ty, U.r, false)
	elseif key == "blitz" then n.blitz = s.tick + U.t
	elseif key == "wall" then n.wall = s.tick + U.t
	elseif key == "levy" then n.troops = n.troops + Sim.cap(n) * 0.4 end
	n.gold = n.gold - U.cost
	n.ultN = n.ultN + 1
	n.ultAt = s.tick
	ev(s, {"ult", key, a, tx, ty, U.r or 0})
	return true
end

-- ── friends ──
function Sim.askAlly(s, a, b)
	local A, B = s.nations[a], s.nations[b]
	if not A or not B or not B.alive or a == b or B.minor then return false, "cant" end
	if allied(s, a, b) then return false, "cant" end
	local ok = false
	if B.bot then
		-- a bot says yes if it trusts you, you are not much bigger, and you are not fighting it
		local fighting = false
		for _, k in ipairs(s.attacks) do if (k.a == a and k.d == b) or (k.a == b and k.d == a) then fighting = true end end
		ok = not fighting and B.angry ~= a and random() < B.trust and A.tiles < B.tiles * 2.5
	else
		ok = s.req[b .. ":" .. a] ~= nil
		if not ok then s.req[a .. ":" .. b] = s.tick; ev(s, {"ask", a, b}); return true end
	end
	if ok then
		s.ally[a][b] = true; s.ally[b][a] = true
		s.req[a .. ":" .. b] = nil; s.req[b .. ":" .. a] = nil
		ev(s, {"ally", a, b})
		return true
	end
	ev(s, {"no", b, a})
	return false, "refused"
end
function Sim.breakAlly(s, a, b)
	if not allied(s, a, b) then return false, "cant" end
	s.ally[a][b] = nil; s.ally[b][a] = nil
	if s.nations[b] then s.nations[b].angry = a end
	ev(s, {"break", a, b})
	return true
end

function Sim.emo(s, a, k)
	local n = s.nations[a]
	if not n or not n.alive or not Sim.EMO[k] or s.tick - n.emoAt < 20 then return false end
	n.emoAt = s.tick
	ev(s, {"emo", a, k})
	return true
end

-- ── bots ──
function Sim.neighbours(s, n, samples)
	local W = s.W
	local out, nb = {}, {}
	local w, h = n.x1 - n.x0 + 1, n.y1 - n.y0 + 1
	if w <= 0 or h <= 0 then return out end
	for t = 1, samples or 300 do
		local x, y = n.x0 + random(0, w - 1), n.y0 + random(0, h - 1)
		local i = y * W + x + 1
		if s.owner[i] == n.id then
			local c = nbrs(s, i, nb)
			for j = 1, c do
				local o = s.owner[nb[j]]
				if o ~= n.id and s.land[nb[j]] == 1 then out[o] = (out[o] or 0) + 1 end
			end
		end
	end
	return out
end

local function botThink(s, n)
	local nb = Sim.neighbours(s, n, 250)
	local late = s.tick / (Sim.ROUND * Sim.TPS)
	if nb[0] and nb[0] > 0 and random() < 0.85 then
		Sim.attack(s, n.id, 0, 0.35)
		return
	end
	local best, bv = nil, 0
	for id, c in pairs(nb) do
		if id ~= 0 and not allied(s, n.id, id) then
			local m = s.nations[id]
			-- weak and close is tempting, and so is whoever hit us
			local v = c * (n.troops / max(1, m.troops)) * (m.minor and 2 or 1) * (n.angry == id and 2 or 1)
			if v > bv then bv = v; best = m end
		end
	end
	if best and n.troops > best.troops * (1.25 - n.agg * 0.4 - late * 0.3) then
		Sim.attack(s, n.id, best.id, 0.35 + n.agg * 0.3 + late * 0.2)
	elseif nb[0] then
		Sim.attack(s, n.id, 0, 0.3)
	elseif #n.ports > 0 and random() < 0.25 then
		-- nothing left to fight on land: try the sea
		for tries = 1, 8 do
			local i = random(1, s.N)
			if s.coastAt[i] and s.owner[i] ~= n.id and not allied(s, n.id, s.owner[i]) then Sim.boat(s, n.id, i, 0.4); break end
		end
	end
end

local function botSpend(s, n)
	local late = s.tick / (Sim.ROUND * Sim.TPS)
	local p = Sim.eprice(n)
	if p and n.gold >= p and (n.era < 3 or late > 0.4) and random() < 0.6 then Sim.era(s, n.id); return end
	local want = nil
	if n.cities < 1 + floor(n.tiles / 900) then want = "city"
	elseif n.era >= 2 and #n.ports == 0 and random() < 0.4 then want = "port"
	elseif n.era >= 2 and n.factories < 2 and random() < 0.3 then want = "factory"
	elseif n.era >= 3 and #n.silos == 0 and n.tiles > 1200 then want = "silo"
	elseif n.era >= 3 and #n.domes == 0 and n.tiles > 1500 then want = "dome"
	elseif random() < 0.15 then want = "fort" end
	if want and n.gold >= Sim.price(s, n, want) then
		for t = 1, 25 do
			local x, y = n.x0 + random(0, max(0, n.x1 - n.x0)), n.y0 + random(0, max(0, n.y1 - n.y0))
			local i = y * s.W + x + 1
			if (want ~= "port" or s.coastAt[i]) and Sim.build(s, n.id, want, i) then return end
		end
	end
	if #n.silos > 0 and late > 0.4 and random() < 0.3 then
		local top = nil
		for _, m in pairs(s.nations) do
			if m.alive and not m.minor and m.id ~= n.id and not allied(s, n.id, m.id) and (not top or m.tiles > top.tiles) then top = m end
		end
		if n.angry and s.nations[n.angry] and s.nations[n.angry].alive and not allied(s, n.id, n.angry) and random() < 0.5 then top = s.nations[n.angry] end
		if top and top.tiles > 0 then
			local t = "rocket"
			if n.era >= 4 and n.gold >= Sim.mprice(n, "nuke") and random() < 0.5 then t = "nuke" end
			local cx, cy = floor(top.sx / top.tiles), floor(top.sy / top.tiles)
			Sim.launch(s, n.id, t, cy * s.W + cx + 1)
		end
	end
	if n.ultN < Sim.ULT_MAX and late > 0.25 and random() < 0.08 and not Sim.ULT[Sim.fac(n).ult].tg then Sim.ult(s, n.id) end
end

-- ── one tick ──
function Sim.tick(s)
	s.tick = s.tick + 1
	if s.phase ~= "play" then return end
	for _, n in pairs(s.nations) do
		if n.alive and n.spawned then
			local c = Sim.cap(n)
			if n.troops < c then
				n.troops = n.troops + ((c - n.troops) * 0.0025 + n.tiles * 0.01) * (Sim.fac(n).grow or 1)
				if n.troops > c then n.troops = c end
			else
				n.troops = n.troops - (n.troops - c) * 0.002
			end
			if not n.minor then n.gold = n.gold + (0.5 + n.tiles * 0.004 + n.cities * 0.3) * (Sim.fac(n).gold or 1) end
		end
	end
	local nb = {}
	local keep = {}
	for _, k in ipairs(s.attacks) do
		if not stepAttack(s, k, nb) then keep[#keep + 1] = k end
	end
	s.attacks = keep
	stepBoats(s)
	stepMissiles(s)
	for _, n in pairs(s.nations) do
		if n.alive and n.spawned and n.tiles == 0 then
			n.alive = false; n.troops = 0
			for o in pairs(s.ally[n.id]) do s.ally[o][n.id] = nil end
			s.ally[n.id] = {}
			if not n.minor then ev(s, {"fall", n.id}) end
		end
	end
	for _, n in pairs(s.nations) do
		if n.bot and n.alive and n.spawned and s.tick >= n.next then
			if n.minor then
				-- tribes only hold their ground, and now and then take a little free land
				if random() < 0.3 then Sim.attack(s, n.id, 0, 0.2) end
				n.next = s.tick + random(40, 90)
			else
				botThink(s, n)
				botSpend(s, n)
				n.next = s.tick + random(10, 30)
			end
		end
	end
	if s.bdirty then refreshBuilds(s) end
	-- the end: a monument held long enough, most of the land, or the clock
	local top = nil
	for _, n in pairs(s.nations) do
		if n.alive and (not top or n.tiles > top.tiles) then top = n end
		if n.alive and n.mon and s.tick - n.mon.since >= Sim.MON_HOLD then s.over = {winner = n.id, why = "mon"} end
	end
	if not s.over then
		if top and top.tiles >= s.landCount * Sim.WIN then
			s.over = {winner = top.id, why = "dom"}
		elseif s.tick >= Sim.ROUND * Sim.TPS then
			s.over = {winner = top and top.id or 0, why = "time"}
		end
	end
	if s.over then s.phase = "end" end
end

-- tribes: small villages spread over the map, easy prey for whoever reaches them first
function Sim.addTribes(s, count)
	local ar, en = Sim.TRIBE.ar, Sim.TRIBE.en
	for k = 1, count do
		local a, b, c = random(1, 6), random(1, 10), random(1, 10)
		local g = 120 + random(0, 50)
		local n = Sim.addNation(s, {name = ar[1][a] .. " " .. ar[2][b] .. " " .. ar[3][c], nameEn = en[1][a] .. " of the " .. en[3][c] .. " " .. en[2][b],
			bot = true, minor = true, color = {g + 15, g, g - 25}, fac = "merchants"})
		if n then Sim.randomSpawn(s, n, 2) end
	end
end

function Sim.begin(s)
	for _, n in pairs(s.nations) do
		if not n.spawned then Sim.randomSpawn(s, n) end
	end
	s.phase = "play"
	s.tick = 0
	refreshBuilds(s)
end

return Sim
