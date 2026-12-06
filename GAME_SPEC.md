# Game Spec

## Core loop
Je kijkt vanuit een TV-camera (vaste zijlijn-standpunt, alsof je in het
stadion zit) mee met een 8-tegen-8 jeugdvoetbalwedstrijd van U12-ploeg
**Houthalen vv**. Voor de aftrap kies je de aanvoerder (uit alle 14 namen)
en de keeper (Robin primair, Yahya als alternatief). Daarna stuur je per
speler met een virtuele stick, met kort/long-press voor zachte/harde pass
en schot, tackles, druk en looplijnen. AI-teamgenoten en tegenstanders
gedragen zich als echte voetballers: vrijlopen, goal-side staan, persen,
ballistisch schieten, keeper-reds. Scheidsrechter fluit overtredingen,
corners, inworpen en buitenspel-achtige situaties. Doel: winnen van de
wedstrijd tegen de AI-ploeg.

## Genre
3D-voetbalsimulatie (arcade-realisme), bewuste kloon van
[fifacher](https://github.com/acherm/fifacher) met eigen accenten.

## Platform target
Both, met iOS/iPhone-landscape als primaire target:
- **iPhone (primair)**: landscape-locked presentatie, touch stick + knoppen,
  geen scroll/zoom, prestatie-tier voor zwakkere GPU's (MOBILE_TIER:
  minder DOF-taps, geen SMAA).
- **Desktop**: toetsenbord (pijltjes/WASD + actietoetsen), zelfde camera en
  post-processing.

## Art approach
"Real graphics" — volledig procedureel gegenereerde 3D-scène in Three.js
r160 (geen externe asset-bestanden, geen foto's in het spel): stadion met
tribunes + InstancedMesh-crowd, floodlights met schaduwen, gemaaid veld met
shader-mow-bands, LED-boards,TV-grade post-processing (bloom, DOF, lens/grade,
SMAA, vignette, grain, aerial haze). Grafische maatlat is fifacher 1:1.

## Scope
Full small game — één compleet speelbare wedstrijd (2 × tijd, rust,
scheidsrechter, wissels van spelersbeleving niet vereist) met menu,
aanvoerder/keeper-keuze, HUD, banners en einde-wedstrijd-scherm.

## Genre-specific answers
- **Team**: Houthalen vv, speelt in het **groen** (groen kit). Spelersnamen:
  Elijah, Shpend, Yunus, Bajram, Yahya, Ilyas, Robin, Bram, Zineddine,
  Hanane, Wissal, Bartu, Solayman, Mehdi.
- **Keeper**: Robin is altijd primair in doel; Yahya kan expliciet als
  alternatieve keeper gekozen worden.
- **Aanvoerder**: voor de aftrap kiest de gebruiker de kapitein uit **alle**
  namen (dus ook Robin/Yahya).
- **Camera**: vaste TV-camera aan de zijlijn, vastgezet ("alsof je in het
  stadion zit") — niet te ver weg, spelers goed zichtbaar; geen foto's in
  het spel.
- **Controls**: virtuele stick; knop kort inhouden = zachte pass/schot,
  lang inhouden = harder; tackle-knop aanwezig — maar niet élke tackle is
  een overtreding (scheidsrechter oordeelt).
- **Spelregels**: overtredingen met vrije trappen (alleen bij echte
  overtredingen), corners, inworpen, doeltrap, aftrap/rust/einde.
- **AI**: tegenstanders én teamgenoten moeten zich gedragen als echte
  voetballers (vrijlopen, positiespel, persen, schieten) — expliciete
  gebruikerswens na vroege feedback.
- **Hosten**: statisch gehost (GitHub Pages, acherm-family org, repo
  `houthalen-vv-8v8`), URL via Pages; beheer door de gebruiker.

## Explicit non-goals
- Geen foto's/afbeeldingen van echte personen in het spel.
- Geen multiplayer; één menselijke speler tegen AI.
- Geen andere leeftijdscategorieën of ploegen dan de genoemde U12-selectie.
- Geen build-tooling/bundler: game blijft een statische site
  (`index.html` + ES-modules) die direct op GitHub Pages draait.
