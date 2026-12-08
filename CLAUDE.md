# here

Simon's personal site and work space (/work, owner only). SvelteKit app in `site/`, hosting site `here-2026` in `p5-firebase-eebc1`. Live: https://here-2026.web.app. Branch `main`.

- Ship every site change in the same turn: commit, push, then `cd site && npm run deploy` (hosting only). Tree clean and `HEAD` = `origin/main` before the upload; never force-push.
- **Never reload Simon's here tabs after a deploy.** He writes in /work, and a reload wiped a post on 8 December 2026. Say that a new version is out instead.
- Firebase rules (`here_*`) live only in `personal-assistant/infra/firebase-rules/`. Never deploy rules from here.
- `/work/system` is built from personal-assistant with `cd site && npm run system`.
