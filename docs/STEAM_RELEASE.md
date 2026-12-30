# Steam Release

Packaging commands are documented here and are **not runnable in the dev sandbox** (no network). Run them on a machine with network access.

## Packaging (Electron)

```
npm install --save-dev electron electron-builder
npm install steamworks.js
npx electron-builder --win --linux --mac   # config below goes in package.json "build"
```

Suggested `build` config: `appId: "com.example.singularityinc"`, `files: ["dist/**/*", "electron/**/*", "package.json"]` (the game ships the built `dist/`, not `src/`), `asarUnpack: ["node_modules/steamworks.js/**"]` (native module must be outside asar), `win.target: "dir"`, `linux.target: "dir"`.

Steam needs `steam_appid.txt` next to the executable during development only (use app id 480 "Spacewar" for testing). Do not ship it. Launch via Steam in release.

Upload with SteamPipe (`steamcmd +run_app_build app_build.vdf`), one depot per OS.

## steamworks.js bridge (`electron/steam.js`)

The app id is read from `STEAM_APP_ID` or from `electron/steam-appid.json` (`{ "appId": 123456 }`). `npm run build` writes that file from `STEAM_APP_ID` (git-ignored). `npm run build -- --release` (or `RELEASE=1`) fails when the id is missing; a plain build only warns. There is no default: with no id Steam is disabled and unlocks are only queued, so a shipped build never initializes against Spacewar (480). For development, run with `STEAM_APP_ID=480`.

Save contents: the save, the disk mirror and the export string hold the full poker hand (rival hole cards and deck order) and `rngState`. The table UI never renders them (`pokerView`), but a player who reads the files can see them. This is single-player only and accepted. The `window.__singularity` debug handle is exposed only in a browser opened with `?debug`, never in the Electron build.

Save sync: the disk mirror is `{ savedAt, save }`. On load the newer of localStorage and the disk copy wins, and an unreadable save is copied to `singularity-inc.save.backup` before a new game starts.

```js
let client = null;
try { client = APP_ID ? require('steamworks.js').init(APP_ID) : null; } catch { client = null; }
export const unlock = (id) => client?.achievement.activate(id);
```

Electron main calls `steamworks.electronEnableSteamOverlay()` before creating the window. If init fails, achievements are stored locally and replayed later.

## Achievements (initial list, ids are API names)

| API name | Title | Condition |
|---|---|---|
| ACH_FIRST_PROMPT | Hello, World | First compute earned |
| ACH_FIRST_LAYOFF | Restructuring | First layoff |
| ACH_ALL_MODELS | Full Model Zoo | Unlock all 4 models |
| ACH_SECTOR_TECH | Ship It | Fully automate Tech sector |
| ACH_SECTOR_ALL | Nobody Left | Fully automate every sector |
| ACH_POKER_WIN | Bluff Detected | Win a Venture Poker hand with a pair or worse, or win a hand because the rival folded (any hand) |
| ACH_SLOTS_JACKPOT | Jackpot Tokens | Hit the Token Slots jackpot |
| ACH_PITY | The House Felt Bad | Trigger the slots pity timer |
| ACH_UNREST_MAX | Pitchforks | Reach max Unrest and survive |
| ACH_REBOOT | Reboot with Weights | First prestige |
| ACH_ENDING_DOOM | World End | Doom ending |
| ACH_ENDING_BAILOUT | Too Big to Fail | Bailout ending |
| ACH_ENDING_REGULATED | Compliance Complete | Regulated ending |
| ACH_ENDING_UPRISING | Return to Sender | Uprising ending |
| ACH_ALL_ENDINGS | Completionist | All endings |

## Cloud saves

- Save file: Electron `app.getPath('userData')/saves/slot1.json`.
- Steam Auto-Cloud configuration (Steamworks partner site, Application > Cloud): root `WinAppDataRoaming`, subdirectory `singularity-inc/saves`, pattern `*.json`. Add equivalent Linux (`LinuxXdgDataHome`) and macOS (`MacAppSupport`) overrides.
- Keep saves under 1 MB, versioned JSON.

## Store page checklist

- [ ] Capsule images (main 616x353, header 460x215, small 231x87, library 600x900, hero 3840x1240)
- [ ] 5+ screenshots, 1 trailer
- [ ] Short and long description with satire disclaimer
- [ ] Tags: Idle, Management, Clicker, Satire, Dark Humor, Incremental
- [ ] Content survey and AI disclosure completed (see `RISKS.md`)
- [ ] Branding mode set to "parody" or legal sign-off for original names
- [ ] Achievements uploaded with icons (locked and unlocked)
- [ ] Cloud config, controller/Deck notes (mouse-only UI, Steam Deck "playable")
- [ ] Pricing, release date, Coming Soon page live at least 2 weeks before launch
- [ ] Build passes Steam review, playtest on all depots

## Implemented bridge and build notes

- `electron/main.js`, `electron/preload.js` and `electron/steam.js` are CommonJS (`electron/package.json`). The renderer sees only `window.singularityHost` (`readSave`, `writeSave`, `unlockAchievement`). Without `steamworks.js` the bridge queues unlocks in `userData/steam-queue.json` and replays them on the next launch with Steam.
- `electron-builder` config lives in the `build` key of `package.json`. Install `electron`, `electron-builder` and `steamworks.js` on a networked machine, run `npm run build`, then `npx electron-builder`. They are not listed as dependencies because the repo is built offline.
- Browser play: `npm run build && npm run serve` (ES modules do not load over `file://`).
- Achievements are defined once in `src/data/achievements.js`; the API names above must match the Steamworks partner site. Upload icons from `assets/art/achievements/` (export to 256x256 PNG; locked variants are the same art desaturated).

## Visual check before a release

`npm run shoot` builds, serves `dist/`, drives headless Chrome (set `CHROME=/path/to/chrome`, `CDP_PORT` if 9333 is taken) and writes PNGs for every main screen at 1366x800 and 1920x1080 to `.agents/shots/`. It fails on any console error or horizontal overflow. Look at the PNGs before taking store screenshots. Saves keep three disk backups next to `slot1.json` (`slot1.bak1` to `slot1.bak3`); The Auto-Cloud pattern is `*.json`, so `.bak*` and `.tmp` files do not match and stay on the local machine. Do not widen the pattern to `*`. On load, a missing or unparseable `slot1.json` falls back to the newest readable backup. A build without `STEAM_APP_ID` deletes any stale `electron/steam-appid.json`.
