# Handover: what a new session needs to know about Sijal

The site is «سِجال — حرب المدن» at sijalwar.com. The GitHub repo is `SaadSD151/sijal`. Read `CLAUDE.md` first; its rules always apply.

## How the code is laid out
| Path | What it holds |
|---|---|
| `src/core.js` | Constants, the `HOST` / `CG` switch for the CrazyGames copy, `CG_BLOCK` (the actions removed in CrazyGames), `ASSET()` |
| `src/game.js` | The simulation (lockstep: it must stay deterministic, the same on every player) |
| `src/render.js` | Drawing the map, buildings and effects |
| `src/ui.js` | Screens, menus, account, owner panel, sound and music, the CrazyGames SDK setup (`cgBoot`, `cgSync`) |
| `src/net.js` | Online play: friend rooms over PeerJS, public rooms over WebSocket to the worker, the CrazyGames rooms (`cgRoom`, `cgInvite`, `cgMulti`) |
| `src/i18n.js` | All text in Arabic and English, plus `LOG` ("What's new") |
| `src/realmaps.js` | The real-world maps |
| `src/style.css` | Styles |
| `worker/index.js` | Cloudflare Worker: public online rooms (Durable Object), PayPal, short links, the `/api/*` routes. It deploys on push. |
| `firebase-rules.json` | Database rules. The owner pastes them by hand in the Firebase console. |
| `build.js` | Builds everything into `dist/` |
| `tools/en-check.js` | Checks that the English game shows no Arabic. It also reads text drawn on canvases and inside pictures. |
| `docs/plan-2026-12.md` | **The approved features to build next, in order** |

## Build and publish
- `node build.js` writes `dist/site` (the website), `dist/crazygames/index.html` and `dist/sijal-crazygames.zip`.
- Commit `src` and `dist` together. **A push to `main` publishes the site and the worker.**
- Before handing over a zip, serve both copies on localhost and run:
  ```bash
  node tools/en-check.js http://localhost:8771/ --cg
  node tools/en-check.js http://localhost:8772/
  ```
  The first is `dist/crazygames`, the second is `dist/site`. Both must say "no Arabic text" and "no page errors".
- Add a line to "What's new" (`LOG` in `src/i18n.js`): one entry per day, Saudi time.

## The CrazyGames copy
- It is the same code with `window.SIJAL_HOST='cg'`, which `build.js` sets for that copy. One code base, so every fix reaches both copies.
- What `build.js` does for it:
  - fonts, music and how-to pictures are inlined as data URIs (their site could not load them otherwise)
  - adds the CrazyGames SDK v3 script
  - ships only `index.html` and `icon.png` in the zip
- What is different in it:
  - English first; bot and city names from many countries, Latin letters only
  - no store, purchases, our own accounts, links out or contact form (`CG_BLOCK`)
  - no "What's new" popup
  - the replay mark is "Sijal: War of Cities" with no site address
- What it does through the SDK:
  - saves to their data module and follows their mute setting
  - has its own leaderboard (`lbcg`) and an account page linked to the CrazyGames account
  - calls `gameplayStart` at the spawn map, because their load time is counted until then
- Rooms: `updateRoom` (joinable while waiting, closed in battle, reopened after a rematch), the invite button and link, joining from an invite, instant multiplayer opens a private room, `leftRoom`.
- Online games still run on sijalwar.com's servers. The room version ends in `cg` (`PUB_VER`).

## TikTok clips (`marketing/clips/`)

**Hooks:** every new clip opens with one of the owner's 7 hooks in `marketing/hooks.md` (important). The outro says "ابحث عن «سجال» وتلقاها", not "link in bio".

| Step | Command |
|---|---|
| 1. Film the story from the real game | `node record.js <story> <rawdir>` |
| 2. Captions, flashes, shake, outro | `node compose.js <story> <rawdir> <outdir>` |
| 3. The composed score | `node music.js <outdir>/marks.json score.wav` |
| 4. Sound effects mixed onto the score | `node fx.js <outdir>/marks.json score.wav fx.wav` |
| 5. Mix and encode | `loudnorm` to -14 LUFS, then ffmpeg to `marketing/video/*.mp4` |

The owner's standards:
- a shocking number on the first frame
- a story with pain, then a payoff
- every caption on screen for at least 2 seconds
- real sound effects (launches, siren, blasts, building)
- a composed score that follows the story
- a spotlight on what matters, and name tags on the map
- a steady camera
- check every shot before sending

The online stories are `onuke`, `oduo`, `oquad`, `ofall` and `oback`. The last clip (`oback`, «comeback from one city») has mistakes the owner has not listed yet. Ask them which.

## Owner's preferences
- Answer in Saudi Arabic, short and clear.
- **Do not change familiar sounds** (attack, build, boat) without asking. They were restored once after a change.
- Their email is private. Never paste keys or secrets in chat.
- Do not copy OpenFront code (it is AGPL).
- Do not send the owner's voice recordings to outside services.
- They care about usage: keep outputs short, open few images, use one session per task.

## Added in December 2026 (plan steps 1-7)
- 5-minute battle: `opt.rush` (`RUSH_*` in `src/core.js`); public room kind `q` every 3 minutes.
- Share your battle: `repShare` / `repVert` in `src/ui.js` (site only).
- Ranked + weekly tournament: the public room (`GameRoom` in `worker/index.js`) collects `out` / `end` reports from the clients, then writes `rk/<uid>` (`rkcg/<CrazyGames id>`) and `tw/<week>/<uid>` (`twcg`). The week key is the day number of its Saturday, Saudi time (`weekOf`).
- Invites: `/api/invite`, `/api/inv-me`; counts in `invites/<uid>` and `invcg/<id>`.
- Saudi occasions: `OCC` in `src/ui.js`; owner settings in `occ/<id>` (owner panel tab "Occasions").
- Menu: phone tab bar (`mtabs`), banner slot, daily gift (`drBox`), "More" sheet, settings tabs.

## Still open
- The owner must paste the new `firebase-rules.json` (it adds `rk`, `rkcg`, `tw`, `twcg`, `invites`, `invcg`, `invd`, `invdcg`, `occ`). Until then ranked, the tournament board, invites and occasion settings cannot be read.
- The owner must paste the latest `firebase-rules.json` into Firebase. It has `lbcg` (the CrazyGames leaderboard) and `sug` (players' messages in the owner panel).
- A friend should test a private CrazyGames room through the invite link.
- Postponed: the night battle, team wars (2v2 / 3v3), moving the simulation to a Web Worker, and the menu redesign. The menu ideas are in the plan.
