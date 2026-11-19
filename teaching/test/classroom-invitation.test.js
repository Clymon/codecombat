const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'); const vm = require('node:vm'); const path = require('node:path')
const { JSDOM } = require('jsdom')

test('gather and new recommendations never stop the game; invitations collapse and do not repeat after returning', async () => {
  const dom = new JSDOM('<body><section id="shell"><span class="lesson-game-status"></span><button class="lesson-reopen"></button></section><aside id="call" hidden><p></p></aside><button id="restore"></button></body>', { url: 'http://localhost' })
  const timers = []; let state = { studentId: '2026111701', id: 'room', status: 'live', paused: true, gathered: true, task: { slug: 'another-level' }, hints: [], gatherEvent: { id: 'gather-1', at: Date.now() } }
  const mediator = []
  const sandbox = { module: { exports: {} }, require: n => require(path.resolve(__dirname, '..', n)), document: dom.window.document, window: dom.window, Backbone: { Mediator: { publish: event => mediator.push(event) } }, fetch: async () => ({ ok: true, json: async () => state }), setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length }, clearTimeout () {} }
  vm.runInNewContext(fs.readFileSync(require.resolve('../lesson-game'), 'utf8'), sandbox)
  const create = () => Object.assign(Object.create(sandbox.module.exports.prototype), { slug: 'local-python-04', design: {}, shell: dom.window.document.querySelector('#shell'), call: dom.window.document.querySelector('#call'), restoreButton: dom.window.document.querySelector('#restore') })
  const game = create()
  await game.poll()
  assert.equal(game.call.hidden, true, 'entering never replays an old gathering')
  state = { ...state, recommendation: { id: 'assigned', detail: { title: '本节练习' } } }
  await game.poll()
  assert.equal(game.call.hidden, true, 'publishing does not interrupt play')
  state = { ...state, gatherEvent: { id: 'new-gather', at: Date.now() } }
  await game.poll()
  assert.equal(game.call.hidden, false); assert.match(game.call.textContent, /老师请大家回小屋/)
  assert.deepEqual(mediator, []); assert.equal(dom.window.teachingClassroomPaused, undefined)
  timers.find(t => t.ms === 8000).fn()
  assert.equal(game.call.hidden, true)
  await game.poll(); assert.equal(game.call.hidden, true)
  await create().poll(); assert.equal(game.call.hidden, true)
  state = { ...state, status: 'ended' }; await game.poll()
  assert.deepEqual(mediator, [])
  sandbox.fetch = async () => { throw Error('offline') }; await game.poll()
  assert.deepEqual(mediator, []); assert.equal(dom.window.teachingClassroomPaused, undefined)
  dom.window.close()
})
