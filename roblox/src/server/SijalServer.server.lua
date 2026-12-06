-- Sijal for Roblox: the server. Runs the match (pick a civilization and a place 15 s, war 5 min, 12 s of results),
-- fills the map with bots and tribes, keeps each player's profile, and sends every client the map once and then only what changed.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local DSS = game:GetService("DataStoreService")
local MPS = game:GetService("MarketplaceService")

local Shared = RS:WaitForChild("Sijal")
local Sim = require(Shared:WaitForChild("Sim"))
local MD = require(Shared:WaitForChild("MapData"))
local Config = require(Shared:WaitForChild("Config"))
local Profile = require(Shared:WaitForChild("Profile"))

Players.CharacterAutoLoads = false

local net = Instance.new("Folder")
net.Name = "SijalNet"
local function remote(name)
	local r = Instance.new("RemoteEvent")
	r.Name = name
	r.Parent = net
	return r
end
local Full, Delta, Info, Act, Fx, Prof = remote("Full"), remote("Delta"), remote("Info"), remote("Act"), remote("Fx"), remote("Prof")
net.Parent = RS

local BOTS = 26          -- bots in every match, on top of the players
local REST = 12          -- seconds of results between matches

-- ── profiles: level, wins, coins, land patterns (saved with DataStore; without it the game still runs, nothing is saved) ──
local store, board = nil, nil
pcall(function()
	store = DSS:GetDataStore("SijalProfile_v1")
	board = DSS:GetOrderedDataStore("SijalWins_v1")
end)
local prof = {}          -- player -> profile table
local vip = {}           -- player -> owns the VIP pass
local topList = {}       -- the all-time top 10 by wins

local function sendProf(p)
	local d = prof[p]
	if d then Prof:FireClient(p, {data = d, vip = vip[p] == true, top = topList, pats = Profile.PATS, price = Profile.PAT_PRICE, vipPass = Config.VIP_PASS}) end
end
local function saveProf(p)
	local d = prof[p]
	if not d or not store then return end
	pcall(function() store:SetAsync("u" .. p.UserId, d) end)
	if board then pcall(function() board:SetAsync("u" .. p.UserId, d.wins) end) end
end
local function loadTop()
	if not board then return end
	pcall(function()
		local page = board:GetSortedAsync(false, 10):GetCurrentPage()
		local out = {}
		for _, e in ipairs(page) do
			local id = tonumber(string.sub(e.key, 2))
			local name = "?"
			pcall(function() name = Players:GetNameFromUserIdAsync(id) end)
			out[#out + 1] = {name = name, wins = e.value}
		end
		topList = out
	end)
end
local function loadProf(p)
	local d = nil
	if store then pcall(function() d = store:GetAsync("u" .. p.UserId) end) end
	d = Profile.fix(d)
	-- the daily gift: one a day (Saudi time), bigger every day in a row, up to a week
	local gift = Profile.daily(d, os.time())
	prof[p] = d
	if Config.VIP_PASS ~= 0 then
		pcall(function() vip[p] = MPS:UserOwnsGamePassAsync(p.UserId, Config.VIP_PASS) end)
	end
	sendProf(p)
	-- the profile may arrive after the player already has a realm this round
	local id = nationOf[p]
	if s and id and s.nations[id] then
		local n = s.nations[id]
		n.pat = d.pat; n.vip = vip[p]; n.level = Profile.level(d.xp)
		if d.fac and Sim.FAC[d.fac] and s.phase == "spawn" then n.fac = d.fac end
	end
	if gift > 0 then Fx:FireClient(p, {{"gift", gift, d.streak}}); saveProf(p) end
end

-- coins bought with Robux
MPS.ProcessReceipt = function(r)
	local p = Players:GetPlayerByUserId(r.PlayerId)
	local coins = Config.COIN_PRODUCTS[r.ProductId]
	if not p or not coins or not prof[p] then return Enum.ProductPurchaseDecision.NotProcessedYet end
	prof[p].coins = prof[p].coins + coins
	saveProf(p)
	sendProf(p)
	return Enum.ProductPurchaseDecision.PurchaseGranted
end
MPS.PromptGamePassPurchaseFinished:Connect(function(p, id, bought)
	if bought and id == Config.VIP_PASS then vip[p] = true; sendProf(p) end
end)

-- ── the match ──
local s = nil
local phaseEnd = 0
local ready = {}
local nationOf = {}
local lastAct = {}

local function encodeFull()
	local b = buffer.create(s.N)
	for i = 1, s.N do buffer.writeu8(b, i - 1, s.owner[i]) end
	return b
end

local function encodeDelta()
	local seen, list = {}, {}
	for _, i in ipairs(s.changed) do
		if not seen[i] then seen[i] = true; list[#list + 1] = i end
	end
	s.changed = {}
	if #list == 0 then return nil end
	local b = buffer.create(#list * 5)
	for k, i in ipairs(list) do
		buffer.writeu32(b, (k - 1) * 5, i - 1)
		buffer.writeu8(b, (k - 1) * 5 + 4, s.owner[i])
	end
	return b
end

local function info()
	local list = {}
	for _, n in pairs(s.nations) do
		if n.spawned or s.phase == "spawn" then
			list[#list + 1] = {
				id = n.id, name = n.name, nameEn = n.nameEn, r = n.r, g = n.g, b = n.b, uid = n.uid or 0, minor = n.minor,
				troops = math.floor(n.troops), gold = math.floor(n.gold), tiles = n.tiles, alive = n.alive, era = n.era, fac = n.fac,
				pat = n.pat, vip = n.vip, level = n.level, ultN = n.ultN, ultIn = math.max(0, Sim.ULT_CD - (s.tick - n.ultAt)) / Sim.TPS,
				blitz = n.blitz > s.tick, wall = n.wall > s.tick, spawned = n.spawned,
				cx = n.tiles > 0 and n.sx / n.tiles or 0, cy = n.tiles > 0 and n.sy / n.tiles or 0,
			}
		end
	end
	local left
	if s.phase == "play" then left = Sim.ROUND - s.tick / Sim.TPS else left = math.max(0, phaseEnd - os.clock()) end
	local builds = {}
	for _, b in ipairs(s.builds) do
		if not b.dead then builds[#builds + 1] = {b.type, b.i, b.owner, b.level} end
	end
	local allies = {}
	for a, t in pairs(s.ally) do for b in pairs(t) do if a < b then allies[#allies + 1] = {a, b} end end end
	local monLeft = nil
	for _, n in pairs(s.nations) do
		if n.alive and n.mon then monLeft = {n.id, math.max(0, Sim.MON_HOLD - (s.tick - n.mon.since)) / Sim.TPS} end
	end
	return {phase = s.phase, left = left, land = s.landCount, list = list, over = s.over, builds = builds, allies = allies, mon = monLeft}
end

local function addPlayer(p)
	if not s or s.phase ~= "spawn" or nationOf[p] then return end
	local d = prof[p]
	local n = Sim.addNation(s, {name = p.DisplayName, nameEn = p.DisplayName, bot = false, uid = p.UserId,
		pat = d and d.pat or "", vip = vip[p], level = d and Profile.level(d.xp) or 1, fac = d and d.fac or nil})
	if n then nationOf[p] = n.id end
end

local function newRound()
	s = Sim.new(MD)
	nationOf = {}
	phaseEnd = os.clock() + Sim.SPAWN
	for _, p in ipairs(Players:GetPlayers()) do addPlayer(p) end
	local order = {}
	for k = 1, #Sim.NAMES do order[k] = k end
	for k = #order, 2, -1 do local j = math.random(1, k); order[k], order[j] = order[j], order[k] end
	for k = 1, BOTS do
		local nm = Sim.NAMES[order[(k - 1) % #order + 1]]
		local n = Sim.addNation(s, {name = "دولة " .. nm[1], nameEn = "Realm of " .. nm[2], bot = true})
		if n then Sim.randomSpawn(s, n) end
	end
	Sim.addTribes(s, Sim.TRIBES)
	s.changed = {}
	s.events = {}
	local full = encodeFull()
	for p in pairs(ready) do Full:FireClient(p, full) end
	Info:FireAllClients(info())
end

-- results: experience and coins for everyone who played
local function endRound()
	phaseEnd = os.clock() + REST
	for p, id in pairs(nationOf) do
		local n = s.nations[id]
		local d = prof[p]
		if n and d then
			local won = s.over and s.over.winner == id
			local share = n.tiles / s.landCount
			local xp = math.floor(60 + share * 600 + (won and 400 or 0))
			local coins = math.floor(10 + share * 60 + (won and 40 or 0))
			if vip[p] then xp = xp * 2; coins = coins * 2 end
			local lv0 = Profile.level(d.xp)
			d.xp = d.xp + xp
			d.coins = d.coins + coins
			d.games = d.games + 1
			if won then d.wins = d.wins + 1 end
			local lv1 = Profile.level(d.xp)
			Fx:FireClient(p, {{"reward", xp, coins, lv1 > lv0 and lv1 or 0}})
			saveProf(p)
			sendProf(p)
		end
	end
	task.spawn(function()
		loadTop()
		for p in pairs(ready) do sendProf(p) end
	end)
	Info:FireAllClients(info())
end

local function tileArg(a) return typeof(a) == "number" and a >= 1 and a <= s.N and math.floor(a) or nil end
local CMD = {}
function CMD.spawn(p, n, a)
	local i = tileArg(a)
	if i and s.phase == "spawn" and not n.spawned then Sim.spawn(s, n, i) end
	return true
end
function CMD.fac(p, n, a)
	if typeof(a) ~= "string" or not Sim.FAC[a] or s.phase ~= "spawn" then return true end
	n.fac = a
	if prof[p] then prof[p].fac = a end
	return true
end
function CMD.attack(p, n, a, b)
	if typeof(a) ~= "number" or typeof(b) ~= "number" then return true end
	a = math.floor(a)
	if (a == 0 or s.nations[a]) and Sim.attack(s, n.id, a, math.clamp(b, 0.05, 1)) then
		-- answer the tap now: the first tiles go out to everyone without waiting for the next tick
		Sim.kick(s, n.id, a)
		local d = encodeDelta()
		if d then for q in pairs(ready) do Delta:FireClient(q, d) end end
	end
	return true
end
function CMD.build(p, n, a, b) local i = tileArg(b); if typeof(a) ~= "string" or not Sim.B[a] or not i then return false, "cant" end return Sim.build(s, n.id, a, i) end
function CMD.launch(p, n, a, b) local i = tileArg(b); if typeof(a) ~= "string" or not Sim.M[a] or not i then return false, "cant" end return Sim.launch(s, n.id, a, i) end
function CMD.upgrade(p, n, a) local i = tileArg(a); if not i then return false, "cant" end return Sim.upgrade(s, n.id, i) end
function CMD.era(p, n) return Sim.era(s, n.id) end
function CMD.ult(p, n, a) return Sim.ult(s, n.id, tileArg(a)) end
function CMD.boat(p, n, a, b) local i = tileArg(a); if not i or typeof(b) ~= "number" then return false, "cant" end return Sim.boat(s, n.id, i, math.clamp(b, 0.05, 1)) end
function CMD.ally(p, n, a) if typeof(a) ~= "number" or not s.nations[a] then return false, "cant" end return Sim.askAlly(s, n.id, a) end
function CMD.unally(p, n, a) if typeof(a) ~= "number" then return false, "cant" end return Sim.breakAlly(s, n.id, a) end
function CMD.emo(p, n, a) if typeof(a) == "number" then Sim.emo(s, n.id, math.floor(a)) end return true end

Act.OnServerEvent:Connect(function(p, kind, a, b)
	if kind == "ready" then
		ready[p] = true
		if s then Full:FireClient(p, encodeFull()); Info:FireClient(p, info()) end
		sendProf(p)
		return
	end
	-- the profile menu works at any time
	local d = prof[p]
	if kind == "buyPat" and d and typeof(a) == "string" and Profile.PAT_PRICE[a] then
		if not table.find(d.owned, a) and d.coins >= Profile.PAT_PRICE[a] then
			d.coins = d.coins - Profile.PAT_PRICE[a]; table.insert(d.owned, a); d.pat = a; saveProf(p)
		end
		sendProf(p); return
	elseif kind == "usePat" and d and typeof(a) == "string" then
		if a == "" or table.find(d.owned, a) then d.pat = a; saveProf(p) end
		sendProf(p); return
	elseif kind == "buyVip" then
		if Config.VIP_PASS ~= 0 then MPS:PromptGamePassPurchase(p, Config.VIP_PASS) end
		return
	elseif kind == "buyCoins" and typeof(a) == "number" then
		if Config.COIN_PRODUCTS[a] then MPS:PromptProductPurchase(p, a) end
		return
	end
	if not s then return end
	local now = os.clock()
	if lastAct[p] and now - lastAct[p] < 0.08 then return end
	lastAct[p] = now
	local id = nationOf[p]
	local n = id and s.nations[id]
	local f = CMD[kind]
	if not n or not f then return end
	local ok, why = f(p, n, a, b)
	if ok == false then
		local map = {era = "era2", coast = "coast2", ally = "ally2"}
		Fx:FireClient(p, {{"err", map[why] or why or "cant"}})
	end
	if ok and (kind == "build" or kind == "upgrade" or kind == "era" or kind == "ally" or kind == "unally" or kind == "fac") then Info:FireAllClients(info()) end
end)

Players.PlayerAdded:Connect(function(p)
	task.spawn(loadProf, p)
	addPlayer(p)
end)
for _, p in ipairs(Players:GetPlayers()) do task.spawn(loadProf, p) end
Players.PlayerRemoving:Connect(function(p)
	-- a player who leaves becomes a bot, so the map does not freeze
	local id = nationOf[p]
	if s and id and s.nations[id] then s.nations[id].bot = true; s.nations[id].uid = nil end
	saveProf(p)
	nationOf[p] = nil
	ready[p] = nil
	lastAct[p] = nil
	prof[p] = nil
	vip[p] = nil
end)
game:BindToClose(function()
	for _, p in ipairs(Players:GetPlayers()) do saveProf(p) end
end)

task.spawn(loadTop)
newRound()

local acc, infoAcc = 0, 0
RunService.Heartbeat:Connect(function(dt)
	acc = acc + dt
	infoAcc = infoAcc + dt
	local step = 1 / Sim.TPS
	local guard = 0
	while acc >= step and guard < 3 do
		acc = acc - step
		guard = guard + 1
		if s.phase == "spawn" then
			if os.clock() >= phaseEnd then Sim.begin(s) end
		elseif s.phase == "play" then
			Sim.tick(s)
			if s.phase == "end" then endRound() end
		elseif s.phase == "end" then
			if os.clock() >= phaseEnd then newRound(); return end
		end
		local d = encodeDelta()
		if d then for p in pairs(ready) do Delta:FireClient(p, d) end end
		if #s.events > 0 then
			local e = s.events
			s.events = {}
			for p in pairs(ready) do Fx:FireClient(p, e) end
		end
	end
	if acc > step * 3 then acc = 0 end
	if infoAcc >= 0.5 then
		infoAcc = 0
		local inf = info()
		for p in pairs(ready) do Info:FireClient(p, inf) end
	end
end)
