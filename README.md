# ⚽ Houthalen VV — U12 8 tegen 8

Een 3D-voetbalspel in de browser voor de U12-ploeg van **Houthalen VV** (stamnummer 2402), gespeeld in het Mijnstadion. 8 tegen 8 op een echt U12-veld, met vaste zijlijn-camera, AI-ploeggenoten, tegenstanders, keepers, tribunes en wedstrijdklok.

## Spelen

Open `index.html` in een moderne browser (Chrome, Edge, Firefox, Safari — ook op smartphone/tablet). Er is geen installatie nodig; de enige library (Three.js) wordt van een CDN geladen, dus internetverbinding vereist bij het openen.

## Besturing — toetsenbord

| Toets | Actie |
|---|---|
| **WASD / pijltjes** | Lopen (relatief t.o.v. het scherm) |
| **Shift** | Sprinten |
| **Spatie** | Schieten — **vasthouden = harder schieten** |
| **E** (of **X**) | Passen — **vasthouden = hardere, langere pass** |
| **C** | Inspeelbal: in de loop van de meest geavanceerde medespeler |
| **V** | Lob: hoge bal naar de verste medespeler |
| **Q** | Handmatig van speler wisselen |
| **T** | Cameramodus wisselen (tv / dichtbij / stadion / poort / replay) |

**Gamepad** werkt ook: linkerkick = lopen (met radiale deadzone voor langzaam lopen), A/B (onderkant/rechts) = passen/schieten, Y/X = inspeelbal/lob, L/R = speler wisselen, ZR = sprinten.

## Besturing — touchscreen (iPhone / tablet)

- **Joystick linksonder**: lopen (hoe verder duwen, hoe sneller)
- **SCHOT** (rood): vasthouden voor harder schieten
- **PASS** (blauw): vasthouden voor hardere pass
- **INSPEL** (geel): inspeelbal in de loop
- **LOB** (paars): hoge bal achter de verdediging
- **SPRINT** (groen): inhouden om te sprinten

De groene ring toont de speler die je bestuurt; je wisselt automatisch naar de speler het dichtst bij de bal.

## Spelregels in het spel

- **Inworp** als de bal over de zijlijn gaat (voor de ploeg die hem niet als laatste raakte)
- **Corner** als de verdedigende ploeg de bal achter eigen doellijn speelt
- **Doelschop** als de aanvallende ploeg de bal achter de doellijn speelt (keeper neemt)
- **Tackles**: loop (of ren) in een tegenstander die de bal heeft — met genoeg druk verovert je speler de bal; tegenstanders tackelen ook terug
- **Overtredingen**: een tackle van achteren (of een forse misser) kan de speler laatst had — de scheidsrechter fluit dan:
  - **Vrije trap** op de plek van de overtreding
  - **Penalty** als de overtreding in de eigen penaltybox gebeurt
- **Gele kaart + tijdstraf**: bij een harde tackle (van achteren of op snelheid) krijgt de dader een gele kaart en moet hij 25 s van het veld (sin-bin, zoals in de Belgische jeugdreglementering); de ploeg speelt kort
- **Verplichte afstand**: bij elke herstart moeten tegenstanders op minstens 5 m van de bal
- 2 × 4 minuten (aanpasbaar via `HALF_SECONDS` in `game.js`)

## De kern

De echte U12-kern staat in het spel: **Robin staat altijd in doel**, en elke wedstrijd starten er 7 andere spelers uit de kern van 14 (Elijah, Shpend, Yunus, Bajram, Yahya, Ilyas, Robin, Bram, Zineddine, Hanane, Wissal, Bartu, Solayman, Mehdi) — zo krijgt iedereen speeluren. De **aanvoerder wordt vóór de aftrap gekozen** en staat op het beginscherm en de matchcard, met de aanvoerdersband op het veld.

## Extra's

- **Stadion**: twee tribuneringen met LED-ribbon, dakspanten, hoekblokken, grote LED-schermen en een **live scorebord boven elke goal**
- **Veld**: hoekboogjes, ruwe verfranden, versleten goalmcontrollers, middencirkel én penalty-stippen, wapperende hoekvlaggen
- **Doelen**: elliptische palen, stutten, toprail en haringen; paal-"tok" bij houtwerk
- **Spelers**: rugnummer + eigen naam, clubcrest + sponsor, vijf kapsels, lengte- en snelheidsvariatie, keepershandschoenen, en een scheidsrechter in het zwart die meeloopt
- **Publiek**: tot 9600 fans (minder op toestellen), springt bij doelpunten en doet de mexicaanse golf
- **Engine**: vaste sim-stap van 1/120s (zoals fifacher), auto-pauze bij een verborgen tab, URL-params (`?cam=replay&quality=low`)
- **Radar/minimap** rechtsboven: alle spelers + bal, handig bij de dichte stadiomcamera
- **Conditiebalk**: sprinten kost energie, onderaan in beeld
- **Pauze (P)** en **geluid uit/aan (M)**, ook als knop rechtsboven op touchscreen
- **Wedstrijdstatistieken** op het eindscherm: balbezit, schoten, overtredingen en kaarten
- **REPLAY-cameramodus** (T of de 📺-knop, 5e modus): draaiende dolley-laag rond de bal
- **Commentaar 2.0**: ondertitelbalk onderin (altijd leesbaar, ook zonder geluid), spotlight die de langst ongenoemde speler noemt, en regels bij balverlies, reddingen, aftrap en ruime voorsprong
- **Stadiumgeluid 2.0**: viérbandig publiek met eigen zwellingen, losse roep- en fluiterstemmen, terraszang bij extase, inloopfanfare bij de aftrap, applaudissementen bij reddingen en demping van het publiek tijdens het commentaar
- **Gamepad-ondersteuning** (desktop): linkerkick, vier actieknoppen, wisselen en sprinten
- **Kloon-check x10** (rondes tegen fifacher):
  1. tweetal commentaarstemmen (hoofd + hype) met dud-stem-watchdog
  2. persoonlijke regels per speler en de scorer in elk doelpunt-commentaar
  3. aanvoerdersband (geel/rood) en af en toe een lange keeperspunt
  4. verlichte vomitoires in de tribunes
  5. sectie-banners aan de relingen (groen + blauw)
  6. knipperend REPLAY-watermerk in de replay-camera
  7. dynamische kwaliteit: beeldresolutie daalt automatisch bij te lage fps
  8. commentaar apart dempen met **N**
  9. fluitjes bovenop de doel-roar
  10. tweede speler van de kickende ploeg staat bij de aftrap
- **Kloon-afstandsmeter**: 117 mechanisms rechtstreeks uit de fifacher-broncode (per bestand: ball, cameraRig, lighting, match, players, pitch, stadium, crowd, hud, postfx, commentary, audio, input, touch, main, util) — elk gemeten met een tegenhanger in onze code. Na de laatste ronde: **100%**. Onze eigen accenten (overtredingen, sin-bin, aanvoerdersband, wedstrijdstatistieken, auto-pauze) staan daar bewust buiten omdat fifacher ze niet heeft.
- **Bal-fysica op zijn constants**: stuiter houdt 62% van de spin, contact-slip maakt spin (0.42), verticale spin sterft op gras (3.5/s), snelheidsclamp op 46 m/s
- **Attract-modus**: laat je speler 4 seconden met rust en de AI neemt hem over (handig om te kijken)
- **Op iPhone in portret** verschijnt "Draai je toestel" — het spel speelt in liggend formaat
- **Extra-bekerweergave**: toegevoegde tijd-pil, score-pop bij doelpunten, banner onderin het beeld

## Instellingen voor trainers

In `game.js` bovenaan:

- `HALF_SECONDS` — lengte per helft (standaard 240 s)
- **AI-afstelling** (uit een zelflerende bench van 100 gesimuleerde wedstrijden): URL-params `?aiShot=` (schotkans), `?aiPass=` (passkans, standaard 3.0), `?aiPush=` (uitrukken zonder bal, standaard 9.5), `?aiChase=` (achtervolgingstempo, standaard 0.85)
- `FORMATION` — opstelling: keeper, 3 verdedigers, 3 middenvelders, 1 spits
- `PLAYER_SCALE` — grootte van de spelers op het veld
- `TEAMS[0].shirt` — tenuekleur van Houthalen VV (speelt in het groen; clubkleuren: rood-geel-groen)

## Techniek

- Three.js (ES module via importmap), alles in één map: `index.html` + `game.js`
- Eigen bal-fysica: zwaartekracht, stuiteren, wrijving, balbezit
- AI per speler: achtervolgen, dekken tussen bal en eigen doel, positiespel, **vrijlopen bij balbezit**, breedte houden op de flanken, diepe loops van de spits, passen, schieten, keepersgedrag
- TV-regie-camera: lens en kanteling wiskundig opgelost uit het beeldkader (33 m veldlengte in beeld), dolly langs de zijlijn, ingedempte pan met voorloop op de bal, punch-in en speler-closeup bij elk doelpunt
- Broadcast-HUD: score-bug met clubkleuren, klok en microtekst; goal-banner als tv-lower-third
- Bloom post-processing op de floodlights en LED-boards, bal-curl (Magnus) bij schooten en luchtweerstand
- Procedurele texturen: gras met maaistrepen, noise en vignet, netten, publiek, reclameborden
- Geluid via WebAudio: publiek (zwelt op bij goals), trappen, fluitjes, goal-jingle, Nederlands commentaar
