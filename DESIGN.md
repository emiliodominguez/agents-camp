# Agents Camp: a playful open world

Reading this as an open-world conversation game for curious explorers. The landscape owns the viewport; small floating controls support wandering instead of enclosing it in a dashboard.

The taste skills inform typography, colour, tactile controls and restraint. This is a native Solid/Phaser game aesthetic, not an implementation of a marketing design system. Design variance 8, motion 4, density 3. Motion acknowledges actions and discoveries; it never competes with movement.

## Type and colour

Bricolage Grotesque Variable supplies friendly, slightly irregular display lettering. Outfit Variable handles labels, controls, conversations and canvas character names. Fontsource packages serve both fonts locally with `font-display: swap`; Phaser waits for Outfit before creating labels.

Light chrome pairs ivory `#f5f7ef`, sky `#d7e7ef`, ink `#233d4d` and apricot `#e6a06f`. Muted copy uses `#496372`. Ink on ivory is 10.53:1; ink on apricot is 5.21:1. Apricot controls always use ink text.

One system-dark variant changes chrome to ink surfaces and ivory text, retaining the same apricot accent. Terrain colours belong to each biome and do not change with the UI theme. All management surfaces share the same root tokens.

## Shape and interaction

Spacing follows 4, 8, 12, 16 and 24px steps. Controls use 12-16px corners, floating surfaces 20px, and compact navigation 23px. Soft island shadows and inner highlights give the controls a physical edge. Phosphor Light supplies official SVG interface icons; map paths represent actual terrain data.

Native dialogs trap focus and close with Escape. Closing returns focus to the opener or the world map when the original control has disappeared. Suggestions draft a message and focus the editable textarea; they never send automatically. Character settings and runtime controls remain secondary.

## Adventure information

The location surface shows the generated name, biome, coordinates and local population. The journal shows the region's generated quest and actual local counts, while XP remains global. The map plots visited regions at their real coordinates and provides four explicit travel actions. The terrain map batches 2,240 cells into five SVG paths.

The people panel lists this region's generated residents, with their faces, names and occupations. The Companions panel retains saved agents and conversations without putting the old starter cast into the landscape. Opening a conversation registers a local; walking past one creates no backend data.

## Responsive and motion behavior

The game fills every viewport. At 375px, location and map stay compact, the journal starts closed and touch controls fit above the safe-area inset. At 768px and above, supporting surfaces remain around the edges, with movement hints appearing only where space allows. Map, help, conversation and management dialogs scroll within the viewport.

Hover and press feedback use 180ms custom easing. Optional entry animation uses opacity and translation. Reduced motion disables UI transitions and the scene's optional effects. System dark mode and light mode share the same hierarchy and font pairing.
