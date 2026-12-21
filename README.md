# Atlas Muscular

A 3D atlas of strength exercises. A human figure performs each movement in a loop, and the muscles are coloured by their role (prime mover, synergist, support), with the evidence behind each claim cited on the muscle card. The interface is in Spanish.

**Live:** https://laurencem10.github.io/atlas-muscular/

Exercises so far:

- Lat pulldown, wide grip (`#jalon-abierto`)
- Seated cable row, wide grip (`#remo-abierto`)
- Hack squat to parallel (`#sentadilla-hack`)
- Deep hack squat (`#sentadilla-hack-profunda`)
- Seated leg extension (`#extension-rodilla`)
- Seated leg curl (`#curl-femoral-sentado`)
- Romanian deadlift (`#peso-muerto-rumano`)
- Standing calf raise (`#elevacion-talones`)
- Tibialis raise against a wall (`#elevacion-puntas`)

## How it works

- The movement is driven by the bar: the hands stay on it, and the elbows and shoulders are solved with two-bone inverse kinematics plus a simple scapula model. There are no recorded animations.
- Muscles are meshes rebuilt every frame from origin to insertion, so they visibly lengthen and shorten. A custom shader draws fascicles, tendons and a wet sheen.
- Leg and glute muscles are patches of the body's own skin, pushed out a few millimetres and moved with the same bone weights, so they fit the body in any pose.
- The body is a skinned human mesh derived from MakeHuman.
- The effort bars inside each rep are a model based on joint actions, not measured EMG. Evidence is labelled: *sólida* (reviews or meta-analyses), *moderada* (two or more agreeing studies), *limitada* (a single study), *hipótesis* (not measured in that exercise).

## Performance

The page draws only when the picture changes: at most 30 frames a second while an exercise plays, up to 60 while the camera moves, and none while paused, scrolled out of view or in a hidden tab. Only the active exercise's muscles are rebuilt.

## Stack

Plain HTML, CSS and JavaScript with no build step. The only library is [three.js](https://threejs.org/) r128, loaded from cdnjs. Python and Node scripts in `tools/` prepare data and check poses; they don't run in the browser.

## Layout

| Path | What it is |
|---|---|
| `atlas-muscular.html` | The page (markup and styles), in the body-only format the Claude artifact viewer expects |
| `atlas/kin.js` | Pure kinematics: bar path, shoulder, elbow and scapula. Also runs in Node |
| `atlas/data.js` | Exercises, muscles, texts and sources. Add an exercise here |
| `atlas/app.js` | Rendering, muscles, machines and UI |
| `atlas/body.js` | The converted human body (generated file) |
| `docs/` | The site GitHub Pages serves, built from the files above |
| `tools/` | Body converter, pose checks and site builder |

## Common tasks

Rebuild the site after editing the page or scripts:

```bash
python3 tools/build-site.py
```

Check every exercise's pose:

```bash
node tools/check-kin.js "$PWD/atlas"
```

Regenerate the body from the MakeHuman source files (`base.obj`, `default.mhskel`, `default_weights.mhw` and the two male targets listed in the script):

```bash
python3 -I tools/convert-makehuman.py <folder-with-makehuman-files> atlas/body.js
```

## Credits

- Body: base mesh, targets and skeleton from [MakeHuman](http://www.makehumancommunity.org/), released under CC0.
- Graphics: [three.js](https://threejs.org/) r128 (MIT).
- The studies cited are listed under "Fuentes" for each exercise.
