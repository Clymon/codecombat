// Verify actual gameplay with alternative Python forms and missing/wrong interactions.
// Run against a loopback test server with a disposable TEACHING_STATE_DIR.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path')
const base = process.argv[2] || 'http://127.0.0.1:7781'; const output = process.argv[3] || '/tmp/outcome-alternatives'
assert.equal(new URL(base).hostname, '127.0.0.1'); assert.notEqual(new URL(base).port, '7778'); assert.ok(process.env.TEACHING_STATE_DIR)
assert.notEqual(path.resolve(process.env.TEACHING_STATE_DIR), path.resolve(__dirname, '../state'))
fs.mkdirSync(output, { recursive: true })
const rooms = 'hero.moveRight()\n' + Array(3).fill('hero.moveUp(2)\nhero.wait()\nhero.moveDown(2)\nhero.moveRight(2)').join('\n')
const signals = rooms.replaceAll('hero.wait()', 'print("点火")')
const manual = ns => ns.map((n, i) => `hero.moveRight(${i ? n - ns[i - 1] : n})\nhero.press(${n})`).join('\n')
const cases = [
  ['letter-dispatched', 4, 0, 'hero.moveRight()\nhero.moveUp()', true, true],
  ['letter-back-at-start', 4, 0, 'hero.moveRight()\nhero.moveLeft()', false],
  ['letter-pickup-only', 4, 0, 'hero.moveRight()', false],
  ['letter-wrong-direction', 4, 0, 'hero.moveLeft()', false],
  ['grain-cart-arrived', 5, 0, 'hero.moveRight()\nhero.say("粮车到了")\nhero.moveRight(2)', true, true],
  ['grain-cart-idle', 5, 0, 'pass', false],
  ['grain-cart-at-gate', 5, 0, 'hero.moveRight()', false],
  ['grain-cart-still-outside', 5, 0, 'hero.moveRight()\nprint("粮车到了")', false],
  ['grain-cart-no-call', 5, 0, 'hero.moveRight()\nhero.moveRight(2)', false],
  ['grain-cart-wrong-call', 5, 0, 'hero.moveRight()\nprint("自己人")', false],
  ['letter-walk-past', 4, 0, 'hero.moveRight()\nhero.moveRight()', false],
  ['letter-two-tiles', 4, 0, 'hero.moveRight(2)', false],
  ['letter-stay-at-start', 4, 0, 'pass', false],
  ['branches-without-if-open', 9, 0, 'pathOpen("right") and hero.moveRight()\npathOpen("right") and hero.moveLeft()\nhero.moveDown()', true],
  ['branches-without-if-closed', 9, 1, 'pathOpen("right") and hero.moveRight()\npathOpen("right") and hero.moveLeft()\nhero.moveDown()', true],
  ['rooms-unrolled', 13, 0, rooms, true, true],
  ['rooms-main-corridor-only', 13, 0, 'hero.moveRight(7)', false],
  ['switches-unrolled', 14, 0, Array(8).fill('x = 0').join('\n') + '\n' + manual([1, 2, 3]), true, true],
  ['switches-no-press', 14, 0, 'hero.moveRight(3)', false],
  ['switches-short-circuit', 15, 0, 'hero.moveRight()\nhero.press(1)', false],
  ['switches-even-unrolled', 15, 0, manual([2, 4, 6]), true],
  ['delivery-unrolled-short', 16, 0, 'hero.take("补给箱")\n' + Array(2).fill('hero.moveRight()\nhero.give("炉座", 1)').join('\n'), true],
  ['delivery-unrolled-too-short', 16, 1, 'hero.take("补给箱")\n' + Array(2).fill('hero.moveRight()\nhero.give("炉座", 1)').join('\n'), false],
  ...[0, 1].map(scene => ['crystal-return-' + scene, 10, scene, 'if pathOpen("left"):\n    hero.moveLeft()\n    hero.moveRight()\nelse:\n    hero.moveRight()\n    hero.moveLeft()\nhero.moveUp()', true]),
  ['crystal-exit-empty', 10, 0, 'hero.moveUp()', false],
  ['crystal-stuck-at-warehouse', 10, 1, 'hero.moveRight()', false],
  ...[0, 1].map(scene => ['mine-shift-' + scene, 17, scene, 'remaining = hero.take("补给箱")\nwhile remaining > 0:\n    hero.moveRight()\n    hero.give("炉座", 2)\n    remaining -= 2\nhero.moveRight()', true]),
  ['delivery-for-instead-of-while-no-speech', 17, 0, 'stones = hero.take("补给箱")\nfor i in range(0, stones, 2):\n    hero.moveRight()\n    hero.give("炉座", 2)\nhero.moveRight()', true],
  ['mine-missing-last-furnace', 17, 1, 'hero.take("补给箱")\nfor i in range(2):\n    hero.moveRight()\n    hero.give("炉座", 2)\nhero.moveRight()', false],
  ['empty-box-check-only', 18, 1, 'hero.take("补给箱")', true],
  ['empty-box-skipped', 18, 1, '# 没有打开箱子', false],
  ['beacon-for-instead-of-while', 19, 0, 'for i in range(2):\n    hero.wait()\n    hero.moveRight()', true],
  ['beacon-same-code-long-route', 19, 1, 'for i in range(2):\n    hero.wait()\n    hero.moveRight()', false],
  ['beacon-no-charging', 19, 0, 'hero.moveRight(2)', false],
  ['patrol-without-wait', 20, 0, 'while not hero.atBeacon():\n    if nextTileSafe():\n        hero.moveRight()', true],
  ['gate-and-charging-route', 21, 0, 'hero.moveRight()\nprint("自己人")\nhero.moveRight(2)\nfor i in range(2):\n    hero.moveUp()\n    hero.wait()', true],
  ['signals-unrolled', 29, 0, signals, true],
  ['named-target-accepted', 30, 0, 'hero.moveRight()\nhero.attack("落单斥候")\nhero.moveRight(2)', true],
  ['named-target-changed', 30, 1, 'hero.moveRight()\nhero.attack("落单斥候")\nhero.moveRight(2)', false],
  ['enemy-short-circuit', 31, 0, 'hero.moveRight()\nenemy = hero.findNearestEnemy()\nenemy and hero.attack(enemy)\nhero.moveRight(2)', true],
  ['empty-short-circuit', 31, 1, 'hero.moveRight()\nenemy = hero.findNearestEnemy()\nenemy and hero.attack(enemy)\nhero.moveRight(2)', true],
  ['late-enemy-without-query', 32, 0, 'hero.wait(4)\nhero.attack("迟到的斥候")', true],
  ['defense-without-victory-query', 25, 0, 'while True:\n    enemy = hero.findNearestEnemy()\n    if not enemy:\n        continue\n    hero.attack(enemy)', true],
]
;(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}) }); const results = []
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 950 } }); const page = await context.newPage()
    await context.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort())
    await page.goto(base + '/teaching'); const token = await page.locator('[name=formToken]').inputValue(); await page.locator('[name=studentId]').fill('99997782'); await page.locator('form[action="/teaching/login"] button[type=submit]').click()
    for (const [name, index, scene, code, expected, submit] of cases.filter(c => !process.env.CASES || process.env.CASES.split(',').includes(c[0]))) {
      const result = { name, index, scene, expected }; const errors = []; const onError = e => errors.push(e.stack); page.on('pageerror', onError)
      try {
        const slug = 'local-python-' + String(index).padStart(2, '0')
        await page.goto('about:blank'); require('../test/progress-fixture.cjs')('99997782', slug); const opened = await context.request.get(base + '/db/level/' + slug + '/session'); assert.ok(opened.ok(), await opened.text())
        const sessionId = (await opened.json())._id
        const selected = await context.request.post(base + '/teaching/scenario', { form: { slug, scene: String(scene), formToken: token, sessionId }, maxRedirects: 0 }); assert.equal(selected.status(), 303, await selected.text())
        await page.goto(base + '/play/level/' + slug + '?codeLanguage=python'); await page.getByRole('button', { name: '进入关卡', exact: true }).click({ timeout: 60000 }); await page.waitForTimeout(1800)
        for (const sel of ['.ds-guide-skip', '.vn-close']) if (await page.locator(sel).isVisible()) await page.locator(sel).click()
        await page.evaluate(() => { window.outcomeResult = null; window.outcomeWorld = null; Backbone.Mediator.subscribe('god:goals-calculated', e => { if (!e.preload) window.outcomeResult = { status: e.overallStatus, goals: e.goalStates } }, window); Backbone.Mediator.subscribe('god:new-world-created', e => { window.outcomeWorld = e.world }, window) })
        await page.locator('.ace.coco-view .ace_text-input').focus(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.insertText(code); await page.waitForTimeout(300); await page.keyboard.press('Shift+Enter')
        await page.waitForFunction(code => window.outcomeResult && window.outcomeWorld?.userCodeMap?.['Hero Placeholder']?.plan?.raw?.trim() === code.trim(), code, { timeout: 45000 })
        result.actual = await page.evaluate(() => { const w = window.outcomeWorld; w.frames.at(-1).restoreState(); const h = w.getThangByID('Hero Placeholder'); return { ...window.outcomeResult, message: h.teachingFailure || '', charge: h.teachingCharge || '', inventory: h.teachingInventory || '' } })
        assert.equal(result.actual.status === 'success', expected)
        if (index === 4) {
          const replay = await page.evaluate(() => {
            const world = window.outcomeWorld
            const hero = world.getThangByID('Hero Placeholder')
            let received = false
            for (const frame of world.frames) {
              frame.restoreState()
              if (hero.teachingLetterAt > 0) received = true
            }
            return { received, health: hero.health, pickedAt: hero.teachingLetterAt, dispatchedAt: hero.teachingCompletedAt, tail: world.frames.at(-1).time - hero.teachingCompletedAt }
          })
          result.actual.letter = replay
          assert.equal(replay.received, !['letter-stay-at-start', 'letter-wrong-direction'].includes(name))
          assert.equal(replay.health, ['letter-walk-past', 'letter-two-tiles', 'letter-wrong-direction'].includes(name) ? 80 : 100)
          if (expected) {
            assert.ok(replay.dispatchedAt > replay.pickedAt)
            assert.ok(replay.tail >= 0.8, 'allow the pigeon to fly away')
          } else {
            assert.ok(replay.dispatchedAt < 0)
            const feedback = { 'letter-stay-at-start': /信还在守卫手里/, 'letter-pickup-only': /信拿到了.*鸽架/, 'letter-two-tiles': /要向右走 2 格.*第二格被盾牌挡住/, 'letter-walk-past': /又向前走了一步/, 'letter-wrong-direction': /田埂外/, 'letter-back-at-start': /信拿到了.*鸽架/ }
            assert.match(result.actual.message, feedback[name])
          }
        }
        if (index === 5 && !expected) {
          const route = { 'grain-cart-idle': /粮车在门外等/, 'grain-cart-at-gate': /守卫在等消息/, 'grain-cart-still-outside': /守卫已经放行/ }
          assert.match(result.actual.message, route[name] || /粮车到了/)
        }
        assert.doesNotMatch(result.actual.message, /最多.*行|必须.*(?:for|while)|请使用.*循环|放进.*循环.*不能/)
        await page.evaluate(() => Backbone.Mediator.publish('level:set-time', { ratio: 1 })); await page.waitForTimeout(600)
        if (submit) { await page.getByRole('button', { name: /^提交/ }).click(); await page.getByText(/本关已完成|本场景已通过|场景已完成|所有场景/).first().waitFor({ timeout: 60000 }); result.submitted = true }
        if ([13, 15, 19, 32].includes(index)) await page.screenshot({ path: path.join(output, name + '.png') })
      } catch (e) { result.error = e.stack; await page.screenshot({ path: path.join(output, name + '-error.png') }).catch(() => {}) }
      result.errors = errors; results.push(result); page.off('pageerror', onError); fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2)); console.log(JSON.stringify(result))
    }
    const failed = results.filter(r => r.error || r.errors.length).length; console.log(JSON.stringify({ cases: results.length, failed })); if (failed) process.exitCode = 1
  } finally { await browser.close() }
})().catch(e => { console.error(e.stack); process.exitCode = 1 })
