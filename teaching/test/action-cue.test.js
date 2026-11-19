const test = require('node:test'); const assert = require('node:assert/strict')
const { actionCue, safeStep } = require('../action-cue')
const designs = require('../map-designs'); const { definitions } = require('../lesson-curriculum')
const get = n => { const d = designs.find(d => d.index === n); return { ...d, ...d.scenarios?.[0] } }
function fixture (design) {
  const states = {}; const hero = { pos: { x: design.start[0], y: design.start[1] }, health: 100, teachingExitStartedAt: -1 }
  const world = { age: 0, victory: true, getThangByID: id => states[id] }
  return { hero, world, states, cue: () => actionCue(design, hero, world) }
}
test('the first lesson previews the current leg of the delivery, including a partial run and rewind', () => {
  const d = get(4); const { hero, world, cue } = fixture(d)
  assert.equal(cue().direction, 'right'); assert.deepEqual(cue().targetAt, [24, 12]); assert.equal(cue().helpObjectId, 'hero')
  assert.equal(safeStep(d, [24, 12], [48, 12], world), null)
  hero.pos.x = 24; world.age = 1; hero.teachingLetterAt = 1
  hero.teachingFailure = '信拿到了。沿土路向上走到鸽台。'
  assert.equal(cue().direction, 'back'); assert.deepEqual(cue().targetAt, [24, 24]); assert.match(cue().caption, /向上走/)
  hero.pos.y = 24; hero.teachingCompletedAt = 2; world.age = 2
  assert.equal(cue().kind, 'submit'); assert.equal(cue().targetAt, null)
  hero.pos = { x: 12, y: 12 }; world.age = 0; assert.equal(cue().direction, 'right')
})
test('routes respect corners, wall segments and hazards without pointing across them', () => {
  const d = get(1); const { cue } = fixture(d)
  assert.deepEqual(cue().targetAt, [12, 24])
  const corner = { size: [48, 48], corridors: [[12, 12, 36, 12], [12, 12, 12, 36], [12, 36, 36, 36], [36, 12, 36, 36]], walls: [{ x: 18, y: 12, halfWidth: 2, halfHeight: 4 }] }
  assert.deepEqual(safeStep(corner, [12, 12], [36, 12], {}), [12, 24])
  assert.equal(safeStep(corner, [18, 12], [36, 12], {}), null)
})
test('charge distinguishes walking from standing still and uses actual remaining seconds', () => {
  const d = get(2); d.chargePlates = [{ ...d.chargePlates[0], seconds: 2.5 }]
  const { hero, cue } = fixture(d); assert.equal(cue().kind, 'move')
  hero.pos.x = 24; hero.teachingCharge = JSON.stringify({ plates: [{ elapsed: 0.75 }] })
  assert.equal(cue().kind, 'wait'); assert.equal(cue().seconds, 1.75)
  hero.teachingCharge = JSON.stringify({ plates: [{ complete: true }] }); assert.equal(cue().kind, 'look'); assert.match(cue().caption, /搬粮人走下跳板/)
})
test('tag actions follow unpacking, reading, two guards and restored earlier frames', () => {
  const d = definitions()[0]; const design = { ...d, ...d.scenarios[0] }; const { hero, world, states, cue } = fixture(design)
  assert.equal(cue().kind, 'move'); assert.deepEqual(cue().targetAt, [24, 12])
  hero.pos.x = 24; assert.equal(cue().kind, 'open')
  hero.teachingTag = JSON.stringify({ startedAt: 0, openedAt: null }); assert.equal(cue().stage, 'opening')
  hero.teachingTag = JSON.stringify({ openedAt: 1 }); assert.equal(cue().kind, 'read'); assert.deepEqual(cue().targetAt, [24, 12])
  hero.teachingObservation = JSON.stringify({ name: 'readTag', value: '南-工具-08' }); assert.equal(cue().kind, 'move')
  hero.pos.x = 48; assert.equal(cue().kind, 'say'); assert.match(cue().caption, /第一个/)
  states['Region Guard'] = { teachingGateStatus: 'opening' }; assert.equal(cue().kind, 'wait')
  states['Region Guard'] = { teachingGateStatus: 'open' }; assert.equal(cue().kind, 'move')
  hero.pos = { x: 72, y: 36 }; assert.equal(cue().kind, 'say'); assert.match(cue().caption, /最后一个/)
  states['Number Guard'] = { teachingGateStatus: 'open' }; assert.equal(cue().kind, 'move')
  hero.teachingExitStartedAt = 8; world.age = 8; assert.equal(cue().stage, 'done')
  hero.teachingExitStartedAt = -1; states['Number Guard'] = { teachingGateStatus: 'waiting' }; assert.equal(cue().kind, 'say')
  hero.pos = { x: 24, y: 12 }; delete hero.teachingTag; delete hero.teachingObservation; assert.equal(cue().kind, 'open')
})
test('switches and inventory use the current action and actual bag/receiver state', () => {
  const d = { size: [60, 36], start: [12, 12], corridors: [[12, 12, 48, 12]], switches: [{ at: [24, 12], number: 3 }], exit: [48, 12] }
  const s = fixture(d); assert.equal(s.cue().kind, 'move'); s.hero.pos.x = 24; assert.equal(s.cue().kind, 'press'); s.hero.teachingPressedCount = 1; assert.equal(s.cue().kind, 'move')
  const inventory = get(7); const f = fixture(inventory); assert.equal(f.cue().kind, 'take')
  f.hero.teachingInventory = JSON.stringify({ claimed: true, bag: 2, receivers: inventory.inventory.receivers }); assert.equal(f.cue().kind, 'move')
  f.hero.pos.x = 36; assert.equal(f.cue().kind, 'give')
  f.hero.teachingInventory = JSON.stringify({ claimed: true, bag: 0, receivers: inventory.inventory.receivers }); assert.equal(f.cue().kind, 'look')
})
test('branches and dynamic enemies reveal no safe answer or speculative route', () => {
  for (const n of [9, 10, 11, 12]) {
    const d = get(n); const f = fixture(d)
    if (n === 12) { assert.equal(f.cue().kind, 'take'); f.hero.teachingInventory = JSON.stringify({ claimed: true, bag: 5, receivers: d.inventory.receivers }) }
    assert.equal(f.cue().kind, 'look'); assert.doesNotMatch(f.cue().caption, /向左|向右|向上|向下|开放的是/)
  }
  assert.equal(fixture(get(22)).cue().kind, 'look')
})
test('loading, errors, death and strings never fabricate movement or completion', () => {
  const d = get(4); const f = fixture(d); assert.equal(actionCue(d, null, f.world), null)
  f.hero.health = 0; assert.equal(f.cue().stage, 'error'); f.hero.health = 100; f.hero.health = 80; f.hero.teachingFailure = '撞墙了'; assert.equal(f.cue().stage, 'error')
  const string = { ...d, stringMission: { at: [24, 24], approach: [24, 12], object: '装置' } }; const g = fixture(string)
  g.hero.teachingStrings = JSON.stringify({ read: true }); assert.equal(g.cue().kind, 'look'); assert.doesNotMatch(g.cue().caption, /完成|提交/)
  const before = JSON.stringify(g.hero); g.cue(); assert.equal(JSON.stringify(g.hero), before)
})

test('north gate hints lead to the lit window, then show the opening without suggesting a wait command', () => {
  const d = get(5); const f = fixture(d); const gate = d.gates[0]
  assert.deepEqual(f.cue().targetAt, gate.approach); assert.match(f.cue().caption, /窗/)
  f.hero.pos = { x: gate.approach[0], y: gate.approach[1] }; f.hero.teachingCheckpointCount = 1
  assert.equal(f.cue().kind, 'say'); assert.equal(f.cue().objectId, 'gate-' + gate.id)
  assert.deepEqual(f.cue().targetAt, [24, 20])
  f.states[gate.id] = { teachingGateStatus: 'waiting', teachingCalledAt: 1 }
  f.hero.teachingFailure = gate.routeHints.announce
  assert.match(f.cue().caption, /守卫出来了/)
  f.states[gate.id].teachingGateStatus = 'opening'
  assert.equal(f.cue().kind, 'look')
  f.states[gate.id].teachingGateStatus = 'open'; assert.equal(f.cue().kind, 'move')
})

test('the guard comes to the doorstep when called and reaches the winch before lifting the arm', () => {
  const { displayedGatehouse } = require('../gate-view')
  const gate = get(5).gates[0]
  const guard = { teachingGateStatus: 'waiting' }
  const pose = age => displayedGatehouse(gate, guard, age)
  assert.equal(pose(4).visible, 0)
  guard.teachingCalledAt = 1
  assert.ok(pose(1.3).visible > 0 && pose(1.3).visible < 1)
  const porch = pose(5); assert.equal(porch.visible, 1); assert.equal(porch.lift, 0)
  guard.teachingGateStatus = 'opening'; guard.teachingGateMessageAt = 6
  assert.ok(pose(6.3).x > porch.x); assert.equal(pose(6.3).lift, 0)
  assert.ok(pose(6.7).lift > 0 && pose(6.7).lift < 1)
  assert.equal(pose(7).lift, 1); assert.equal(pose(0).door, 0)
})

test('post completion reads the recorded frame event instead of untracked runtime properties', () => {
  const { hero, world, cue } = fixture(get(4))
  hero.teachingExitReady = true; hero.teachingCompletedAt = -1
  hero.pos.x = 24; hero.targetPos = { x: 0, y: 0 }; hero.action = 'idle'
  assert.notEqual(cue().kind, 'submit')
  world.age = 2; hero.teachingCompletedAt = 1.8
  assert.equal(cue().kind, 'submit'); assert.equal(cue().targetAt, null)
  world.age = 0; hero.pos.x = 12; assert.equal(cue().kind, 'move')
  hero.teachingCompletedAt = -1; assert.equal(cue().kind, 'move')
  hero.pos.x = 24; assert.notEqual(cue().kind, 'submit')
})
