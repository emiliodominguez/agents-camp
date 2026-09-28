# Assets and procedural worlds

The catalog is `src/themes/village.ts`; layout lives in `src/game/world-generator.ts`.

## Original artwork

- `assets/source/woodland-objects.png`: image_gen source atlas, sixteen objects.
- `assets/source/woodland-characters.png`: four adventurers in three directions.
- `assets/source/prompts.json`: exact prompts and built-in generation mode.
- `public/assets/woodland/`: forty production PNGs, including directional strips.

`pnpm assets:prepare` extracts authored regions, preserves alpha, resizes with nearest-neighbor interpolation and packs strips. Walking uses the generated pose with a four-frame bob, rather than independently drawn gait frames. Repacking uses checked-in sources without an image API.

The 625 former pack/theme files are removed. Saved sprite keys remain aliases; the picker shows four unique new looks.

## Generation and persistence

Mulberry32 drives a 44×32 clearing: name, palette, weather, home sites, curved trails, ecology clusters, ponds, three landmarks selected from seven, and eight sparks. Breadth-first routing connects sites, validates collectible access and powers click/tap movement.

Agents keep their logical tile coordinates. The scene projects these onto generated sites; rerolling never rewrites agents or transcripts. Custom legacy home sites are remembered in browser progress so deleting one does not reshuffle the seed. Adding a genuinely new custom site resets terrain-dependent objectives because it changes generation inputs.

Seed, sparks, discoveries, met companions and custom sites persist in localStorage. A `?seed=12345` URL overrides saved seed even with unavailable or malformed storage. Shared seeds reproduce worlds for the same reserved home inputs; custom home catalogs may differ between browsers.

New clearing resets expedition XP/objectives while preserving agents and chats. Sparks award 25 XP, landmarks 50 XP, and meeting a companion 25 XP. Each 150 XP advances the explorer level. Sound is opt-in and synthesized locally.

## Validation

`pnpm check:assets` verifies existence, alpha and strip dimensions. `pnpm test` checks reproducibility, distinct seeds, connectivity, eight unique sparks and custom plots across 100 seeds. Additional review swept 10,000 seeds.
