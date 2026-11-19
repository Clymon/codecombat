const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { compileLevels } = require('../tools/build-levels')
const { compileCatalog } = require('../level-catalog')

const references = {
  1: 'hero.moveLeft()\nhero.moveDown()\nhero.moveRight(2)\n',
  2: 'hero.moveRight()\nhero.wait()\n',
  3: 'for lamp in range(3):\n    hero.moveRight()\n    hero.wait()\nhero.moveRight()\n',
  4: 'hero.moveRight()\nhero.moveUp()\n',
  5: 'hero.moveRight()\nprint("粮车到了")\nhero.moveRight()\n',
  6: 'hero.moveUp()\nhero.moveRight()\ndepth = hero.readDepth()\nfor meter in range(depth):\n    hero.lowerHook()\nhero.liftHook()\n',
}

for (const [index, code] of Object.entries(references)) {
  test(`basic level ${index} can be authored independently with unchanged gameplay and a matching teacher reference`, () => {
    const source = JSON.parse(fs.readFileSync(path.join(__dirname, `../level-definitions/${index}.json`), 'utf8'))
    const slug = `local-python-${index.padStart(2, '0')}`
    const baseline = JSON.parse(fs.readFileSync(path.join(__dirname, `../levels/${slug}.json`), 'utf8'))
    const [actual] = compileLevels([source])
    assert.deepEqual(actual, baseline)
    const [entry] = compileCatalog([source])
    assert.equal(entry.catalog.name, baseline.name)
    assert.deepEqual(entry.references, (source.scenarios || [{}]).map((s, scene) => ({ scene, title: s.title || '主场景', code })))
    assert.deepEqual(require('../map-designs').find(d => d.index === Number(index)), source)
    assert.deepEqual(require('../level-access').catalog.find(d => d.slug === slug), entry.catalog)
    assert.equal(require('../qa-cases').find(d => d.slug === slug).references[0].code, code)
    for (const publicMap of [actual.teachingMap, entry.catalog.teachingMap]) {
      assert.equal(Object.hasOwn(publicMap, 'solution'), false)
      assert.equal(Object.hasOwn(publicMap, 'scenarios'), false)
    }
  })
}
