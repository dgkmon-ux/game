# Engine Decision

Decision: **Web tech (HTML, CSS, JavaScript ES modules) packaged with Electron and steamworks.js.**
Runner-up: **Godot 4**.

## Comparison

| Criterion | Godot 4 | Unity | Web + Electron |
|---|---|---|---|
| Testability in this sandbox | Not installed, cannot be downloaded (network blocked). Headless tests impossible here. | Not installed, cannot be downloaded. Editor is required for most builds. | Node 24 is installed. Simulation runs and tests run headless with `node --test`. |
| Steam integration | GodotSteam (community GDExtension), well maintained | Steamworks.NET or Facepunch.Steamworks, mature | steamworks.js (achievements, cloud, overlay), used by shipped Electron games |
| Iteration speed | Fast editor, scene reload | Slow domain reloads, heavy editor | Edit a file, refresh. Pure logic reruns in milliseconds |
| Binary size | About 40 to 70 MB export | About 60 to 150 MB | About 150 to 200 MB (bundled Chromium). Large, but acceptable for a 2D idle game |
| Licensing | MIT, no royalties | Personal/Pro tiers, runtime fee policy has changed before | MIT (Electron, steamworks.js). Requires the Steamworks SDK redistributable under Valve's terms |
| UI work for an idle game | Control nodes, decent | uGUI or UI Toolkit, verbose | HTML/CSS is the best fit for dense number-and-panel UIs |
| Save format | Custom | Custom | JSON, trivial to test and version |

## Rationale

1. The primary constraint is verification. Idle games are mostly math, so the economy, unlock tree, RNG, and endings must be unit tested and balance-simulated. Only the Web option can do that here.
2. Zero dependencies. The core uses only the JavaScript standard library and Node built-ins. No `npm install` is needed to test.
3. Proven path. Several idle and incremental games ship on Steam as Electron apps with steamworks.js.
4. The UI is panels, tables, and buttons, which is what the DOM is good at.

## Costs accepted

- Larger install size than Godot.
- Higher idle memory use. Mitigation: throttle rendering to 4 updates per second and run the simulation on fixed ticks.
- Electron packaging cannot be executed in this sandbox. It is documented in `STEAM_RELEASE.md` and must be run on a machine with network access.

## Porting path

The core in `src/core` has no DOM, no Node-only APIs, and no wall-clock reads (time and randomness are injected). It can be ported to GDScript or C# by translating the state shape, the tick function, and the data tables in `src/data`. Data tables are plain JSON-like objects, so they can be exported to Godot resources. If the Electron memory footprint or review feedback becomes a problem, Godot 4 is the fallback.
