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
- **The creature** is an original sculpt made for this game. The CGTrader model needs a login, is tagged "no AI", and a public web game would hand its files to anyone. It sits behind one interface (`src/render/creature.ts`), so swapping it is one change.
- **Guns** fire where you look, and a hit drives the Rake off. It has no health.
- **Flat batteries** slowly recover a little charge, so nobody is left with no light at all.
- **No open-source license.** The game may be sold, so the code stays all rights reserved. Assets keep their own licenses, listed in `CREDITS.md`.
