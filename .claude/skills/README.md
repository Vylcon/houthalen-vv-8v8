# Skills voor deze repo (herbruikbaar in elke chat)

Deze map bevat de geïnstalleerde Claude-skills voor de ontwikkeling van het
Houthalen vv 8v8-spel. Omdat ze **in de repo** staan, zijn ze automatisch
beschikbaar in elke nieuwe chat die deze repo opent of clonet — geen
handmatige installatie nodig.

## Overzicht

| Skill | Bron | Waarvoor |
|---|---|---|
| `game-dev` | [Sudhanshu5669/Html5-Gamedev-Skill](https://github.com/Sudhanshu5669/Html5-Gamedev-Skill) | Bouw-discipline: GAME_SPEC.md → SYSTEMS.md → per systeem bouwen + in-browser testen + commit per systeem. **Lees deze eerst.** |
| `game-detail-bar` | [Xyloforge/claude-game-skills](https://github.com/Xyloforge/claude-game-skills) | Kwaliteitslat voor elk spel (presentatie, feedback, geluid, animatie, UI, mobile, tests). Gebruiken bij elke feature-review. |
| `game-asset-pipeline` | idem Xyloforge | Werkwijze voor art/SFX/muziek-assets (prompts, sheet-cutter, SFX-zoeker, licentieregels). |
| `pxl` | [uilianks/pxl](https://github.com/uilianks/pxl) (MIT) | Pixel-art als code (PNG-DSL). |
| `vex` | [uilianks/vex](https://github.com/uilianks/vex) (MIT) | Vector-art als code (SVG/PNG/atlas). |
| `kiln` | [uilianks/kiln](https://github.com/uilianks/kiln) (MIT) | Low-poly/voxel 3D-assets als code → GLB voor Three.js. |
| `loom` | [uilianks/loom](https://github.com/uilianks/loom) (MIT) | Naadloze PBR-texturen als code (albedo/normal/roughness/AO). |
| `chirp` | [uilianks/chirp](https://github.com/uilianks/chirp) (MIT) | Game-audio als code (WAV/OGG-synthese, muziekloops). |

De DSL-skills (pxl/vex/kiln/loom/chirp) draaien met
`node <skill-map>/bin/<tool>.js …` en hebben één keer `npm install` in hun
eigen map nodig vóór gebruik. De zware media-mappen (`docs/`) zijn
verwijderd om de repo licht te houden; de volledige versies staan op de
bron-URL's hierboven.

## Hergebruiken in een andere chat

1. Clone deze repo (of open hem in de chat-tool).
2. Zeg tegen de assistant: *“Lees `.claude/skills/` en volg de skill die
   past bij mijn vraag.”* — of verwijs direct naar een skill, bijv.
   `game-dev/SKILL.md`.
3. Voor dit project geldt: begin altijd met `GAME_SPEC.md` en `SYSTEMS.md`
   in de repo-root te lezen (dat is de staat van het spel).
