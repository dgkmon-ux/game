# Risks

## 1. Trademark and naming of real AI models

The game features units named Claude, Codex, Grok, and Gemini. These are product names owned by real companies (Anthropic, OpenAI, xAI, Google). Risks:

- Steam store page or trailer takedown if a rights holder objects.
- Implied endorsement or disparagement. The game is satire, and some content is unflattering.
- Parody and nominative fair use depend on jurisdiction and are not guaranteed defenses.

Mitigations:

- All display names come from `src/data/branding.js`. It exports `BRANDING_MODE` (`"original"` or `"parody"`) and a table mapping internal ids to names and flavor text. Parody names (for example Claude to "Claudette", Codex to "Codec", Grok to "Grokk", Gemini to "Gemina") are filled in and can be enabled with one flag before release.
- Recommended ship plan: build and test with original names for the mandatory feature set, then ship the Steam build with `BRANDING_MODE = "parody"` unless written permission or legal review says otherwise. Internal ids never change, so saves stay compatible.
- No logos, trade dress, or real UI of those products. Original art and color only.
- Obtain legal advice before release. This document is not legal advice.

## 2. Real persons

No real people (executives, researchers, politicians) appear by name or likeness. Corporate characters are fictional (for example "CEO Chad Synergy"). Events must not reference identifiable real individuals.

## 3. Satire and content disclaimers

- Title screen and store page state: "This is a work of satire and fiction. Any resemblance to real companies, products, or persons is for parody. No endorsement is implied."
- Layoffs are depicted as comedic and abstract, with no depiction of real tragedies. The game's tone mocks corporate behavior, and ending text should make the player the target of the joke.

## 4. Steam requirements

- **Content survey**: complete it honestly. Expect mild entries for simulated gambling themes. Real-money gambling is absent and must stay absent: Token Slots and Venture Poker use in-game currency only, with no purchase path for that currency.
- **AI disclosure**: Steam requires developers to disclose AI-generated content used in the game or marketing (pre-generated assets) and live-generated content. As of this writing, all game text and art must be reviewed and disclosed accordingly in the store page AI section. Record the provenance of every asset in `docs/ASSET_LOG.md` when assets are added.
- Age rating questionnaire (IARC style) for the store page.
- Do not use microtransactions tied to the gambling mechanics.

## 5. Technical risks

- Electron bundle size and memory use. See `ENGINE_DECISION.md`.
- steamworks.js must degrade gracefully when Steam is not running (the game runs as a plain Electron app, and achievements are queued).
- Balance risk: idle games stall easily. The `npm run sim` report guards pacing (4 to 6 hours for a first run).
- Save compatibility: every save has a `version` and a migration path.
