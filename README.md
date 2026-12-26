# Centre Stage

Webcam tennis at four grand slam championships of our own invention, in Melbourne, Paris, London and New York. Stand up, step back until the camera sees you, and play: your body is the controller.

- **Swing**: forehands, backhands, slices, topspin, lobs (only over a player at the net), drop shots and smashes come from the path and pace of your hand. The wrong side misses. Early flies out, late finds the net.
- **Prepare**: turn your shoulders and use your free hand. Skip it and you get a soft, plain ball.
- **Move**: split steps, hops and jumps lift your player by the same height.
- **Serve**: push the free hand down to bounce the ball, raise it to toss, then swing from overhead. First-serve returns are best blocked with a short chip.
- **Net**: a short ball, or walking closer to the camera, takes you in. Leaning in does not. Punch volleys before the bounce and smash the high ones.
- **Grand Slam**: a full 128-player draw, seven rounds, tougher opponents each time, saved after every round (`src/draw.js`).
- **Two players, same room**: stand side by side in front of one webcam and share one screen, each on your own half and from your own end of the court. Made for a television.
- **Two players, online**: send a link to play a match or practise together, and talk while you play. The browsers connect directly after [PeerJS](https://peerjs.com) introduces them; only body movement and voice cross over, never the camera's picture.
- **Training**: one shot at a time, with your timing in milliseconds.
- **Your face**: optional. It is built in the page and kept only in your browser.

No camera? Move the mouse to aim, Space for a forehand, B for a backhand, Shift to hit harder, E drop, S slice, W topspin, Q lob, F bounce or come to the net, J jump, C challenge.

Video is read in the page and never uploaded. The pose and face models are downloaded from Google's MediaPipe storage.

## Run

    npm install
    npm run dev      # http://localhost:5180
    npm test
    npm run build

## How it is made

three.js for the scene, MediaPipe for body and face tracking, Blender for the people and clothes (`blender/`, output in `public/people`).

- `blender/surfaces.py` bakes the clay, grass, hard court, concrete, skin, felt and fabric textures into `public/tex`.
- `blender/build.py` makes the men; given their file as a third argument it makes the women instead (own bodies, faces, braid, tank top and pleated skirt), fitted to the same joints so every stroke works for both tours.
- `blender/limbs.py` draws the veins, tendons, creases and hair of arms and legs.
- `blender/moves.py` turns motion capture into `src/moves.js` (greeting, waving, celebrating) and MakeHuman's expression shapes into `src/smile.js`.
- `blender/shade.py` bakes soft shade into the people and tidies the hems of their clothes.
- `src/gait.js` plans each footstep, `src/cloth.js` moves shirts and shorts with the wind and the body, `src/pose-worker.js` tracks your body on its own thread.
- `scripts/voices.mjs` records the umpires once with ElevenLabs. Put `ELEVENLABS_API_KEY=...` in `.env.local`, then run `node scripts/voices.mjs`. Without recordings the umpire uses your computer's voice.

## Publishing

Every push to `main` is built and published by Vercel at https://centercourt-tennis.vercel.app.

## Licence

The code is open source under the [MIT licence](LICENSE). Borrowed sounds, models, motion capture and textures are not covered by it: they keep the terms of their own authors, listed below.

## Credits

- Grass: [Grass005](https://ambientcg.com/a/Grass005) by ambientCG, CC0. Packed by `blender/lawn.py`.
- People, skins and hair: [MakeHuman](http://www.makehumancommunity.org/) system assets, CC0.
- Greeting, waving and celebrating: the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), free for all uses; BVH conversion by Bruce Hahne. The database was created with funding from NSF EIA-0196217.
- Court sounds, all CC0 on Freesound: [114052](https://freesound.org/s/114052/) by huubjeroen, [803251](https://freesound.org/s/803251/) by AlexMilsom, [490341](https://freesound.org/s/490341/) by muse88, [438391](https://freesound.org/s/438391/) by craigsmith, [819358](https://freesound.org/s/819358/) by treytatum3 (the umpire's scores), [479289](https://freesound.org/s/479289/) by itsadrizzit, [662266](https://freesound.org/s/662266/) by jamesdrake89, [418547](https://freesound.org/s/418547/) by 14FPanskaBubik_Lukas, [511023](https://freesound.org/s/511023/) by ale-batec, [803168](https://freesound.org/s/803168/) by salemaudio, [536750](https://freesound.org/s/536750/) by egomassive, [71224](https://freesound.org/s/71224/) by adegenerate, [88502](https://freesound.org/s/88502/) by shakaharu, [68247](https://freesound.org/s/68247/) by shakaharu, [504383](https://freesound.org/s/504383/) by Joao_Janz, [651857](https://freesound.org/s/651857/) by Blodeson, [481075](https://freesound.org/s/481075/) by khenshom. Cut by `scripts/sounds.py`.
- Women's grunts: "[Female Grunts For Games](https://freesound.org/s/368843/)" by SkyRaeVoicing, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), cut into single sounds, filtered and levelled.
- "Tramline" kit and shoes, and the Apex, Viento and Forge racquets, are made up for this game. Tournament and venue names belong to their owners; this is an unofficial fan project.
