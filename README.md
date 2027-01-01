# Work from home

A first-person building game. You have an easy job, a house on Maple Row, a big back garden and a scrapyard at the end of the road. Build whatever you want.

Runs in the browser on phones (touch) and computers. Three.js for graphics, Rapier for physics. All textures, models and sounds are made by code in this repo.

## Run it

    npm install
    npm run dev

`npm run build` writes the site to `dist/`. `npm run build:single` packs the whole game into one HTML file.

## Cloudflare

`wrangler.jsonc` is already set up. Connect the repo once and every push to the production branch goes live:

1. Cloudflare dashboard, Workers & Pages, create, connect to GitHub, pick `work-from-home`.
2. Build command: `npm run build`. Deploy command: `npx wrangler deploy`.
3. Production branch: `main`. Save and deploy.

On an iPhone, open the site in Safari, then Share, Add to Home Screen. It runs full screen and picks up new versions the next time it is opened.

## Controls

| | Computer | Phone |
|---|---|---|
| Walk, run | WASD, Shift | Left thumb, push further to run |
| Look | Mouse | Right thumb |
| Take, fix, chop | Click | Green button |
| Use, sit, open | E | Green button |
| Turn, tip over | R or wheel, T | Turn, Tip over |
| Drop, throw, to bag | G, Q, X | Buttons |
| Cut, pin, carry whole, paint | C, F, V, P | Buttons |
| Undo (up to 40 steps) | Z or Ctrl+Z | Undo |
| Fine adjust: freeze a piece, then nudge, turn, tip or roll it | N | Adjust |
| Take a rope, chain or bungee off the part you look at | U | Untie |
| Drive | WASD or arrows | Arrow buttons |
| In the seat: set up wheels, servos and the rest | C, then click a part in the picture | Controls, then tap a part in the picture |
| In the seat: extra buttons | 1 to 4 | 1 to 4, shown once something uses them |
| Free or connect the wheel you look at | L | Spin freely, Connect drive |
| Joint: solid or turning | J | Make it turn, Make solid |
| Bag, map, menu | B, M, O | Top right |

## How pieces join

A piece joins whatever it touches, and the label under the dot says what will happen before you fix it.

- On a wheel, or through its hub: solid, spins with the wheel.
- A wheel on a pipe: they spin together. If the pipe is fixed to a frame, it becomes an axle and turns in it.
- A wheel on anything else, or a frame on top of an axle: turns freely.
- A wheel on a pipe that sticks out of another wheel's side: rolls on its own, and has its own setting. If the other wheel lies flat, it steers with left and right.
- A wheel lying flat or facing forwards with nothing rolling under it: spins with up and down, clockwise seen from above or from the front. It can be freed or given other arrows like any wheel.
- On a servo's disc: turns with the servo. Aim left or right of the disc's middle to hold a long piece by its end. The first time you sit down, a servo gets two of the buttons 1 to 4. In Controls you can give it other buttons, and set how far, how fast and how hard (torque) it turns, and whether it goes back when you let go.
- On top of a piston: moves in and out with it, on buttons, like a servo.
- On top of a spring or shock absorber: gives under weight. On a turntable it turns freely, and on a ball joint it swings every way.
- Gearboxes (differential, bevel, slow 3:1): put a yellow shaft end on the engine, or on a pipe the engine turns, and a pipe or wheel on the others. The differential splits the power between two wheels that may turn at different speeds. Swap direction reverses any of them.
- Rope, chain, bungee cord: tap one spot, then another. One end has to be on a part; the other can be on a part, the ground or a wall.
- On the engine's shaft (either end): driven. Start the engine, or sit in the seat and drive.

## Credits

The hands are the right arm of the [MakeHuman](http://www.makehumancommunity.org) base body (CC0), taken from the npm package `ara3d-data`, then posed, simplified and given work gloves by `tools/make_hands.py`.

## Where things are

- `src/layout.js` lots, neighbours, distances
- `src/world.js` road, houses, fences, scrapyard
- `src/nature.js` trees, grass, leaves, chopping
- `src/parts.js` every buildable part: add one here and it appears in the shop
- `src/build.js` fixing, cutting, wheels, driving, saving
- `src/people.js` neighbours, cars, delivery van
- `src/computer.js` shop, job, mail
- `tools/make_textures.py` generates `src/tex`
