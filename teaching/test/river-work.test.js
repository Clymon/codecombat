const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const Rules = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../rules-system.js'), 'utf8'), { System: class {}, TeachingInteractions: require('../interaction-rules') })

test('a sack moves on contact from behind and stays put when approached from the side', () => {
  const rules = new Rules()
  rules.river = { mode: 'sack', sack: [24, 12], store: [48, 12] }
  const hero = { pos: { x: 24, y: 24 }, teachingSackX: 24 }
  const tick = (x, y) => { hero.pos = { x, y }; return rules.updateRiver(hero) }
  tick(24, 24); tick(24, 12); tick(25, 12)
  assert.equal(hero.teachingSackX, 24)
  tick(12, 12); tick(18, 12)
  assert.equal(hero.teachingSackX, 24)
  tick(20, 12)
  assert.ok(hero.teachingSackX > 24 && hero.teachingSackX < 36)
  tick(24, 12); tick(30, 12)
  assert.equal(hero.teachingSackX, 36)
  assert.equal(tick(36, 12), true)
  assert.equal(hero.teachingSackX, 48)
})

test('loading moves a single sack after the lifting animation and rejects an extra sack', () => {
  const rules = new Rules()
  rules.world = { age: 0, goalManager: { setGoalState () {} } }
  rules.exit = [36, 12]; rules.river = { mode: 'order', count: 2 }
  const hero = { pos: { x: 12, y: 12 } }
  rules.installSensors(hero)
  assert.equal(hero.readOrder(), 2)
  hero.pos.x = 36
  assert.throws(() => hero.readOrder(), /订单牌/)
  for (let i = 0; i < 2; i++) {
    assert.equal(hero.loadSack(), undefined)
    rules.world.age += 0.5; hero.loadSack()
    assert.equal(hero.teachingLoaded, i)
    rules.world.age += 0.35
    assert.equal(hero.loadSack(), 'done')
    assert.equal(hero.teachingLoaded, i + 1)
  }
  assert.equal(rules.updateRiver(hero), true)
  hero.loadSack()
  assert.equal(rules.failed, true)
  assert.match(hero.teachingFailure, /装满/)
})

test('the raised board rotates about the shore hinge and meets the deck at its full length', () => {
  const { gangwayTip } = require('../river-view')
  const deck = { x: 7.4, y: -4.8 }
  let previousX = -1
  for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
    const tip = gangwayTip(deck.x, deck.y, fraction)
    assert.ok(Math.abs(Math.hypot(tip.x, tip.y) - Math.hypot(deck.x, deck.y)) < 1e-9)
    assert.ok(tip.x > previousX); previousX = tip.x
  }
  const down = gangwayTip(deck.x, deck.y, 1)
  assert.ok(Math.hypot(deck.x - down.x, deck.y - down.y) < 1e-9)
})

test('the porter unloads when the board locks, even with the hero still on the pedal', () => {
  const rules = new Rules()
  const goals = {}
  rules.world = { age: 4, goalManager: { setGoalState: (id, status) => { goals[id] = status } } }
  const hero = { pos: { x: 24, y: 12 }, plansAreFinished: true, teachingCompletedAt: -1 }
  const plate = { complete: false, occupied: true }
  rules.chargeState = { plates: [plate] }
  rules.updateDockDelivery(hero)
  assert.equal(hero.teachingCompletedAt, -1)
  Object.assign(plate, { complete: true, completedAt: 4 })
  rules.world.age = 5.2; rules.updateDockDelivery(hero)
  assert.equal(hero.teachingCompletedAt, -1)
  rules.world.age = 6; rules.updateDockDelivery(hero)
  assert.equal(hero.teachingCompletedAt, 6)
  assert.deepEqual(goals, { 'reach-exit': 'success', 'stay-safe': 'success' })
  rules.world.age = 7; rules.updateDockDelivery(hero)
  assert.equal(hero.teachingCompletedAt, 6)
})

test('standing at the loading berth reports cargo progress, never a sealed exit', () => {
  const { taskFeedback } = require('../task-feedback')
  for (const count of [2, 4]) {
    const design = { exit: [36, 12], river: { mode: 'order', count } }
    const goals = {}
    const world = { age: 1, goalManager: { getGoalState: id => goals[id], setGoalState: (id, state) => { goals[id] = state } } }
    const hero = { pos: { x: 36, y: 12 }, health: 100 }
    world.getThangByID = () => hero
    const rules = Object.assign(new Rules(), design, { world, noGems: true, requireFinished: true })
    for (const finished of [false, true]) {
      hero.plansAreFinished = finished
      for (const loaded of [0, 1]) {
        rules.installSensors(hero)
        hero.teachingLoaded = loaded
        rules.update()
        assert.equal(hero.teachingFailure, '')
        const feedback = taskFeedback(design, hero, world)
        assert.equal(feedback.showOnMap, true)
        assert.ok(feedback.status.includes(`还差 ${count - loaded} 袋`))
        assert.match(feedback.status, /hero\.loadSack\(\)/)
      }
    }
    hero.teachingLoaded = count
    assert.match(taskFeedback(design, hero, world).status, /已装齐/)
  }
})

test('the winch retrieves a net at the measured depth and an empty cast can be retried', () => {
  for (const target of [2, 3, 4, 5]) {
    const rules = new Rules()
    const goals = {}
    rules.world = { age: 0, rand: { rand: () => target - 2 }, goalManager: { setGoalState: (id, value) => { goals[id] = value } } }
    rules.river = { mode: 'rescue' }
    rules.exit = [24, 24]
    const hero = { pos: { x: 12, y: 12 } }
    rules.installSensors(hero)
    assert.throws(() => hero.readDepth(), /绞盘/)
    hero.pos = { x: 24, y: 24 }
    assert.equal(hero.readDepth(), target)
    const act = name => {
      assert.equal(hero[name](), undefined)
      rules.world.age += rules.rescue.duration
      assert.equal(hero[name](), 'done')
    }
    for (const depth of [target - 1, target + 1, target]) {
      for (let step = 0; step < depth; step++) act('lowerHook')
      act('liftHook')
      rules.updateRescue(hero)
      assert.equal(goals['reach-exit'], undefined)
      assert.equal(rules.rescue.depth, 0)
      if (depth !== target) assert.match(hero.teachingFailure, depth < target ? /上方1米/ : /下方1米/)
    }
    rules.world.age += 1.5
    rules.updateRescue(hero)
    assert.equal(goals['reach-exit'], 'success')
  }
})

test('the loop hint follows a finished short cast, never a stroke in a running program', () => {
  const { actionAt } = require('../arrival-hint')
  const d = require('../level-definitions/6.json')
  for (const measured of [false, true]) {
    const rules = new Rules()
    rules.world = { age: 0, rand: { rand: () => 2 } }
    rules.river = d.river
    rules.exit = d.exit
    const hero = { pos: { x: d.exit[0], y: d.exit[1] } }
    rules.installSensors(hero)
    if (measured) hero.readDepth()
    const hook = { kind: 'river', id: 'hook', approach: d.exit }
    const hint = () => actionAt(hook, d, hero, rules.world)
    hero.lowerHook()
    assert.equal(hint(), null)
    rules.world.age += rules.rescue.duration
    hero.lowerHook()
    rules.updateRescue(hero)
    assert.notEqual(hint()?.key, 'repeat-lower')
    hero.plansAreFinished = true
    rules.updateRescue(hero)
    assert.equal(hint().key, 'repeat-lower')
    assert.match(hint().text, /钩到 1 米/)
    assert.equal(hint().text.includes('还差 3 米'), measured)
    assert.match(hint().code, /for i in range\(depth\):\n {4}hero\.lowerHook\(\)/)
    hero.plansAreFinished = false
    hero.liftHook()
    rules.world.age += rules.rescue.duration
    hero.liftHook()
    assert.notEqual(hint()?.key, 'repeat-lower')
    hero.plansAreFinished = true
    rules.updateRescue(hero)
    assert.match(hero.teachingFailure, /空钩/)
    assert.match(hint().text, /刚才放了 1 米就收钩了/)
  }
})

test('the pilot must call the next buoy within earshot; each accepted call moves the ship one leg', () => {
  const rules = Object.assign(new Rules(), { river: { mode: 'channel', count: 3 }, exit: [24, 12], world: { age: 0 } })
  const hero = {}
  rules.installSensors(hero)
  const call = (x, text) => rules.receiveSpeech({ x, y: 12, text, time: ++rules.world.age }, hero)
  call(12, '3')
  assert.match(hero.teachingFailure, /听不清/)
  call(24, '1')
  assert.equal(hero.teachingBuoys, 0)
  assert.match(hero.teachingFailure, /3 号/)
  call(24, '3')
  call(24, '3')
  assert.equal(hero.teachingBuoys, 1)
  call(24, '2')
  assert.equal(rules.updateRiver(hero), false)
  call(24, '1')
  assert.equal(hero.teachingFailure, '')
  assert.equal(rules.updateRiver(hero), false)
  rules.world.age += 1
  assert.equal(rules.updateRiver(hero), true)
})
