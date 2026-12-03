# Sijal — notes for working on this repo

- Build before committing: `node build.js` (writes `dist/`), then commit `src/` and `dist/` together. Pushing to `main` publishes the site.
- "What's new" (`LOG` in `src/i18n.js`): one update per day. If today's date already has an entry, add the new lines to it instead of adding a new version. "Today" is Saudi time (UTC+3): anything done after midnight in Saudi Arabia (21:00 UTC) goes under the next day. The game also groups entries by date when showing them.
- Keep phone-only layout changes under `.mob` and computer-only ones under `#app:not(.mob)`.
- The owner (saadsd) speaks Saudi Arabic; answer in it, short and clear.
- CrazyGames copy: `node build.js` also writes `dist/crazygames/` and `dist/sijal-crazygames.zip` (window.SIJAL_HOST='cg': English first, no accounts/store/links out). The English game must never show Arabic: before handing over a new zip, serve `dist/crazygames` (and `dist/site`) on localhost and run `node tools/en-check.js http://localhost:PORT/`; it must say "no Arabic text".
- To read a PDF, Word, Excel or PowerPoint file, convert it first with `markitdown <file>` (installed by the environment setup script); it costs far fewer tokens than reading the file directly.
