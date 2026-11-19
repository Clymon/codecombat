const test = require('node:test')
const assert = require('node:assert/strict')
const { actionAt } = require('../arrival-hint')
const { mapObjects } = require('../map-inspection')
const levels = require('../map-designs')
const world = { age: 2, getThangByID: () => null }

function hints (level, at, state = {}) {
  const hero = { pos: { x: at[0], y: at[1] }, health: 100, ...state }
  return mapObjects(level, hero, world).map(o => actionAt(o, level, hero, world)).filter(Boolean)
}

test('the winch offers exactly the action that the current replay frame allows', () => {
  const d = levels.find(d => d.index === 6)
  const codes = (at, changes) => hints(d, at, { teachingRescue: JSON.stringify({ target: 4, depth: 0, read: false, ...changes }) }).map(h => h.code)
  assert.deepEqual(codes(d.start), [])
  assert.deepEqual(codes(d.exit), ['depth = hero.readDepth()'])
  assert.deepEqual(codes(d.exit, { read: true, depth: 2 }), ['hero.lowerHook()'])
  assert.deepEqual(codes(d.exit, { read: true, depth: 4 }), ['hero.liftHook()'])
  assert.deepEqual(codes(d.exit, { depth: 5 }), ['hero.liftHook()'])
  assert.deepEqual(codes(d.exit, { read: true, moving: 'liftHook' }), [])
  assert.deepEqual(codes(d.exit, { freedAt: 1 }), [])
})

test('lamps share one hint, completed plates stay quiet and a spent crate never offers take', () => {
  const lamps = levels.find(d => d.index === 3)
  for (const p of lamps.chargePlates) {
    const state = complete => ({ teachingCharge: JSON.stringify({ plates: lamps.chargePlates.map(() => ({ complete })) }) })
    assert.deepEqual(hints(lamps, p.at, state(false)).map(h => h.key), ['wait'])
    assert.deepEqual(hints(lamps, p.at, state(true)), [])
  }
  const base = levels.find(d => d.index === 7)
  const d = { ...base, ...base.scenarios[0] }
  const { supply } = d.inventory
  assert.deepEqual(hints(d, supply.at), [])
  assert.deepEqual(hints(d, supply.approach).map(h => h.key), ['take'])
  assert.deepEqual(hints(d, supply.approach, { teachingInventory: '{"claimed":true}' }), [])
})

test('a sealed parcel can be opened, then read, only on the interaction square', () => {
  const d = require('../lesson-levels').read('local-python-34').teachingMap
  const tag = d.sensor.tag
  const at = [tag.at[0], tag.at[1] - 12]
  assert.deepEqual(hints(d, tag.at), [])
  assert.deepEqual(hints(d, at).map(h => h.key), ['open-tag'])
  assert.deepEqual(hints(d, at, { teachingTag: '{"startedAt":1}' }), [])
  assert.deepEqual(hints(d, at, { teachingTag: '{"openedAt":1}' }).map(h => h.key), ['read-tag'])
})
