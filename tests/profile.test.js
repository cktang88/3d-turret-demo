import test from 'node:test'
import assert from 'node:assert/strict'
import * as B from '../src/ballistics.js'

const build = (profile, charge) => B.deriveBuild(60, 4, 8, 8, profile, charge)

test('the original build matches standard taper at full charge', () => {
  const baseline = B.deriveBuild(60, 4, 8, 8)
  assert.deepEqual(baseline, build('taper', 100))
  assert.equal(baseline.speedScale, 1)
  assert.equal(baseline.gravityScale, 1)
  assert.equal(baseline.muzzleMs, B.muzzleVelocity(4))
  assert.equal(baseline.inertiaYaw, B.inertiaBreakdown(60, 4, 8).yaw)
  assert.equal(baseline.cooldownS, B.shotCooldown(60, 4, 'focused'))
  assert.equal(baseline.heatPerShot, B.heatPerShot(60, 4, 'focused'))
})

test('profiles limit charge and scale both the performance display and range', () => {
  for (const [profile, cap] of Object.entries({ straight: 120, stepped: 110, taper: 100, light: 85 })) {
    const low = build(profile, 0)
    const full = build(profile, 200)
    assert.equal(low.chargePct, 60)
    assert.equal(full.maxCharge, cap)
    assert.equal(full.chargePct, cap)
    assert.ok(low.muzzleMs < full.muzzleMs)
    assert.ok(low.heatPerShot < full.heatPerShot)
    assert.ok(low.burstCooldownS < full.burstCooldownS)
    assert.ok(low.effectiveRangeM < full.effectiveRangeM)
    assert.equal(full.effectiveRangeM, B.effectiveRange(60, 4, 'focused', full.speedScale))
  }
})

test('lighter profiles trade heat tolerance for easier handling at equal charge', () => {
  const profiles = ['straight', 'stepped', 'taper', 'light'].map(profile => build(profile, 85))
  for (let i = 1; i < profiles.length; i++) {
    const heavier = profiles[i - 1]
    const lighter = profiles[i]
    assert.ok(lighter.barrelKg < heavier.barrelKg)
    assert.ok(lighter.turretT < heavier.turretT)
    assert.ok(lighter.inertiaElev < heavier.inertiaElev)
    assert.ok(lighter.traverseAccelRad > heavier.traverseAccelRad)
    assert.ok(lighter.cooldownS < heavier.cooldownS)
    assert.ok(lighter.heatPerShot > heavier.heatPerShot)
    assert.ok(lighter.coolRate > heavier.coolRate)
    assert.equal(lighter.muzzleMs, heavier.muzzleMs)
    assert.equal(lighter.reloadS, heavier.reloadS)
  }
})

test('profile load can stall the same game mount without changing charge', () => {
  const straight = B.deriveBuild(375, 8, 8, 8, 'straight', 100)
  const taper = B.deriveBuild(375, 8, 8, 8, 'taper', 100)
  assert.equal(straight.elevStalled, true)
  assert.equal(taper.elevStalled, false)
  assert.equal(straight.elevationDrive.gravityTorque, B.gravityMoment(8, 375, 0) * straight.gravityScale)
})
