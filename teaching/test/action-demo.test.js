const test = require('node:test'); const assert = require('node:assert/strict'); const { JSDOM } = require('jsdom')
const { ActionDemo, placeDemo } = require('../action-demo-view')
const design = require('../map-designs').find(d => d.index === 4)
test('demo stays within map and avoids hero, landing cell and controls after resize', () => {
  for (const width of [520, 900]) {
    const bounds = { left: 10, right: width, top: 50, bottom: 600 }; const hero = { x: 180, y: 400 }; const target = { x: 300, y: 400 }
    const p = placeDemo(hero, target, bounds, 268, 226, [{ left: 10, right: 310, top: 50, bottom: 130 }])
    assert.ok(p.left >= 10 && p.left + 268 <= width); assert.ok(p.top >= 50 && p.top + 226 <= 600)
    assert.ok(p.left + 268 < hero.x - 28 || p.left > hero.x + 28 || p.top + 226 <= hero.y - 68 || p.top >= hero.y + 20)
  }
})
test('automatic demo waits for entry, runs once, never steals focus and closes on run', () => {
  const dom = new JSDOM('<div id="root"><input id="editor"><section class="village-dialogue"></section><canvas id="map"></canvas></div>', { url: 'http://localhost', pretendToBeVisual: true })
  const saved = { window: global.window, document: global.document }; global.window = dom.window; global.document = dom.window.document
  const ctx = new Proxy({}, { get: () => () => {} }); dom.window.HTMLCanvasElement.prototype.getContext = () => ctx
  let frames = 0; const cancelled = []; window.requestAnimationFrame = () => ++frames; window.cancelAnimationFrame = id => cancelled.push(id)
  const media = { matches: true, addEventListener () {}, removeEventListener () {} }; window.matchMedia = () => media
  let demo
  try {
    const root = document.getElementById('root'); const map = document.getElementById('map'); const editor = document.getElementById('editor'); editor.focus()
    map.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 })
    const surface = { normalCanvas: [map], camera: { canvasWidth: 800, canvasHeight: 600, worldToCanvas: p => ({ x: p.x * 10, y: 500 - p.y * 10 }) } }
    const hero = { pos: { x: 12, y: 12 }, health: 100 }; const world = { age: 0, victory: true, getThangByID: () => null }; const before = JSON.stringify(hero)
    demo = new ActionDemo(root, design, surface, () => {})
    demo.update(hero, world, true); assert.equal(demo.shell.hidden, true)
    const dialogue = root.querySelector('.village-dialogue')
    dialogue.style.display = 'none'
    assert.equal(demo.blocked(), false)
    dialogue.style.display = ''
    assert.equal(demo.blocked(), true)
    dialogue.hidden = true; demo.update(hero, world, true); demo.quietAt = Date.now() - 1000; demo.update(hero, world, true)
    assert.equal(demo.shell.hidden, false); assert.equal(demo.shell.dataset.action, 'move'); assert.equal(document.activeElement, editor); assert.equal(frames, 0)
    assert.equal(window.sessionStorage.getItem(demo.seenKey), 'seen')
    demo.interrupt(); demo.update(hero, world, true); assert.equal(demo.shell.hidden, true)
    assert.equal(demo.open(), true); assert.equal(demo.shell.hidden, false); assert.equal(document.activeElement, editor)
    media.matches = false; demo.onMotion(); demo.play(); assert.equal(frames, 1)
    hero.pos.x = 24; demo.updatedAt = 0; demo.update(hero, world, true); assert.equal(demo.shell.dataset.action, 'look')
    demo.close(); assert.ok(cancelled.length); assert.equal(demo.marker.hidden, true)
    hero.pos.x = 12; demo.update(hero, world, true); assert.equal(demo.shell.hidden, true); assert.equal(JSON.stringify(hero), before)
    demo.destroy(); demo = new ActionDemo(root, design, surface, () => {}); demo.update(hero, world, true); assert.equal(demo.shell.hidden, true)
    demo.destroy(); demo = null; assert.equal(root.querySelector('.action-demo'), null); assert.equal(root.querySelector('.action-cue-target'), null)
  } finally { demo?.destroy(); global.window = saved.window; global.document = saved.document; dom.window.close() }
})

test('placement avoids the visible classroom recommendation toast', () => {
  const toast = { left: 24, top: 658, right: 504, bottom: 820 }
  const p = placeDemo({ x: 240, y: 630 }, { x: 240, y: 545 }, { left: 0, top: 50, right: 960, bottom: 845 }, 268, 226, [toast])
  assert.ok(p.left >= toast.right || p.left + 268 <= toast.left || p.top >= toast.bottom || p.top + 226 <= toast.top)
})
