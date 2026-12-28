import { PHYS, clamp, projectileMass, roundMass } from './constants.js'
import { muzzleVelocity, muzzleEnergy, recoilImpulse, recoilRatio, shotCooldown, magazineRefill, heatPerShot, coolRate } from './interior.js'
import { barrelMass, barrelProfile, inertiaBreakdown, gravityMoment, driveYaw, driveElev } from './structure.js'
import { ballisticEfficiency, effectiveRange } from './flight.js'

// Fictional workshop balance. Charge points and profile bonuses are game
// attributes, independent of the dimensional calculations in structure.js.
const profiles = {
  straight: { maxCharge: 120, mass: 1.42, inertia: 1.55, gravity: 1.48, heat: 0.71, cooling: 0.84, cycle: 1.09 },
  stepped:  { maxCharge: 110, mass: 1.18, inertia: 1.23, gravity: 1.20, heat: 0.84, cooling: 0.95, cycle: 1.04 },
  taper:    { maxCharge: 100, mass: 1,    inertia: 1,    gravity: 1,    heat: 1,    cooling: 1,    cycle: 1 },
  light:    { maxCharge: 85,  mass: 0.72, inertia: 0.64, gravity: 0.68, heat: 1.40, cooling: 1.19, cycle: 0.90 },
}

export function deriveBuild(caliberMM, barrelM, magazine, roundsRemaining, profile = 'taper', chargePct = 100) {
  const traits = Object.hasOwn(profiles, profile) ? profiles[profile] : profiles.taper
  const { maxCharge, gravity: gravityScale } = traits
  chargePct = clamp(Number.isFinite(chargePct) ? chargePct : 100, 60, maxCharge)
  const speedScale = 1 + (chargePct - 100) * 0.005
  const heatScale = traits.heat * chargePct / 100
  const cycleScale = traits.cycle * (1 + (chargePct - 100) * 0.003)

  const inv = inertiaBreakdown(caliberMM, barrelM, roundsRemaining)
  const baseBarrelKg = barrelMass(caliberMM, barrelM)
  const barrelKg = baseBarrelKg * traits.mass
  // Leave the magazine, breech and platform unchanged when swapping barrels.
  for (const part of inv.items) {
    if (part.name !== 'barrel front' && part.name !== 'barrel rear') continue
    const delta = part.mass * (traits.inertia - 1)
    inv.yaw += delta * part.yawR ** 2
    inv.elev += delta * part.elevX ** 2
  }
  const yd = driveYaw(inv.yaw)
  const ed = driveElev(inv.elev, gravityMoment(barrelM, caliberMM, 0) * gravityScale, caliberMM)
  const ratio = recoilRatio(caliberMM, barrelM, 'focused') / speedScale
  const cooldownF = shotCooldown(caliberMM, barrelM, 'focused') * cycleScale
  const cooldownB = shotCooldown(caliberMM, barrelM, 'burst') * cycleScale
  const burstRof = 60 / cooldownB
  const burstHeatPerShot = heatPerShot(caliberMM, barrelM, 'burst') * heatScale
  const cooling = coolRate(caliberMM, barrelM) * traits.cooling
  const { sag } = barrelProfile(caliberMM, barrelM)
  return {
    maxCharge,
    chargePct,
    speedScale,
    gravityScale,
    projectileKg: projectileMass(caliberMM),
    roundKg: roundMass(caliberMM, 'focused'),
    muzzleMs: muzzleVelocity(barrelM) * speedScale,
    muzzleKJ: muzzleEnergy(caliberMM, barrelM, 'focused') * speedScale ** 2 / 1000,
    impulseKNs: recoilImpulse(caliberMM, barrelM, 'focused') * speedScale / 1000,
    recoilRatio: ratio,
    recoilMarginPct: (ratio - 1) * 100,
    barrelKg,
    breechKg: 0.55 * baseBarrelKg,
    turretT: (inv.mass + (barrelKg - baseBarrelKg)) / 1000,
    inertiaYaw: inv.yaw,
    inertiaElev: inv.elev,
    traverseAccelRad: yd.alpha0,
    maxTraverseRad: yd.omegaMax,
    elevStalled: ed.stalled,
    elevationDrive: ed,
    cooldownS: cooldownF,
    burstCooldownS: cooldownB,
    reloadS: magazineRefill(caliberMM, magazine),
    burstRof,
    sustainedRof: Math.min(burstRof, 60 * cooling / burstHeatPerShot),
    heatPerShot: heatPerShot(caliberMM, barrelM, 'focused') * heatScale,
    burstHeatPerShot,
    coolRate: cooling,
    effectiveRangeM: effectiveRange(caliberMM, barrelM, 'focused', speedScale),
    sagM: sag,
    sagRad: sag / barrelM,
    ballisticEff: ballisticEfficiency(caliberMM),
    dispVel: PHYS.SIGMA_V,
    dispAng: PHYS.SIGMA_ANG,
  }
}
