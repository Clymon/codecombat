const test = require('node:test')
const assert = require('node:assert/strict')
const { JSDOM } = require('jsdom')
const { ActionDemo } = require('../action-demo-view')
const design = require('../map-designs').find(d => d.index === 4)
function fixture (run) {
  const dom = new JSDOM('<div id="level-view"><canvas id="map"></canvas><div class="ace coco-view"></div><details id="teaching-task"><summary>本关任务</summary><p>走到守卫前。</p></details></div>', { url: 'http://localhost', pretendToBeVisual: true })
  const saved = { clearTimeout: global.clearTimeout, window: global.window, document: global.document, Backbone: global.Backbone, sessionStorage: global.sessionStorage, now: Date.now }
  global.window = dom.window; global.document = dom.window.document; global.sessionStorage = window.sessionStorage
  const events = new Map(); global.Backbone = { Mediator: { subscribe (name, fn) { events.set(name, fn) }, unsubscribe (name) { events.delete(name) }, publish () {} } }
  const clearedTimers = []; global.clearTimeout = timer => { clearedTimers.push(timer); saved.clearTimeout(timer) }
  const frames = new Map(); let frameId = 0; let now = 1000; Date.now = () => now
  window.requestAnimationFrame = fn => { frames.set(++frameId, fn); return frameId }; window.cancelAnimationFrame = id => frames.delete(id)
  const media = { matches: false, addEventListener () {}, removeEventListener () {} }; window.matchMedia = () => media
  const draws = []
  const ctx = new Proxy({}, { get: (_, name) => (...args) => { draws.push([name, ...args]) }, set: () => true })
  window.HTMLCanvasElement.prototype.getContext = () => ctx
  const root = document.getElementById('level-view'); const map = document.getElementById('map')
  map.getBoundingClientRect = () => ({ left: 0, top: 50, right: 900, bottom: 600, width: 900, height: 550 })
  const surface = { normalCanvas: [map], camera: { zoom: 1, y2x: 1, canvasWidth: 900, canvasHeight: 550, worldToCanvas: p => ({ x: p.x * 10, y: 500 - p.y * 10 }) } }
  const hero = { pos: { x: 12, y: 12 }, health: 100, teachingExitStartedAt: -1, teachingCompletedAt: -1 }; const world = { age: 0, getThangByID: () => null }
  const step = ms => { now += ms; const pending = [...frames.values()]; frames.clear(); for (const fn of pending) fn(now) }
  try { run({ root, surface, hero, world, media, draws, frames, step, events, clearedTimers }) } finally { Date.now = saved.now; global.clearTimeout = saved.clearTimeout; for (const k of ['window', 'document', 'Backbone', 'sessionStorage']) global[k] = saved[k]; dom.window.close() }
}
test('rendered hero advances despite repeated cue updates, pauses and replays from the start', () => fixture(({ root, surface, hero, world, draws, frames, step }) => {
  const demo = new ActionDemo(root, design, surface, () => {})
  demo.image = { complete: true, naturalWidth: 320 }; demo.update(hero, world, true); demo.open()
  const lastX = () => draws.filter(d => d[0] === 'drawImage').at(-1)[6]
  const before = lastX(); step(1200); const middle = lastX(); assert.ok(middle > before)
  hero.pos.x += 0.01; demo.update(hero, world, true); step(800); const later = lastX(); assert.ok(later > middle)
  demo.pause(); const paused = lastX(); step(500); demo.update(hero, world, true); assert.equal(lastX(), paused); assert.equal(frames.size, 0)
  demo.play(true); assert.equal(lastX(), before); step(demo.clipDuration); assert.equal(demo.playback, 'ended'); assert.equal(frames.size, 0)
  demo.destroy()
}))
test('reduced motion defaults to still preview but explicit play animates actual canvas geometry', () => fixture(({ root, surface, hero, world, media, draws, step }) => {
  media.matches = true
  const demo = new ActionDemo(root, design, surface, () => {}); demo.image = { complete: true, naturalWidth: 320 }
  demo.update(hero, world, true); demo.open(); assert.notEqual(demo.playback, 'playing')
  const before = draws.filter(d => d[0] === 'drawImage').at(-1)[6]
  demo.shell.querySelector('.action-demo-play').click(); step(1700)
  assert.ok(draws.filter(d => d[0] === 'drawImage').at(-1)[6] > before); assert.equal(media.matches, true)
  demo.destroy()
}))
test('wait ring advances without restarting when live remaining seconds change', () => fixture(({ root, surface, hero, world, draws, step }) => {
  const d = require('../map-designs').find(d => d.index === 2); hero.pos.x = 24; hero.teachingCharge = JSON.stringify({ plates: [{ elapsed: 0 }] })
  const demo = new ActionDemo(root, d, surface, () => {}); demo.update(hero, world, true); demo.open()
  const angle = () => draws.filter(d => d[0] === 'arc' && d[1] === 160).at(-1)[5]
  step(900); const before = angle(); hero.teachingCharge = JSON.stringify({ plates: [{ elapsed: 0.2 }] }); demo.update(hero, world, true); step(400)
  assert.ok(angle() > before); demo.destroy()
}))
test('the bulb gives one current-frame hint next to the button, only on request', () => fixture(({ root, surface, world, hero, events }) => {
  const level = require('../map-designs').find(d => d.index === 26)
  const view = new (require('../map-inspector-view'))(root, level, surface)
  const ink = new Proxy({}, { get: () => () => ink })
  view.update(hero, world, ink)
  assert.equal(view.panel.hidden, true)
  assert.equal(view.toggle.getAttribute('aria-label'), '下一步提示')
  assert.equal(view.panel.parentElement, view.toggle.parentElement)
  assert.equal(root.querySelector('[role=dialog],.action-demo,.mi-commands'), null)
  view.toggle.click(); assert.match(view.panel.textContent, /attack.*牢门/)
  events.get('tome:manual-cast')(); assert.equal(view.panel.hidden, true)
  hero.teachingFailure = '出口的封印还没有解除。查看左上角尚未完成的目标。'
  hero.teachingAdventure = JSON.stringify({ actors: [{ kind: 'door', id: '牢门', alive: true, hp: 20, maxHealth: 40 }] })
  view.update(hero, world, ink); view.toggle.click(); assert.match(view.panel.textContent, /20 点耐久/)
  view.destroy()
}))
test('pausing an automatic demonstration cancels its dismissal deadline', () => fixture(({ root, surface, hero, world, clearedTimers }) => {
  const demo = new ActionDemo(root, design, surface, () => {}); demo.update(hero, world, true); demo.open(true)
  const deadline = demo.dismissTimer; assert.ok(deadline)
  demo.shell.querySelector('.action-demo-play').click()
  assert.ok(clearedTimers.includes(deadline)); assert.equal(demo.playback, 'paused'); assert.equal(demo.shell.hidden, false)
  demo.destroy()
}))
test('automatic dialogue closes every help view without stopping the dialogue', () => fixture(({ root, surface, hero, world }) => {
  const dialogue = { shell: document.createElement('section') }; dialogue.shell.className = 'village-dialogue'; dialogue.shell.hidden = true; root.append(dialogue.shell)
  const view = new (require('../map-inspector-view'))(root, design, surface)
  const ink = new Proxy({}, { get: () => () => ink }); view.update(hero, world, ink)
  view.toggle.click(); assert.equal(view.panel.hidden, false)
  dialogue.shell.hidden = false; view.update(hero, world, ink)
  assert.equal(view.panel.hidden, true); assert.equal(dialogue.shell.hidden, false)
  view.destroy()
}))
