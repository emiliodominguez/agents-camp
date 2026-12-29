# Development

## Setup

Use Node 22.12+ and pnpm 12.31.

```bash
pnpm install
cp .env.example .env
```

Configure at least one live harness, or the app will use mock replies for unavailable harnesses.

## Run

```bash
pnpm dev
```

This starts:

- Vite web server on `http://localhost:5180`
- WebSocket backend on `ws://localhost:8787/agents`

Useful alternatives:

- `pnpm dev:web` - Vite only
- `pnpm dev:server` - backend with watch mode
- `pnpm server` - backend without watch mode

## Checks

```bash
pnpm check
```

This runs:

1. `pnpm build` - frontend TypeScript and Vite production build
2. `pnpm exec tsc -p tsconfig.server.json` - backend/shared TypeScript
3. Tooling/test TypeScript checks
4. `pnpm test` - procedural connectivity and persistence regressions
5. `pnpm check:assets` - original sprite alpha and frame dimension checks

Run `git diff --check` before commit if edits include manual whitespace changes.

## Runtime State

The backend writes state under `.agents/`, which is ignored by git.

Delete `.agents/` to reset local roster, transcripts, usage, and villager workspaces.

## Runtime Troubleshooting

The roster shows backend and harness health. If the browser says the backend is offline, start `pnpm dev` or run `pnpm dev:server` beside an existing Vite server.

If a harness needs login, fix it in a terminal, then restart the backend:

- Claude: sign in through Claude Code, or set `ANTHROPIC_API_KEY` / `CLAUDE_CODE_OAUTH_TOKEN`.
- Codex: run `codex login`, or set `OPENAI_API_KEY`; verify with `codex doctor`.

## Environment

See `.env.example` for all supported options.

Important defaults:

- `AGENT_HARNESS=claude`
- `AGENT_PORT=8787`
- `CODEX_BIN=codex`
- `CLAUDE_AGENT_MODEL=claude-sonnet-4-6`

## Opening the camp to the network

The backend listens on `127.0.0.1` and refuses pages from other origins, because agents run commands on this machine and there is no login.

To use the camp from another device, run `pnpm dev:server` with `AGENT_ALLOWED_ORIGINS=http://<this machine's IP>:5180` and `pnpm dev:web --host`. Anyone on that network can then run commands as you, so do it only on a network you trust.

## Commit Hygiene

- Keep source filenames kebab-case, except conventional entry/config names.
- Keep harness-specific runtime logic in its own `server/harnesses/<id>-session.ts`.
- Keep shared harness metadata in `shared/harnesses/<id>.ts`.
- Keep generated/runtime files out of git.
- Run `pnpm assets:prepare` to repack the original atlases and update `docs/assets-and-world.md` for art changes.
