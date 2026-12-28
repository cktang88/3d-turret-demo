# Turret Lab

A browser based 3D target range prototype. Select a target in the scene or list, change the turret's visual setup, and clear the range.

## Run

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Use **Space** to fire, **Tab** to cycle targets, **R** to refill, and **F** for fullscreen. **Escape** leaves fullscreen.

## Visuals and controls

Use a WebGL 2 browser. **Workshop → Graphics** switches between High (ambient occlusion, bloom, ACES tone mapping, SMAA and depth-aware flight blur) and Performance (reduced pixel budget). The turret, flight and impact cameras share one continuous landscape. The tracked camera uses a short simulated exposure on the moving terrain. Both presets show a short refractive wake in the shell camera. At supersonic speeds, a faint pressure wave can also appear around the nose. Pausing freezes the wake and disables motion blur. The operating system’s reduced motion setting disables both effects. See [graphics references and asset credits](REFERENCES.md), [turret photographs](TURRET_REFERENCES.md) and [crew display photographs](DISPLAY_REFERENCES.md).

- Use the speaker key to mute sound or open **?** to adjust the sound level. Audio starts with the first interaction. Use **? → Test sound** to check playback.
- Change caliber under **Workshop** to swap between Kestrel RWS (below 50 mm), Jackal IFV (50–149 mm) Goliath SP (150 mm to below 300 mm) and Atlas (300 mm and above). The **Atlas** preset selects 350 mm and an 8 m barrel. Its extra drive housing adds weight, and extreme designs can still overload the drive.
- Click **Barrel heat** or press **C** to toggle 60× cooling, cycling and reload. Flight, aim and camera playback stay at normal speed. The multiplier resets on firing or when all three timers finish.
- In flight the M readout shows speed relative to the air in Mach units. A supersonic camera cut plays a short flyby crack, and the rushing sound changes with speed.
- Drag to orbit, use the wheel to zoom and select **Range** to reset the view.
- Select a map label or open the target name for the full list.
- Press **V** to inspect the selected vehicle or building. Tap **WASD** for 1° steps or hold to accelerate. Selecting a target restores automatic aiming.
- **P** pauses and **M** toggles the map. After impact, open **Shot report** in the footer to inspect the last flight.
- Open **Workshop** for a live side view. Straight, multi-stage, standard taper and light taper profiles affect mass, traverse, tilt load, heat, cycle time and the charge limit. Expand **Performance data** for details.
- Choose a preset or choose a feed by bore. Hold **Fire** or **Space** for belt, clip or magazine automatic fire. Semi-auto fires once per press. The engineering display shows effective range and estimated angular spread at the selected target.
- Out of range, **Space** fires along the current aim. An overloaded elevation drive blocks automatic aim. Reduce bore or barrel length to restore it.
- Single shots at 150 mm and above show a slow-motion muzzle exit and camera sweep. **Back to range** leaves the chase view. Reduced motion skips the slow exit.

Run `npm test` for simulation and camera tests and `npm run build` to produce the static site in `dist/`.

## Simulation


This is a game prototype driven by a real-unit ballistics model calibrated against published artillery data. One unit is one meter, targets sit at 1.2 to 28.5 km, and bore plus barrel length derive projectile mass, muzzle velocity, energy, recoil, turret inertia, drive response, reload, heat, and range. Constants are game-tuned and must not be read as real weapon performance.

Rapier simulates the fall and ground contact of pieces from cleared targets. Everything else comes from the systems in `src/sim/`: turret motors accelerate against computed inertia with torque and power limits, shells fly under gravity, Mach-dependent drag with altitude density, and random wind from a fire-control solution, and impacts convert retained velocity into energy, penetration, and splash.

Recoil uses a damped slide. Each shot adds momentum to any remaining return motion, so closely spaced shots behave differently from isolated ones. Camera shake and visible travel are tuned for the game.

The flight camera uses variable playback speed and an artistic roll. The trajectory line appears only in the review. On fire the camera follows the shell, then a side view shows the full trajectory with a shot report: muzzle and impact speed, apex, flight time, aimed versus actual range, deviation, impact energy, and wind.

Magazine capacity trades more shots for a longer refill. Changing capacity does not grant free rounds. Repeated shots heat the barrel; heavy barrels absorb more, and firing pauses while it cools. Focused shots carry full mass and charge; burst shells are lighter, shorter-ranged, and carry more explosive payload.

The workshop panel lists the derived stats for the current design. Extreme designs are allowed and the equations explain why they are terrible.

See [PLAN.md](PLAN.md) for scope and [RESEARCH.md](RESEARCH.md) for tooling notes.

## Mechanical audio and impact detail

Tap **WASD** after selecting a target to hear the traverse motor and hydraulic elevation drive independently. Their pitch follows movement. **R** starts a refill when ammunition is missing. Heavy guns also play a hoist, ram and breech sequence between shots. Fast service skips intermediate sounds. All effects share the volume, pause and mute controls.

Five visual families have different proportions, base contours and bands. Focused and burst variants have separate profiles and markings. The camera and wake adapt to the selected shape. These visual differences do not change the flight equations.

Seeded shrubs, rocks and thorn trees stream around the camera across the range, including on descent and in crater review. The impact renderer uses speed, bore, shot mode and local ground angle to vary the flash, debris, sound and cloud. Every ground hit cuts the terrain and raises a rim. Hits can overlap, and subsequent projectiles collide with the modified surface. Craters stay in the current session until **Reset** or a page reload. Open **Shot report → Ground impacts**, select an impact and choose **Inspect**. Drag to orbit, scroll to zoom and use **Back to range** to return. Air impacts do not dig holes.

The ground blends three offset texture samples and several scales of soil detail. Camera-relative vegetation extends across the basin. See [terrain references](REFERENCES.md#terrain-vegetation-and-air), [vegetation references](VEGETATION_REFERENCES.md) and [flight camera references](AIR_REFERENCES.md).

### Target inspection

Open the target list and choose **Inspect** to orbit a target, including a cleared one. The shot report distinguishes surface contacts from nearby burst damage. Automatic aim groups shots more tightly than manual fire, with one tenth the angular and velocity variation. Focused rounds that clear the game's through-shot threshold continue with reduced speed. A through-shot scores one contact per model, treating its interior as a single obstacle. Scorch marks indicate contact and the terrain deforms where a shot reaches soil. Vehicles and buildings retain their geometry after damage.
