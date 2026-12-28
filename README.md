# Turret Lab

A browser based 3D target range prototype. Select a target in the scene or list, change the turret's visual setup, and clear the range.

## Run

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Use **Space** to fire, **Tab** to cycle targets, **R** to refill, and **F** for fullscreen. **Escape** leaves fullscreen.

## Visuals and controls

Use a WebGL 2 browser. **Workshop → Graphics** switches between High (ambient occlusion, bloom, tone mapping and SMAA) and Performance (direct rendering at a reduced pixel budget). The close view layers the 3D turret, shadows and wind-blown dust over a fixed panorama. The diamonds are target shortcuts. Use **Map** for spatially accurate target positions. The shell camera and trajectory view use a separate 3D landscape. See [graphics references and asset credits](REFERENCES.md).

- Drag to orbit, use the wheel to zoom and select **Range** to reset the view.
- Choose a diamond, select a map label or open the target name for the full list.
- Use **WASD** for manual aim. Selecting a target restores automatic aiming.
- **P** pauses and **M** toggles the map. After impact, open **Shot report** in the footer to inspect the last flight.
- Open **Workshop** to change shot mode and adjust the build. Expand **Performance data** for the calculated statistics.

Run `npm test` for simulation and camera tests and `npm run build` to produce the static site in `dist/`.

## Simulation


This is a game prototype driven by a real-unit ballistics model calibrated against published artillery data. One unit is one meter, targets sit at 6.5 to 28.5 km, and bore plus barrel length derive projectile mass, muzzle velocity, energy, recoil, turret inertia, drive response, reload, heat, and range. Constants are game-tuned and must not be read as real weapon performance.

Rapier simulates the fall and ground contact of pieces from cleared targets. Everything else comes from the systems in `src/sim/`: turret motors accelerate against computed inertia with torque and power limits, shells fly under gravity, Mach-dependent drag with altitude density, and random wind from a fire-control solution, and impacts convert retained velocity into energy, penetration, and splash.

On fire the camera follows the shell, then a side view shows the full trajectory with a shot report: muzzle and impact speed, apex, flight time, aimed versus actual range, deviation, impact energy, and wind.

Magazine capacity trades more shots for a longer refill. Changing capacity does not grant free rounds. Repeated shots heat the barrel; heavy barrels absorb more, and firing pauses while it cools. Focused shots carry full mass and charge; burst shells are lighter, shorter-ranged, and carry more explosive payload.

The workshop panel lists the derived stats for the current design. Extreme designs are allowed and the equations explain why they are terrible.

See [PLAN.md](PLAN.md) for scope and [RESEARCH.md](RESEARCH.md) for tooling notes.
