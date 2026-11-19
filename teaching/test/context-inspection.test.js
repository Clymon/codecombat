const test = require('node:test'); const assert = require('node:assert/strict'); const { JSDOM } = require('jsdom')
const { hitMap, hitObject, mapObjects, describeObject, objectPoint, inspectionGlint } = require('../map-inspection')
const design = require('../map-designs').find(d => d.index === 4)
function cameraFor (scale = 10) {
  return { zoom: scale / 10, y2x: 0.6, canvasWidth: 900, canvasHeight: 600, worldToCanvas: p => ({ x: p.x * scale, y: 600 - p.y * scale }), canvasToWorld: p => ({ x: p.x / scale, y: (600 - p.y) / scale }) }
}
const world = { age: 0, getThangByID: () => null }
test('empty ground, walls and background never fall back to environment functions', () => {
  for (const scale of [5, 10, 15]) {
    const camera = cameraFor(scale); const d = { ...design, walls: [{ x: 12, y: 24, halfWidth: 3, halfHeight: 3 }] }
    const objects = mapObjects(d, { pos: { x: 12, y: 12 } }, world)
    const hit = at => { const p = camera.worldToCanvas({ x: at[0], y: at[1] }); return hitMap(d, objects, p.x, p.y, camera) }
    assert.equal(hit([21, 12]), null)
    assert.equal(hit([12, 24]), null)
    assert.equal(hit([60, 30]), null); assert.equal(hit([-12, 12]), null)
    assert.equal(hitObject(objects, 8000, 8000, camera), null)
    const guard = objects.find(o => o.kind === 'gate'); const p = camera.worldToCanvas({ x: guard.at[0], y: guard.at[1] })
    assert.deepEqual(hitMap(d, objects, p.x, p.y - 4 * scale, camera), { kind: 'object', objectId: guard.id })
  }
})
test('the underwater hook can be inspected at its animated position at different zooms', () => {
  const d = require('../map-designs').find(level => level.river?.mode === 'rescue')
  for (const scale of [5, 15]) {
    const camera = cameraFor(scale)
    const hero = { teachingRescue: JSON.stringify({ target: 5, moving: true, from: 0, to: 4, at: 1, duration: 2 }) }
    const at = age => mapObjects(d, hero, { ...world, age })
    const first = at(1); const halfway = at(2)
    const point = (list, id) => objectPoint(list.find(o => o.id === id), camera)
    assert.ok(point(halfway, 'hook').y - point(first, 'hook').y > 2 * scale)
    for (const id of ['sonar', 'hook', 'net']) {
      const p = point(halfway, id)
      assert.equal(hitObject(halfway, p.x, p.y, camera)?.id, id)
      assert.equal(inspectionGlint(halfway.find(o => o.id === id), camera), null)
    }
    const net = halfway.find(o => o.id === 'net')
    const mesh = objectPoint({ ...net, offset: net.meshCenter }, camera)
    assert.equal(hitObject(halfway, mesh.x, mesh.y, camera)?.id, 'net')
    const old = point(first, 'hook')
    assert.notEqual(hitObject(halfway, old.x, old.y, camera)?.id, 'hook')
  }
})
test('a selected tile uses four separate open corners', () => {
  const calls = []
  const ink = new Proxy({}, { get: (_, method) => (...args) => { calls.push([method, ...args]); return ink } })
  require('../grid-space').drawCellCorners(ink, [12, 12], cameraFor(), '#fff')
  assert.deepEqual(calls.map(([method]) => method), [
    'setStrokeStyle', 'beginStroke', ...Array(4).fill(['moveTo', 'lineTo', 'lineTo']).flat(), 'endStroke',
  ])
})
test('post information describes stopping before the guard rather than an exit to open', () => {
  const hero = { pos: { x: 12, y: 12 }, teachingExitReady: true }
  const objects = mapObjects(design, hero, world)
  const post = describeObject(objects.find(o => o.kind === 'exit'), design, hero, world)
  assert.match(post.text, /信鸽.*先到右边/); assert.doesNotMatch(post.text, /出口|开启/); assert.deepEqual(post.cards, [])
  assert.deepEqual(describeObject(objects.find(o => o.kind === 'gate'), design, hero, world).cards, [])
})
test('map cards remain local, follow the current frame and coexist with only one global launcher', () => {
  const dom = new JSDOM('<div id="level-view"><input id="editor"><canvas></canvas></div>', { url: 'http://localhost', pretendToBeVisual: true })
  const saved = { window: global.window, document: global.document, Backbone: global.Backbone }; const events = new Map()
  global.window = dom.window; global.document = dom.window.document; global.Backbone = { Mediator: { subscribe: (key, fn) => events.set(key, fn), unsubscribe: key => events.delete(key) } }
  dom.window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {} })
  let view
  try {
    const root = document.getElementById('level-view'); const canvas = root.querySelector('canvas'); const editor = root.querySelector('input'); editor.value = 'my code'; editor.focus()
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600 })
    const camera = cameraFor(); const hero = { pos: { x: 12, y: 12 }, health: 100 }; const before = JSON.stringify(hero)
    const ink = new Proxy({}, { get: () => () => ink }); const states = {}
    const frame = { age: 0, getThangByID: id => states[id] }
    view = new (require('../map-inspector-view'))(root, design, { normalCanvas: [canvas], camera })
    view.update(hero, frame, ink)
    const click = (x, y) => canvas.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: x, clientY: y }))
    click(210, 480)
    assert.equal(view.contextPanel.hidden, true)
    click(360, 440)
    assert.equal(view.panel.hidden, true); assert.equal(view.contextPanel.hidden, false); assert.equal(view.toggle.getAttribute('aria-expanded'), 'false')
    assert.match(view.contextPanel.textContent, /门岗守卫/); assert.doesNotMatch(view.contextPanel.textContent, /全局|print|动作演示|本关目标/)
    assert.equal(view.contextPanel.querySelector('select,nav'), null); assert.equal(view.contextPanel.querySelectorAll('article').length, 0)
    assert.equal(document.activeElement, editor); assert.equal(editor.value, 'my code'); assert.equal(JSON.stringify(hero), before)
    view.update(hero, frame, ink); assert.equal(view.panel.hidden, true)
    view.toggle.click(); assert.equal(view.contextPanel.hidden, true); assert.equal(view.panel.hidden, false)
    click(360, 440); assert.equal(view.panel.hidden, true); assert.match(view.contextPanel.textContent, /门岗守卫/)
    states['Post Guard'] = { pos: { x: 36, y: 24 }, teachingGateStatus: 'open' }; view.update(hero, frame, ink); assert.match(view.contextPanel.textContent, /已经让开/)
    states['Post Guard'] = { pos: { x: 36, y: 12 }, teachingGateStatus: 'waiting' }; view.update(hero, frame, ink); assert.match(view.contextPanel.textContent, /拿这封求援信/)
    click(600, 300); assert.equal(view.contextPanel.hidden, true); assert.equal(view.panel.hidden, true)
    click(360, 440); root.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); assert.equal(view.contextPanel.hidden, true)
    click(360, 440); events.get('tome:manual-cast')(); assert.equal(view.contextPanel.hidden, true)
    assert.equal(root.querySelectorAll('.map-inspector-toggle').length, 1)
    view.destroy(); view = null; assert.equal(root.querySelector('.map-context'), null); assert.equal(events.size, 0)
  } finally { view?.destroy(); for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete global[key]; else global[key] = value }; dom.window.close() }
})

test('map hints expire on wall time, replace one another and never dismiss Help', t => {
  const dom = new JSDOM('<div id="level-view"><input id="editor"><canvas></canvas></div>', { url: 'http://localhost', pretendToBeVisual: true })
  const saved = { window: global.window, document: global.document, Backbone: global.Backbone }; const events = new Map()
  global.window = dom.window; global.document = dom.window.document; global.Backbone = { Mediator: { subscribe: (key, fn) => events.set(key, fn), unsubscribe: key => events.delete(key) } }
  dom.window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {} })
  let view
  try {
    const root = document.getElementById('level-view'); const canvas = root.querySelector('canvas'); const editor = root.querySelector('input'); editor.focus()
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600 })
    const hero = { pos: { x: 12, y: 12 }, health: 100 }; const ink = new Proxy({}, { get: () => () => ink })
    view = new (require('../map-inspector-view'))(root, design, { normalCanvas: [canvas], camera: cameraFor() })
    view.update(hero, world, ink)
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const click = (x, y) => canvas.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: x, clientY: y }))
    click(120, 440)
    assert.equal(view.contextPanel.getAttribute('role'), 'status'); assert.equal(view.contextPanel.getAttribute('aria-live'), 'polite')
    assert.equal(view.contextPanel.querySelector('button'), null); assert.equal(view.contextPanel.querySelector('h3').hidden, true)
    assert.equal(window.getComputedStyle(view.contextPanel).pointerEvents, 'none'); assert.equal(document.activeElement, editor)
    t.mock.timers.tick(1900); assert.equal(view.contextPanel.hidden, false)
    t.mock.timers.tick(100); assert.equal(view.contextPanel.hidden, true); assert.equal(world.age, 0)
    click(120, 440); t.mock.timers.tick(1500); click(360, 440)
    assert.match(view.contextPanel.textContent, /门岗守卫/); assert.equal(view.contextPanel.querySelector('h3').hidden, false)
    t.mock.timers.tick(500); assert.equal(view.contextPanel.hidden, false)
    t.mock.timers.tick(3000); click(360, 440)
    t.mock.timers.tick(500); assert.equal(view.contextPanel.hidden, false)
    t.mock.timers.tick(3500); assert.equal(view.contextPanel.hidden, true)
    click(360, 440); view.toggle.click(); t.mock.timers.tick(6500)
    assert.equal(view.panel.hidden, true); assert.equal(view.contextPanel.hidden, true)
    click(360, 440); root.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    assert.equal(view.contextPanel.hidden, true); assert.equal(view.contextTimer, null)
    click(360, 440); events.get('tome:manual-cast')()
    assert.equal(view.contextPanel.hidden, true); assert.equal(view.contextTimer, null)
    click(360, 440); view.destroy()
    assert.equal(view.contextTimer, null); assert.equal(root.querySelector('.map-context'), null)
    t.mock.timers.tick(6500); view = null
  } finally { view?.destroy(); for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete global[key]; else global[key] = value }; dom.window.close() }
})

test('village reflections follow the first dark lamp, then the mooring, and stop after departure', () => {
  const d = require('../map-designs').find(d => d.river?.mode === 'lamps')
  for (const [lit, departed, target] of [[0, false, 'charge-0'], [1, false, 'charge-1'], [2, false, 'charge-2'], [3, false, 'exit'], [3, true, null]]) {
    const plates = d.chargePlates.map((p, i) => ({ complete: i < lit }))
    const hero = { teachingCharge: JSON.stringify({ plates, lit, complete: lit === 3 }), teachingExitStartedAt: departed ? 1 : -1 }
    const objects = mapObjects(d, hero, { ...world, age: 2 })
    assert.deepEqual(objects.filter(o => o.reflectSurface).map(o => o.id), target ? [target] : [])
    assert.ok(objects.every(o => !inspectionGlint(o, cameraFor())))
  }
})
test('a partial push reports the remaining distance without sending the student around the sack again', () => {
  const d = require('../map-designs').find(d => d.river?.mode === 'sack')
  const hero = {
    pos: { x: d.river.store[0] - 24, y: d.river.sack[1] },
    teachingSackX: d.river.store[0] - 12,
    teachingFailure: '仓门在右边。绕到粮袋左侧，再向右推。',
  }
  const { progressHint } = require('../progress-hint')
  const hint = progressHint(d, hero, world)
  assert.equal(hint.stage, 'task')
  assert.match(hint.text, /还差 1 格。继续向右/)
  assert.equal(progressHint(d, { ...hero, teachingFailure: '碰到了障碍' }, world).stage, 'error')
})
