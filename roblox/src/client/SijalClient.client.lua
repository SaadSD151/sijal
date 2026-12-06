--!native
-- Sijal for Roblox: the player's screen. Draws the map into an EditableImage, moves and zooms it,
-- and sends taps to the server (pick a start, attack the realm you tap, expand into free land).
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local UIS = game:GetService("UserInputService")
local RunService = game:GetService("RunService")
local AssetService = game:GetService("AssetService")
local GuiService = game:GetService("GuiService")
local StarterGui = game:GetService("StarterGui")

local Shared = RS:WaitForChild("Sijal")
local Sim = require(Shared:WaitForChild("Sim"))
local MD = require(Shared:WaitForChild("MapData"))
local STR = require(Shared:WaitForChild("Strings"))
local net = RS:WaitForChild("SijalNet")
local Full, Delta, Info, Act, Fx = net:WaitForChild("Full"), net:WaitForChild("Delta"), net:WaitForChild("Info"), net:WaitForChild("Act"), net:WaitForChild("Fx")

local me = Players.LocalPlayer
pcall(function() StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, false) end)

local W, H, land = Sim.decodeMap(MD)
local N = W * H
local owner = table.create(N, 0)
local nations = {}       -- id -> info from the server
local state = {phase = "spawn", left = 0, land = 1, list = {}}
local leftAt = os.clock()
local myId = nil
local lang = (string.sub(me.LocaleId or "", 1, 2) == "ar") and "ar" or "en"
local ratio = 0.4
local function T(k) return STR[lang][k] or k end

-- ── the screen ──
local gui = Instance.new("ScreenGui")
gui.Name = "Sijal"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Parent = me:WaitForChild("PlayerGui")

local sea = Instance.new("Frame")
sea.Size = UDim2.fromScale(1, 1)
sea.BackgroundColor3 = Color3.fromRGB(18, 44, 78)
sea.BorderSizePixel = 0
sea.ClipsDescendants = true
sea.Parent = gui

local mapImg = Instance.new("ImageLabel")
mapImg.BackgroundTransparency = 1
mapImg.ResampleMode = Enum.ResamplerMode.Pixelated
mapImg.Parent = sea

local labels = Instance.new("Frame")
labels.BackgroundTransparency = 1
labels.Size = UDim2.fromScale(1, 1)
labels.Parent = sea

local function mkText(parent, size, bold)
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.TextColor3 = Color3.new(1, 1, 1)
	t.TextStrokeTransparency = 0.35
	t.Font = bold and Enum.Font.GothamBold or Enum.Font.Gotham
	t.TextSize = size
	t.AutomaticSize = Enum.AutomaticSize.XY
	t.Size = UDim2.fromOffset(0, 0)
	t.Parent = parent
	return t
end

local function panel(parent)
	local f = Instance.new("Frame")
	f.BackgroundColor3 = Color3.fromRGB(8, 14, 26)
	f.BackgroundTransparency = 0.2
	f.BorderSizePixel = 0
	f.AutomaticSize = Enum.AutomaticSize.XY
	f.Size = UDim2.fromOffset(0, 0)
	local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(0, 10); c.Parent = f
	local p = Instance.new("UIPadding")
	p.PaddingLeft = UDim.new(0, 10); p.PaddingRight = UDim.new(0, 10); p.PaddingTop = UDim.new(0, 6); p.PaddingBottom = UDim.new(0, 6)
	p.Parent = f
	local s = Instance.new("UIStroke"); s.Color = Color3.fromRGB(241, 207, 110); s.Transparency = 0.5; s.Thickness = 1.5; s.Parent = f
	f.Parent = parent
	return f
end

-- top: the clock and what to do now
local topBox = panel(gui)
topBox.AnchorPoint = Vector2.new(0.5, 0)
topBox.Position = UDim2.new(0.5, 0, 0, 44)
local topText = mkText(topBox, 22, true)
topText.TextColor3 = Color3.fromRGB(255, 231, 166)

-- right: the strongest realms
local lbBox = panel(gui)
lbBox.AnchorPoint = Vector2.new(1, 0)
lbBox.Position = UDim2.new(1, -10, 0, 44)
local lbText = mkText(lbBox, 15, false)
lbText.RichText = true
lbText.TextXAlignment = Enum.TextXAlignment.Left

-- bottom: my troops and land, and how many troops each tap sends
local bar = panel(gui)
bar.AnchorPoint = Vector2.new(0.5, 1)
bar.Position = UDim2.new(0.5, 0, 1, -12)
local barList = Instance.new("UIListLayout")
barList.FillDirection = Enum.FillDirection.Horizontal
barList.VerticalAlignment = Enum.VerticalAlignment.Center
barList.Padding = UDim.new(0, 8)
barList.SortOrder = Enum.SortOrder.LayoutOrder
barList.Parent = bar
local statText = mkText(bar, 17, true)
statText.LayoutOrder = 0
local ratioBtns = {}
for k, r in ipairs({0.2, 0.4, 0.6, 0.8}) do
	local b = Instance.new("TextButton")
	b.Size = UDim2.fromOffset(54, 34)
	b.Font = Enum.Font.GothamBold
	b.TextSize = 16
	b.Text = math.floor(r * 100) .. "%"
	b.TextColor3 = Color3.new(1, 1, 1)
	b.BorderSizePixel = 0
	b.LayoutOrder = k
	local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(0, 8); c.Parent = b
	b.Parent = bar
	b.Activated:Connect(function() ratio = r end)
	ratioBtns[r] = b
end

-- language, at the end of the bottom bar (the top left belongs to Roblox's own buttons)
local langBtn = Instance.new("TextButton")
langBtn.Size = UDim2.fromOffset(44, 34)
langBtn.Font = Enum.Font.GothamBold
langBtn.TextSize = 18
langBtn.TextColor3 = Color3.new(1, 1, 1)
langBtn.BackgroundColor3 = Color3.fromRGB(40, 52, 72)
langBtn.BorderSizePixel = 0
langBtn.LayoutOrder = 9
do local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(0, 8); c.Parent = langBtn end
langBtn.Parent = bar
langBtn.Activated:Connect(function() lang = (lang == "ar") and "en" or "ar" end)

-- above the bottom bar: build and fire. Tap a button, then tap the map
local ICON = {city = "🏙️", fort = "🏰", silo = "🚀", dome = "🛡️", rocket = "💣", nuke = "☢️"}
local KINDS = {"city", "fort", "silo", "dome", "rocket", "nuke"}
local mode = nil
local buildBar = panel(gui)
buildBar.AnchorPoint = Vector2.new(0.5, 1)
buildBar.Position = UDim2.new(0.5, 0, 1, -66)
do
	local l = Instance.new("UIListLayout")
	l.FillDirection = Enum.FillDirection.Horizontal
	l.Padding = UDim.new(0, 6)
	l.SortOrder = Enum.SortOrder.LayoutOrder
	l.Parent = buildBar
end
local buildBtns = {}
for k, t in ipairs(KINDS) do
	local b = Instance.new("TextButton")
	b.Size = UDim2.fromOffset(62, 46)
	b.Font = Enum.Font.GothamBold
	b.TextSize = 13
	b.TextColor3 = Color3.new(1, 1, 1)
	b.BorderSizePixel = 0
	b.LayoutOrder = k
	b.RichText = true
	local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(0, 8); c.Parent = b
	b.Parent = buildBar
	b.Activated:Connect(function()
		if mode == t then mode = nil; return end
		mode = t
	end)
	buildBtns[t] = b
end

-- middle: the result
local endBox = panel(gui)
endBox.AnchorPoint = Vector2.new(0.5, 0.5)
endBox.Position = UDim2.fromScale(0.5, 0.42)
endBox.Visible = false
local endText = mkText(endBox, 30, true)
endText.TextColor3 = Color3.fromRGB(255, 231, 166)

-- a short line under the clock after a tap
local toast = mkText(gui, 18, true)
toast.AnchorPoint = Vector2.new(0.5, 0)
toast.Position = UDim2.new(0.5, 0, 0, 92)
toast.Text = ""
local toastUntil = 0
local function say(txt) toast.Text = txt; toastUntil = os.clock() + 1.6 end

-- ── the picture of the map ──
local img = nil
local ok = pcall(function()
	img = AssetService:CreateEditableImage({Size = Vector2.new(W, H)})
	mapImg.ImageContent = Content.fromObject(img)
end)
if not ok or not img then
	local t = mkText(gui, 22, true)
	t.AnchorPoint = Vector2.new(0.5, 0.5)
	t.Position = UDim2.fromScale(0.5, 0.5)
	t.Text = T("noImg")
end

local pix = buffer.create(N * 4)
local rx0, ry0, rx1, ry1 = 1e9, 1e9, -1, -1
-- the colour of free land: sand, a little greener in the north, with grain
local base = {}
for i = 1, N do
	local x, y = (i - 1) % W, math.floor((i - 1) / W)
	local n = ((x * 73856093 + y * 19349663) % 17) - 8
	local north = math.max(0, 1 - y / (H * 0.35))
	if land[i] == 1 then
		base[i] = {math.floor(214 - 60 * north + n), math.floor(192 - 10 * north + n), math.floor(140 - 30 * north + n)}
	else
		base[i] = {22 + (n % 3), 54 + (n % 4), 92 + (n % 5)}
	end
end

local function paint(i)
	local o = owner[i]
	local c = base[i]
	local r, g, b = c[1], c[2], c[3]
	if o ~= 0 then
		local n = nations[o]
		local nr, ng, nb = 200, 200, 200
		if n then nr, ng, nb = n.r, n.g, n.b end
		-- the edge of a realm is drawn darker, the inside lets the land show through a little
		local x = (i - 1) % W
		local edge = false
		if x > 0 and owner[i - 1] ~= o then edge = true
		elseif x < W - 1 and owner[i + 1] ~= o then edge = true
		elseif i > W and owner[i - W] ~= o then edge = true
		elseif i <= N - W and owner[i + W] ~= o then edge = true end
		if edge then
			r, g, b = nr * 0.55, ng * 0.55, nb * 0.55
		else
			r, g, b = nr * 0.72 + r * 0.28, ng * 0.72 + g * 0.28, nb * 0.72 + b * 0.28
		end
		if o == myId and edge then r, g, b = 255, 255, 255 end
	end
	r = math.clamp(math.floor(r), 0, 255); g = math.clamp(math.floor(g), 0, 255); b = math.clamp(math.floor(b), 0, 255)
	buffer.writeu32(pix, (i - 1) * 4, r + g * 256 + b * 65536 + 4278190080)
	-- remember the box that changed, so only that part is sent to the picture
	local x, y = (i - 1) % W, math.floor((i - 1) / W)
	if x < rx0 then rx0 = x end
	if x > rx1 then rx1 = x end
	if y < ry0 then ry0 = y end
	if y > ry1 then ry1 = y end
end

local dirty = true
local function paintAll()
	for i = 1, N do paint(i) end
	dirty = true
end
-- send what changed to the picture: the changed box only, or the whole map if most of it changed
local function flush()
	if rx1 < rx0 then return end
	local w, h = rx1 - rx0 + 1, ry1 - ry0 + 1
	if w * h > N * 0.6 then
		img:WritePixelsBuffer(Vector2.zero, Vector2.new(W, H), pix)
	else
		local part = buffer.create(w * h * 4)
		for y = 0, h - 1 do
			buffer.copy(part, y * w * 4, pix, ((ry0 + y) * W + rx0) * 4, w * 4)
		end
		img:WritePixelsBuffer(Vector2.new(rx0, ry0), Vector2.new(w, h), part)
	end
	rx0, ry0, rx1, ry1 = 1e9, 1e9, -1, -1
end
local function touch(i)
	paint(i)
	local x = (i - 1) % W
	if x > 0 then paint(i - 1) end
	if x < W - 1 then paint(i + 1) end
	if i > W then paint(i - W) end
	if i <= N - W then paint(i + W) end
	dirty = true
end

-- ── camera: zoom (screen pixels per tile) and where tile (0,0) sits on screen ──
local z, ox, oy = 2, 0, 0
local function view() return sea.AbsoluteSize end
local function clampView()
	local v = view()
	local minZ = math.min(v.X / W, v.Y / H)
	z = math.clamp(z, minZ, 40)
	local mw, mh = W * z, H * z
	if mw <= v.X then ox = (v.X - mw) / 2 else ox = math.clamp(ox, v.X - mw, 0) end
	if mh <= v.Y then oy = (v.Y - mh) / 2 else oy = math.clamp(oy, v.Y - mh, 0) end
	mapImg.Position = UDim2.fromOffset(ox, oy)
	mapImg.Size = UDim2.fromOffset(W * z, H * z)
end
local function fit()
	local v = view()
	z = math.max(v.X / W, v.Y / H) * 0.98
	ox = (v.X - W * z) / 2
	oy = (v.Y - H * z) / 2
	clampView()
end
local function zoomAt(px, py, f)
	local nz = math.clamp(z * f, 0.5, 40)
	ox = px - (px - ox) * nz / z
	oy = py - (py - oy) * nz / z
	z = nz
	clampView()
end
local function tileAt(px, py)
	local x, y = math.floor((px - ox) / z), math.floor((py - oy) / z)
	if x < 0 or y < 0 or x >= W or y >= H then return nil end
	return y * W + x + 1
end

-- ── server messages ──
Full.OnClientEvent:Connect(function(b)
	for i = 1, N do owner[i] = buffer.readu8(b, i - 1) end
	paintAll()
end)
Delta.OnClientEvent:Connect(function(b)
	local n = buffer.len(b) / 5
	for k = 0, n - 1 do
		local i = buffer.readu32(b, k * 5) + 1
		owner[i] = buffer.readu8(b, k * 5 + 4)
		touch(i)
	end
end)
Info.OnClientEvent:Connect(function(inf)
	local recolor = false
	state = inf
	leftAt = os.clock()
	local was = myId
	myId = nil
	local fresh = {}
	for _, n in ipairs(inf.list) do
		local old = nations[n.id]
		if not old or old.r ~= n.r or old.g ~= n.g or old.b ~= n.b then recolor = true end
		fresh[n.id] = n
		if n.uid == me.UserId then myId = n.id end
	end
	nations = fresh
	if myId ~= was then recolor = true end
	if recolor then paintAll() end
end)

-- ── taps, drags, the mouse wheel and pinch ──
local down = nil         -- {pos, moved}
local pinching = false
local function screenPos(input)
	local inset = GuiService:GetGuiInset()
	return input.Position.X, input.Position.Y + inset.Y
end
-- a ring where the finger landed, so a tap feels answered at once
local function ripple(px, py, col)
	local f = Instance.new("Frame")
	f.AnchorPoint = Vector2.new(0.5, 0.5)
	f.Position = UDim2.fromOffset(px, py)
	f.Size = UDim2.fromOffset(10, 10)
	f.BackgroundTransparency = 1
	local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(1, 0); c.Parent = f
	local st = Instance.new("UIStroke"); st.Color = col or Color3.new(1, 1, 1); st.Thickness = 3; st.Parent = f
	f.Parent = gui
	local t0 = os.clock()
	local conn
	conn = RunService.RenderStepped:Connect(function()
		local k = (os.clock() - t0) / 0.35
		if k >= 1 then conn:Disconnect(); f:Destroy(); return end
		local r = 10 + 50 * k
		f.Size = UDim2.fromOffset(r, r)
		st.Transparency = k
	end)
end
local function tap(px, py)
	local i = tileAt(px, py)
	if i and land[i] == 1 then ripple(px, py, (state.phase == "play" and owner[i] ~= 0 and owner[i] ~= myId) and Color3.fromRGB(255, 90, 90) or Color3.new(1, 1, 1)) end
	if not i or land[i] ~= 1 then return end
	if state.phase == "spawn" then
		Act:FireServer("spawn", i)
	elseif state.phase == "play" and myId and mode then
		if Sim.B[mode] then Act:FireServer("build", mode, i) else Act:FireServer("launch", mode, i) end
		mode = nil
	elseif state.phase == "play" and myId then
		local o = owner[i]
		if o == myId then return end
		Act:FireServer("attack", o, ratio)
		local n = nations[o]
		if o == 0 then say(T("expand") .. " · " .. math.floor(ratio * 100) .. "%")
		elseif n then say(T("attack") .. " " .. (lang == "ar" and n.name or n.nameEn) .. " · " .. math.floor(ratio * 100) .. "%") end
	end
end
UIS.InputBegan:Connect(function(input, processed)
	if processed then return end
	if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
		local x, y = screenPos(input)
		down = {x = x, y = y, lx = x, ly = y, moved = false, input = input}
	end
end)
UIS.InputChanged:Connect(function(input, processed)
	if input.UserInputType == Enum.UserInputType.MouseWheel then
		local x, y = screenPos(input)
		zoomAt(x, y, input.Position.Z > 0 and 1.18 or 1 / 1.18)
	elseif down and not pinching and (input.UserInputType == Enum.UserInputType.MouseMovement or input == down.input) then
		local x, y = screenPos(input)
		if math.abs(x - down.x) + math.abs(y - down.y) > 8 then down.moved = true end
		if down.moved then
			ox = ox + (x - down.lx)
			oy = oy + (y - down.ly)
			clampView()
		end
		down.lx, down.ly = x, y
	end
end)
UIS.InputEnded:Connect(function(input)
	if down and (input.UserInputType == Enum.UserInputType.MouseButton1 or input == down.input) then
		if not down.moved and not pinching then tap(down.x, down.y) end
		down = nil
	end
end)
local pinch0 = nil
UIS.TouchPinch:Connect(function(points, scale, _, st)
	if st == Enum.UserInputState.Begin then
		pinching = true; pinch0 = scale; if down then down.moved = true end
	elseif st == Enum.UserInputState.Change and pinch0 and points[1] and points[2] then
		local inset = GuiService:GetGuiInset()
		local cx = (points[1].X + points[2].X) / 2
		local cy = (points[1].Y + points[2].Y) / 2 + inset.Y
		zoomAt(cx, cy, scale / pinch0)
		pinch0 = scale
	else
		pinching = false; pinch0 = nil
	end
end)

-- ── effects: missiles in the air, blasts, the dome stopping a missile ──
local fxLayer = Instance.new("Frame")
fxLayer.BackgroundTransparency = 1
fxLayer.Size = UDim2.fromScale(1, 1)
fxLayer.Parent = sea
local flash = Instance.new("Frame")
flash.Size = UDim2.fromScale(1, 1)
flash.BackgroundColor3 = Color3.new(1, 1, 1)
flash.BackgroundTransparency = 1
flash.BorderSizePixel = 0
flash.ZIndex = 5
flash.Parent = gui
local flashAt = -10
local live = {}          -- things that follow the map: {kind, x, y, ...}
local function dot(size, col)
	local f = Instance.new("Frame")
	f.AnchorPoint = Vector2.new(0.5, 0.5)
	f.Size = UDim2.fromOffset(size, size)
	f.BackgroundColor3 = col
	f.BorderSizePixel = 0
	local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(1, 0); c.Parent = f
	f.Parent = fxLayer
	return f
end
local function ring(x, y, r0, r1, col, dur, fill)
	local f = dot(1, col)
	f.BackgroundTransparency = fill and 0.35 or 1
	local st = Instance.new("UIStroke"); st.Color = col; st.Thickness = 3; st.Parent = f
	live[#live + 1] = {kind = "ring", f = f, st = st, x = x, y = y, r0 = r0, r1 = r1, t0 = os.clock(), dur = dur, fill = fill}
end
Fx.OnClientEvent:Connect(function(list)
	for _, e in ipairs(list) do
		local k = e[1]
		if k == "launch" then
			local nuke = e[2] == "nuke"
			local m = dot(nuke and 11 or 7, nuke and Color3.fromRGB(255, 70, 50) or Color3.fromRGB(255, 170, 60))
			local st = Instance.new("UIStroke"); st.Color = Color3.new(1, 1, 1); st.Thickness = nuke and 2 or 1; st.Parent = m
			local aim = dot(1, Color3.fromRGB(255, 60, 60))
			aim.BackgroundTransparency = 1
			local ast = Instance.new("UIStroke"); ast.Color = Color3.fromRGB(255, 60, 60); ast.Thickness = 2; ast.Parent = aim
			live[#live + 1] = {kind = "missile", f = m, aim = aim, aimSt = ast, sx = e[3], sy = e[4], tx = e[5], ty = e[6], t0 = os.clock(), dur = e[7], r = (Sim.M[e[2]] or Sim.M.rocket).r}
			if e[8] == myId then say(T(e[2])) end
		elseif k == "boom" then
			local nuke = e[2] == "nuke"
			ring(e[3], e[4], 0.5, e[5] * 1.4, nuke and Color3.fromRGB(255, 120, 40) or Color3.fromRGB(255, 190, 80), nuke and 1.1 or 0.6, true)
			ring(e[3], e[4], e[5] * 0.5, e[5] * 2.2, Color3.new(1, 1, 1), nuke and 0.9 or 0.5, false)
			if nuke then flashAt = os.clock() end
		elseif k == "stop" then
			ring(e[5], e[6], 1, Sim.B.dome.r, Color3.fromRGB(90, 190, 255), 0.7, false)
			ring(e[3], e[4], 0.5, 4, Color3.fromRGB(150, 220, 255), 0.5, true)
		elseif k == "err" then
			say(T(e[2]))
		end
	end
end)

-- building icons
local bTags = {}
local function drawBuilds()
	local list = state.builds or {}
	for k, b in ipairs(list) do
		local t = bTags[k]
		if not t then t = mkText(labels, 16, false); t.AnchorPoint = Vector2.new(0.5, 0.5); t.TextStrokeTransparency = 1; bTags[k] = t end
		local i = b[2] - 1
		local x, y = i % W, math.floor(i / W)
		t.Text = ICON[b[1]] or "?"
		t.TextSize = math.clamp(z * 3.4, 10, 30)
		t.Position = UDim2.fromOffset(ox + (x + 0.5) * z, oy + (y + 0.5) * z)
		t.Visible = z * 3.4 >= 7
	end
	for k = #list + 1, #bTags do bTags[k].Visible = false end
end

-- ── every frame: the picture, the names, the clock ──
local tags = {}
local function short(v)
	if v >= 1e6 then return string.format("%.1fM", v / 1e6) end
	if v >= 1e3 then return string.format("%.1fK", v / 1e3) end
	return tostring(math.floor(v))
end
local lastWrite = 0
local lastSize = Vector2.zero

Act:FireServer("ready")
task.defer(fit)

RunService.RenderStepped:Connect(function()
	local v = view()
	if v ~= lastSize then lastSize = v; if lastSize.X > 0 then fit() end end
	if img and dirty and os.clock() - lastWrite > 0.08 then
		dirty = false
		lastWrite = os.clock()
		flush()
	end

	-- names and troops over each realm
	local seen = {}
	for id, n in pairs(nations) do
		if n.alive and n.tiles > 8 then
			local t = tags[id]
			if not t then t = mkText(labels, 14, true); t.AnchorPoint = Vector2.new(0.5, 0.5); tags[id] = t end
			local size = math.clamp(math.sqrt(n.tiles) * z * 0.22, 0, 34)
			t.Visible = size >= 9
			t.TextSize = math.max(9, size)
			local txt = (lang == "ar" and n.name or n.nameEn) .. "\n" .. short(n.troops)
			if t.Text ~= txt then t.Text = txt end
			t.Position = UDim2.fromOffset(ox + (n.cx + 0.5) * z, oy + (n.cy + 0.5) * z)
			t.TextColor3 = (id == myId) and Color3.fromRGB(255, 231, 166) or Color3.new(1, 1, 1)
			seen[id] = true
		end
	end
	for id, t in pairs(tags) do if not seen[id] then t.Visible = false end end

	-- effects follow the map
	local now = os.clock()
	local keep = {}
	for _, e in ipairs(live) do
		local k = (now - e.t0) / e.dur
		if k >= 1 then
			e.f:Destroy()
			if e.aim then e.aim:Destroy() end
		else
			if e.kind == "ring" then
				local r = (e.r0 + (e.r1 - e.r0) * k) * z * 2
				e.f.Size = UDim2.fromOffset(r, r)
				e.f.Position = UDim2.fromOffset(ox + (e.x + 0.5) * z, oy + (e.y + 0.5) * z)
				e.st.Transparency = k
				if e.fill then e.f.BackgroundTransparency = 0.3 + 0.7 * k end
			else
				-- an arc from the silo to the target
				local x = e.sx + (e.tx - e.sx) * k
				local y = e.sy + (e.ty - e.sy) * k
				local lift = math.sqrt((e.tx - e.sx) ^ 2 + (e.ty - e.sy) ^ 2) * 0.3 * math.sin(math.pi * k)
				e.f.Position = UDim2.fromOffset(ox + (x + 0.5) * z, oy + (y + 0.5 - lift) * z)
				local ar = e.r * z * 2 * (1 + 0.15 * math.sin(now * 12))
				e.aim.Size = UDim2.fromOffset(ar, ar)
				e.aim.Position = UDim2.fromOffset(ox + (e.tx + 0.5) * z, oy + (e.ty + 0.5) * z)
			end
			keep[#keep + 1] = e
		end
	end
	live = keep
	flash.BackgroundTransparency = math.clamp(0.35 + (now - flashAt) * 1.6, 0.35, 1)
	if now - flashAt > 0.5 then flash.BackgroundTransparency = 1 end
	drawBuilds()

	-- the clock and the message under it
	local left = math.max(0, (state.left or 0) - (os.clock() - leftAt))
	local mm, ss = math.floor(left / 60), math.floor(left % 60)
	local clock = string.format("%d:%02d", mm, ss)
	local mine = myId and nations[myId]
	if state.phase == "spawn" then
		topText.Text = (myId and T("pick") or T("watch")) .. "  ·  " .. T("starts") .. " " .. math.ceil(left)
	elseif state.phase == "play" then
		topText.Text = "⏱️ " .. clock
		if left <= 15 then topText.TextColor3 = Color3.fromRGB(255, 90, 90) else topText.TextColor3 = Color3.fromRGB(255, 231, 166) end
	else
		topText.Text = T("next") .. " " .. math.ceil(left)
	end
	if state.phase == "play" and not myId then topText.Text = topText.Text .. "  ·  " .. T("watch") end
	if state.phase == "play" and mine and not mine.alive then topText.Text = topText.Text .. "  ·  " .. T("dead") end

	-- my troops and land
	if mine and mine.alive then
		statText.Text = "⚔️ " .. short(mine.troops) .. "   💰 " .. short(mine.gold or 0) .. "   🗺️ " .. string.format("%.1f%%", mine.tiles / math.max(1, state.land) * 100)
	else
		statText.Text = T("title")
	end
	for r, b in pairs(ratioBtns) do
		b.BackgroundColor3 = (r == ratio) and Color3.fromRGB(201, 149, 45) or Color3.fromRGB(40, 52, 72)
	end
	for _, b in pairs(ratioBtns) do b.Visible = state.phase ~= "end" end

	-- build buttons: price, greyed out when there is not enough gold, gold edge on the chosen one
	buildBar.Visible = state.phase == "play" and mine ~= nil and mine.alive
	if buildBar.Visible then
		local have = {}
		for _, b in ipairs(state.builds or {}) do if b[3] == myId then have[b[1]] = (have[b[1]] or 0) + 1 end end
		for _, t in ipairs(KINDS) do
			local price = Sim.B[t] and math.floor(Sim.B[t].cost * Sim.B[t].mul ^ (have[t] or 0)) or Sim.M[t].cost
			local b = buildBtns[t]
			b.Text = ICON[t] .. "\n" .. short(price)
			local can = (mine.gold or 0) >= price
			b.BackgroundColor3 = (mode == t) and Color3.fromRGB(201, 149, 45) or (can and Color3.fromRGB(40, 52, 72) or Color3.fromRGB(24, 28, 36))
			b.TextTransparency = can and 0 or 0.45
		end
		if mode and os.clock() >= toastUntil then
			toast.Text = T(mode) .. " · " .. (Sim.B[mode] and T("pickOwn") or T("pickTarget"))
		end
	else
		mode = nil
	end

	-- the strongest five
	local L = {}
	for _, n in pairs(nations) do if n.alive and n.tiles > 0 then L[#L + 1] = n end end
	table.sort(L, function(a, b) return a.tiles > b.tiles end)
	local lines = {"<b>" .. T("top") .. "</b>"}
	for k = 1, math.min(5, #L) do
		local n = L[k]
		local nm = (lang == "ar" and n.name or n.nameEn)
		local hex = string.format("#%02x%02x%02x", n.r, n.g, n.b)
		local line = string.format('<font color="%s">■</font> %s  %.1f%%', hex, nm, n.tiles / math.max(1, state.land) * 100)
		if n.id == myId then line = "<b>" .. line .. "</b>" end
		lines[#lines + 1] = line
	end
	lbText.Text = table.concat(lines, "\n")

	-- the result
	if state.phase == "end" and state.over then
		local w = nations[state.over.winner]
		endBox.Visible = true
		if w and w.id == myId then endText.Text = T("won")
		elseif w then endText.Text = T("winner") .. " " .. (lang == "ar" and w.name or w.nameEn)
		else endText.Text = "" end
	else
		endBox.Visible = false
	end

	langBtn.Text = T("lang")
	toast.Visible = os.clock() < toastUntil or (mode ~= nil and buildBar.Visible)
end)
