# Procedural camp verification

The current region-travel and random-local interface is covered by the [open-world verification record](open-world.md). The record below documents the earlier single-clearing implementation and its historical screenshots.

Verified locally on 2026-09-27 with Node 26.5, pnpm 12.6 and Chromium 147.

## Acceptance checks

| Check | Result |
| --- | --- |
| Production build; client, server and tooling TypeScript | Pass (`pnpm check`) |
| Generator and persistence regressions | 7 passing tests; 100-seed connectivity sweep |
| Additional independent generator review | 10,000 seeds checked; no unreachable objectives reported |
| Original production assets | 40 PNGs; alpha and strip dimensions verified |
| Frozen lockfile installation | Pass (`pnpm install --frozen-lockfile`) |
| Dependency audit | No known vulnerabilities (`pnpm audit`) |
| Latest direct dependencies | No outdated packages reported by the registry check |
| Whitespace | Pass (`git diff --check`) |
| Browser errors on fresh load | None |

Browser checks covered 375×812, 768×1024, 1280×900 and 1920×1080. The live world loaded with three saved companions, eight sparks and three landmarks. Click-to-walk reached its selected tile, and collecting a spark updated both the HUD and stored progress. A reroll reset objectives while retaining the companion IDs, one pointer handler and four backend subscriptions.

Map and Help close with Escape and restore opener focus. At 375px, chat fits within the viewport, and New clearing is disabled while chat or recruitment is open. Recruitment exposes four distinct new character looks. No live provider messages were sent and no saved agents were created or deleted during verification.

Independent reviews found and verified fixes for custom home persistence, malformed-storage seed links, agent status after reroll, mobile chat positioning, rerolling during recruitment, and modal focus restoration.

## Screenshots

- [Original desktop](before-desktop.png) — 1280×577.
- [Procedural desktop](after-desktop.png) — 1280×900, seed 105.
- [Procedural phone](after-mobile.png) — 375×812, seed 73491.

The desktop captures use different heights; use them to inspect the overall change, not as a pixel-diff baseline.

## Artwork and implementation

The original atlases are [woodland objects](../../assets/source/woodland-objects.png) and [woodland characters](../../assets/source/woodland-characters.png). Exact built-in image generation prompts are in [prompts.json](../../assets/source/prompts.json). The [asset and generation guide](../assets-and-world.md) documents reproducible extraction, animation packing, seed behavior and persistence.

## Dependency verification

The upgrade includes Phaser 4.2.1, Solid 1.9.15, Vite 8.3.1, TypeScript 7.0.2 and Claude Agent SDK 0.3.283. Direct dependencies and compatible transitive dependencies were refreshed, with the resulting graph recorded in `pnpm-lock.yaml`.

Primary release and migration references:

- [Phaser releases](https://github.com/phaserjs/phaser/releases)
- [Solid releases](https://github.com/solidjs/solid/releases)
- [Vite migration guide](https://vite.dev/guide/migration)
- [TypeScript 7 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
- [Claude Agent SDK releases](https://github.com/anthropics/claude-agent-sdk-typescript/releases)
- [concurrently 10](https://github.com/open-cli-tools/concurrently/releases/tag/v10.0.0)

## Limits and diagnostic notes

- Phaser remains a large engine chunk (about 363 KB gzip). It loads separately from the initial UI (about 31 KB gzip); Vite still reports its size warning.
- Character walking uses a four-frame bob of the generated directional poses. The source atlases do not contain independently illustrated gait frames.
- Full screen-reader traversal and paid provider execution were not tested.
- On this macOS setup, `agent-browser press e` injected repeated extra `NumpadAdd` events after the intended key pair and stalled subsequent automation. A clean CDP key-down/key-up pair opened recruitment normally. A debugger trace confirmed the dialog and focused input were present; no application keyboard patch was made for this tool-specific behavior. Temporary browser instrumentation was discarded by closing the diagnostic sessions.
