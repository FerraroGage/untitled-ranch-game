# Untitled Ranch Game

A first-person survival horror game for one to eight people. You take a caretaker job on an abandoned ranch in the northern Rockies. You search it by day. Something hunts you at night.

**[Play in your browser](https://ferrarogage.github.io/untitled-ranch-game/)**

![The creature caught in a flashlight beam at night](docs/night.jpg)

## Get it

| Device | How |
|---|---|
| Windows | [Download the .exe](https://github.com/FerraroGage/untitled-ranch-game/releases/latest/download/UntitledRanchGame-Windows-x64.exe) and open it. It is not signed, so Windows may warn you. Choose More info, then Run anyway. |
| Android 8 or newer | [Download the .apk](https://github.com/FerraroGage/untitled-ranch-game/releases/latest/download/UntitledRanchGame-Android.apk), open it, and allow installs from your browser when asked. |
| iPhone and iPad | Open the [game](https://ferrarogage.github.io/untitled-ranch-game/) in Safari, tap Share, then Add to Home Screen. Safari cannot show a web page full screen, but the Home Screen game is. The game shows you how the first time. It keeps its own save there; Settings can move yours over. |
| Anything else | Play in a browser with WebGL 2. After the first visit it also works offline. |

All versions play together. The Windows and Android versions update themselves from v1.5.0 on, and your progress stays on the device. On an old or slow device, choose Lowest under Settings, Picture quality. If games make you feel sick, turn down Camera movement in the same place.

## How it works

A day lasts about eight minutes and a night about four and a half. Search buildings, sell what you find in the sell box at the gate, and board up somewhere before dark. The gate is never locked. Walk down the road past it, leave, and you keep your share of the pot. Stay and the next night pays more. Leaving or dying sets the pay back to the first night, and dying also costs you the pot, your loot and the gear you brought. In a group anyone can leave early, shop at home and watch while the others play on.

Somewhere in the thicket east of the ranch there is a bunker with a slit in its door. Whoever lives there sells a few things, other ones each day, and takes the money from your share of the pot. While the creature is near, the slit stays shut.

It cannot be killed. It stalks you out of sight and attacks when you are not looking. Its eyes shine only when a flashlight falls on them. Crouching, moving slowly and keeping your light off make you harder to find, and the sound sign at the top left shows how loud you are. Its home is under the ranch. Going in there is a bad idea. At dusk it climbs out of the old well or a trapdoor, and you can watch it do so.

Your health is three bandages. Each hit from the creature takes one. A long fall or the cold takes half. Wounds heal slowly by themselves and use up food. With an empty stomach it takes far longer and tires you a little.

Make or buy an axe, a shovel or a pickaxe and the ranch gives you more: wood from trees, scrap from soft soil, metal from rusty boulders. Every swing can be heard.

Beyond the fence are woods, clearings and two mountains. Deer, hares and elk feed there, foxes hunt there, a white one lives up in the snow, coyotes come out at dusk, berries grow there, and you can hunt, plant potatoes and cook over a campfire or a stove. Each morning something different is going on out there: crows circling, smoke above the trees, a red cloth on a post. An old logging road in the north is a second way out. It is a long walk, but it pays more.

Pick an outfit and one of six classes at the campfire before you go in. Each class can do one thing nobody else can. To build, look where you want something and hold. The game picks the next piece: floor, walls, door, then roof. You can also choose every piece yourself, from stairs and log gates to rain barrels and barbed wire, or strengthen what already stands. Take apart marks what you look at in red and removes it.

Generators power lamps, stoves and other things in the houses, so fuel is worth carrying. The lake can be fished, and you can drink from it. Too hot or too cold both wear you down, and a small thermometer shows which way you are going.

Guns drive it off if you hit. If you miss, everything in the valley knows where you are, and your ears ring. Scrap makes bandages, flares and rattle cans that lure it away. The workbenches make batteries and ammunition, and can mend an old rifle if you find one.

![A camp somebody left behind](docs/day.jpg)

![Wind crossing the stock pond in the rain](docs/pond.jpg)

| | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Move, look | WASD, mouse | Sticks | Left thumb, right thumb |
| Use, search, revive | E | A | Hand button |
| Chop, dig, mine | Hold E | Hold A | Hold the hand button |
| Run, crouch | Shift, Ctrl or C | LT (no gun out) or L3, B | Run button, watch the prompts |
| Flashlight | F | X | Torch button |
| Build | B | LB | Hammer button |
| What to build | 1 to 4, scroll, or hold Q | Left and right on the d-pad | Tap the strip |
| Backpack | Tab | Y | Bag button |
| Map | M | View | Map button |
| Mark what you look at | G or middle mouse | Press d-pad up | Flag button |
| Change gun, shoot | Q, left mouse | RB, RT | Gun button, target button |
| Aim, reload | Right mouse, R | LT, d-pad down | Reload button |
| Quick wheel: heal, eat, light, throw | Hold Z and lean the mouse | Hold d-pad up and lean the right stick | Bandage button, then tap |
| Craft | K | In the backpack (LB and RB turn the page) | In the backpack |

Every key can be changed in Settings. F3 shows frame rate, position and what is being drawn, and lists more views of how the world is put together.

The map fills in as you find places, and the group shares it. Tap it to put a flag down. Marks and flags show up for friends in the world, on the compass and on both maps.

To play with friends, tap Multiplayer. You can join a game that is already going. Open groups on your own network come first in the list. Whoever comes in later gets a part of what is earned from then on. The website, the Windows game and the Android app can all be in one group, and everyone needs an internet connection to find each other. Up to eight people can play when all of them connect directly, as on the same Wi-Fi. If somebody needs the relay, four is the most. On an Android phone use the app, because a browser there often cannot find devices on its own Wi-Fi. An open group shows up in the list for anyone looking. A friends only group needs the four letters or the code to scan. Shots hurt your friends too, unless whoever starts the group turns friendly fire off. The fastest computer runs the game for everyone, and that device has to stay open.

In the backpack, click something to eat, use, drop or scrap it. You can also drag it onto a quick slot, into the scrap box, or off the page to drop it. On a touch screen, hold it for a moment first.

## Build it

You need Node 22.

```
npm install
npm run dev
npm test
npm run build
```

`dist` is then a finished website. For Windows, run `npm install` and `npm run dist` in `desktop`. For Android, run `gradle assembleDebug` in `android` with JDK 17 and the Android SDK.

## Known problems

- Players connect directly to each other. Where a network blocks that, a backup connection passes the traffic on. There are two, each with a monthly limit. Once both are used up, those networks cannot join until the next month.
- Everyone in a group needs the same version. The game says so if they differ.
- Gamepad support has not been tried with a real gamepad.

## License and credits

The code is all rights reserved. Models, textures, sounds and typefaces keep their own licenses, listed in [CREDITS.md](CREDITS.md).
