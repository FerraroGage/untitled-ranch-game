# Decisions

Choices made while building, so they can be changed later.

- **Own folder and repo.** The game lives in `ranch-game`, apart from the older game, so neither can break the other.
- **Title** is one value in `src/config.ts`.
- **The gate.** It shuts behind you on the first morning, opens at every sunrise and stays open until dusk. Leaving before surviving a night is not possible, or looting day 1 and walking out would be free money.
- **Leaving sells what you carry.** Loot in your backpack goes into the pot as you walk out, then your share is taken.
- **Loot restocks** in some places each morning, decided by the seed and the night number.
- **Tunnels** are a separate level reached by three hatches (barn, machine shed, old well). By day the Rake sleeps there, and loud noise wakes it.
- **Everything sits on straight axes.** Buildings and player pieces line up with the grid, which keeps collision and phone performance simple.
- **three-mesh-bvh** handles sight lines. Walking uses a grid of boxes, because doors and player-built walls change all the time.
- **Single player is a host with one guest**: the same code path as co-op.
- **The creature** is an original sculpt made for this game. The CGTrader model needs a login, is tagged "no AI", and a public web game would hand its files to anyone. It sits behind one interface (the `Creature` class in `src/render/rig.ts`), so swapping it is one change.
- **Guns** fire where you look, and a hit drives the Rake off. It has no health.
- **Guns hold a few rounds** (pistol 6, shotgun 2, rifle 5) and are loaded by hand, piece by piece. Your own shot happens at once on your screen and the host decides what it hit.
- **A shot is a trade.** A hit drives the Rake off. A near miss usually makes it flinch, less each time and less on later nights. Anywhere else it tells the Rake where you are.
- **Loud shots hurt your ears.** Everything goes dull and a thin tone rings for some seconds, worse indoors and underground, and a little if a friend fires next to you. The ringing can be turned off in Settings.
- **The world reacts to shots.** Birds leave the trees, animals and insects go quiet for up to 40 seconds, and at night something may answer.
- **Gun sounds are recordings** of real guns, layered from several microphones. The ringing tone is a recorded wine glass.
- **Making things takes time and you must stand still.** Bandages, flares, rattle cans and radio batteries can be made anywhere. Batteries, ammunition and mending the antique rifle need a workbench, and hammering there can be heard outside. Single player does not pause for it.
- **The rifle cannot be bought.** It has to be found and mended, and it is the loudest thing in the game.
- **Resolution looks after itself.** When drawing runs late the picture is drawn with fewer pixels and sharpened, down to half. It climbs back slowly and remembers which step was too much. It leaves the picture alone when the processor is the slow part.
- **Flat batteries** slowly recover a little charge, so nobody is left with no light at all.
- **No open-source license.** The game may be sold, so the code stays all rights reserved. Assets keep their own licenses, listed in `CREDITS.md`.
- **Closing the game mid-run** loses the pot and what you carried, like dying, but the gear you brought comes home. Otherwise closing the window would be a way to dodge a death.
- **The Windows version is an installer.** A single file that runs without installing has to unpack 300 MB on every start, and it failed on user folders with a space in the name.
- **The Android app is a web view** around the same built game, so every version speaks the same network protocol.
- **Grass grows in tufts of real blades.** There are four kinds: meadow, bunchgrass with seed heads, short turf, and reeds by the pond. Past a few steps each tuft swaps to a picture of itself, made from the same blades when the game loads, so the change is hard to see. Phones swap sooner.
- **There is one wind.** Gusts cross the ranch as a moving pattern, and grass, trees and their shadows, ferns, smoke, flames, leaves, puddles, the pond and the wind sound all read the same one.
- **A stock pond south-east of the house**, added so there is water for the wind to move. Wading slows you by up to half and is louder, and you can't build in it.
- **Things on the ground** are placed from one seed. Stones are cut out of two scanned sets, then stretched, turned and sunk, so no two match. They are only for looks and never block you.
- **Seeing through doors.** Inside a building, only what lines up with a door or window is drawn. The moon's shadows and the nearest lamp's shadows refresh on alternate frames.
- **The far screech** is made of real recordings: elk, barn owl and fox, slowed and echoed. You hear it while the Rake roams. When it is close, the animals go quiet instead.
- **Music** was written for the game and is played with recorded notes from real instruments: strumstick, harmonica, fiddle, upright piano, cellos, double bass and bowed psaltery. `tools/music.py` is the score.
- **The two day tunes each have a sour twin** in the same timing. The game slides from one to the other as the day runs out, when you are hurt, or in rain. There are long gaps between tunes.
- **Silence is the warning.** Music stops dead when the Rake is near. If it hunts you there is a second of nothing, then the chase music. Hiding is silent. Music has its own volume slider.
- **Its eyes** show as two faint points in the dark from about 60 meters, before the body can be seen. They fade up close.
- **It freezes for half a second** when it spots you, then drops to all fours. That gives you a moment to react.
- **The hand** uses an open WebXR hand for its shape and joints, with a leather glove made for this game over it.
