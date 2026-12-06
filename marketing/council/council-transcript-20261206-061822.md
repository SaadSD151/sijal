# LLM Council — Sijal on Roblox (convened 2026-12-06)

## Original question (owner, verbatim)
بعد ما تخلص اللعبة اسأل المجلس وخلهم يقيمون اللعبة وكيف اسوق لها على تيك توك وكيف نظام اللعبة هل كويس او لا وهل فيه اضافات مقترحة نضيفها على نسخة روبلوكس

## Framed question
A solo Saudi indie developer (Arabic speaker, no budget) made "Sijal", an Arabic-first .io territory strategy game. It is live on the web and was just fully ported to Roblox.
- **Core loop:**
  - A flat 2D map of the Arab world (380x205 tiles).
  - 15 s to pick one of 6 civilizations (each with a special power, 3 uses) and a start tile.
  - Then a 5-minute war against about 26 bots, 40 tribes and other players on one server. Players who join mid-match watch until the next round.
- **Actions:** tap to expand or attack; 20–80% troop buttons.
- **Systems:**
  - Gold and 8 building types.
  - 4 eras.
  - Rocket, nuke and doomsday missiles.
  - Boats, alliances and emojis.
- **Win conditions:** 80% of the land, the most land at time-out, or holding the monument for 60 s.
- **Meta:** levels, coins, a daily streak, land patterns, a top-10 board, a VIP gamepass (2x) and coin products.
- **Competitors:** RoWorld (6.6K CCU, 178M visits) and WarFront (1.1K CCU).
- **Background:** the idea came from Arab streamers playing RoWorld. CrazyGames rejected the web version.
- **TikTok so far:** curiosity hooks (e.g. "What happens if 4 nukes hit the same city?") and the outro "search for سجال".

Questions:
1. Is the system good for Roblox?
2. How should it be marketed on TikTok?
3. What Roblox-specific additions should it get (social, monetization, retention)?

## Advisor responses

### The Contrarian
- The fatal flaw may be moderation, not marketing:
  - Real-world nukes land on real Arab cities, and some borders are contested.
  - This runs into Roblox's real-world conflict policy and the age rating.
  - The "4 nukes" hook could get clips suppressed.
- Roblox is blocked in several countries in the region.
- "Search for سجال" probably goes nowhere; use a Latin name and a direct link.
- At low player counts, one server means a bot game. Joining mid-match and waiting up to 5 minutes is the worst possible first session; make joining instant.
- Ask why CrazyGames rejected the game.
- Monetization is weak because flat patterns have low show-off value.
- Don't add features. Get about 50 real players and measure where they drop off.
- Why would a RoWorld player switch?

### The First Principles Thinker
- The real question: how does a game with zero players get its first sessions and keep them long enough for Roblox's recommendation system (playtime, D1, concurrency)?
- Streamers are the true channel:
  - A streamer server mode where the streamer gets a crown and a bounty ("destroy the streamer").
  - Free VIP for streamers.
  - DM 30 mid-size streamers.
  - Cut TikToks from their streams.
- Don't add features blind. Read the analytics for 2 weeks.
- A flat port hides "being seen", which is what Roblox players pay for:
  - Avatar heads on capitals.
  - A win screen built for screenshots.
  - Visible cosmetics: capital skins and missile trails.

### The Expansionist
- The undervalued identity: Arabs fighting over their own map, in their own language.
- **Rivalry:**
  - Country/city teams.
  - A cross-server nations leaderboard.
  - Clans tied to Roblox Groups.
- **TikTok:** a weekly "Nation War results" video.
- **Streamers:** a streamer-vs-viewers mode.
- **Events:** Ramadan, Eid and National Day.
- **Cosmetics:** identity items (flags, calligraphy, dynasty skins) are worth more than 2x boosts.
- **UGC:** patterns made by players, with revenue share.
- **Spin-offs:** the same engine can run Turkish, Persian and South Asian maps.

### The Outsider
- **Discovery:** you can't find it with Arabic-keyboard search. Add a Latin name.
- **First look:** a flat map looks like a website on Roblox. Show land eating land and a nuke in under 2 s.
- **Onboarding:** the first 15 s would make a newcomer quit. Give first-timers a default civ, a tile near weak tribes and a "tap here" arrow.
- **Focus:** there are too many systems. Make the nuke the hook.
- **Positioning:** say "The war of the Arab world, in your language".
- **Bots:** be honest about them.
- **Hooks:** answer the question on screen in second 1.

### The Executor
- **Launch as-is.** Bots solve empty servers.
- **Week plan:**
  - Day 1: thumbnail.
  - Day 2: SocialService invite with a 50-coin reward.
  - Day 3: private servers.
  - Day 4: a weekly free pattern or a battle pass.
- **TikTok:** say "link in bio" and post 2 clips a day for 30 days, made from real sped-up matches with a voice reacting.
- **Streamers:** DM 20 small and mid-size streamers with a private server and 1000 coins.
- **Not yet:** clans, new civs, new modes.
- **Watch D1:** below 15%, fix onboarding; above 20%, push distribution.

## Peer reviews
All five reviewers chose **B (Contrarian)** as the strongest, with E (First Principles) second. All five named **D (Expansionist)** as the biggest blind spot: a lot of scope for a game with zero players, and the country-vs-country rivalry makes the political and moderation risk worse. A's "nuke on a recognizable city" thumbnail carries the same risk.

What all five advisors missed:
- **Arabic on phones:** does Arabic text render correctly (right-to-left, joined letters) in Roblox on phones?
- **Mobile UI:** is the UI cramped on cheap Android phones, and does the frame rate hold up?
- **Paid discovery:** Roblox Sponsored ads are cheap and buy the first data.
- **Maturity label:** the content maturity questionnaire, given that the audience is mostly under 13.
- **Matchmaking:** fill one server with real players before opening others.
- **Getting paid:** check DevEx eligibility for a Saudi developer, and whether Saudi teens can easily buy Robux.
- **The web version:** use its existing data, and use it as a landing page or funnel.
- **"Link in bio":** it needs 1,000 TikTok followers.
- **A moat:** RoWorld could add an Arab map.

Anonymization map: A → Executor, B → Contrarian, C → Outsider, D → Expansionist, E → First Principles.

## Chairman's synthesis
See the HTML report, same timestamp. The full text is below.

### Follow-up round: web vs Roblox (owner asked mid-session)
- **The Contrarian:**
  - Put all effort into Roblox. The web version is the better product but stranded with no discovery.
  - Freeze the web as a showcase, not a funnel, since every switch between platforms leaks players.
  - Port sharing, then friend invites, then ranked.
- **The Executor:**
  - Roblox gets the effort. The web is "one brand, two doors": a landing page with a big "Play on Roblox" button, and the browser game still under it.
  - Port invites, then occasions, then ranked, then the tournament. The web gets one bug-fix pass a month.
- **The Expansionist:**
  - Roblox gets the effort.
  - The web serves as the TikTok demo (no install) and a tool for streamers.
  - Share the identity, patterns and events across both. The tournament becomes the Roblox "Nation War" season.
- **The Outsider:**
  - Roblox gets the effort. The web is the demo and trailer.
  - Use one name with a Latin spelling.
  - Don't port ranked or the tournament until strangers finish matches and come back.
- **The First Principles Thinker:**
  - Roblox gets the effort. The web is the test lab: try features there and port only the winners.
  - The two reach different audiences, so make them one brand, not a funnel.
  - Keep one-tap sharing to make clips.

## Chairman's synthesis (Arabic, as given to the owner)
See council-report-20261206-061822.html. The text is the same.
