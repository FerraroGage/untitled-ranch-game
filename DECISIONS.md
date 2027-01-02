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
- **Its eyes** are dark until a flashlight falls on them, like any wild animal's. In the beam they show as two points from far off, before the body can be seen.
- **It freezes for half a second** when it spots you, then drops to all fours. That gives you a moment to react.
- **The hand** uses an open WebXR hand for its shape and joints, with a leather glove made for this game over it.
- **Tools are made or bought, and work is loud.** An axe fells trees for wood, a shovel turns soft soil for scrap, a pickaxe breaks the rust-streaked boulders for metal. Chopping and mining can be heard far away. Trees stay down for the whole run, and soft soil comes back each morning.
- **A falling tree is heavy.** It cracks first, then falls away from whoever cut it. If it lands on the Rake, the Rake runs.
- **Far trees are pictures**, taken of the real trees from 8 or 12 sides when the game loads, with their color and the way each needle faces. The two nearest sides are mixed, so the picture turns with you and is lit like the real tree. Real tree and picture trade places dot by dot, so nothing jumps.
- **Detail follows the frame rate.** If drawing is slow the picture gets smaller first, then far things get simpler sooner. If the processor is slow, detail goes and sharpness stays. Grass has a floor, so a field never goes bare.
- **Lowest quality** leaves out shadows, bumps and roughness and uses a simpler sum for shine. Old phones, two-core machines and computers without a graphics chip start there. A device that still struggles opens one level lighter next time, unless the player chose the quality.
- **Progress is kept in three places** on the device: two live copies and one taken when a new version first starts. The newest good one wins, and a copy that cannot be read never replaces one that can.
- **Installed versions update themselves.** Windows fetches the new version in the background and installs it when the game closes. Android asks first, and does not use mobile data unless told to. Nothing updates during a run.
- **The valley goes on past the fence.** The ranch keeps its size, but there is now walkable land around it, more than twice as much ground: woods, clearings, hills and two mountains worth climbing. The far peaks are only a backdrop.
- **No path is the path.** Trails bend, fork and meet again, so there is always another way round. The fence is down in six places.
- **Every morning three things are going on somewhere**, each in a different direction: crows over something dead, smoke from a camp someone just left, a red cloth tied to a post. Each has loot around it. They come from the run's seed, so everyone in a game sees the same ones and no two runs go the same way. What nobody took is gone the next morning.
- **There are two ways out.** The gate is close. The old logging road in the north is far, but the buyer there pays 15% more.
- **Food can be hunted and grown.** Deer, hares and elk feed in the open and run from noise, light and the Rake. Potatoes take most of a day. Cooking needs a fire, and a fire can be seen.
- **Animals are never the real danger.** A bull elk warns before it charges and one knock never kills. Coyotes only bite somebody badly hurt, and never take the last of their health. What they do is raise the price of a mistake.
- **Coyotes are kept off by the same things the Rake notices.** Light, noise and fire drive them away. A body left lying at night is gone in the morning.
- **Pelts are sold as hides.** Coyotes and foxes give no meat. Their pelt is the same item as a deer hide, so there is one thing to learn and one price.
- **At most 16 animals are alive at once.** Every guest is sent where they are 15 times a second. Animals nobody is near are moved closer to people, always out of sight and 60 meters off.
- **Light has weight.** On every level but Lowest, mist is worked out along each line of sight, so sun, moon, lamps and flashlights cut real beams through it and trees throw shadows in it.
- **The camera is a head.** It leans, breathes, lands and flinches. Heavy steps, falling trees, thunder and gunshots shake it. Camera movement in Settings turns that down or off.
- **The sun moves and breaks through.** It rises in the east and sets in the west. Clouds open and close at the same times for everyone in a game, so some mornings are bright and some hours turn gray. Bright light with real shadows makes the gray and the night feel worse, which is the point.
- **Better light instead of more things.** Haze takes its color from the sun, leaves let light through, cloud shadows drift over the land, and bright spots glow a little. Shadows past 33 m are read from the picture of the land from above instead of being drawn again.
- **The far mountains are shaped by an erosion formula** and carry a finer picture of their own slopes, so ribs and gullies cost almost nothing to draw.
- **Getting the graphics chip ready is cheap.** While loading, one frame holds everything in the valley, but each thing draws a single triangle. Drawing all of it at once made weak devices stall or give up.
- **Light bounces.** On High, each surface picks up some color from lit things around it on the screen, and everywhere daylight comes back up off the ground and in through windows. Real ray tracing is not possible in a browser.
- **Frame rate is the player's choice.** A limit works everywhere. VSync can only be turned off in the Windows app, and takes effect the next time it opens, because it must be chosen before the window exists.
- **Two dead starts mean Lowest.** A player cannot change the picture quality in a game that closes while loading, so after two in a row the game does it.
- **Light inside buildings is worked out ahead of time.** `node tools/bake.mjs` traces how daylight and lamp light bounce through every room and saves it as one small file. The game blends it by time of day and by which lamps are on. Run it again after moving a wall, window, lamp or furniture.
- **Built things share one surface.** All built materials are layers of one picture, so a whole building is drawn in a few calls.
- **Fog is weather, not a filter.** Clear days are clear. When fog comes in, the view distance follows it, and things only stop being drawn once the fog has fully hidden them.
- **Grass fades by dots.** It thins out with distance in a fixed pattern of dots, so nothing appears next to you.
- **No two trees match.** Height, width and lean vary, from saplings to old giants.
- **The menu is a place.** Your group sits at a fire outside the gate, wearing what they picked.
- **Outfits are free.** They only change looks. They have nothing to do with the class you pick.
- **Open groups have no server.** A host who opens a group takes one of 14 known names on the free meeting service, and anyone looking asks each name. So at most 14 open groups can be listed at once.
- **Building forgives.** Anything taken down unharmed within 20 seconds gives everything back. Walls can be changed or strengthened where they stand.
- **Auto holds a frame rate.** You say how smooth, and the game keeps giving up the things you notice least until it gets there: glow, haze, far detail, then sharpness. If a smaller picture does not make it faster, it goes back to the sharp one. It remembers what worked for the next start.
- **Sound comes first on phones.** Only the echo of the room you are in is worked out, and fewer sounds play at once, because broken sound is worse than plain sound.
- **Tips are short visits.** A tip stays 4 to 8 seconds, depending on its length, and never comes back.
- **Three bandages are your health.** The creature takes a whole one with each hit. A long fall, an empty stomach, the cold and a bear trap take half. Hunger never takes the last half, so it cannot kill you by itself.
- **The creature always knows where you are.** It keeps coming back to look, and hiding buys time, not safety. A rattle can still draws it away for a moment. Its eyes only shine in a flashlight.
- **The map is live and there is a compass.** The compass, the small map, the big map and the marks in the world read one list, so they always agree: the box, the ways out, friends, marks and flags. The creature is on none of them, unless somebody marks it.
- **The map is surveyed from the real ground.** Its height lines, woods, roads, fences and buildings are worked out from the same numbers as the land itself. The small map is cut from the same drawing. Nothing on it is drawn by hand, so it cannot be wrong after the land changes.
- **Places are inked in once somebody has been there.** Until then they are faint pencil without a name. The gate, the farmhouse, the road, the drop box and the old road out are always there, so nobody gets lost. The group shares what it found, and a run that is picked up again still knows it.
- **Names never cover each other.** Each name looks for room beside its place. If there is none it waits until you look closer.
- **A mark is one press.** The host works out what you were looking at, so nobody can mark a thing they could not see. A mark stays 40 seconds, two per person. A flag on the map stays until it is moved, taken away or reached.
- **Posts point home.** Where trails meet there is a post, and its arrow points to the trail that leads to the farmhouse. Poles, heaps of stone and dead trees stand where one part of the valley ends. No words on any of them, and all of them are on the map.
- **Every page works with a gamepad.** The d-pad or the left stick goes to the nearest thing in that direction. Arrow keys do the same.
- **Nights are shorter**, 4.5 minutes instead of 6, because the creature now leaves fewer quiet stretches.
- **Containers open.** Drawers slide, lids lift and doors swing while you search, and stay ajar after, so you can see what has been searched.
- **Building picks the next piece for you.** Easy is on when you open building: look down for a floor, ahead for walls, up for a roof, and hold. It leaves the last side for a door and picks the material you have. The full list of pieces is one tap away.
- **Nothing unseen is drawn.** Trees and plants first find their front-most pixel cheaply, furniture is skipped when a wall hides it, and lamps that light nothing are left out of the math.
- **The ground has three rings.** Full detail is close to you, less further out, and the rings trade places in a pattern of dots instead of along a line.
- **On a computer, Auto protects the far view.** Above about 70 frames a second it only gives up a little sharpness. Trees and furniture never get simpler just to reach a high number.
- **Phones aim for 120 and settle for less.** Pick for me tries 120, then 60, then 30, going down when the picture would suffer or the phone reports heat. Behind menus and in the background the game nearly stops working.
- **Nothing repeats.** Every board shows its own stretch of wood and has its own tone and end joints. Mud, plaster and concrete are cut up and blended. Water stains, soot and old burns follow the building, not the picture.
- **The gate is solid.** It opens in the morning, when the pay is counted. The creature goes around by the gaps in the fence.
- **Comfort is a setting.** Camera movement is a slider, down to none. The edges can darken while you move, and the middle dot can be bigger.
- **Touch buttons say what they are by shape.** Actions are round and fan out from the big one under the thumb, shooting is red, and pages are small squares at the top.
- **The relay login is public on purpose.** Every player's game needs it, and a page has nowhere to hide it. It lives in `public/relay.json`, so it can be changed without a new version. It has no card behind it, so the worst that can happen is that the free amount for the month runs out. `tools/netcost.mjs` measures how much a group uses.
- **Each class can do one thing nobody else can**, has one bonus and one limit, and brings no free gear. Two of the same class do not add up. Every number is in `src/data/perks.ts`, and the cards and the rules read the same ones.
- **Pay grows with nights in a row.** Walking out takes your share as it stands and starts you at the first night next time, while friends play on for their own money. Dying takes everything from that stay. Money, training and gear that were at home before are never touched. The result is written the moment it happens, so loading a stay again cannot undo a death.
- **The man in the bunker** takes money from your own share of the pot, never from a friend's. He is dearer than home (1.3 times by day, 1.9 at night), buys loot for three quarters of what it is worth, and has other goods each day. His slit shuts while the creature is within 45 m and for 14 seconds after. No voice was recorded, so he talks in short written lines.
- **One wheel for everything you can use.** It fills itself from the gear table. The old keys still work.
- **People are made of separate garments.** Coat, pants, boots, gloves, mask and bag are each sculpted on their own (`tools/person.py`), so hems and cuffs have real edges, and each one says which color the player picked for it. Layers that lie on each other follow the bones the same way, so a knee does not come through a coat.
- **Feet decide, the body follows.** A foot stays exactly where it was put until the body has passed it, then swings to where the body will be. Hips, arms, bag and head are worked out from that, so no speed or slope makes anyone slide.
- **One count of steps.** Your view, your hands and the sound of your steps read the same count of ground covered. Turning the motion setting down makes the movement smaller. Turned off, the view only changes height.
- **What others do is read from what the game already sends.** Blows, shots, reloads, eating and bandaging come from events, and somebody standing still beside a friend on the ground is shown helping them up.
- **A new weapon needs three short lines:** `src/render/holds.ts` for how others hold it, `src/render/feel.ts` for how it kicks, and `SWING` and `BITE` in `src/render/tools.ts` if it is swung.
- **Weather has a place.** Fronts drift across the valley, so it can rain at the house, be dry at the pond and snow in the north at the same moment. It is worked out from the seed, the time and the place, so nothing has to be sent and everyone sees the same.
- **The north is cold.** It is about seven degrees colder there than at the gate, and high ground and nights cost a little more. Rain turns to sleet and then to snow. Snow piles up in two to three minutes of heavy snowfall and takes much longer to go. Some lies in the coldest places from the first morning.
- **Snow lies where it can fall.** One picture of the valley from above knows every roof, porch and overhang, so rooms, tunnels and the ground under a porch stay dry. A little blows in at open doors.
- **Tracks in the snow are a gift.** The creature leaves long prints with toes, unlike anything else, and they stay until new snow fills them. Phones on Low and Lowest leave them out.
- **Snow is quiet.** Insects, leaves and birds fade there, so the insects going silent warns you less. The tracks make up for it.
- **Mornings start light.** A day begins a quarter dark instead of half, and daylight is a bit stronger, so the first look at the ranch shows the ranch. Nights are as dark as before.
- **The chapel and the sawmill are named on the map from the start,** so there is always somewhere to head for. Everything else is still found by going there.
- **On Low and Medium small things disappear sooner the smaller they are.** Trail posts and heaps of stone were drawn as far out as houses. Junk and posts cast no shadow on Low, and far animals move every other frame.
- **The game goes straight to the menu when it has loaded.** No button in between and no brightness page. The slider is in Settings. Sound starts with the first click or key, because browsers do not allow it sooner.
- **Every tree grew its own way.** About one in five is a sapling, one in six a tall pine with a bare lower trunk, one in sixteen a giant, and some are dead. Wood goes by how thick and tall the tree really is: 2 from a sapling, about 15 from an ordinary one, up to 48 from a giant. Dead ones give less. The prompt says how much before you swing.
- **Near trees are as full as their far pictures.** On Low they used to have fewer branches up close than from afar.
- **Trees and ground are skipped square by square, then one by one, against the view itself.** Before, trees up to 80 degrees to each side were drawn. On Medium and High a tree or house just outside the view still throws its shadow into it.
- **Buildings and the gate are drawn as far as the weather lets you see.** Past about 55 meters they are only walls, roof and big boards. Trees are drawn about a quarter further out than before.
- **The version after 1.9.0 is 1.9.2.** Installed games only update to a higher number.

## Loading never waits without end

The game opens by itself now, so a single file that never answered would leave the loading page up forever. If nothing arrives for 20 seconds, missing files are asked for again, three times in all, and then the page says what is wrong. Fonts get 6 seconds and the credits none.

## Trees, developer tools and building (1.9.3)

- **Trees go through five stages:** full, lighter, fewer branches, a lit picture, a flat picture. They can now be seen about a third further away on High. Changes between stages are spread out with a fine pattern so nothing pops.
- **F3 shows numbers, and F3 with another key shows how the world is drawn.** L colors the tree stages, G shows which squares are drawn, B shows the wireframe, and V flies the camera away while the drawing stays where you stood. The same switches are in Settings.
- **iPhones cannot show a web page full screen,** so the game explains how to put it on the Home Screen instead. It asks once, it can be skipped, and it stays in Settings. The Home Screen game keeps its own save.
- **New walls are clean.** Water stains and soot are painted onto the old houses. They were also on walls you had just built, where they looked like broken shadows.
- **Boards meet.** Gaps between built boards let daylight and sun streaks through. Built things also have a soft shadow where they touch the ground now.
- **There is no Easy tab.** The next piece is always picked for you until you choose one yourself. Choosing the same one again hands it back.
- **Taking apart goes by what the dot is on.** Before, the closest middle point won, which was often the floor or a neighbor. The Take apart tab marks the whole piece red and uses the normal build button.
- **Seven new pieces:** open frame, railing, log gate, barbed wire, iron stove, rain barrel and garden box. The stove burns two and a half times as long as a campfire. The rain barrel fills faster in the rain.
- **Food:** stew, baked potato and berry tea are cooked. Soup and honey are found. Berries go in the backpack instead of straight in your mouth. A potato bakes by itself, so two potatoes no longer make a cooked meal.
- **Saves from before still open, but everybody in one game needs the same version,** because the new pieces and dishes are sent between players.
- **Runs put away in 1.9.2 still open.** They used to be thrown away whenever the number for playing together went up. `OLDEST_RUN` in `src/config.ts` says how far back is fine, and `tools/upgrade.mjs` tries it with two real builds.
- **Groups of eight, or four with the relay.** Eight people send a lot more, and the free relay has only 500 MB a month. The game cannot tell for sure who is on the same Wi-Fi, so it goes by whether somebody needs the relay. Friends' flashlights only light the ground for the nearest one or two, as before.
- **Anyone with the code can come into a run that is going, and open groups stay on the list.** What is in the pot by then still belongs to the others. Somebody who died or was already paid cannot come back into the same run. A group that starts as friends only never shows up in the list.
- **"On your network" compares a short word made from the address the router shows to the outside.** Only open groups send it, and only to somebody who asks for the list. Those two devices talk directly then anyway.
- **1.9.4: a device that comes back during a run is always the same person,** even before its old line is seen to be gone. In 1.9.3 it came in as somebody new, without its things. A run that is given up leaves a small note behind, so an older copy can never bring it back.
- **Nothing is reached through a wall.** House walls, shut doors and built walls stop your hands. Something low behind furniture can still be reached over.
- **Nothing new may freeze the game.** Surfaces that appear during play are prepared while loading. Any that were missed are built in the background, and the thing shows up once it is ready.
- **The yard is one shape.** Only the parts in view are on its list of triangles, and wire and nails are left out from afar.

## One backpack, healing, friendly fire and the white fox (1.10.0)

- **Everything carried is in one grid.** A click opens a small menu beside the thing with all that can be done with it. Dragging works too: onto a quick slot, into the scrap box, or off the page to drop it. On a touch screen a short hold picks a thing up, so a swipe still scrolls, and the bottom of the page is a place to drop things because the page fills the screen.
- **Stacks are two to four times as high, and the pouch holds 900 pounds instead of 90.** What you can sell still takes up spaces, because choosing what to carry home is part of the game.
- **Scrapping gives back half of what something takes to make, rounded down.** Food and medicine that nobody can make give nothing. A test makes sure that making and scrapping never earns materials.
- **Wounds heal by themselves, half a bandage at a time.** It costs food. With an empty stomach it takes about four times as long and costs a little stamina instead. Hunger no longer wounds you. Nothing heals right after a hit, or while freezing or overheating.
- **No film plays when the Rake appears.** It climbs out of the old well or a trapdoor in the world itself, and whoever looks can watch. The short films at the gate and at the end of a run are still there.
- **Keys 1 to 4 pick the kind of thing to build,** the wheel goes through that kind, and holding Q shows all of it.
- **Friendly fire is on, and whoever starts the group can turn it off.** Shots, arrows and spears count. Somebody who is hiding cannot be hit, and a friend who goes down can be helped up.
- **The white fox only lives in the snow up north.** It is the red fox with a winter coat, and its pelt is worth more than any other.
- **Hands and flat ground have far fewer triangles.** Photos before and after look the same.
- **The sky and the far mountains are painted last, and only where they show.** They used to fill the whole screen first and then get covered. Measured on the phone setting, each pixel is now painted about 1.5 times instead of 2.7 to 3.4. Something tiny still has to be drawn first, because it keeps the nearest depths free for the hands.
- **Full precision stays in the shaders.** The phone settings already leave out bloom, depth of field and contact shading. Lower precision was left alone because it can make far ground, grain and sky shimmer on some phones, and that cannot be checked here without a real one.

## Cooler phones (2.0.0)

- **Above 60 a second, phones draw every other picture from scratch.** The one in between is the last picture, turned and moved to where the eyes are now, like headsets do. Turning stays as smooth as 120. Creatures, hands and grass move at 60. It can be turned off in Settings.
- **Blood, frost and hiding shade are only worked out while they show.** The picture stays the same, and the last step of every frame costs about a quarter less.
- **The developer screen lets touches through,** and on phones it stays clear of the map, backpack and menu buttons.

## Van, gate, servers and plain words (2.1.0)

- **The gate is never locked.** Walking well past it opens one question: leave with this much money, or not. It comes back only after stepping away. The first time somebody returns to an exit, the game says what it is.
- **The van comes once a day** to a random flat place on a trail, at least 70 meters from everybody, and stays about four minutes. It waits for buyers and for anyone standing in front of it. It costs 15% more than the shop in the menu.
- **No engine recording was found with a fitting license,** so the van uses the real generator recording at another speed.
- **Guns only work from the three slots.** Equip puts one there by itself, so nobody has to learn about slots first.
- **Broken guns keep firing** at about a third of the effect and take 2.6 times as long to load. Making the same gun again fixes it. Bought and found factory guns do not wear out.
- **Five servers, not four:** three that help players find each other (PeerJS, Cloudflare, Render) and two relays (ExpressTURN, Metered). A game sits on all three at once and a search asks all three.
- **Automatic relay choice** goes by data left, unless another one is more than 60 ms faster and has over a fifth left. The data count is shared through the Cloudflare server and is only a guide.
- **The Render server lives on its own branch,** `server`, so updates to the game never restart it. It sleeps when unused and takes up to a minute to wake.
- **The menu only rebuilds what changed** and has no slide, so a tap answers at once.

## Found guns (2.1.1)

- **Found guns can be used right away.** They stay loot until Equip is pressed, so they can still be sold. How many shots each one has is luck.
- **Crafted and fixed guns get a random life too,** but a longer one than found guns. Only guns from the shop never wear out. The game shows their shape in words and never a number.
- **A broken gun takes twice the materials to fix,** so it pays to fix it before it breaks.
- **A damaged gun cannot go in a chest and does not come home.** Otherwise storing it would fix it for nothing. Leaving sells it.

## Lighter Lowest (2.1.2)

- **Lowest was not light where it counted.** It drew few things, but every pixel still ran the full lighting. Timed without a graphics chip, the ground took half of a picture and grass most of the rest.
- **The ground is painted once into one big picture** of the whole valley while loading. Fires and snow are still added live.
- **Grass is lit at its corners,** and fog is worked out at corners too. The flashlight's lens pattern is a sum instead of a picture.
- **Each square of ground shows one amount of detail,** so no pixel is worked out twice.
- **A phone that is down to 30 shows 60** by turning the last picture, the same way it does at 120.
- **Graphics work is compared with software drawing** (`--use-angle=swiftshader`). A fast graphics card hides the difference.

## Lighter Low and Medium

- **Low works like Lowest where it counts:** ground painted once, grass lit at its corners, plain light. It keeps its bump detail on objects, flashlight shadows, passing cloud shade, and full light on skin and your hands.
- **Low looks twice at the soil up close,** because it is sharper than Lowest.
- **Medium only uses the painted ground from 48 meters out,** where the ground already had no bumps. Everything near you is as before.

## Ultra, and better looks from Medium up

- **Ultra is new.** It is High with more: trees, grass and plants keep their full shape farther out, sun shadows reach 48 meters and are sharper, lamps throw finer shadows, and the air and bounced light are worked out more finely. Auto never picks it.
- **Medium gets light that bounces between things,** which only High had, and sharper sun shadows.
- **Lowest and Low give up shape where it costs:** coarser ground, and far fewer triangles in your hands and what they hold. Their surface pictures stay, so it shows less.
- **Lowest and Low draw grass as whole clumps,** never as single blades.
- **Lowest has its sunlight worked out at corners and its shadows painted ahead.** Buildings, player builds and trees throw flat, simple shadows into one picture of the valley. It is painted again every 30 seconds, and right after something is built or cut down, and fades over in 6 seconds with a fine pattern. Flashlights, lamps and fires stay live, because nights need them.
