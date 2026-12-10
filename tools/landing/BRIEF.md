# BRIEF: the landing page of the HexaBlock Suite site

Self-authored under explicit creative delegation. The parent task (issue #29, task T2 of `odd/tasks/docs-site.md`) delegates the art direction to the writer. No person was interviewed. Facts come from the READMEs of hexablock-app and hexablock-api, `brand/DESIGN.md` and the screenshots of hexablock-app `docs/web/screenshots/`. Decisions marked «Authored» are the writer's.

## The eight topics

1. **Vibe.** Authored: a calm walk across the app's own world. Sky, hills, wood signs, sun buttons. References: the app itself (its map of worlds), a board-game box lid, a trail map at a park entrance.
2. **The journey.** Evidence (task): what HexaBlock Suite is, the four games on one engine, the app and the API, how they are built, then the docs and the class diagram. Authored order: arrival, the four worlds, the screens, the build, the sign at the end of the path.
3. **Energy curve.** Authored: calm arrival, a long held walk through the four worlds (the loud part, carried by color), a light sideways browse, a quiet read, a still close.
4. **Feeling and the one moment.** See the feeling curve and the peak below.
5. **What no other site does.** Authored: the page walks the map path of the app. One phone holds still while the scroll walks it from world to world, and the sky takes the color of each world.
6. **Distance from premium-minimal.** Authored: playful. The app is a game with a light look (DESIGN.md: one light look, no dark set).
7. **One world or distinct scenes.** Authored: distinct scenes of one world. No video exists and none can be generated (no KIE_AI_API_KEY), so there is no worldflight.
8. **Assets.** Evidence: 18 screenshots of the web build (9 screens at 430x932 and 1280x800), the brand art of `profile/assets/` (engine figure, four game cards), the tokens of `theme.ts` and the face Young Serif. Nothing is generated.

## Grammar

A new grammar, **map walk**. The page is the game selector map of the app.
- Nav: a row of panel pills (the app's side buttons) and one sun button, «Read the docs».
- Sequence: a scene, the four worlds on a held stone path, a sideways browse, a field of signs, the sign at the end.
- Ending: the path ends at a signboard on two posts that holds the two calls to action. It holds still.
- Bans: scrub (no footage), kinetic type, spotlight, magnet, dark grounds, scrims (each text sits on its own panel, as DESIGN.md asks).

Why not the eight defined grammars: filmic one-shot needs footage; chaptered editorial and typographic poster drop the screenshots, which carry the story; live surface needs the real app running; continuous world needs worldflight video; gallery forbids the argument of the walk; split stage has no two sides here; a cutlist is the wrong energy for a puzzle game.

## Journey

1. Recognition: the home screen of the app in its own sky.
2. Turn: one engine, four games.
3. Range: the other screens of the web build.
4. Substance: Clean Architecture, the patterns, the aspects, in both repositories.
5. Commitment: read the docs, or explore the classes.

## Feeling curve

1. Welcome: the app's own sky and logo, the phone standing on the hill.
2. Delight: one phone holds still while the board turns into each game and the sky takes each world's color.
3. Curiosity: the other screens slide past sideways.
4. Trust: plain signs on the grass name the layers, the patterns and the aspects.
5. Resolve: the path ends at a sign with two buttons, and the page holds.

## The peak

«I scrolled and the same phone turned into four different games, and the whole sky changed color for each one.» It lives in act 2, the walk. It has the largest span on the page (4.2 viewport heights). Act 1 before it is a short flow act with no pin.

**Tell-someone sentence.** It's the site where you walk the map of the game and one phone turns into each of the four games.

**Signature move.** The walk of the four worlds (`src/page.js`): the scroll walks a stone path past four game stones. The sky takes the wash of the world in view, the stone of that world lifts, the walked part of the path fills with sun, and a press on a stone jumps to that world.

**Authored silence.** None.

## Score

| Act | Beat | Device | Span | Why |
|---|---|---|---|---|
| 1 | Recognition | flow + parallax | 1 screen | Planes of cloud, hill, phone and grass slide at their own rates as the hero leaves |
| 2 | Turn (peak) | pin + bespoke walk | 4.2 | The frame holds; the game and the world change |
| 3 | Range | pan | 1 + 0.6 per screen | Sideways reads as a set of screens |
| 4 | Substance | flow + in + reveal | flow | Read at the reader's pace; the engine figure wipes in |
| 5 | Commitment | pin, greet and hold | 1.2 | The sign holds with both calls to action |

Four device families (parallax, pin, pan, reveal and in), none twice in a row, no scrub. About 11.4 viewport heights on a desktop over five acts.

## Fingerprint

The registry of this writer's workspace was empty, so the gate had no row to clear. The row of this build is in the report of task T2.

## Feel check

Cold pass over the contact sheets (desktop, phone, reduced motion), one word per act: welcome, play, browse, read, done. Intended: welcome, delight, curiosity, trust, resolve. Act 3 felt flatter than intended (curiosity read as browse). Changed: none yet; the rail has no staggered settle. That is an open follow-up.
