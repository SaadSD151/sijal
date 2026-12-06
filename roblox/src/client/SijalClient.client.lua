--!native
-- Sijal for Roblox: the player's screen. Draws the map into an EditableImage (only the changed part is re-sent),
-- moves and zooms it, shows the buttons, effects and sounds, and sends taps to the server.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local UIS = game:GetService("UserInputService")
local RunService = game:GetService("RunService")
local AssetService = game:GetService("AssetService")
local GuiService = game:GetService("GuiService")
local StarterGui = game:GetService("StarterGui")
local SoundService = game:GetService("SoundService")
local Debris = game:GetService("Debris")

local Shared = RS:WaitForChild("Sijal")
local Sim = require(Shared:WaitForChild("Sim"))
local MD = require(Shared:WaitForChild("MapData"))
local STR = require(Shared:WaitForChild("Strings"))
local Config = require(Shared:WaitForChild("Config"))
local Profile = require(Shared:WaitForChild("Profile"))
local net = RS:WaitForChild("SijalNet")
local Full, Delta, Info, Act, Fx, Prof = net:WaitForChild("Full"), net:WaitForChild("Delta"), net:WaitForChild("Info"), net:WaitForChild("Act"), net:WaitForChild("Fx"), net:WaitForChild("Prof")

local me = Players.LocalPlayer
pcall(function() StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, false) end)

local W, H, land, ter = Sim.decodeMap(MD)
local N = W * H
local owner = table.create(N, 0)
local nations = {}
local state = {phase = "spawn", left = 0, land = 1, list = {}, builds = {}, allies = {}}
local leftAt = os.clock()
local myId = nil
local myProf = nil
local allyOf = {}
local lang = (string.sub(me.LocaleId or "", 1, 2) == "ar") and "ar" or "en"
local ratio = 0.4
local mode = nil
local muted = false
local function T(k) return STR[lang][k] or k end
local function nm(n) if not n then return "" end return lang == "ar" and n.name or n.nameEn end
local function short(v)
	v = v or 0
	if v >= 1e6 then return string.format("%.1fM", v / 1e6) end
	if v >= 1e3 then return string.format("%.1fK", v / 1e3) end
	return tostring(math.floor(v))
end

-- ── sounds: the web game's effects, all in one uploaded file, each played from its own start ──
local sprite = nil
if Config.SFX_SPRITE ~= 0 then
	sprite = Instance.new("Sound")
	sprite.SoundId = "rbxassetid://" .. Config.SFX_SPRITE
	sprite.Volume = 0.8
	sprite.Parent = SoundService
end
local lastSfx = {}
local function sfx(name)
	if muted or not sprite then return end
	local r = Config.SFX[name]
	if not r then return end
	if lastSfx[name] and os.clock() - lastSfx[name] < 0.08 then return end
	lastSfx[name] = os.clock()
	local s = sprite:Clone()
	s.PlaybackRegionsEnabled = true
	s.PlaybackRegion = NumberRange.new(r[1], r[1] + r[2])
	s.Parent = SoundService
	s:Play()
	Debris:AddItem(s, r[2] + 0.5)
end
local music = {}
local function track(id)
	if id == 0 then return nil end
	local s = Instance.new("Sound")
	s.SoundId = "rbxassetid://" .. id
	s.Looped = true
	s.Volume = 0
	s.Parent = SoundService
	return s
end
music.peace = track(Config.MUSIC_PEACE)
music.war = track(Config.MUSIC_WAR)
music.war2 = track(Config.MUSIC_WAR2)
local playing = nil
local roundNo = 0
local function setMusic(key)
	local s = music[key]
	if key == "war" and roundNo % 2 == 1 and music.war2 then s = music.war2 end
	if s == playing then return end
	if playing then playing:Stop() end
	playing = s
	if s and not muted then s.Volume = 0.3; s:Play() end
end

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
local fxLayer = Instance.new("Frame")
fxLayer.BackgroundTransparency = 1
fxLayer.Size = UDim2.fromScale(1, 1)
fxLayer.Parent = sea

local GOLD = Color3.fromRGB(241, 207, 110)
local function corner(f, r) local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(0, r or 8); c.Parent = f end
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
	f.BackgroundTransparency = 0.15
	f.BorderSizePixel = 0
	f.AutomaticSize = Enum.AutomaticSize.XY
	f.Size = UDim2.fromOffset(0, 0)
	corner(f, 10)
	local p = Instance.new("UIPadding")
	p.PaddingLeft = UDim.new(0, 8); p.PaddingRight = UDim.new(0, 8); p.PaddingTop = UDim.new(0, 6); p.PaddingBottom = UDim.new(0, 6)
	p.Parent = f
	local s = Instance.new("UIStroke"); s.Color = GOLD; s.Transparency = 0.5; s.Thickness = 1.5; s.Parent = f
	f.Parent = parent
	return f
end
local function row(parent, pad)
	local l = Instance.new("UIListLayout")
	l.FillDirection = Enum.FillDirection.Horizontal
	l.VerticalAlignment = Enum.VerticalAlignment.Center
	l.Padding = UDim.new(0, pad or 6)
	l.SortOrder = Enum.SortOrder.LayoutOrder
	l.Parent = parent
	return l
end
local function btn(parent, text, w, h, order)
	local b = Instance.new("TextButton")
	b.Size = UDim2.fromOffset(w, h)
	b.Font = Enum.Font.GothamBold
	b.TextSize = 14
	b.Text = text
	b.TextColor3 = Color3.new(1, 1, 1)
	b.BackgroundColor3 = Color3.fromRGB(40, 52, 72)
	b.BorderSizePixel = 0
	b.AutoButtonColor = true
	b.LayoutOrder = order or 0
	b.RichText = true
	b.TextWrapped = true
	corner(b, 8)
	b.Parent = parent
	b.Activated:Connect(function() sfx("click") end)
	return b
end

-- top: clock and what to do now; under it, short messages
local topBox = panel(gui)
topBox.AnchorPoint = Vector2.new(0.5, 0)
topBox.Position = UDim2.new(0.5, 0, 0, 10)
local topText = mkText(topBox, 22, true)
topText.TextColor3 = Color3.fromRGB(255, 231, 166)
local msgText = mkText(gui, 17, true)
msgText.AnchorPoint = Vector2.new(0.5, 0)
msgText.Position = UDim2.new(0.5, 0, 0, 62)
msgText.RichText = true
msgText.TextYAlignment = Enum.TextYAlignment.Top
local msgs = {}
local function say(txt, col)
	table.insert(msgs, 1, {t = txt, c = col or "#ffffff", u = os.clock() + 2.8})
	if #msgs > 4 then table.remove(msgs) end
end

-- right: the strongest realms
local lbBox = panel(gui)
lbBox.AnchorPoint = Vector2.new(1, 0)
lbBox.Position = UDim2.new(1, -10, 0, 10)
local lbText = mkText(lbBox, 14, false)
lbText.RichText = true
lbText.TextXAlignment = Enum.TextXAlignment.Left

-- bottom bar: my numbers, how much to send, and the actions
local bar = panel(gui)
bar.AnchorPoint = Vector2.new(0.5, 1)
bar.Position = UDim2.new(0.5, 0, 1, -8)
row(bar, 6)
local statText = mkText(bar, 15, true)
statText.LayoutOrder = 0
local ratioBtns = {}
for k, r in ipairs({0.2, 0.4, 0.6, 0.8}) do
	local b = btn(bar, math.floor(r * 100) .. "%", 46, 34, k)
	b.Activated:Connect(function() ratio = r end)
	ratioBtns[r] = b
end
local ACT = {
	{"boat", "⛵"}, {"ally", "🤝"}, {"emo", "😀"}, {"ult", "⚡"}, {"era", "⏫"},
}
local actBtns = {}
for k, a in ipairs(ACT) do
	local b = btn(bar, a[2], a[1] == "era" and 74 or (a[1] == "ult" and 64 or 40), 34, 10 + k)
	b.TextSize = 16
	actBtns[a[1]] = b
end
local profBtn = btn(bar, "👤", 40, 34, 30)
profBtn.TextSize = 16
local muteBtn = btn(bar, "🔊", 40, 34, 31)
muteBtn.TextSize = 16
local langBtn = btn(bar, "EN", 40, 34, 32)
langBtn.TextSize = 16

-- build bar above: buildings, the dome upgrade and missiles (scrolls sideways on small screens)
local ICON = {city = "🏙️", fort = "🏰", port = "⚓", factory = "🏭", coast = "💥", silo = "🚀", dome = "🛡️", mon = "🏛️",
	upgrade = "⬆️", rocket = "💣", nuke = "☢️", doom = "☄️"}
local BKINDS = {"city", "fort", "port", "factory", "coast", "silo", "dome", "upgrade", "mon", "rocket", "nuke", "doom"}
local buildWrap = Instance.new("ScrollingFrame")
buildWrap.AnchorPoint = Vector2.new(0.5, 1)
buildWrap.Position = UDim2.new(0.5, 0, 1, -62)
buildWrap.Size = UDim2.new(0, math.min(12 * 58 + 20, 700), 0, 58)
buildWrap.BackgroundColor3 = Color3.fromRGB(8, 14, 26)
buildWrap.BackgroundTransparency = 0.15
buildWrap.BorderSizePixel = 0
buildWrap.ScrollingDirection = Enum.ScrollingDirection.X
buildWrap.ScrollBarThickness = 3
buildWrap.AutomaticCanvasSize = Enum.AutomaticSize.X
buildWrap.CanvasSize = UDim2.new(0, 0, 0, 0)
corner(buildWrap, 10)
buildWrap.Parent = gui
do
	local p = Instance.new("UIPadding"); p.PaddingLeft = UDim.new(0, 6); p.PaddingRight = UDim.new(0, 6); p.PaddingTop = UDim.new(0, 5); p.Parent = buildWrap
	row(buildWrap, 6)
end
local buildBtns = {}
for k, t in ipairs(BKINDS) do
	local b = btn(buildWrap, ICON[t], 52, 46, k)
	b.TextSize = 12
	b.Activated:Connect(function() if mode == t then mode = nil else mode = t end end)
	buildBtns[t] = b
end
local function screenSmall() return gui.AbsoluteSize.X < 760 end

-- civilization picker (only while choosing a start)
local facBox = panel(gui)
facBox.AnchorPoint = Vector2.new(0.5, 1)
facBox.Position = UDim2.new(0.5, 0, 1, -62)
row(facBox, 6)
local facBtns = {}
local FICON = {hawks = "🦅", bastion = "🏰", merchants = "💰", mariners = "⚓", scholars = "📜", horde = "🐎"}
for k, f in ipairs(Sim.FKEYS) do
	local b = btn(facBox, FICON[f], 96, 46, k)
	b.TextSize = 11
	b.Activated:Connect(function() Act:FireServer("fac", f) end)
	facBtns[f] = b
end

-- emoji picker
local emoBox = panel(gui)
emoBox.AnchorPoint = Vector2.new(0.5, 1)
emoBox.Position = UDim2.new(0.5, 0, 1, -126)
emoBox.Visible = false
do
	local g = Instance.new("UIGridLayout")
	g.CellSize = UDim2.fromOffset(40, 40)
	g.CellPadding = UDim2.fromOffset(4, 4)
	g.FillDirectionMaxCells = 8
	g.SortOrder = Enum.SortOrder.LayoutOrder
	g.Parent = emoBox
end
for k, e in ipairs(Sim.EMO) do
	local b = btn(emoBox, e, 40, 40, k)
	b.TextSize = 22
	b.Activated:Connect(function() Act:FireServer("emo", k); emoBox.Visible = false end)
end

-- middle: the result
local endBox = panel(gui)
endBox.AnchorPoint = Vector2.new(0.5, 0.5)
endBox.Position = UDim2.fromScale(0.5, 0.42)
endBox.Visible = false
local endText = mkText(endBox, 28, true)
endText.TextColor3 = Color3.fromRGB(255, 231, 166)
endText.RichText = true
endText.TextXAlignment = Enum.TextXAlignment.Center

-- a full-screen white flash for the big bombs
local flash = Instance.new("Frame")
flash.Size = UDim2.fromScale(1, 1)
flash.BackgroundColor3 = Color3.new(1, 1, 1)
flash.BackgroundTransparency = 1
flash.BorderSizePixel = 0
flash.ZIndex = 5
flash.Parent = gui
local flashAt, flashPow = -10, 0

-- ── profile window ──
local profWin = panel(gui)
profWin.AnchorPoint = Vector2.new(0.5, 0.5)
profWin.Position = UDim2.fromScale(0.5, 0.5)
profWin.AutomaticSize = Enum.AutomaticSize.None
profWin.Size = UDim2.fromOffset(440, 360)
profWin.Visible = false
profWin.ZIndex = 10
local profScroll = Instance.new("ScrollingFrame")
profScroll.Size = UDim2.new(1, 0, 1, -40)
profScroll.BackgroundTransparency = 1
profScroll.BorderSizePixel = 0
profScroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
profScroll.CanvasSize = UDim2.new()
profScroll.ScrollBarThickness = 4
profScroll.Parent = profWin
do
	local l = Instance.new("UIListLayout"); l.Padding = UDim.new(0, 6); l.SortOrder = Enum.SortOrder.LayoutOrder; l.Parent = profScroll
end
local profClose = btn(profWin, "", 120, 32, 0)
profClose.AnchorPoint = Vector2.new(0.5, 1)
profClose.Position = UDim2.new(0.5, 0, 1, 0)
profClose.Activated:Connect(function() profWin.Visible = false end)

local function clearChildren(f)
	for _, c in ipairs(f:GetChildren()) do if not c:IsA("UIListLayout") then c:Destroy() end end
end
local function drawProfile()
	clearChildren(profScroll)
	profClose.Text = T("close")
	if not myProf then return end
	local d = myProf.data
	local lv = Profile.level(d.xp)
	local need0, need1 = 500 * (lv - 1) * lv / 2, 500 * lv * (lv + 1) / 2
	local head = mkText(profScroll, 18, true)
	head.LayoutOrder = 1
	head.RichText = true
	head.Text = string.format("%s%s\n%s %d  ·  %d/%d XP\n🏆 %s %d   ⚔️ %s %d   🪙 %d %s",
		myProf.vip and "👑 " or "", me.DisplayName, T("level"), lv, d.xp - need0, need1 - need0, T("wins"), d.wins, T("games"), d.games, d.coins, T("coins"))
	if myProf.vipPass ~= 0 then
		local v = btn(profScroll, myProf.vip and T("vipOn") or ("👑 " .. T("vip")), 400, 34, 2)
		v.BackgroundColor3 = Color3.fromRGB(150, 110, 30)
		if not myProf.vip then v.Activated:Connect(function() Act:FireServer("buyVip") end) end
	end
	local pt = mkText(profScroll, 16, true)
	pt.LayoutOrder = 3
	pt.Text = "🎨 " .. T("patterns")
	local grid = Instance.new("Frame")
	grid.BackgroundTransparency = 1
	grid.AutomaticSize = Enum.AutomaticSize.Y
	grid.Size = UDim2.new(1, -8, 0, 0)
	grid.LayoutOrder = 4
	grid.Parent = profScroll
	local g = Instance.new("UIGridLayout"); g.CellSize = UDim2.fromOffset(100, 34); g.CellPadding = UDim2.fromOffset(4, 4); g.SortOrder = Enum.SortOrder.LayoutOrder; g.Parent = grid
	local none = btn(grid, T("none") .. (d.pat == "" and " ✓" or ""), 100, 34, 0)
	none.Activated:Connect(function() Act:FireServer("usePat", "") end)
	for k, p in ipairs(myProf.pats) do
		local owned = table.find(d.owned, p) ~= nil
		local label = p .. (d.pat == p and " ✓" or (owned and "" or ("\n🪙" .. myProf.price[p])))
		local b = btn(grid, label, 100, 34, k)
		b.TextSize = 12
		if d.pat == p then b.BackgroundColor3 = Color3.fromRGB(201, 149, 45) end
		b.Activated:Connect(function() Act:FireServer(owned and "usePat" or "buyPat", p) end)
	end
	if #myProf.top > 0 then
		local tt = mkText(profScroll, 16, true)
		tt.LayoutOrder = 5
		local lines = {"🏆 " .. T("topWins")}
		for k, e in ipairs(myProf.top) do lines[#lines + 1] = k .. ". " .. e.name .. "  " .. e.wins end
		tt.Text = table.concat(lines, "\n")
		tt.TextXAlignment = Enum.TextXAlignment.Left
	end
end
profBtn.Activated:Connect(function() profWin.Visible = not profWin.Visible; if profWin.Visible then drawProfile() end end)

-- first game: how to play
local tutWin = panel(gui)
tutWin.AnchorPoint = Vector2.new(0.5, 0.5)
tutWin.Position = UDim2.fromScale(0.5, 0.45)
tutWin.Visible = false
tutWin.ZIndex = 11
do local l = Instance.new("UIListLayout"); l.Padding = UDim.new(0, 8); l.HorizontalAlignment = Enum.HorizontalAlignment.Center; l.SortOrder = Enum.SortOrder.LayoutOrder; l.Parent = tutWin end
local tutText = mkText(tutWin, 16, true)
tutText.LayoutOrder = 1
tutText.TextWrapped = true
tutText.AutomaticSize = Enum.AutomaticSize.Y
tutText.Size = UDim2.fromOffset(420, 0)
local tutOk = btn(tutWin, "", 140, 36, 2)
tutOk.BackgroundColor3 = Color3.fromRGB(201, 149, 45)
tutOk.Activated:Connect(function() tutWin.Visible = false end)
local tutShown = false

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
	t.Text = STR.ar.noImg .. "\n" .. STR.en.noImg
end

local pix = buffer.create(N * 4)
local rx0, ry0, rx1, ry1 = 1e9, 1e9, -1, -1
-- land colours by terrain, with a little grain
local TCOL = {[2] = {150, 178, 104}, [3] = {92, 136, 76}, [4] = {222, 198, 146}, [5] = {178, 158, 118}, [6] = {136, 126, 120}}
local base = {}
for i = 1, N do
	local x, y = (i - 1) % W, math.floor((i - 1) / W)
	local n = ((x * 73856093 + y * 19349663) % 13) - 6
	if land[i] == 1 then
		local c = TCOL[ter[i]] or TCOL[4]
		base[i] = {c[1] + n, c[2] + n, c[3] + n}
	else
		base[i] = {22 + (n % 3), 54 + (n % 4), 92 + (n % 5)}
	end
end

local function paint(i)
	local o = owner[i]
	local c = base[i]
	local r, g, b = c[1], c[2], c[3]
	local x = (i - 1) % W
	local y = (i - 1 - x) / W
	if o ~= 0 then
		local n = nations[o]
		local nr, ng, nb = 200, 200, 200
		if n then nr, ng, nb = n.r, n.g, n.b end
		local edge = false
		if x > 0 and owner[i - 1] ~= o then edge = true
		elseif x < W - 1 and owner[i + 1] ~= o then edge = true
		elseif i > W and owner[i - W] ~= o then edge = true
		elseif i <= N - W and owner[i + W] ~= o then edge = true end
		if edge then
			r, g, b = nr * 0.55, ng * 0.55, nb * 0.55
			if o == myId then r, g, b = 255, 255, 255
			elseif allyOf[o] then r, g, b = 140, 255, 160 end
		else
			r, g, b = nr * 0.72 + r * 0.28, ng * 0.72 + g * 0.28, nb * 0.72 + b * 0.28
			if n and n.pat and n.pat ~= "" and Profile.patOn(n.pat, x, y) then
				r, g, b = r + (255 - r) * 0.3, g + (255 - g) * 0.3, b + (255 - b) * 0.3
			end
		end
	end
	r = math.clamp(math.floor(r), 0, 255); g = math.clamp(math.floor(g), 0, 255); b = math.clamp(math.floor(b), 0, 255)
	buffer.writeu32(pix, (i - 1) * 4, r + g * 256 + b * 65536 + 4278190080)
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
local function flush()
	if rx1 < rx0 then return end
	local w, h = rx1 - rx0 + 1, ry1 - ry0 + 1
	if w * h > N * 0.6 then
		img:WritePixelsBuffer(Vector2.zero, Vector2.new(W, H), pix)
	else
		local part = buffer.create(w * h * 4)
		for yy = 0, h - 1 do
			buffer.copy(part, yy * w * 4, pix, ((ry0 + yy) * W + rx0) * 4, w * 4)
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
local function sx(x) return ox + (x + 0.5) * z end
local function sy(y) return oy + (y + 0.5) * z end

-- ── effects that follow the map ──
local live = {}
local function dot(size, col)
	local f = Instance.new("Frame")
	f.AnchorPoint = Vector2.new(0.5, 0.5)
	f.Size = UDim2.fromOffset(size, size)
	f.BackgroundColor3 = col
	f.BorderSizePixel = 0
	corner(f, 999)
	f.Parent = fxLayer
	return f
end
local function ring(x, y, r0, r1, col, dur, fill)
	local f = dot(1, col)
	f.BackgroundTransparency = fill and 0.35 or 1
	local st = Instance.new("UIStroke"); st.Color = col; st.Thickness = 3; st.Parent = f
	live[#live + 1] = {kind = "ring", f = f, st = st, x = x, y = y, r0 = r0, r1 = r1, t0 = os.clock(), dur = dur, fill = fill}
end
local boatsLive = {}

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
local lastPhase = nil
Info.OnClientEvent:Connect(function(inf)
	local recolor = false
	state = inf
	leftAt = os.clock()
	local was = myId
	myId = nil
	local fresh = {}
	for _, n in ipairs(inf.list) do
		local old = nations[n.id]
		if not old or old.r ~= n.r or old.g ~= n.g or old.b ~= n.b or old.pat ~= n.pat then recolor = true end
		n.emo = old and old.emo; n.emoUntil = old and old.emoUntil
		fresh[n.id] = n
		if n.uid == me.UserId then myId = n.id end
	end
	nations = fresh
	local newAlly = {}
	for _, p in ipairs(inf.allies or {}) do
		if p[1] == myId then newAlly[p[2]] = true elseif p[2] == myId then newAlly[p[1]] = true end
	end
	for k in pairs(newAlly) do if not allyOf[k] then recolor = true end end
	for k in pairs(allyOf) do if not newAlly[k] then recolor = true end end
	allyOf = newAlly
	if myId ~= was then recolor = true end
	if recolor then paintAll() end
	if inf.phase ~= lastPhase then
		if inf.phase == "spawn" then roundNo = roundNo + 1; setMusic("peace")
		elseif inf.phase == "play" then setMusic("war"); sfx("alert")
		elseif inf.phase == "end" then
			setMusic("peace")
			if inf.over and inf.over.winner == myId then sfx("win") elseif myId then sfx("lose") end
		end
		lastPhase = inf.phase
		mode = nil
	end
end)
Prof.OnClientEvent:Connect(function(p)
	myProf = p
	if profWin.Visible then drawProfile() end
	if not tutShown and p.data.games == 0 then
		tutShown = true
		tutText.Text = T("tut")
		tutOk.Text = T("ok")
		tutWin.Visible = true
	end
end)
Fx.OnClientEvent:Connect(function(list)
	for _, e in ipairs(list) do
		local k = e[1]
		if k == "launch" then
			local big = e[2] ~= "rocket"
			local m = dot(e[2] == "doom" and 14 or (big and 11 or 7), e[2] == "doom" and Color3.fromRGB(190, 60, 255) or (big and Color3.fromRGB(255, 70, 50) or Color3.fromRGB(255, 170, 60)))
			local st = Instance.new("UIStroke"); st.Color = Color3.new(1, 1, 1); st.Thickness = big and 2 or 1; st.Parent = m
			local aim = dot(1, Color3.fromRGB(255, 60, 60))
			aim.BackgroundTransparency = 1
			local ast = Instance.new("UIStroke"); ast.Color = Color3.fromRGB(255, 60, 60); ast.Thickness = 2; ast.Parent = aim
			live[#live + 1] = {kind = "missile", f = m, aim = aim, sx0 = e[3], sy0 = e[4], tx = e[5], ty = e[6], t0 = os.clock(), dur = e[7], r = Sim.M[e[2]].r}
			sfx("launch")
			if e[9] == myId then sfx("siren"); say("⚠️ " .. T(e[2]) .. " ← " .. nm(nations[e[8]]), "#ff6a6a") end
		elseif k == "boom" then
			local big = e[2] ~= "rocket"
			ring(e[3], e[4], 0.5, e[5] * 1.4, big and Color3.fromRGB(255, 120, 40) or Color3.fromRGB(255, 190, 80), big and 1.2 or 0.6, true)
			ring(e[3], e[4], e[5] * 0.5, e[5] * 2.2, Color3.new(1, 1, 1), big and 1 or 0.5, false)
			if big then flashAt = os.clock(); flashPow = e[2] == "doom" and 0.1 or 0.35; sfx("nuke") else sfx("boom") end
		elseif k == "stop" then
			ring(e[5], e[6], 1, e[7], Color3.fromRGB(90, 190, 255), 0.8, false)
			ring(e[3], e[4], 0.5, 4, Color3.fromRGB(150, 220, 255), 0.5, true)
			sfx("boom")
			say(T("stopped"), "#8fd3ff")
		elseif k == "boat" then
			local f = mkText(fxLayer, 18, true)
			f.AnchorPoint = Vector2.new(0.5, 0.5)
			f.Text = "⛵"
			f.TextStrokeTransparency = 1
			boatsLive[e[2]] = {f = f, pts = e[4], t0 = os.clock(), dur = e[5], a = e[3]}
			if e[3] == myId then sfx("boat") end
		elseif k == "land" or k == "sink" then
			local b = boatsLive[e[2]]
			if b then b.f:Destroy(); boatsLive[e[2]] = nil end
			if k == "sink" then ring(e[3], e[4], 0.5, 3, Color3.fromRGB(120, 200, 255), 0.6, true); say(T("sunk"), "#8fd3ff") end
		elseif k == "build" then
			if e[3] == myId then sfx(e[2] == "city" and "city" or "build") end
		elseif k == "capture" then
			if e[2] == myId then sfx("cap") end
		elseif k == "era" then
			if e[2] == myId then sfx("era"); say(T("eraUp") .. " " .. e[3], "#ffd23f") end
		elseif k == "ult" then
			local key = e[2]
			if key == "beam" then ring(e[4], e[5], 0, e[6], Color3.fromRGB(255, 255, 160), 0.9, true)
			elseif key == "tsunami" then ring(e[4], e[5], 1, e[6] * 1.3, Color3.fromRGB(80, 170, 255), 1.2, true) end
			sfx("ult")
			say("⚡ " .. nm(nations[e[3]]) .. ": " .. (STR[lang].ults[key] or key), "#ffd23f")
		elseif k == "fall" then
			local n = nations[e[2]]
			if n then say("💀 " .. nm(n) .. " " .. T("fell"), "#bbbbbb") end
		elseif k == "ally" then
			if e[2] == myId or e[3] == myId then sfx("trade"); say(T("allied"), "#8cff9e") end
		elseif k == "break" then
			if e[2] == myId or e[3] == myId then sfx("err"); say(T("broke"), "#ff8a8a") end
		elseif k == "ask" then
			if e[3] == myId then sfx("alert"); say(nm(nations[e[2]]) .. " " .. T("asks"), "#8cff9e") end
		elseif k == "no" then
			if e[3] == myId then sfx("err"); say(T("refused"), "#ff8a8a") end
		elseif k == "emo" then
			local n = nations[e[2]]
			if n then n.emo = Sim.EMO[e[3]]; n.emoUntil = os.clock() + 3.5 end
		elseif k == "mon" then
			sfx("alert"); say("🏛️ " .. nm(nations[e[2]]) .. " " .. T("monUp"), "#ffd23f")
		elseif k == "gift" then
			sfx("coin"); say("🎁 " .. T("gift") .. ": +" .. e[2] .. " 🪙  (" .. T("day") .. " " .. e[3] .. ")", "#ffd23f")
		elseif k == "reward" then
			sfx("coin"); say(T("reward") .. ": +" .. e[2] .. " XP  +" .. e[3] .. " 🪙", "#ffd23f")
			if e[4] and e[4] > 0 then say(T("lvUp") .. " " .. e[4], "#ffd23f") end
		elseif k == "err" then
			sfx("err"); say(T(e[2]), "#ff8a8a")
		end
	end
end)

-- ── taps, drags, the mouse wheel and pinch ──
local down = nil
local pinching = false
local function screenPos(input)
	local inset = GuiService:GetGuiInset()
	return input.Position.X, input.Position.Y + inset.Y
end
local function tap(px, py)
	local i = tileAt(px, py)
	if not i then return end
	local o = owner[i]
	ring((i - 1) % W, math.floor((i - 1) / W), 0.3, 2.5, (state.phase == "play" and o ~= 0 and o ~= myId) and Color3.fromRGB(255, 90, 90) or Color3.new(1, 1, 1), 0.35, false)
	if state.phase == "spawn" then
		if land[i] == 1 then Act:FireServer("spawn", i) end
		return
	end
	if state.phase ~= "play" or not myId then return end
	local mine = nations[myId]
	if not mine or not mine.alive then return end
	if mode then
		local m = mode
		mode = nil
		if Sim.B[m] then Act:FireServer("build", m, i)
		elseif Sim.M[m] then Act:FireServer("launch", m, i)
		elseif m == "upgrade" then Act:FireServer("upgrade", i)
		elseif m == "boat" then Act:FireServer("boat", i, ratio)
		elseif m == "ult" then Act:FireServer("ult", i)
		elseif m == "ally" then
			if o ~= 0 and o ~= myId then Act:FireServer(allyOf[o] and "unally" or "ally", o) end
		end
		return
	end
	if land[i] ~= 1 or o == myId then return end
	if allyOf[o] then say(T("ally2"), "#8cff9e"); return end
	Act:FireServer("attack", o, ratio)
	sfx("attack")
	if o == 0 then say(T("expand") .. " · " .. math.floor(ratio * 100) .. "%")
	elseif nations[o] then say(T("attack") .. " " .. nm(nations[o]) .. " · " .. math.floor(ratio * 100) .. "%", "#ff9a9a") end
end
for key, b in pairs(actBtns) do
	b.Activated:Connect(function()
		if key == "emo" then emoBox.Visible = not emoBox.Visible; return end
		if key == "era" then Act:FireServer("era"); return end
		if key == "ult" then
			local mine = myId and nations[myId]
			local U = mine and Sim.FAC[mine.fac] and Sim.ULT[Sim.FAC[mine.fac].ult]
			if U and not U.tg then Act:FireServer("ult"); return end
		end
		if mode == key then mode = nil else mode = key end
	end)
end
muteBtn.Activated:Connect(function()
	muted = not muted
	if playing then if muted then playing:Stop() else playing.Volume = 0.3; playing:Play() end end
end)
langBtn.Activated:Connect(function() lang = (lang == "ar") and "en" or "ar"; if profWin.Visible then drawProfile() end end)

UIS.InputBegan:Connect(function(input, processed)
	if processed then return end
	if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
		local x, y = screenPos(input)
		down = {x = x, y = y, lx = x, ly = y, moved = false, input = input}
	end
end)
UIS.InputChanged:Connect(function(input)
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
		zoomAt((points[1].X + points[2].X) / 2, (points[1].Y + points[2].Y) / 2 + inset.Y, scale / pinch0)
		pinch0 = scale
	else
		pinching = false; pinch0 = nil
	end
end)

-- ── every frame ──
local tags, bTags = {}, {}
local lastWrite = 0
local lastSize = Vector2.zero
Act:FireServer("ready")
task.defer(fit)

local function setText(t, s) if t.Text ~= s then t.Text = s end end

RunService.RenderStepped:Connect(function()
	local now = os.clock()
	local v = view()
	if v ~= lastSize then lastSize = v; if lastSize.X > 0 then fit() end end
	if img and dirty and now - lastWrite > 0.08 then
		dirty = false
		lastWrite = now
		flush()
	end
	local mine = myId and nations[myId]

	-- names, troops and emoji over each realm (tribes drawn smaller)
	local seen = {}
	for id, n in pairs(nations) do
		if n.alive and n.tiles > 6 then
			local size = math.clamp(math.sqrt(n.tiles) * z * 0.22, 0, 32)
			if n.minor then size = size * 0.8 end
			if size >= 8.5 then
				local t = tags[id]
				if not t then t = mkText(labels, 14, true); t.AnchorPoint = Vector2.new(0.5, 0.5); t.RichText = true; tags[id] = t end
				t.Visible = true
				t.TextSize = math.max(9, size)
				local pre = ""
				if n.vip then pre = "👑 " end
				if allyOf[id] then pre = pre .. "🤝 " end
				local emo = (n.emoUntil and now < n.emoUntil) and (n.emo .. "\n") or ""
				setText(t, emo .. pre .. nm(n) .. "\n" .. short(n.troops))
				t.Position = UDim2.fromOffset(sx(n.cx), sy(n.cy))
				t.TextColor3 = (id == myId) and Color3.fromRGB(255, 231, 166) or (n.vip and GOLD or Color3.new(1, 1, 1))
				seen[id] = true
			end
		end
	end
	for id, t in pairs(tags) do if not seen[id] then t.Visible = false end end

	-- building icons
	local bl = state.builds or {}
	local bs = math.clamp(z * 3.2, 10, 30)
	for k, b in ipairs(bl) do
		local t = bTags[k]
		if not t then t = mkText(labels, 16, false); t.AnchorPoint = Vector2.new(0.5, 0.5); t.TextStrokeTransparency = 1; bTags[k] = t end
		local i = b[2] - 1
		local ic = ICON[b[1]] or "?"
		if b[1] == "dome" and b[4] and b[4] > 1 then ic = ic .. b[4] end
		setText(t, ic)
		t.TextSize = bs
		t.Position = UDim2.fromOffset(sx(i % W), sy(math.floor(i / W)))
		t.Visible = z * 3.2 >= 7
	end
	for k = #bl + 1, #bTags do bTags[k].Visible = false end

	-- missiles, rings, boats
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
				e.f.Position = UDim2.fromOffset(sx(e.x), sy(e.y))
				e.st.Transparency = k
				if e.fill then e.f.BackgroundTransparency = 0.3 + 0.7 * k end
			else
				local x = e.sx0 + (e.tx - e.sx0) * k
				local y = e.sy0 + (e.ty - e.sy0) * k
				local lift = math.sqrt((e.tx - e.sx0) ^ 2 + (e.ty - e.sy0) ^ 2) * 0.3 * math.sin(math.pi * k)
				e.f.Position = UDim2.fromOffset(sx(x), sy(y - lift))
				local ar = e.r * z * 2 * (1 + 0.15 * math.sin(now * 12))
				e.aim.Size = UDim2.fromOffset(ar, ar)
				e.aim.Position = UDim2.fromOffset(sx(e.tx), sy(e.ty))
			end
			keep[#keep + 1] = e
		end
	end
	live = keep
	for id, b in pairs(boatsLive) do
		local k = (now - b.t0) / math.max(0.1, b.dur)
		if k >= 1.3 or #b.pts == 0 then b.f:Destroy(); boatsLive[id] = nil
		else
			local f = math.clamp(k, 0, 1) * (#b.pts - 1) + 1
			local a, c = b.pts[math.floor(f)], b.pts[math.min(#b.pts, math.floor(f) + 1)]
			local fr = f - math.floor(f)
			local ax, ay = (a - 1) % W, math.floor((a - 1) / W)
			local cx, cy = (c - 1) % W, math.floor((c - 1) / W)
			b.f.Position = UDim2.fromOffset(sx(ax + (cx - ax) * fr), sy(ay + (cy - ay) * fr))
			b.f.TextSize = math.clamp(z * 4, 12, 30)
		end
	end
	flash.BackgroundTransparency = (now - flashAt < 0.6) and math.clamp(flashPow + (now - flashAt) * 1.6, 0, 1) or 1

	-- clock
	local left = math.max(0, (state.left or 0) - (now - leftAt))
	local clock = string.format("%d:%02d", math.floor(left / 60), math.floor(left % 60))
	local top
	if state.phase == "spawn" then
		top = (myId and T("pick") or T("watch")) .. "  ·  " .. T("starts") .. " " .. math.ceil(left)
	elseif state.phase == "play" then
		top = "⏱️ " .. clock
		topText.TextColor3 = left <= 15 and Color3.fromRGB(255, 90, 90) or Color3.fromRGB(255, 231, 166)
		if state.mon then top = top .. "   🏛️ " .. nm(nations[state.mon[1]]) .. " " .. math.ceil(state.mon[2]) end
		if not myId then top = top .. "  ·  " .. T("watch") elseif mine and not mine.alive then top = top .. "  ·  " .. T("dead") end
	else
		top = T("next") .. " " .. math.ceil(left)
	end
	setText(topText, top)

	-- messages under the clock
	local lines = {}
	for k = #msgs, 1, -1 do if msgs[k].u < now then table.remove(msgs, k) end end
	for _, m in ipairs(msgs) do lines[#lines + 1] = string.format('<font color="%s">%s</font>', m.c, m.t) end
	if mode and state.phase == "play" then
		local hint = Sim.B[mode] and T("pickOwn") or (mode == "upgrade" and T("pickDome")) or (mode == "boat" and T("pickCoast")) or (mode == "ally" and T("pickRealm")) or T("pickTarget")
		local name = T(mode)
		if mode == "ult" and mine and Sim.FAC[mine.fac] then name = STR[lang].ults[Sim.FAC[mine.fac].ult] or name end
		table.insert(lines, 1, '<font color="#ffd23f">' .. name .. " · " .. hint .. "</font>")
	end
	setText(msgText, table.concat(lines, "\n"))

	-- bottom bar
	local inPlay = state.phase == "play" and mine ~= nil and mine.alive
	if mine and mine.alive then
		setText(statText, string.format("⚔️ %s  💰 %s  🗺️ %.1f%%  %s %d", short(mine.troops), short(mine.gold), mine.tiles / math.max(1, state.land) * 100, T("era"), mine.era or 1))
	else
		setText(statText, T("title"))
	end
	for r, b in pairs(ratioBtns) do
		b.BackgroundColor3 = (r == ratio) and Color3.fromRGB(201, 149, 45) or Color3.fromRGB(40, 52, 72)
		b.Visible = state.phase ~= "end"
	end
	for key, b in pairs(actBtns) do
		b.Visible = inPlay
		b.BackgroundColor3 = (mode == key) and Color3.fromRGB(201, 149, 45) or Color3.fromRGB(40, 52, 72)
	end
	if mine then
		local ep = Sim.eprice(mine)
		setText(actBtns.era, ep and ("⏫ " .. short(ep)) or "⏫ ✓")
		local left3 = Sim.ULT_MAX - (mine.ultN or 0)
		if left3 <= 0 then setText(actBtns.ult, "⚡ ✗")
		elseif (mine.ultIn or 0) > 0 and (mine.ultN or 0) > 0 then setText(actBtns.ult, "⚡ " .. math.ceil(mine.ultIn))
		else setText(actBtns.ult, "⚡ ×" .. left3) end
		actBtns.ult.TextTransparency = (left3 <= 0) and 0.5 or 0
	end
	setText(muteBtn, muted and "🔇" or "🔊")
	setText(langBtn, T("lang"))

	-- build bar: price, era lock, greyed out when gold is short
	buildWrap.Visible = inPlay
	if inPlay then
		local have = {}
		for _, b in ipairs(bl) do if b[3] == myId then have[b[1]] = (have[b[1]] or 0) + 1 end end
		local F = Sim.FAC[mine.fac] or {}
		for _, t in ipairs(BKINDS) do
			local b = buildBtns[t]
			local price, era
			if Sim.B[t] then price = math.floor(Sim.B[t].cost * Sim.B[t].mul ^ (have[t] or 0) * ((t == "port" and F.port) or 1)); era = Sim.B[t].era
			elseif Sim.M[t] then price = Sim.mprice(mine, t); era = Sim.M[t].era
			else price = 1200; era = 3 end
			local locked = (mine.era or 1) < era
			setText(b, locked and (ICON[t] .. "\n🔒" .. era) or (ICON[t] .. "\n" .. short(price)))
			local can = not locked and (mine.gold or 0) >= price
			b.BackgroundColor3 = (mode == t) and Color3.fromRGB(201, 149, 45) or (can and Color3.fromRGB(40, 52, 72) or Color3.fromRGB(24, 28, 36))
			b.TextTransparency = can and 0 or 0.45
		end
	end
	-- civilization picker
	facBox.Visible = state.phase == "spawn" and myId ~= nil
	if facBox.Visible then
		for f, b in pairs(facBtns) do
			setText(b, FICON[f] .. "\n" .. (STR[lang].facs[f] or f))
			b.BackgroundColor3 = (mine and mine.fac == f) and Color3.fromRGB(201, 149, 45) or Color3.fromRGB(40, 52, 72)
		end
	end
	if not inPlay then emoBox.Visible = false end

	-- the strongest six
	local L = {}
	for _, n in pairs(nations) do if n.alive and n.tiles > 0 and not n.minor then L[#L + 1] = n end end
	table.sort(L, function(a, b) return a.tiles > b.tiles end)
	local lb = {"<b>" .. T("top") .. "</b>"}
	for k = 1, math.min(screenSmall() and 4 or 6, #L) do
		local n = L[k]
		local line = string.format('<font color="#%02x%02x%02x">■</font> %s%s  %.1f%%', n.r, n.g, n.b, n.vip and "👑" or "", nm(n), n.tiles / math.max(1, state.land) * 100)
		if n.id == myId then line = "<b>" .. line .. "</b>" end
		lb[#lb + 1] = line
	end
	setText(lbText, table.concat(lb, "\n"))

	-- the result
	if state.phase == "end" and state.over then
		local w = nations[state.over.winner]
		endBox.Visible = true
		local why = state.over.why == "mon" and ("\n🏛️ " .. T("monWin")) or ""
		if w and w.id == myId then setText(endText, T("won") .. why)
		elseif w then setText(endText, T("winner") .. " " .. nm(w) .. why)
		else setText(endText, "") end
	else
		endBox.Visible = false
	end
end)
