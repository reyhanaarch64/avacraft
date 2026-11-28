# AVACRAFT

AVACRAFT is a lightweight, mobile-friendly voxel survival game built with
vanilla JavaScript and WebGL2. The Node.js server uses only built-in modules
and generates the procedural texture atlas from the resource pack when needed.
There are no npm dependencies or frontend frameworks.

Requires Node.js 18 or newer. From the project root, run:

```sh
npm start
```

Open `http://localhost:7799`. The server binds to `0.0.0.0` by default, so a
phone on the same network can connect using the computer's LAN address. Set
`HOST` or `PORT` to override the bind address or port.

Choose **play** to load a saved world or create one with a custom seed.
Survival is the default mode and starts without items; creative mode provides
a stocked inventory and a data-driven block catalog. Mobs load behavior,
model, animation, and synthesized sound profiles from their packs. Blocks,
items, block models, and recipes are pack-defined. Player/mob state, world
seeds, and edited blocks are stored in IndexedDB. Terrain includes caves and
seeded river valleys; swimming slows movement and follows terrain-driven
currents. Settings are grouped into graphics and controls categories.

Touch controls use the left stick to move, the right side to look, and the
on-screen buttons to mine, place, and jump. Open inventory with **inv** or
**e**; click selected food or use the place button to eat. Desktop controls:
WASD, mouse drag to look, left click to mine or attack, right click to place
or use, space to jump, and number keys to select hotbar slots.
