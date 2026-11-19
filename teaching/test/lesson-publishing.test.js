const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path')
const room = require('../lesson-room')
function fixture (run) {
  const old = process.env.TEACHING_STATE_DIR; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lesson-publish-')); process.env.TEACHING_STATE_DIR = dir
  const teacher = { id: 'teacher', user: 'teacher' }
  const command = input => room.command(teacher, { revision: room.load().revision, ...input })
  try { command({ action: 'start' }); run(command, dir) } finally { if (old === undefined) delete process.env.TEACHING_STATE_DIR; else process.env.TEACHING_STATE_DIR = old; fs.rmSync(dir, { recursive: true, force: true }) }
}
test('publication remains available to absent students across end and next classroom', () => fixture(command => {
  command({ action: 'assign', task: 'bridge', targets: 'all', note: '先读取卷轴' })
  const first = room.load().assignments[0].id
  command({ action: 'assign', task: 'purify', targets: ['2026010001'] })
  room.join('2026010001'); room.join('2026010002')
  assert.equal(room.studentView('2026010001').task, null)
  assert.equal(room.studentView('2026010001').recommendation.task, 'purify')
  assert.equal(room.studentView('2026010002').recommendation.task, 'bridge')
  assert.equal(room.studentView('2026010001').assignments.length, 2)
  room.move('2026010001', null, 'next', first)
  assert.equal(room.studentView('2026010001').task.id, 'bridge')
  command({ action: 'end' }); room.join('2026010003')
  assert.equal(room.studentView('2026010003').recommendation, null)
  assert.equal(room.studentView('2026010003').assignments[0].task, 'bridge')
  const oldId = room.load().id
  command({ action: 'start' })
  assert.notEqual(room.load().id, oldId)
  assert.equal(room.studentView('2026010001').task.id, 'bridge')
  assert.ok(room.studentView('2026010001').assignments.every(a => a.previousClass))
  assert.match(room.move('2026010003', oldId, 'next', first), /local-python-39/)
}))
test('there is no invented task; withdraw is explicit and gathering never blocks entry', () => fixture(command => {
  room.join('2026010001')
  assert.equal(room.studentView('2026010001').task, null)
  assert.equal(room.studentView('2026010001').recommendation, undefined)
  command({ action: 'assign', task: 'bridge', targets: 'all' })
  const first = room.load().assignments[0].id
  command({ action: 'gather' }); const invite = room.load().gatherEvent.id
  assert.equal(room.studentView('2026010001').paused, false)
  assert.match(room.move('2026010001', null, 'next', first), /local-python-39/)
  command({ action: 'gather' }); assert.notEqual(room.load().gatherEvent.id, invite)
  command({ action: 'assign', task: 'loom', targets: 'all' })
  assert.match(room.move('2026010001', null, 'next', first), /local-python-39/)
  command({ action: 'withdraw', assignmentId: first })
  assert.throws(() => room.move('2026010001', null, 'next', first), /撤回/)
  assert.ok(room.studentView('2026010001').assignments[0].withdrawnAt)
  assert.equal(room.studentView('2026010001').recommendation.task, 'loom')
  assert.throws(() => command({ action: 'assign', task: 'bridge', targets: ['__proto__'] }), /学号/)
  assert.throws(() => command({ action: 'assign', task: 'missing', targets: 'all' }), /有效任务/)
}))

test('only the current course lights recommended map levels for each recipient', () => fixture(command => {
  const slug = 'local-python-50'
  command({ action: 'assign', task: slug, targets: ['2026010001'] })
  const [marker] = room.currentTasks('2026010001')
  assert.equal(marker.slug, slug)
  assert.equal(room.studentView('2026010001').recommendation.detail.title, marker.title)
  assert.deepEqual(room.currentTasks('2026010002'), [])
  command({ action: 'withdraw', assignmentId: marker.id })
  assert.deepEqual(room.currentTasks('2026010001'), [])
  command({ action: 'assign', task: slug, targets: 'all' })
  assert.equal(room.currentTasks('2026010099')[0].slug, slug)
  command({ action: 'end' })
  assert.deepEqual(room.currentTasks('2026010099'), [])
  assert.equal(room.studentView('2026010099').assignments.at(-1).task, slug)
}))
