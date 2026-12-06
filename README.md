# Dispatcher sprites

The buildings on the Dispatcher 3D map: what a worker, a base and the HQ look like.
Every sprite here is one JSON file. No code runs from a sprite, so anyone can make one
and open a pull request to share it.

```
  workers/   one building per worker (forge.json, rocket.json, ...)
  bases/     the building a base is drawn as (keep.json, pagoda.json, ...)
  hq/        the city at the centre of the map (castle.json, harbour.json, ...)
  preview.html        see every sprite in the browser
  sprite-kit.js         the renderer the app uses, built for the browser
  validate_sprites.py   the check CI runs
```

## See them

```bash
python3 -m http.server 4477
# open http://localhost:4477/preview.html
```

The buttons switch between workers, bases and HQ, working / idle / error, and the
dark and light themes. The colour box sets the base colour. Drag to turn the view.
`?only=forge,rocket` shows just those sprites.

## Use your own

In Dispatcher, open a worker on the 3D map, choose `Change building`, then
`Add your own` and pick your JSON file. It is checked and added to your map only.

## Share one

1. Copy the closest existing file to `workers/<your-id>.json` (or `bases/`, `hq/`).
2. Change the `id` (same as the file name), `label`, `hint` and the `parts`.
3. Run `python3 validate_sprites.py --index`, reload the preview, and adjust until it reads at a glance.
4. Run `python3 validate_sprites.py` and open a pull request.

A worker sprite should say what kind of job it suits and have one calm motion that
plays only while the worker runs. The `hint` names that motion: "Its hammer strikes
while it works".

## The format

```json
{
  "id": "forge",
  "kind": "worker",
  "label": "Forge",
  "hint": "Its hammer strikes while it works",
  "group": "Building and code",
  "parts": [
    { "shape": "roundBox", "mat": "wall", "p": [-0.2, 0.3, -0.05], "s": [0.42, 0.5, 0.46] },
    { "p": [0.44, 0.24, 0.1], "r": [0, 0, 52], "anim": { "type": "sway", "axis": "z", "speed": 7, "amount": 26 }, "parts": [
      { "shape": "box", "mat": "stone", "p": [0, 0.14, 0], "s": [0.025, 0.28, 0.025] }
    ] }
  ]
}
```

A part is either a **shape** or a group of **parts**. Both take `p` (position),
`r` (rotation in degrees) and `s` (scale: one number or `[x, y, z]`). Y is up, the
ground is `y = 0`, and the viewer looks from the `+x +z` side.

### Size

| Kind | Keep within | Scale on the map |
| --- | --- | --- |
| worker | radius 0.5, height 1.4 | 1.3 |
| base | radius 0.85, height 3 | 1.25 |
| hq centre | radius 0.85, height 4.2 | 1.3 |
| hq district | radius 0.5, height 2 | 1.3 |

### Shapes

Every shape is one unit in size, so `s` is its real size.

| Shape | What `s` means | Sits |
| --- | --- | --- |
| `box`, `roundBox` | `[width, height, depth]` | centred on `p` |
| `cylinder` | `[radius, height, radius]`. `top` (0 to 2) tapers it, `sides` (3 to 32) makes it a prism | centred |
| `cone` | `[radius, height, radius]`. `sides: 4` is a pyramid | centred |
| `ball` | radius | centred |
| `dome` | radius | flat side on `p` |
| `bowl` | radius, open at the top | bottom on `p` |
| `ring` | `[radius, thickness, radius]`, lying flat | centred |
| `torus` | a standing ring | centred |
| `arch` | half a standing ring | feet on `p` |
| `vault` | `[length, height, half depth]`, a half cylinder lying along x | flat side on `p` |
| `wedge` | `[width, height, depth]`, a roof ridge running along z | base on `p` |
| `flag` | length, a pennant pointing along x | top corner on `p` |
| `beam` | a cone of light pointing along x | tip on `p` |
| `lathe` | a profile spun around the y axis: `points` is a list of `[radius, height]`, from the bottom centre outwards and up | on `p` |

### Materials

Sprites never set a colour. They name a material, and the app paints it for the
theme, the base colour and the worker's state. That is what keeps the whole map
looking like one set.

| `mat` | Looks like |
| --- | --- |
| `wall` | the light building material (default) |
| `stone` | the darker base and trim material |
| `accent` | the base colour while the worker runs, stone while it is idle. Gold on an HQ |
| `window` | lit while running, red on an error, dark while idle |
| `lamp` | the status light: green running, grey idle, red error |
| `lit` | always lit (flames, sparks) |
| `dark` | always dark (doors, screens) |
| `glass`, `clear` | tinted glass, see-through glass |
| `gold` | gold trim |
| `beam`, `smoke` | see-through light, soft smoke |

### Motion

`anim` is one animation or a list. It plays only while the worker is running,
unless the part sets `"always": true`. Users who ask their system for reduced
motion get none.

| `type` | Fields | Does |
| --- | --- | --- |
| `spin` | `speed`, `axis` (default y) | turns steadily |
| `sway` | `speed`, `amount` (degrees), `axis` | rocks back and forth |
| `bob` | `speed`, `distance`, `axis` | slides back and forth |
| `pulse` | `speed`, `amount` | breathes in size |
| `rise` | `speed`, `to` `[x, y, z]`, `grow` | travels to `to`, fades out, starts again: smoke, sparks, drops |
| `orbit` | `speed`, `radius` | circles its position |
| `blink` | `speed`, `duty` | shows and hides. Use rarely and slowly |

### Other fields

- `when`: `"working"` or `"idle"` shows the part only in that state.
- `repeat`: `{ "count": 6, "radius": 0.3 }` copies the part around a circle (each copy faces outwards, `start` turns the first one). `{ "count": 3, "step": [0.2, 0, 0] }` copies it in a row. With neither, the copies sit together and only their animation is staggered.
- `phase`: 0 to 1, offsets a part's animation.
- `minLevel` / `maxLevel` (bases): a base is level 1 with up to two workers, 2 from three, 3 from six. Use these to make it grow.
- `stance` (workers): `{ "standing": 1.3, "docked": 0.85, "width": 1.3 }`, the height it rises to when working and settles to when idle.
- `districts` (HQ): one to six part lists. The HQ gains a district tile for every four workers, taking them in order.
- `shadow`: `false` for a part that should not cast one.

## What gets turned down

- Logos, brand marks, real people, flags of real countries, weapons.
- Fast flashing or strobing.
- Sprites over the mesh limit (90 for a worker, 160 for a base or HQ centre). The validator counts for you.

Merged sprites ship in the app for everyone, with your GitHub handle in `author`.
Nothing is merged without review: every pull request must pass the validator and be
approved by a maintainer, who looks at the sprite in the preview first. The files are MIT
licensed.
