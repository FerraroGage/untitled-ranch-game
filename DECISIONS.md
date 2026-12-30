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
- **Flat batteries** slowly recover a little charge, so nobody is left with no light at all.
- **No open-source license.** The game may be sold, so the code stays all rights reserved. Assets keep their own licenses, listed in `CREDITS.md`.
- **Closing the game mid-run** loses the pot and what you carried, like dying, but the gear you brought comes home. Otherwise closing the window would be a way to dodge a death.
- **The Windows version is an installer.** A single file that runs without installing has to unpack 300 MB on every start, and it failed on user folders with a space in the name.
- **The Android app is a web view** around the same built game, so every version speaks the same network protocol.
- **Grass is single blades**, split into tiles that follow you. Only tiles in view are drawn, with fewer and wider blades further out. Phones get wide blades plus textured tufts.
- **Things on the ground** are placed from one seed. Stones are cut out of two scanned sets, then stretched, turned and sunk, so no two match. They are only for looks and never block you.
- **Seeing through doors.** Inside a building, only what lines up with a door or window is drawn. The moon's shadows and the nearest lamp's shadows refresh on alternate frames.
- **The far screech** is made of real recordings: elk, barn owl and fox, slowed and echoed. You hear it while the Rake roams. When it is close, the animals go quiet instead.
- **Its eyes** show as two faint points in the dark from about 60 meters, before the body can be seen. They fade up close.
- **It freezes for half a second** when it spots you, then drops to all fours. That gives you a moment to react.
- **The hand** uses an open WebXR hand for its shape and joints, with a leather glove made for this game over it.
