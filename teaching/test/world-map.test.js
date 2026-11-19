const test = require('node:test')
const assert = require('node:assert/strict')
const designs = require('../map-designs')
const { compareLevels } = require('../curriculum')
const { routeFor } = require('../world-map')
const { nextTask } = require('../continuation')
const levels = designs.map(d => ({ slug: String(d.index), teachingMap: d })).sort(compareLevels)
test('every formal stop follows its number on one route without crossings', () => {
  const { positions } = require('../world-map')
  const formal = levels.filter(l => !l.teachingMap.prototype)
  const { nodes, edges } = routeFor([...levels].reverse())
  assert.deepEqual(nodes, formal)
  assert.equal(edges.length, formal.length - 1)
  const segments = edges.map(({ from, to }, i) => {
    assert.equal(from, formal[i])
    assert.equal(to, formal[i + 1])
    const [x, y] = positions[from.teachingMap.index]
    const [u, v] = positions[to.teachingMap.index]
    assert.ok((x === u) !== (y === v), 'roads run horizontally or vertically')
    return { left: Math.min(x, u), right: Math.max(x, u), top: Math.min(y, v), bottom: Math.max(y, v) }
  })
  for (const [i, a] of segments.entries()) {
    for (const b of segments.slice(i + 2)) {
      assert.ok(a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top, 'separate stretches never overlap')
    }
  }
})
test('Continue visits every numbered stop and finishes at the final formal level', () => {
  const formal = levels.filter(level => !level.teachingMap.prototype)
  const releases = Object.fromEntries(levels.map(level => [level.slug, true]))
  for (const [i, level] of formal.entries()) {
    const session = { state: { complete: true }, codeHash: 'ok', scenePasses: { 0: { hash: 'ok' } } }
    const next = nextTask(levels, level.slug, session, releases)
    if (i === formal.length - 1) assert.equal(next.kind, 'finished')
    else assert.equal(next.slug, formal[i + 1].slug)
  }
})
