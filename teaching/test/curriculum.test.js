const test = require('node:test'); const assert = require('node:assert/strict')
const fs = require('fs'); const os = require('os'); const path = require('path'); const express = require('express')
const designs = require('../map-designs'); const { compareLevels } = require('../curriculum'); const setup = require('../local-levels'); const classroom = require('../classroom-state'); const { nextTask } = require('../continuation')
const levels = designs.map(d => setup.readLevel(`local-python-${String(d.index).padStart(2, '0')}`)).sort(compareLevels)
const slug = index => `local-python-${String(index).padStart(2, '0')}`
test('lesson ordering embeds tutorials and challenges in one route', () => {
  const formal = levels.filter(l => !l.teachingMap.prototype)
  assert.deepEqual(formal.map(l => l.teachingMap.index), [4, 5, 1, 2, 26, 27, 7, 8, 50, 30, 9, 31, 10, 11, 12, 3, 6, 13, 28, 29, 14, 15, 16, 17, 18, 19, 32, 33, 20, 21])
  const releases = Object.fromEntries(levels.map(l => [l.slug, true]))
  for (const [from, to] of [[4, 5], [5, 1], [1, 2], [2, 26], [12, 3], [3, 6], [6, 13], [26, 27], [27, 7], [8, 50], [50, 30], [30, 9], [9, 31], [31, 10], [13, 28], [28, 29], [29, 14], [19, 32]]) {
    const level = levels.find(l => l.slug === slug(from))
    const session = { state: { complete: true }, codeHash: 'same-code', scenePasses: Object.fromEntries(level.teachingMap.scenarioTitles.map((_, i) => [i, { hash: 'same-code' }])) }
    assert.equal(nextTask(levels, slug(from), session, releases).slug, slug(to), `${from} → ${to}`)
    assert.equal(nextTask(levels, slug(from), session, { ...releases, [slug(to)]: false }).kind, 'waiting')
  }
  for (const d of designs.filter(d => d.tutorial)) {
    const level = levels.find(l => l.teachingMap.index === d.index)
    assert.equal(level.thangs.find(t => t.id === 'Hero Placeholder').components.find(c => c.original === '524b7b517fc0f6d51900000d').config.worldEndsAfter, 42, 'moving into a lesson must not truncate partial tutorial runs')
  }
})
test('teacher and student pages use four lesson groups; original hidden choices and saved code survive', async () => {
  const old = process.env.TEACHING_STATE_DIR; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coco-curriculum-')); process.env.TEACHING_STATE_DIR = dir
  const app = express(); setup(app); const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.on('listening', resolve)); const base = `http://127.0.0.1:${server.address().port}`
  try {
    assert.ok(designs.filter(d => d.hiddenByDefault).every(d => classroom.isVisible(slug(d.index)) === !d.prototype))
    const home = await fetch(base + '/teaching/teacher'); const teacher = await home.text(); let cookie = home.headers.get('set-cookie').split(';')[0]; const token = teacher.match(/name="formToken" value="([0-9a-f]{64})"/)[1]
    assert.doesNotMatch(teacher, /data-select-section="[678]"/)
    assert.match(teacher, /data-select-section="5"/)
    assert.doesNotMatch(teacher, /data-select-section="[1-4]"/)
    const post = (route, data) => fetch(base + route, { method: 'POST', redirect: 'manual', headers: { cookie }, body: new URLSearchParams({ formToken: token, ...data }) })
    const login = await post('/teaching/login', { studentId: '99994444' }); cookie += '; ' + login.headers.get('set-cookie').split(';')[0]
    const get = route => fetch(base + route, { headers: { cookie } })
    assert.match(await (await get('/teaching/free')).text(), /id="local-python-26"/)
    classroom.updateMany(levels.filter(l => !l.teachingMap.prototype).map(l => l.slug), 'open')
    const html = await (await get('/teaching/free')).text()
    assert.doesNotMatch(html, /chapter-[5678]|独立试玩组|攻击与救援教学|信号台与for教学|观察与守营教学/)
    for (const [section, ids] of [[1, [26, 27, 7]], [2, [8, 50, 30, 9, 31, 10]], [3, [3, 6, 13, 28, 29, 14]], [4, [19, 32, 33, 20]]]) {
      const group = html.split(`aria-labelledby="chapter-title-${section}"`)[1].split('</section>')[0]
      let previous = -1
      for (const id of ids) { const current = group.indexOf(`id="${slug(id)}"`); assert.ok(current > previous, `section ${section}: ${id}`); previous = current }
    }
    require('./progress-fixture.cjs')('99994444', slug(26))
    const session = await (await get('/db/level/local-python-26/session')).json()
    const code = designs.find(d => d.index === 26).solution
    const save = await fetch(base + '/db/level.session/' + session._id, { method: 'PUT', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ code: { 'hero-placeholder': { plan: code } }, state: { complete: true, teachingVictoryCode: code } }) }); assert.equal(save.status, 200)
    let next = await (await get(`/teaching/continue/local-python-26?sessionId=${session._id}`)).json(); assert.equal(next.slug, slug(27), 'rescue immediately follows the door tutorial')
    classroom.setVisible(slug(27), false)
    next = await (await get(`/teaching/continue/local-python-26?sessionId=${session._id}`)).json(); assert.equal(next.slug, slug(27), 'former visibility flags cannot skip a required stop')
    const preserved = await (await get('/db/level/local-python-26/session')).json(); assert.equal(preserved.code['hero-placeholder'].plan, code); assert.equal(preserved.teachingComplete, true)
  } finally { await new Promise(resolve => server.close(resolve)); if (old === undefined) delete process.env.TEACHING_STATE_DIR; else process.env.TEACHING_STATE_DIR = old; fs.rmSync(dir, { recursive: true, force: true }) }
})

test('a new class meets branching before for and uses a fixed count before a measured depth', () => {
  const { defaultVisible } = require('../curriculum')
  const main = levels.filter(l => defaultVisible(l.teachingMap) && !l.teachingMap.optional)
  assert.deepEqual(main.map(l => l.teachingMap.index), [4, 5, 1, 2, 26, 27, 7, 8, 50, 30, 9, 31, 10, 11, 12, 3, 6, 13, 28, 29, 14, 15, 16, 17, 18, 19, 32, 33, 20, 21])
  const deps = require('../level-access').prerequisitesFor(levels.filter(l => defaultVisible(l.teachingMap)))
  for (let i = 1; i < main.length; i++) {
    assert.deepEqual(deps[main[i].slug], [main[i - 1].slug])
  }
})
