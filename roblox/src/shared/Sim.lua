-- Sijal for Roblox: the game rules. Pure Lua (no Roblox calls), so it also runs in tests outside Roblox.
-- Tiles are numbered 1..N, row by row: i = y*W + x + 1. owner[i] is 0 for no one, else a nation id (1..250).
-- The server calls Sim.tick(s) 10 times a second; every tile that changes owner is added to s.changed.
--!native
local Sim = {}

Sim.TPS = 10
Sim.ROUND = 300            -- seconds in a match: the 5-minute battle
Sim.SPAWN = 12             -- seconds to pick a starting place
Sim.WIN = 0.8              -- share of the land that wins at once
Sim.MAXN = 250

local floor, sqrt, random, min, max = math.floor, math.sqrt, math.random, math.min, math.max

-- names for the bots: "Realm of the Dunes", ... (the same list as the web game)
Sim.NAMES = {
	{"الغيم","Clouds"},{"الفهد","the Cheetah"},{"الياسمين","Jasmine"},{"الجبال الحمر","the Red Hills"},{"الوديان","the Valleys"},
	{"البرق","Lightning"},{"الكهرمان","Amber Sands"},{"الصنوبر","the Pines"},{"الشروق","Sunrise"},{"الغروب","Sunset"},
	{"الزمرد","Emerald"},{"الأمواج","the Waves"},{"الرعد","Thunder"},{"النخلة","the Palm"},{"الريح الشمالية","the North Wind"},
	{"الهضاب","the Plateaus"},{"الفضة","Silver"},{"السراب","the Mirage"},{"العقيق","Agate"},{"الشهب","Meteors"},
	{"الأرز","the Cedars"},{"الينابيع","the Springs"},{"القمم","the Peaks"},{"المها","the Oryx"},{"الغزلان","the Gazelles"},
	{"الجمر","Embers"},{"الضباب","the Mist"},{"الكثبان","the Dunes"},{"البحيرات","the Lakes"},{"النجمة الشمالية","the North Star"},
}

-- bright, easy to tell apart
Sim.COLORS = {
	{231,76,60},{52,152,219},{46,204,113},{155,89,182},{241,196,15},{230,126,34},{26,188,156},{236,112,160},
	{149,165,166},{52,73,94},{192,57,43},{41,128,185},{39,174,96},{142,68,173},{243,156,18},{211,84,0},
	{22,160,133},{255,99,72},{106,137,204},{120,224,143},{246,185,59},{229,80,57},{74,105,189},{184,233,148},
	{250,211,144},{130,204,221},{183,21,64},{12,36,97},{10,61,98},{96,163,188},
}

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
	return W, H, land
end

function Sim.new(md)
	local W, H, land = Sim.decodeMap(md)
	local s = {W = W, H = H, N = W * H, land = land, owner = {}, nations = {}, attacks = {}, changed = {}, tick = 0, landCount = 0, phase = "spawn", over = nil,
		builds = {}, bAt = {}, missiles = {}, events = {}, bid = 0}
	for i = 1, s.N do
		s.owner[i] = 0
		if land[i] == 1 then s.landCount = s.landCount + 1 end
	end
	return s
end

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
	local b = s.bAt[i]
	if b then
		if p ~= 0 and b.type == "city" then s.nations[p].cities = s.nations[p].cities - 1 end
		if o == 0 then
			b.dead = true; s.bAt[i] = nil
		else
			b.owner = o
			if b.type == "city" then s.nations[o].cities = s.nations[o].cities + 1 end
		end
		s.bdirty = true
	end
end
Sim.setOwner = setOwner

-- the (up to) 4 neighbours of a tile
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

function Sim.addNation(s, o)
	local id = nil
	for k = 1, Sim.MAXN do
		if not s.nations[k] then id = k; break end
	end
	if not id then return nil end
	local c = Sim.COLORS[(id - 1) % #Sim.COLORS + 1]
	local n = {id = id, name = o.name, nameEn = o.nameEn or o.name, bot = o.bot, uid = o.uid, r = c[1], g = c[2], b = c[3],
		troops = 0, gold = 400, cities = 0, built = 0, tiles = 0, sx = 0, sy = 0, alive = true, spawned = false, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, next = 0}
	s.nations[id] = n
	return n
end

-- claim a small round patch of free land around tile i (or the nearest free land)
function Sim.spawn(s, n, i)
	if n.spawned or s.phase ~= "spawn" then return false end
	local W, H = s.W, s.H
	local x0, y0 = (i - 1) % W, floor((i - 1) / W)
	local best, bd = nil, 1e18
	for dy = -12, 12 do
		for dx = -12, 12 do
			local x, y = x0 + dx, y0 + dy
			if x >= 0 and x < W and y >= 0 and y < H then
				local j = y * W + x + 1
				if s.land[j] == 1 and s.owner[j] == 0 then
					local d = dx * dx + dy * dy
					if d < bd then bd = d; best = j end
				end
			end
		end
	end
	if not best then return false end
	x0, y0 = (best - 1) % W, floor((best - 1) / W)
	for dy = -3, 3 do
		for dx = -3, 3 do
			local x, y = x0 + dx, y0 + dy
			if dx * dx + dy * dy <= 10 and x >= 0 and x < W and y >= 0 and y < H then
				local j = y * W + x + 1
				if s.land[j] == 1 and s.owner[j] == 0 then setOwner(s, j, n.id) end
			end
		end
	end
	if n.tiles == 0 then return false end
	n.spawned = true
	n.troops = 1500
	return true
end

-- a random free starting place far from everyone else
function Sim.randomSpawn(s, n)
	local W = s.W
	local best, bs = nil, -1
	for t = 1, 60 do
		local i = random(1, s.N)
		if s.land[i] == 1 and s.owner[i] == 0 then
			local x, y = (i - 1) % W, floor((i - 1) / W)
			local dmin = 1e9
			for _, m in pairs(s.nations) do
				if m.spawned and m.tiles > 0 then
					local cx, cy = m.sx / m.tiles, m.sy / m.tiles
					local d = (cx - x) ^ 2 + (cy - y) ^ 2
					if d < dmin then dmin = d end
				end
			end
			if dmin > bs then bs = dmin; best = i end
		end
	end
	if best then return Sim.spawn(s, n, best) end
	return false
end

-- troops: a ceiling that grows with land, filled quickly (this is the fast 5-minute mode)
function Sim.cap(n) return 3000 + n.tiles * 45 + n.cities * 6000 end

-- the cost, in troops, of taking one tile
-- a big realm pays more for each new tile, so one bot cannot run away with the map
local function cost(s, a, d, i)
	local brake = 1 + 2.5 * s.nations[a].tiles / s.landCount
	if d == 0 then return 3 * brake end
	local n = s.nations[d]
	local dens = n.troops / max(1, n.tiles)
	local c = (4 + dens * 1.1) * brake
	-- land near a fort is much harder to take
	if n.forts and #n.forts > 0 then
		local W = s.W
		local x, y = (i - 1) % W, floor((i - 1) / W)
		for _, f in ipairs(n.forts) do
			if (f.x - x) ^ 2 + (f.y - y) ^ 2 <= Sim.B.fort.r ^ 2 then c = c * 2.5; break end
		end
	end
	return c
end

-- every tile of nation a that touches target d (0 = free land), searched inside a's box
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

-- send a share (0..1) of a nation's troops against target d (0 = free land)
function Sim.attack(s, a, d, ratio)
	local n = s.nations[a]
	if not n or not n.alive or not n.spawned or s.phase ~= "play" then return false end
	if d == a then return false end
	if d ~= 0 then
		local m = s.nations[d]
		if not m or not m.alive then return false end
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
	s.attacks[#s.attacks + 1] = {a = a, d = d, troops = t, q = q, qn = c}
	return true
end

local function stepAttack(s, k, nb)
	local n = s.nations[k.a]
	if not n.alive then return true end
	if k.d ~= 0 and not s.nations[k.d].alive then n.troops = n.troops + k.troops; return true end
	local speed = min(14, max(2, floor(sqrt(k.troops) / 6)))
	local owner, land = s.owner, s.land
	local took = 0
	while took < speed do
		if k.qn == 0 then
			-- the front closed: look again once, then stop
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
				took = took + 1
				for j = 1, c do
					local t = nb[j]
					if owner[t] == k.d and land[t] == 1 then k.qn = k.qn + 1; k.q[k.qn] = t end
				end
			end
		end
	end
	return false
end

-- what a nation touches: {[id]=count}, id 0 = free land (sampled, so it stays cheap)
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
		if id ~= 0 then
			local m = s.nations[id]
			-- weak and close is tempting; players get no special treatment
			local v = c * (n.troops / max(1, m.troops))
			if v > bv then bv = v; best = m end
		end
	end
	if best and n.troops > best.troops * (1.1 - late * 0.4) then
		Sim.attack(s, n.id, best.id, 0.45 + late * 0.25)
	elseif nb[0] then
		Sim.attack(s, n.id, 0, 0.3)
	end
end

-- ── buildings and missiles ──
-- cost grows with how many of that kind the realm already has; r = reach in tiles
Sim.B = {
	city  = {cost = 900,  mul = 1.45},
	fort  = {cost = 600,  mul = 1.3, r = 7},
	silo  = {cost = 2500, mul = 1.6},
	dome  = {cost = 3500, mul = 1.6, r = 16, cd = 120},
}
Sim.M = {
	rocket = {cost = 1500, r = 4, speed = 2.2},   -- speed in tiles per tick
	nuke   = {cost = 6000, r = 11, speed = 1.4},
}
Sim.SILO_CD = 80

function Sim.price(s, n, t)
	local b = Sim.B[t]
	local c = 0
	for _, x in ipairs(s.builds) do
		if not x.dead and x.owner == n.id and x.type == t then c = c + 1 end
	end
	return floor(b.cost * b.mul ^ c)
end

local function refreshBuilds(s)
	for _, n in pairs(s.nations) do n.forts = {}; n.domes = {}; n.silos = {} end
	local keep = {}
	for _, b in ipairs(s.builds) do
		if not b.dead then
			keep[#keep + 1] = b
			local n = s.nations[b.owner]
			if b.type == "fort" then n.forts[#n.forts + 1] = b
			elseif b.type == "dome" then n.domes[#n.domes + 1] = b
			elseif b.type == "silo" then n.silos[#n.silos + 1] = b end
		end
	end
	s.builds = keep
	s.bdirty = false
	s.bver = (s.bver or 0) + 1
end
Sim.refreshBuilds = refreshBuilds

-- build on one of your own tiles, at least 3 tiles away from any other building
function Sim.build(s, a, t, i)
	local n = s.nations[a]
	local B = Sim.B[t]
	if not B or not n or not n.alive or s.phase ~= "play" then return false end
	if s.owner[i] ~= a or s.land[i] ~= 1 then return false end
	local W = s.W
	local x, y = (i - 1) % W, floor((i - 1) / W)
	for _, b in ipairs(s.builds) do
		if not b.dead and (b.x - x) ^ 2 + (b.y - y) ^ 2 < 9 then return false end
	end
	local price = Sim.price(s, n, t)
	if n.gold < price then return false end
	n.gold = n.gold - price
	s.bid = s.bid + 1
	local b = {id = s.bid, type = t, owner = a, i = i, x = x, y = y, cd = 0}
	s.builds[#s.builds + 1] = b
	s.bAt[i] = b
	if t == "city" then n.cities = n.cities + 1 end
	n.built = n.built + 1
	refreshBuilds(s)
	return true
end

-- fire from the nearest ready silo
function Sim.launch(s, a, t, i)
	local n = s.nations[a]
	local M = Sim.M[t]
	if not M or not n or not n.alive or s.phase ~= "play" then return false end
	if i < 1 or i > s.N or s.owner[i] == a then return false end
	if n.gold < M.cost then return false end
	local W = s.W
	local tx, ty = (i - 1) % W, floor((i - 1) / W)
	local best, bd = nil, 1e18
	for _, b in ipairs(n.silos or {}) do
		if not b.dead and b.cd <= s.tick then
			local d = (b.x - tx) ^ 2 + (b.y - ty) ^ 2
			if d < bd then bd = d; best = b end
		end
	end
	if not best then return false end
	n.gold = n.gold - M.cost
	best.cd = s.tick + Sim.SILO_CD
	local dur = max(10, floor(sqrt(bd) / M.speed))
	local m = {a = a, type = t, sx = best.x, sy = best.y, tx = tx, ty = ty, i = i, t0 = s.tick, t1 = s.tick + dur}
	s.missiles[#s.missiles + 1] = m
	s.events[#s.events + 1] = {"launch", t, best.x, best.y, tx, ty, dur / Sim.TPS, a}
	return true
end

local function explode(s, m)
	local W, H = s.W, s.H
	local R = Sim.M[m.type].r
	local lost = {}
	for dy = -R, R do
		for dx = -R, R do
			local x, y = m.tx + dx, m.ty + dy
			if dx * dx + dy * dy <= R * R and x >= 0 and x < W and y >= 0 and y < H then
				local j = y * W + x + 1
				local o = s.owner[j]
				if o ~= 0 and o ~= m.a then
					-- the land burns: it belongs to no one, and the troops on it are lost
					local v = s.nations[o]
					v.troops = max(0, v.troops - v.troops / max(1, v.tiles) * 1.5)
					lost[o] = true
					setOwner(s, j, 0)
				end
			end
		end
	end
	s.events[#s.events + 1] = {"boom", m.type, m.tx, m.ty, R}
end

local function stepMissiles(s)
	if #s.missiles == 0 then return end
	local keep = {}
	for _, m in ipairs(s.missiles) do
		if s.tick >= m.t1 then
			-- a ready dome of anyone but the shooter, covering the target, stops it
			local stop = nil
			for _, n in pairs(s.nations) do
				if n.alive and n.id ~= m.a and n.domes then
					for _, d in ipairs(n.domes) do
						if not d.dead and d.cd <= s.tick and (d.x - m.tx) ^ 2 + (d.y - m.ty) ^ 2 <= Sim.B.dome.r ^ 2 then stop = d; break end
					end
				end
				if stop then break end
			end
			if stop then
				stop.cd = s.tick + Sim.B.dome.cd
				s.events[#s.events + 1] = {"stop", m.type, m.tx, m.ty, stop.x, stop.y}
			else
				explode(s, m)
			end
		else
			keep[#keep + 1] = m
		end
	end
	s.missiles = keep
end

-- bots spend their gold: cities first, a fort on a busy border, later a silo and the odd missile at the leader
local function botSpend(s, n)
	local late = s.tick / (Sim.ROUND * Sim.TPS)
	local want = nil
	if n.cities < 1 + floor(n.tiles / 900) then want = "city"
	elseif late > 0.35 and #(n.silos or {}) == 0 and n.tiles > 1500 then want = "silo"
	elseif random() < 0.15 then want = "fort" end
	if want and n.gold >= Sim.price(s, n, want) then
		for t = 1, 20 do
			local x, y = n.x0 + random(0, max(0, n.x1 - n.x0)), n.y0 + random(0, max(0, n.y1 - n.y0))
			if Sim.build(s, n.id, want, y * s.W + x + 1) then return end
		end
	end
	if n.silos and #n.silos > 0 and late > 0.45 and random() < 0.3 then
		local top = nil
		for _, m in pairs(s.nations) do
			if m.alive and m.id ~= n.id and (not top or m.tiles > top.tiles) then top = m end
		end
		if top and top.tiles > 0 then
			local t = (n.gold >= Sim.M.nuke.cost and random() < 0.5) and "nuke" or "rocket"
			local cx, cy = floor(top.sx / top.tiles), floor(top.sy / top.tiles)
			Sim.launch(s, n.id, t, cy * s.W + cx + 1)
		end
	end
end

-- move one attack forward at once (used right after a player's tap, so the front moves without waiting for the next tick)
function Sim.kick(s, a, d)
	for idx, k in ipairs(s.attacks) do
		if k.a == a and k.d == d then
			if stepAttack(s, k, {}) then table.remove(s.attacks, idx) end
			return
		end
	end
end

function Sim.tick(s)
	s.tick = s.tick + 1
	if s.phase ~= "play" then return end
	-- troops grow toward the ceiling
	for _, n in pairs(s.nations) do
		if n.alive and n.spawned then
			local c = Sim.cap(n)
			if n.troops < c then n.troops = n.troops + (c - n.troops) * 0.0025 + n.tiles * 0.01 end
			if n.troops > c then n.troops = c end
			n.gold = n.gold + 0.5 + n.tiles * 0.004 + n.cities * 0.3
		end
	end
	stepMissiles(s)
	local nb = {}
	local keep = {}
	for _, k in ipairs(s.attacks) do
		if not stepAttack(s, k, nb) then keep[#keep + 1] = k end
	end
	s.attacks = keep
	-- realms with no land are gone
	for _, n in pairs(s.nations) do
		if n.alive and n.spawned and n.tiles == 0 then n.alive = false; n.troops = 0 end
	end
	-- the bots
	for _, n in pairs(s.nations) do
		if n.bot and n.alive and n.spawned and s.tick >= n.next then
			botThink(s, n)
			botSpend(s, n)
			n.next = s.tick + random(12, 35)
		end
	end
	if s.bdirty then refreshBuilds(s) end
	-- the end: one realm holds most of the land, or the clock runs out
	local top = nil
	for _, n in pairs(s.nations) do
		if n.alive and (not top or n.tiles > top.tiles) then top = n end
	end
	if top and top.tiles >= s.landCount * Sim.WIN then
		s.over = {winner = top.id, why = "dom"}
	elseif s.tick >= Sim.ROUND * Sim.TPS then
		s.over = {winner = top and top.id or 0, why = "time"}
	end
	if s.over then s.phase = "end" end
end

-- start the war: everyone who did not choose gets a place
function Sim.begin(s)
	for _, n in pairs(s.nations) do
		if not n.spawned then Sim.randomSpawn(s, n) end
	end
	s.phase = "play"
	s.tick = 0
end

return Sim
