# Working notes (delete before release)

User wants (chat, Dec 30): finish everything overnight; public GitHub repo with web (Pages), APK and EXE that can all play together; must feel like a finished game. Be usage aware: at 98% of the 5-hour limit stop and wait for reset. If something needs the user, do it by controlling the computer if possible, else skip and report. Publish approved for THIS repo only: FerraroGage/untitled-ranch-game (name free, gh signed in). Follow skill public-repo:public-repo for README/site (no AI tells, no long dashes, no model names in repo). Commit author FerraroGage noreply. Slow commands: run independent parts in parallel, scripts under about a minute.

Env: Git Bash. `export PATH="$HOME/android-build/node22:$PATH"`. Python venv `.venv/Scripts/python` (numpy scipy scikit-image pillow py7zr). ffmpeg "C:/Program Files/CP3/ffmpeg.exe". No Blender. GPUs RTX 3080 + RX 9060 XT, Ryzen 5800XT. Edge installed (msedge.exe) for Playwright channel 'msedge'; no Chrome. No Chrome extension connected. Android: ~/android-build (env.sh sets JAVA_HOME, ANDROID_HOME; gradle-8.14.9, sdk platforms 34/36, build-tools 34/35). The Lumus signing key is for Lumus only: make a NEW key for this game in ~/.ranch-signing, never commit it. Electron 45 / electron-builder 26 for the EXE.

## Done
- M1 rules: src/data/balance.ts, src/core/rng.ts, src/sim/{layout,world,loot,backpack,pot,building,story,rake,move,sky,run}.ts, src/save/save.ts
- M5 net core: src/net/{protocol,host,client,peer}.ts. Host.connect(link), Client.receive/move/cmd/view. Loopback for single player: new Host(seed, true).
- Tests: `npx vitest run` 40 pass in about 3 s (rules, map, net, night1/3/6 with bot players in tests/bot.ts).
- Sounds: tools/sounds.py -> public/audio/NAME_i.mp3 + index.json {name:{n,loop}}. Sim event names equal sound names.
- assets-raw/ (gitignored): models/ (Poly Haven gltf, 51 + tree textures), textures/ (25 sets color/normal/arm/height 1k), hdri/ (kloppenheim_07, misty_pines, overcast_soil, rogland_moonlit_night, qwantani_moon_noon_puresky, kloppenheim_02 at 1k), alpha/ (twig and grass masks, dry grass color), credits.json (Poly Haven credits).

## Next
1. Foliage textures (python): fir branch card by stamping twig sprigs from fir_tree_01_twig_diff (1024 px; sprigs at x320-660 y405-790, x650-980 y460-850, x670-960 y40-375, x195-425 y45-315; mask alpha/fir_tree_01_twig_alpha_1k.png) along a spine; grass tufts from grass_medium_01_dry_diff + alpha (1024 px boxes: 200-496x765-925, 600-800x768-877, 29-205x896-1024, 243-509x899-1024, 592-800x893-1024). RGBA, bleed color.
2. tools/models.mjs: gltf-transform simplify, 512 px textures, KTX2 via ktx2-encoder/gltf-transform with sharp decoder (ETC1S), meshopt -> public/models/*.glb; surfaces -> public/tex/NAME/{color,normal,arm}.ktx2. Parallel processes. Keep total download < 40 MB.
3. tools/sculpt.py: creature (thin pale long-armed crawler/stander, sunken eyes, claws) and player (winter coat, hood, gas mask) and gloved hands as signed-distance shapes -> marching cubes -> skin weights by bone distance -> GLB. Animation is procedural in src/render/creature.ts with planted feet.
4. src/render: renderer (WebGL2, half-float target, own final pass: tone map, grain, vignette, dither, gamma, cold/hurt edge), sky dome + env blend from sky.ts darkness/weather, terrain splat + wet, grass, trees with LOD, buildings from layout.ts as separate boards, tunnels rock mesh, props instanced, doors, player pieces, lights pool, flashlight with shadow and beam, fires, rain, breath, players, creature, hands, wristwatch.
5. src/audio, src/input (keyboard/mouse, touch, gamepad), src/ui (menu as ledger/clipboard/worn paper, shop, tokens, settings, credits, lobby with code + QR, brightness setup, backpack, build picker, notes, captions, prompts, results).
6. M6 to M8 content checks, screenshots (wide, close, dark interior, action, phone), frame rates with device named, balance.
7. PWA, CREDITS.md + in-game credits, Pages workflow, Electron EXE, Android APK (WebView, new key), releases, README, live check.
8. Final report: list what only the user can do (creature license/login, real phone and iPad, headphones, real Wi-Fi with friends, is it scary) and what is untested.
