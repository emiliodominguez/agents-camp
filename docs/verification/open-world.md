# Open-world interface verification

Implementation checks on 2026-09-27 used the isolated mock application at `localhost:5181`, backend `8791`, and the `t4-taste` Chromium session. No live provider calls were made. Saved production agent data was not modified.

## Checked behavior

- The world fills the viewport at 375×812, 768×1024, 1280×900 and 1920×1080. There is no horizontal page overflow. The journal starts closed on phones; supporting controls float over the world.
- The local WOFF2 requests succeed. Computed headings use **Bricolage Grotesque Variable**; body text and buttons use **Outfit Variable**. Canvas labels wait for Outfit before the engine boots.
- Light and system-dark palettes were inspected. Reduced-motion emulation produces zero-duration HUD transitions.
- The region map batches terrain into five paths. The journey map places visited regions at their actual coordinates. East/west map travel closes the dialog, updates the URL and retains XP and visited-region progress on return.
- Current-region people show their generated names, occupations and sprite faces. Opening a local conversation records the greeting once; revisiting restores its transcript.
- Conversation suggestions fill and focus the textarea without sending. A freeform message sent to the isolated mock received an explicitly labelled local-dialogue reply. The textarea and Send button fit within the phone conversation panel.
- Native conversation, map, Help, create-companion, skills and usage dialogs were checked with Escape and keyboard focus. Conversation and management surfaces contain keyboard focus; dismissal restores an available opener.
- Map travel is unavailable during a conversation. Help opens the existing arcade picker after closing its own dialog. Minimizing the arcade enables the HUD again; quitting closes it. No emulator game was downloaded or played.
- A subsequent independent review caught the minimized arcade covering the phone toolbar. The correction uses a 62px restore/quit bar in a reserved bottom dock, with the adventure toolbar shifted above it. Real Map, People and Help clicks now succeed at 375×812; hit testing confirms all five adventure buttons and both cabinet controls are reachable at phone and 1280×900 desktop sizes. The full picker contains both game choices within its cabinet at both widths. Restore and quit were exercised; the CSS hides the screen without changing the iframe component or its mounting lifecycle. The corrected styles pass `pnpm build` and `git diff --check`, and the browser reports no errors.
- A legacy seed-2 fixture with `planner`, `reviewer`, an unrelated custom companion and eight obsolete spark IDs displays **0/2 connections** and **0/6 sparks**, preserving all records and 975 XP. Recording a further custom companion keeps the local count at zero; greeting one current local changes it to 1/2. Global XP remains authoritative.
- The browser error log was empty after these flows.

## Screenshots

- [Phone, light](open-world-mobile.png) — 375×812.
- [Tablet, light](open-world-tablet.png) — 768×1024.
- [Desktop, light](open-world-desktop.png) — 1280×900.
- [Wide desktop, dark](open-world-dark-wide.png) — 1920×1080.
- [Phone conversation](open-world-conversation.png) — 375×812.
- [Phone with minimized arcade](open-world-arcade-minimized.png) — 375×812; the restore bar and adventure controls occupy separate rows.

## Commands and packages

The typography and consistent lightweight icons were installed with:

```sh
pnpm add @fontsource-variable/bricolage-grotesque@5.3.0 @fontsource-variable/outfit@5.3.0
pnpm add @phosphor-icons/core@2.1.1
```

The assets are self-hosted through Vite. Their primary references are [Fontsource Bricolage Grotesque](https://fontsource.org/fonts/bricolage-grotesque), [Fontsource Outfit](https://fontsource.org/fonts/outfit), and [Phosphor Core](https://github.com/phosphor-icons/core).

`pnpm check` passes the production build, client/server/tooling TypeScript checks, 22 regression tests and validation of 40 generated sprite assets. `pnpm install --frozen-lockfile` passes; `pnpm audit` reports no known vulnerabilities. `git diff --check` passes.

Vite still reports the Phaser engine chunk size warning: about 363 KB gzip, loaded separately from the initial interface. These checks cover Chromium keyboard/focus behavior and visual layouts; they do not claim a full screen-reader audit or live provider execution. On this macOS environment, ordinary `agent-browser` letter-key injection can emit erroneous extra key events; movement verification uses clean CDP key events without `nativeVirtualKeyCode`.

This is the implementation verification record. Independent acceptance is recorded separately in the project run records.
