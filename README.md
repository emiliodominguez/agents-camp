# Agents Camp

A playful pixel-art world where every trail leads to another region and every
local has a different story. Explore six procedural biomes, investigate odd
curiosities, collect sparks, and chat with generated people about whatever is
on your mind. Saved conversations and custom companions remain available.

Move with **WASD/arrows**, hold **Shift** to run, or **click/tap** a destination.
Press **E** near a local or curiosity. Walk through an edge trail to travel, or
open the **Map** for four adjacent travel actions and your visited regions.
**M**, **J** and **P** open the map, journal and people. **New journey** and a
reproducible share link are available inside the map.

The interface uses locally served Bricolage Grotesque and Outfit, with ivory,
sky, ink and apricot chrome that follows the system colour preference.

## Stack

- **Phaser 4** — tiled world, animated sprites, movement, collision, proximity
- **Solid** — reactive UI overlay
- **Node + ws** — agent backend, one session per villager
- **Claude Agent SDK** — persistent Claude Code harness sessions
- **Codex CLI** — turn-based Codex harness sessions
- **Vite 8 + TypeScript 7**

## Harnesses

Each villager has a `harness` field. The shared registry lives in
`shared/harnesses.ts`, with one metadata file per harness under
`shared/harnesses/`. Runtime adapters live under `server/harnesses/`; each
harness owns its own `*-session.ts` file and registers through
`server/harnesses/index.ts`.

Add another harness by adding:

- a shared definition in `shared/harnesses/<id>.ts`
- the id to `shared/harnesses/types.ts`
- a server adapter in `server/harnesses/<id>-session.ts`
- the adapter to `server/harnesses/index.ts`

See `docs/harnesses.md` for the complete harness contract.

Currently supported:

- **Claude Code** (`claude`) — live when `CLAUDE_CODE_OAUTH_TOKEN`,
  `ANTHROPIC_API_KEY`, or a local `claude login` session is available. Uses the
  existing streaming Agent SDK path, Claude Code tools, and Claude skills.
- **Codex CLI** (`codex`) — live when the `codex` command is available. Runs
  `codex exec` per turn inside the villager's private workspace. Codex turns
  count in usage with input, output, and cached-input token buckets.
- **Local dialogue fallback** — if a character's chosen harness is unavailable,
  clearly labelled local dialogue responds to greetings, occupations, interests,
  stories and riddles. It explicitly reports when a request needs live AI.

Switching a villager between harnesses closes the old runtime session and starts
a fresh session on the next message. The saved transcript stays attached to the
villager, and the new harness receives compact handoff context so the chat can
continue without pretending provider sessions are interchangeable. Agent
transcript lines show which harness produced them.

## Agents

Each region has two to five generated locals with distinct names, occupations
and greeting openers. Their identities are deterministic for the journey and
region. Opening a chat registers the resident without sending an AI turn;
pressing Send starts the reply. Suggestion buttons only fill an editable draft.
Generated residents are conversational by default, with no file or shell tools.

Custom companions have a persona, tool scope, harness and sprite. Create or
manage them in **Companions**; existing saved agents are preserved there. Tool
workspaces live at `.agents/workspace/<id>/` and are created on the first turn.

Spawned villagers can be configured with:

- Harness: Claude Code or Codex CLI
- Capability scope: conversational, read-only, or full coding
- Persona/instructions and sprite

The roster, transcripts, personas, harness choices, and usage persist under
`.agents/`.

> Agents can run tools in their private workspace. Claude full-scope agents use
> `permissionMode: 'bypassPermissions'`; Codex full-scope agents run with
> `--sandbox workspace-write --ask-for-approval never`. Use live harnesses only
> on machines and accounts where that level of local automation is acceptable.

## Art & Themes

Original generated sprites live in `public/assets/woodland/`; source atlases and
exact image_gen prompts live in `assets/source/`. The old sprite packs are removed.
A pure seeded generator creates the world independently of the rendering engine.

See `docs/assets-and-world.md` for generation, persistence and asset preparation.

## File Layout

Files use kebab-case unless they are conventional entry/config names such as
`index.ts`, `main.ts`, or `*.d.ts`.

- `src/game/` - Phaser scene, characters, procedural generator and routing
- `src/overlay/` - Solid overlay UI and overlay-local state
- `src/services/` - browser service clients
- `src/state/` - shared client signals
- `server/harnesses/` - one runtime adapter per agent harness
- `shared/harnesses/` - shared harness metadata by harness id

See `docs/architecture.md` for the runtime data flow and persistence model.

## Run

```bash
# Node 22.12+ and pnpm 12.31
pnpm install
pnpm dev   # web on http://localhost:5180, backend on ws://localhost:8787
```

`pnpm dev` starts Vite and the backend. Vite proxies `/agents` to the backend.
Walk with **WASD** or arrow keys; press **E** next to a villager or empty plot.

Configuration lives in `.env` (copy from `.env.example`):

- `AGENT_HARNESS=claude|codex` sets the default for new/legacy villagers.
- `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY`, or local `claude login` enable
  the Claude harness.
- `CLAUDE_AGENT_MODEL` overrides the Claude model.
- `CODEX_BIN` and `CODEX_AGENT_MODEL` configure the Codex harness.
- `AGENT_PORT` changes the backend WebSocket port.
- `AGENT_ALLOWED_ORIGINS` allows pages from other addresses to connect.

The backend only accepts this machine. See `docs/development.md` to open it to
the network on purpose.

Other scripts: `pnpm dev:web`, `pnpm dev:server`, `pnpm build`,
`pnpm check`, and `pnpm check:assets`.

See `docs/development.md` for local setup, verification, runtime state, and
commit hygiene.
