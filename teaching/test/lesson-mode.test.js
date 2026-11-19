const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const express = require('express')
const setup = require('../local-levels')
const auth = require('../teacher-auth')
const room = require('../lesson-room')
const accounts = require('../student-accounts')
const { course } = require('../lesson-curriculum')

test('remote teacher ownership, persistent assignments, free completion, gather invitation and hints', async () => {
  const old = process.env.TEACHING_STATE_DIR
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lesson-test-')); process.env.TEACHING_STATE_DIR = dir
  const app = express(); setup(app); app.get('/play/level/:slug', (req, res) => res.send('game page')); const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  function client () {
    const cookies = new Map(); let token
    async function request (url, data, method) {
      const response = await fetch(base + url, { redirect: 'manual', method: method || (data ? 'POST' : 'GET'), headers: { cookie: [...cookies].map(([k, v]) => k + '=' + v).join('; '), ...(data ? { 'content-type': 'application/json' } : {}) }, ...(data ? { body: JSON.stringify({ formToken: token, ...data }) } : {}) })
      for (const c of response.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); cookies.set(k, v) }
      const text = await response.text(); const match = text.match(/(?:name="formToken" value|name="form-token" content)="([a-f0-9]+)"/); if (match) token = match[1]
      let body; try { body = JSON.parse(text) } catch { body = text }
      return { status: response.status, body, location: response.headers.get('location'), headers: response.headers }
    }
    async function form (url, data) {
      const response = await fetch(base + url, { method: 'POST', redirect: 'manual', headers: { cookie: [...cookies].map(([k, v]) => k + '=' + v).join('; ') }, body: new URLSearchParams({ ...data, formToken: token }) })
      for (const c of response.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); cookies.set(k, v) }
      return response
    }
    return { request, form }
  }
  try {
    await auth.configure('teacher', 'classroom-test-secret')
    const t = client(); const t2 = client(); const student = client()
    assert.equal((await t.request('/teaching/teacher')).location, '/teaching/teacher/login')
    await t.request('/teaching/teacher/login')
    assert.equal((await t.form('/teaching/teacher/login', { user: 'teacher', password: 'wrong' })).status, 401)
    assert.equal((await t.form('/teaching/teacher/login', { user: 'teacher', password: 'classroom-test-secret' })).status, 303)
    await t2.request('/teaching/teacher/login'); await t2.form('/teaching/teacher/login', { user: 'teacher', password: 'classroom-test-secret' })
    const command = async (actor, data) => actor.request('/teaching/teacher/lesson/command', { revision: room.load().revision, ...data })
    assert.equal((await command(t, { action: 'start' })).status, 200)
    const id = room.load().id
    assert.equal(room.load().gathered, false)
    assert.equal((await command(t2, { action: 'phase', phase: 'practice' })).status, 409)
    assert.equal((await command(t2, { action: 'takeover' })).status, 200)
    assert.equal((await command(t, { action: 'gather' })).status, 409)
    assert.equal((await command(t2, { action: 'gather', formToken: 'bad' })).status, 403)
    await student.request('/teaching'); await student.form('/teaching/login', { studentId: '99990101' })
    assert.equal((await student.request('/teaching')).location, '/teaching/free')
    assert.equal((await student.request('/play/level/local-python-04')).status, 200, 'native free level opens during live class')
    assert.equal((await student.request('/play/level/local-python-05')).status, 200, 'new students may enter any formal level')
    const view = (await student.request('/teaching/room/state')).body
    assert.equal(view.task, null); assert.equal(view.assignments.length, 0)
    const home = (await student.request('/teaching/room')).body
    for (const panel of ['cabin-canvas', 'hub-task', 'hub-map', 'hub-notebook', 'recommended-enter', 'continue-adventure']) assert.ok(home.includes('id="' + panel + '"'))
    assert.equal((await student.request('/teaching/free')).status, 200)
    assert.ok((await student.request('/teaching/room/exploration')).body.levels.some(l => l.open))
    assert.equal((await student.request('/db/level/local-python-05')).status, 200)
    assert.equal((await student.request('/db/level/local-python-35/session')).status, 403)
    require('../classroom-state').setUnlocked('local-python-05', true)
    const free = (await student.request('/db/level/local-python-04/session')).body
    await command(t2, { action: 'gather' })
    assert.equal((await student.request('/play/level/local-python-04')).status, 200, 'gather never blocks native free level')
    const gathered = (await student.request('/teaching/room/state')).body
    assert.ok(gathered.gatherEvent.id); assert.equal(gathered.paused, false)
    assert.equal((await student.request('/db/level/local-python-04/session')).status, 200)
    const freeWin = await student.request('/db/level.session/' + free._id, { code: { 'hero-placeholder': { plan: 'hero.moveRight()' } }, state: { complete: true, teachingVictoryCode: 'hero.moveRight()' } }, 'PUT')
    assert.equal(freeWin.body.teachingComplete, true, 'live gather must accept verified free-game completion')
    assert.equal((await student.request('/db/level/local-python-05/session')).status, 200)
    await command(t2, { action: 'assign', task: 'basic', targets: 'all' })
    const first = room.load().assignments.at(-1).id
    await student.request('/teaching/room/move', { roomId: id, assignmentId: first })
    const session = (await student.request('/db/level/local-python-34/session')).body
    const code = 'label = readTag("货箱封签")\nprint(label[0])\nhero.moveRight(2)'
    const win = () => student.request('/db/level.session/' + session._id, { code: { 'hero-placeholder': { plan: code } }, state: { complete: true, teachingVictoryCode: code } }, 'PUT')
    await command(t2, { action: 'phase', phase: 'explain' })
    assert.equal((await win()).body.teachingComplete, true)
    assert.equal(accounts.readProgress('99990101')['local-python-34'].teachingComplete, true)
    assert.equal(room.load().assignments[0].outcomes['99990101'].complete, true)
    await command(t2, { action: 'assign', task: 'bridge', targets: 'all' })
    const second = room.load().assignments.at(-1).id
    assert.equal((await student.request('/db/level.session/' + session._id)).body.code['hero-placeholder'].plan, code)
    assert.equal((await student.request('/teaching/room/move', { assignmentId: first })).status, 200)
    assert.equal((await student.request('/teaching/room/state')).body.assignments.length, 2)
    await command(t2, { action: 'hint', targets: ['99990101'], level: 3, text: '<script>not html</script>' })
    const hint = (await student.request('/teaching/room/state')).body.hints[0]
    await student.request('/teaching/room/ack', { roomId: id, hintId: hint.id, kind: 'delivered' })
    await student.request('/teaching/room/ack', { roomId: id, hintId: hint.id, kind: 'seen' })
    assert.ok(room.load().hints[0].seenAt)
    await command(t2, { action: 'end' })
    assert.equal((await win()).status, 200)
    assert.equal((await student.request('/teaching/room/move', { assignmentId: second })).status, 200)
    await command(t2, { action: 'start' })
    assert.notEqual(room.load().id, id)
    assert.equal((await student.request('/db/level/local-python-34/session')).body._id, session._id)
    assert.ok((await student.request('/teaching/room/state')).body.assignments.every(a => a.previousClass))
    const embedded = await student.request('/teaching/free?embed=1')
    assert.equal(embedded.headers.get('x-frame-options'), 'SAMEORIGIN')
    assert.match(embedded.body, /cabin-map-embedded/)
    await command(t2, { action: 'assign', task: 'basic', targets: 'all', mode: 'rechallenge' })
    const reviewed = await student.request('/teaching/room/review', { task: 'basic' })
    assert.equal(reviewed.status, 200)
    const fresh = (await student.request('/db/level/local-python-34/session')).body
    assert.notEqual(fresh._id, session._id); assert.equal(fresh.state.complete, false)
    await command(t2, { action: 'withdraw', assignmentId: second })
    assert.equal((await student.request('/teaching/room/move', { assignmentId: second })).status, 409)
    const restarted = JSON.parse(require('node:child_process').execFileSync(process.execPath, ['-e', "console.log(JSON.stringify(require('./teaching/lesson-room').load()))"], { cwd: path.join(__dirname, '../..'), encoding: 'utf8' }))
    assert.equal(restarted.assignments.length, 3); assert.ok(restarted.students['99990101'].results.basic.complete)
    assert.ok(course.groups.some(group => group.tasks['local-python-50']))
    assert.ok(course.groups.some(group => group.tasks.bridge))
  } finally { await new Promise(resolve => server.close(resolve)); if (old === undefined) delete process.env.TEACHING_STATE_DIR; else process.env.TEACHING_STATE_DIR = old; fs.rmSync(dir, { recursive: true, force: true }) }
})

test('teacher identity does not depend on local Host or remote IP', async () => {
  const old = process.env.TEACHING_STATE_DIR; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'remote-teacher-')); process.env.TEACHING_STATE_DIR = dir
  try {
    await auth.configure('teacher', 'long-test-password')
    let cookie
    const req = { headers: {}, socket: { remoteAddress: '192.168.20.15' }, secure: false }
    assert.equal(await auth.login(req, { cookie: (name, value) => { cookie = name + '=' + value } }, 'teacher', 'long-test-password'), true)
    assert.equal(auth.current({ ...req, headers: { cookie } }).user, 'teacher')
    await auth.configure('teacher', 'a-new-long-password')
    assert.equal(auth.current({ ...req, headers: { cookie } }), null, 'password reset revokes existing sessions')
  } finally { if (old === undefined) delete process.env.TEACHING_STATE_DIR; else process.env.TEACHING_STATE_DIR = old; fs.rmSync(dir, { recursive: true, force: true }) }
})
