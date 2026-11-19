const test = require('node:test')
const assert = require('node:assert/strict')
const { catalog, accessFor, prerequisitesFor } = require('../level-access')
const page = require('../account-page')
const id = n => `local-python-${String(n).padStart(2, '0')}`
const releases = Object.fromEntries(catalog.map(l => [l.slug, true]))
const visibility = { ...releases }
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const express = require('express')
const setup = require('../local-levels')
test('suggested route and challenges do not restrict formal entry', () => {
  const deps = prerequisitesFor(catalog)
  for (const [to, from] of [[5, 4], [3, 12], [6, 3], [1, 5], [2, 1], [7, 27], [27, 26], [13, 6], [12, 11], [50, 8], [16, 15], [33, 32], [21, 20]]) assert.deepEqual(deps[id(to)], [id(from)])
  assert.deepEqual(deps[id(4)], []); assert.deepEqual(deps[id(22)], [])
  const legacy = Object.fromEntries(catalog.map(level => [level.slug, false]))
  const access = accessFor(catalog, { releases: legacy, visibility: legacy })
  for (const level of catalog) {
    assert.equal(access[level.slug].open, !level.teachingMap.prototype, level.slug)
    assert.deepEqual(access[level.slug].missing, [])
  }
  assert.equal(accessFor(catalog, { visibility })[id(22)].reason, 'unreleased')
  assert.equal(accessFor(catalog, { releases, visibility })[id(22)].open, true)
  assert.equal(access[id(34)], undefined)
})
test('formal levels keep consecutive numbers and playable links despite old switches', () => {
  const html = page({ student: { studentId: '1234' }, levels: catalog, releases, visibility: { ...visibility, [id(5)]: false, [id(26)]: false } })
  const numbers = [...html.matchAll(/class="level-number">(\d+)/g)].map(m => Number(m[1]))
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1))
  assert.match(html, /id="local-python-05"/); assert.match(html, /id="local-python-26"/)
  assert.doesNotMatch(html, /先完成「训练营①：放飞求援信鸽」/)
  assert.match(html, /href="\/play\/level\/local-python-01/)
})

test('two new students can enter formal levels directly while their saves and private tasks stay isolated', async () => {
  const old = process.env.TEACHING_STATE_DIR
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coco-dependencies-')); process.env.TEACHING_STATE_DIR = dir
  const app = express(); setup(app); const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.on('listening', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const closed = Object.fromEntries(catalog.map(level => [level.slug, false]))
    fs.writeFileSync(path.join(dir, 'classroom.json'), JSON.stringify({ visibility: closed, releases: closed }))
    const home = await fetch(base + '/teaching'); const html = await home.text()
    const formCookie = home.headers.get('set-cookie').split(';')[0]
    const formToken = html.match(/name="formToken" value="([0-9a-f]{64})"/)[1]
    async function login (studentId) {
      const response = await fetch(base + '/teaching/login', { method: 'POST', redirect: 'manual', headers: { cookie: formCookie }, body: new URLSearchParams({ studentId, formToken }) })
      return formCookie + '; ' + response.headers.get('set-cookie').split(';')[0]
    }
    const a = await login('99110001'); const b = await login('99110002')
    const get = (route, cookie = a) => fetch(base + route, { headers: { cookie } })
    const enter = n => get(`/db/level/${id(n)}/session`)
    const save = (session, code, complete) => fetch(base + '/db/level.session/' + session._id, { method: 'PUT', headers: { cookie: a, 'content-type': 'application/json' }, body: JSON.stringify({ code: { 'hero-placeholder': { plan: code } }, state: { complete, teachingVictoryCode: code } }) })
    for (const cookie of [a, b]) {
      for (const n of [5, 13, 26, 32]) assert.equal((await get('/db/level/' + id(n), cookie)).status, 200)
      for (const n of [22, 34]) assert.equal((await get('/db/level/' + id(n) + '/session', cookie)).status, 403)
    }
    assert.equal((await fetch(base + '/teaching/scenario', { method: 'POST', redirect: 'manual', headers: { cookie: a }, body: new URLSearchParams({ formToken, slug: id(5), scene: '0' }) })).status, 303)
    const first = await (await enter(4)).json()
    assert.equal((await save(first, 'hero.moveRight()', true)).status, 200)
    const fifth = await enter(5); assert.equal(fifth.status, 200); const later = await fifth.json()
    assert.equal((await get(`/db/level/${id(5)}/session`, b)).status, 200)
    assert.equal((await get(`/teaching/continue/${id(4)}?sessionId=${first._id}`)).status, 200)
    await save(first, 'hero.moveRight(2)', false)
    assert.equal((await get('/db/level.session/' + later._id, b)).status, 404)
    assert.equal((await get('/db/level.session/' + later._id)).status, 200)
    assert.equal((await save(later, 'print("自己人")', true)).status, 200)
    assert.equal((await enter(5)).status, 200)
  } finally {
    await new Promise(resolve => server.close(resolve))
    if (old === undefined) delete process.env.TEACHING_STATE_DIR; else process.env.TEACHING_STATE_DIR = old
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
