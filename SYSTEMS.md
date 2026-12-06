# Systems

Build order top to bottom. This is an **existing project** (skill Phase 0,
case 2): de systemen hieronder zijn gemapt op de bestaande code
(`game.js`, single-file ES-module, Three.js r160). Bestaande systemen zijn
al af en getest via de repo-harness (42 tests), frustumcheck en de
vergelijkingstooling in `/tmp/testenv`. Het enige open system is de
gfx-kloon-precisie.

| # | System | Status | Test notes |
|---|--------|--------|------------|
| 1 | Input/controls (touch stick + knoppen, toetsenbord, long-press kracht) | done | 42 tests PASS; touch-controls gecomprimeerd op kleine schermen; long-press = harder trappen/pass getest in harness |
| 2 | Core movement + speler-animatie (lopen/rennen realistisch) | done | sim groen; loop-glue sin-loop gekloond van fifacher (playmeter 100%) |
| 3 | Bal-fysica (ballistisch, curl, loft, bounce, glue) | done | AI-shot ballistiek + pass-formules gekloond; playmeter 77 mechanismen 100%; 10000 soak stabiel |
| 4 | AI-spelers (teamgenoten + tegenstanders gedragen zich als voetballers) | done | goal-side press, vrijlopen, keeper-save-roll/dive, GK-distributie; playmeter 100%; 10000 soak-rondes stabiel |
| 5 | Spelregels (aftrap, corners, inworpen, doeltrap, overtredingen/vrije trappen, rust, einde) | done | banner/HUD-flow getest; tackle-overtreding oordeel scheidsrechter gedrag geïmplementeerd |
| 6 | Camera (vaste TV-camera zijlijn, "in het stadion zitten") | done | frustumcheck: bal + dichtstbijzijnde speler in beeld op 12 balposities; TV_X -34.5 met 12 m standoff, tribunes naar ±39 |
| 7 | Menu/HUD (startscherem, aanvoerder-keuze uit alle namen, keeper-keuze Robin primair/Yahya, score, banners) | done | kapitein-keuze op startscherm; namenlijst 14 spelers correct; iOS scroll-fix |
| 8 | Mobile touch/iOS (landscape lock, geen scroll/zoom, prestatie-tier) | done | IS_COARSE → MOBILE_TIER (DOF 6 taps, samples 2, geen SMAA); scroll-fix getest |
| 9 | **GFX-kloon precisie (fifacher 1:1)** | **testing** | IBL-fix (envMapIntensity 0.05), grade/DOF/SMAA-keten, turf-shader mow-bands, floodlight-geometrie gecorrigeerd. Open item: spot-lightbijdrage ~3,6× lager dan fifacher op veld (veldMidden 115 vs 152, meanLum 97 vs 127, donkerPct 6 vs 14,5) — diagnose met betrouwbare waits (SwiftShader 0,5–3 fps, altijd ≥5 s) + eventueel roughnessMap-sheen poorten |
| 10 | Hosten/delivery (GitHub Pages via bare clone `/tmp/hv8push`) | done | Pages actief; pushes via bare clone met PAT-remote |

Status values: `pending` / `building` / `testing` / `done`.

Test notes: één regel per afgeronde test — wat getest, wat waargenomen,
pass/fail. Mislukte pogingen blijven in het log staan; status wordt pas
`done` als het in een echte browser (puppeteer + SwiftShader, ≥5 s wachttijd
per meting) is geverifieerd.
