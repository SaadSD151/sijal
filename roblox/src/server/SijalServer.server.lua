-- Sijal for Roblox: the server. Runs the match (spawn 12 s, war 5 min, 10 s of results), fills the map with bots,
-- and sends every client the map once and then only the tiles that changed.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = RS:WaitForChild("Sijal")
local Sim = require(Shared:WaitForChild("Sim"))
local MD = require(Shared:WaitForChild("MapData"))

Players.CharacterAutoLoads = false

local net = Instance.new("Folder")
net.Name = "SijalNet"
local function remote(name)
	local r = Instance.new("RemoteEvent")
	r.Name = name
	r.Parent = net
	return r
end
local Full, Delta, Info, Act, Fx = remote("Full"), remote("Delta"), remote("Info"), remote("Act"), remote("Fx")
net.Parent = RS

local BOTS = 30          -- bots in every match, on top of the players
local REST = 10          -- seconds of results between matches

local s = nil
local phaseEnd = 0       -- os.clock() when the spawn phase or the results end
local ready = {}         -- players whose client is listening
local nationOf = {}      -- player -> nation id this round
local lastAct = {}       -- player -> os.clock() of the last command (a simple flood guard)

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
				id = n.id, name = n.name, nameEn = n.nameEn, r = n.r, g = n.g, b = n.b, uid = n.uid or 0,
				troops = math.floor(n.troops), gold = math.floor(n.gold), tiles = n.tiles, alive = n.alive,
				cx = n.tiles > 0 and n.sx / n.tiles or 0, cy = n.tiles > 0 and n.sy / n.tiles or 0,
			}
		end
	end
	local left
	if s.phase == "play" then left = Sim.ROUND - s.tick / Sim.TPS else left = math.max(0, phaseEnd - os.clock()) end
	local builds = {}
	for _, b in ipairs(s.builds) do
		if not b.dead then builds[#builds + 1] = {b.type, b.i, b.owner} end
	end
	return {phase = s.phase, left = left, land = s.landCount, list = list, over = s.over, builds = builds}
end

local function addPlayer(p)
	if not s or s.phase ~= "spawn" or nationOf[p] then return end
	local n = Sim.addNation(s, {name = p.DisplayName, nameEn = p.DisplayName, bot = false, uid = p.UserId})
	if n then nationOf[p] = n.id end
end

local function newRound()
	s = Sim.new(MD)
	nationOf = {}
	phaseEnd = os.clock() + Sim.SPAWN
	for _, p in ipairs(Players:GetPlayers()) do addPlayer(p) end
	-- bots take their places now, so players can choose a spot away from them
	local order = {}
	for k = 1, #Sim.NAMES do order[k] = k end
	for k = #order, 2, -1 do local j = math.random(1, k); order[k], order[j] = order[j], order[k] end
	for k = 1, BOTS do
		local nm = Sim.NAMES[order[(k - 1) % #order + 1]]
		local n = Sim.addNation(s, {name = "دولة " .. nm[1], nameEn = "Realm of " .. nm[2], bot = true})
		if n then Sim.randomSpawn(s, n) end
	end
	s.changed = {}
	local full = encodeFull()
	for p in pairs(ready) do Full:FireClient(p, full) end
	Info:FireAllClients(info())
end

Act.OnServerEvent:Connect(function(p, kind, a, b)
	if kind == "ready" then
		ready[p] = true
		if s then Full:FireClient(p, encodeFull()); Info:FireClient(p, info()) end
		return
	end
	if not s then return end
	local now = os.clock()
	if lastAct[p] and now - lastAct[p] < 0.08 then return end
	lastAct[p] = now
	local id = nationOf[p]
	local n = id and s.nations[id]
	if not n then return end
	if kind == "spawn" and typeof(a) == "number" then
		a = math.floor(a)
		if a >= 1 and a <= s.N and s.phase == "spawn" and not n.spawned then
			Sim.spawn(s, n, a)
		end
	elseif (kind == "build" or kind == "launch") and typeof(a) == "string" and typeof(b) == "number" then
		b = math.floor(b)
		if b < 1 or b > s.N then return end
		local okd
		if kind == "build" then okd = Sim.B[a] and Sim.build(s, id, a, b) else okd = Sim.M[a] and Sim.launch(s, id, a, b) end
		if okd then
			if kind == "build" then Info:FireAllClients(info()) end
		else
			-- tell the player why nothing happened
			local why = "cant"
			if kind == "build" and Sim.B[a] and s.owner[b] == id and n.gold < Sim.price(s, n, a) then why = "noGold"
			elseif kind == "build" and s.owner[b] ~= id then why = "pickOwn"
			elseif kind == "launch" and Sim.M[a] then
				local rdy = false
				for _, x in ipairs(n.silos or {}) do if not x.dead and x.cd <= s.tick then rdy = true end end
				if not rdy then why = "needSilo" elseif n.gold < Sim.M[a].cost then why = "noGold" end
			end
			Fx:FireClient(p, {{"err", why}})
		end
	elseif kind == "attack" and typeof(a) == "number" and typeof(b) == "number" then
		a = math.floor(a)
		if (a == 0 or s.nations[a]) and Sim.attack(s, id, a, math.clamp(b, 0.05, 1)) then
			-- answer the tap now: the first tiles go out to everyone without waiting for the next tick
			Sim.kick(s, id, a)
			local d = encodeDelta()
			if d then for q in pairs(ready) do Delta:FireClient(q, d) end end
		end
	end
end)

Players.PlayerAdded:Connect(addPlayer)
Players.PlayerRemoving:Connect(function(p)
	-- a player who leaves becomes a bot, so the map does not freeze
	local id = nationOf[p]
	if s and id and s.nations[id] then s.nations[id].bot = true; s.nations[id].uid = nil end
	nationOf[p] = nil
	ready[p] = nil
	lastAct[p] = nil
end)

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
			if os.clock() >= phaseEnd then
				Sim.begin(s)
			end
		elseif s.phase == "play" then
			Sim.tick(s)
			if s.phase == "end" then phaseEnd = os.clock() + REST; Info:FireAllClients(info()) end
		elseif s.phase == "end" then
			if os.clock() >= phaseEnd then newRound(); return end
		end
		local d = encodeDelta()
		if d then
			for p in pairs(ready) do Delta:FireClient(p, d) end
		end
		if #s.events > 0 then
			local ev = s.events
			s.events = {}
			for p in pairs(ready) do Fx:FireClient(p, ev) end
		end
	end
	if acc > step * 3 then acc = 0 end
	if infoAcc >= 0.5 then
		infoAcc = 0
		local inf = info()
		for p in pairs(ready) do Info:FireClient(p, inf) end
	end
end)
