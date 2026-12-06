-- A player's saved profile, the daily gift, levels, and the land patterns (the same patterns as the web game).
local Profile = {}

Profile.PATS = {"stripes", "dots", "checker", "grid", "waves", "chevron", "bricks", "stars", "diamonds", "zigzag", "scales", "runes", "arab", "lattice", "crowns"}
Profile.PAT_PRICE = {}
for k, p in ipairs(Profile.PATS) do Profile.PAT_PRICE[p] = 150 + (k - 1) * 50 end

function Profile.fix(d)
	d = type(d) == "table" and d or {}
	d.xp = tonumber(d.xp) or 0
	d.wins = tonumber(d.wins) or 0
	d.games = tonumber(d.games) or 0
	d.coins = tonumber(d.coins) or 0
	d.owned = type(d.owned) == "table" and d.owned or {}
	d.pat = type(d.pat) == "string" and d.pat or ""
	d.day = tonumber(d.day) or 0
	d.streak = tonumber(d.streak) or 0
	return d
end

-- level n needs 500 * n * (n - 1) / 2 experience: 500 for level 2, 1500 for level 3, 3000 for level 4...
function Profile.level(xp)
	local n = 1
	while 500 * n * (n + 1) / 2 <= xp do n = n + 1 end
	return n
end

-- one gift a day (the day turns at midnight Saudi time); a day missed starts the run again
function Profile.daily(d, now)
	local day = math.floor((now + 3 * 3600) / 86400)
	if d.day == day then return 0 end
	if d.day == day - 1 then d.streak = d.streak + 1 else d.streak = 1 end
	d.day = day
	local gift = 50 + 25 * math.min(6, d.streak - 1)
	d.coins = d.coins + gift
	return gift
end

-- whether a land pattern colours tile (x, y)
function Profile.patOn(k, x, y)
	local f, a = math.floor, math.abs
	if k == "stripes" then return (x + y) % 6 < 2
	elseif k == "dots" then return x % 6 < 2 and y % 6 < 2
	elseif k == "checker" then return (f(x / 4) + f(y / 4)) % 2 == 1
	elseif k == "grid" then return x % 7 == 0 or y % 7 == 0
	elseif k == "waves" then return (y + math.floor(2 * math.sin(x / 3) + 0.5)) % 7 < 2
	elseif k == "chevron" then return (y + a(x % 10 - 5)) % 8 < 2
	elseif k == "bricks" then return y % 4 == 0 or (x + (f(y / 4) % 2) * 4) % 8 == 0
	elseif k == "diamonds" then return (a(x % 8 - 4) + a(y % 8 - 4)) == 3
	elseif k == "zigzag" then local m = x % 8; return (y + (m < 4 and m or 7 - m)) % 6 < 2
	elseif k == "stars" then local p, q = x % 9, y % 9; return (p == 4 and q >= 3 and q <= 5) or (q == 4 and p >= 3 and p <= 5)
	elseif k == "scales" then
		local r, c = y % 6, (x + (f(y / 6) % 2) * 3) % 6
		if r == 0 then return c ~= 3 end
		return r < 3 and (c == r or c == 6 - r)
	elseif k == "crowns" then
		local r = f(y / 7)
		local cx, cy = (x + (r % 2 == 1 and 4 or 0)) % 8, y % 7
		if cx < 1 or cx > 5 or cy < 2 or cy > 4 then return false end
		local lx = cx - 1
		if cy == 2 then return lx == 0 or lx == 2 or lx == 4 end
		return true
	elseif k == "arab" then
		local p, q = x % 14 - 7, y % 14 - 7
		local A, B = a(p), a(q)
		return A + B == 5 or (math.max(A, B) == 4 and (p == 0 or q == 0 or A == B)) or (A <= 1 and B <= 1)
	elseif k == "lattice" then
		local p, q = x % 12, y % 12
		return p == q or p == 11 - q or ((p == 5 or p == 6) and (q == 0 or q == 11)) or ((q == 5 or q == 6) and (p == 0 or p == 11))
	elseif k == "runes" then
		local p, q = x % 10, y % 10
		return (p == 2 and q >= 2 and q <= 7) or (q == 2 and p >= 2 and p <= 6) or (p == 6 and q >= 4 and q <= 7) or (q == 7 and p >= 6 and p <= 8)
	end
	return false
end

return Profile
