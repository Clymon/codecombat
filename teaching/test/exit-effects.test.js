const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { durations, exitPose } = require('../exit-effects')
const designs = require('../map-designs')
const Rules = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../rules-system.js'), 'utf8'), { System: class {constructor (world, config) { this.world = world; Object.assign(this, config) }} })
function fixture (config = {}) {
  const hero = { pos: { x: 24, y: 12 }, plansAreFinished: true, setAction (action) { this.action = action } }
  const goals = {}
  const world = { age: 0, hero, goals, getThangByID: id => id === 'Hero Placeholder' ? hero : null, goalManager: { getGoalState: id => goals[id], setGoalState: (id, state) => { goals[id] = state } } }
  const rules = new Rules(world, { exit: [24, 12], exitStyle: 'stairs', exitDirection: [1, 0], exitDuration: durations.stairs, noGems: true, requireFinished: true, ...config })
  return { hero, world, rules, goals }
}
test('departure waits for prerequisites and the end of the program, then finishes before success', () => {
  const { hero, world, rules, goals } = fixture({ checkpoints: [[12, 12]] })
  rules.update()
  assert.equal(hero.teachingExitStartedAt, -1)
  hero.pos.x = 12; rules.update()
  hero.pos.x = 24; hero.plansAreFinished = false; world.age = 1; rules.update()
  assert.equal(hero.teachingExitStartedAt, -1)
  hero.plansAreFinished = true; rules.update()
  assert.equal(hero.teachingExitStartedAt, 1)
  assert.equal(goals['reach-exit'], 'incomplete')
  world.age = 2; rules.update()
  assert.equal(hero.action, 'move')
  assert.deepEqual(hero.pos, { x: 24, y: 12 }, 'animation never changes Python-visible position')
  assert.equal(goals['reach-exit'], 'incomplete')
  world.age = 3; rules.update()
  assert.equal(goals['reach-exit'], 'success'); assert.equal(goals['stay-safe'], 'success')
})
test('failed attempts cannot begin a departure', () => {
  const { hero, rules, goals } = fixture({ hazards: [[24, 12]] })
  rules.update()
  assert.equal(goals['stay-safe'], 'failure')
  assert.equal(hero.teachingExitStartedAt, -1)
})
test('portal fade is tied to replay time, while waiting markers leave the hero visible', () => {
  const portal = { exitStyle: 'portal' }
  assert.equal(exitPose(portal, 2, 1).active, false)
  assert.equal(exitPose(portal, 2, 2).alpha, 1)
  assert.ok(exitPose(portal, 2, 3).alpha < 1)
  assert.equal(exitPose(portal, 2, 4).alpha, 0)
  assert.equal(exitPose(portal, 2, 1).alpha, 1, 'rewind restores visibility')
  assert.equal(exitPose(portal, -1, 100).alpha, 1, 'a new run starts visible')
  assert.equal(exitPose({ exitStyle: 'marker' }, 2, 4).alpha, 1)
  assert.equal(exitPose({ exitStyle: 'camp' }, 2, 4).scale, 1)
  const delivery = exitPose(designs.find(d => d.index === 5), 2, 2 + durations.delivery)
  assert.equal(delivery.active, true)
  assert.equal(delivery.alpha, 1)
  assert.deepEqual([delivery.dx, delivery.dy, delivery.sink], [0, 0, 0])
})
test('river deliveries finish with the hero on shore and switch exits stay at the final device', () => {
  for (const index of [1, 2, 3, 6]) {
    const d = designs.find(d => d.index === index)
    assert.equal(d.exitStyle, 'river')
    const pose = exitPose(d, 0, durations.river)
    assert.deepEqual([pose.active, pose.progress, pose.alpha, pose.dx, pose.dy], [true, 1, 1, 0, 0])
  }
  for (const index of [14, 15]) {
    const d = designs.find(d => d.index === index)
    assert.equal(d.exitStyle, 'portal'); assert.deepEqual(d.exit, d.switches.at(-1).at)
  }
  for (const index of [13]) {
    const d = designs.find(d => d.index === index)
    for (const scene of d.scenarios || [{}]) { const map = { ...d, ...scene }; assert.equal(map.exitStyle, 'portal'); assert.equal(map.chargePlates.length, 3); assert.ok(map.chargePlates.every(p => p.at[1] > map.exit[1])) }
  }
  const zero = designs.find(d => d.index === 18).scenarios[1]
  assert.equal(zero.exitStyle, 'marker'); assert.deepEqual(zero.start, zero.exit)
})

test('the field bend hands over the letter, only the uphill perch dispatches it', () => {
  const { hero, world, rules, goals } = fixture({ checkpoints: [[24, 12]], exit: [24, 24], exitStyle: 'post', exitDuration: 0 })
  hero.pos.x = 12; rules.update()
  assert.equal(hero.teachingLetterAt, -1); assert.equal(hero.teachingCompletedAt, -1)
  assert.equal(goals['reach-exit'], 'incomplete')
  hero.pos.x = 24; world.age = 1; rules.update()
  assert.equal(hero.teachingLetterAt, 1); assert.equal(goals['checkpoint-1'], 'success')
  assert.equal(hero.teachingCompletedAt, -1); assert.match(hero.teachingFailure, /信拿到了.*鸽架/)
  hero.pos.x = 12; world.age = 1.5; rules.update()
  assert.equal(goals['reach-exit'], 'incomplete', 'returning to the starting cell cannot dispatch the pigeon')
  hero.pos.x = 24; hero.pos.y = 24; hero.plansAreFinished = false; world.age = 2; rules.update()
  assert.equal(goals['reach-exit'], 'incomplete')
  hero.plansAreFinished = true; world.age = 3; rules.update()
  assert.equal(goals['reach-exit'], 'success'); assert.equal(hero.teachingCompletedAt, 3)
  world.age = 4; rules.update(); assert.equal(hero.teachingCompletedAt, 3); assert.equal(hero.teachingLetterAt, 1)
})

test('the porter waits for clearance, follows the guide, and parks before delivery succeeds', () => {
  const design = designs.find(d => d.index === 5)
  const { hero, world, rules, goals } = fixture({ exit: design.exit, gates: design.gates, exitStyle: 'delivery', exitDuration: 0 })
  const guard = { teachingGateStatus: 'waiting' }
  world.getThangByID = () => guard
  world.dt = 0.25
  hero.teachingExitStartedAt = -1
  hero.pos.x = 36
  rules.updateGrainCart(hero)
  assert.equal(hero.teachingCartX, 19)
  guard.teachingGateStatus = 'opening'
  rules.updateGrainCart(hero)
  assert.equal(hero.teachingCartX, 19)
  guard.teachingGateStatus = 'open'
  rules.updateGrainCart(hero)
  assert.equal(hero.teachingCartX, 22)
  for (let i = 0; i < 10; i++) rules.updateGrainCart(hero)
  assert.equal(hero.teachingCartX, 31)
  hero.pos.x = 24; rules.updateGrainCart(hero)
  assert.equal(hero.teachingCartX, 31)
  hero.pos.x = 48; hero.teachingExitStartedAt = world.age
  rules.updateGrainCart(hero); rules.updateDeparture(hero)
  assert.notEqual(goals['reach-exit'], 'success')
  for (let i = 0; i < 10; i++) rules.updateGrainCart(hero)
  rules.updateDeparture(hero)
  assert.equal(hero.teachingCartX, 48)
  assert.equal(goals['reach-exit'], 'success')
})
