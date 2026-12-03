# GymTracker

Track gym visits and exercises with workout and rest timers. Android app plus web version, with accounts and sync to your own server.

**Status:** U0 Foundation built (app skeleton, local store, server skeleton, Pi scripts, workflows). No workout features yet. Start with `CLAUDE.md`, then `docs/inception/lifecycle.md` (decision log, units) and the newest file in `docs/handover/`.

| Path | Content |
|---|---|
| `app/` | Expo (React Native, TypeScript) app for Android and web: four tabs, local SQLite store with migrations |
| `server/` | Python sync server (standard library, SQLite): sign-in and sync endpoints |
| `deploy/` | Install, check, backup and restore scripts and systemd units for the Pi |
| `tests/` | Server tests (the app's tests are in `app/tests/`) |
| `docs/` | `SETUP.md`, inception docs (decisions, mocks, unit briefs), handovers |
| `.github/workflows/` | `ci.yml` (tests) and `android.yml` (debug APK as a GitHub release) |

## Tests

```bash
python3 -m unittest discover -s tests -v
cd app && npm ci && npm run typecheck && npm test
```

See `docs/SETUP.md` to run the app, install the APK and install the server on the Pi.
