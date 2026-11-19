const { compareLevels, defaultVisible } = require('./curriculum')
// Runtime selection must use the same published generation as native scenes.
const catalog = require('./levels/catalog.json')
// Only published curriculum levels may bypass the old classroom switches.
const formalSlugs = new Set(catalog.filter(({ teachingMap: d }) => !d.prototype && d.section >= 1 && d.section <= 4).map(level => level.slug))
const isFormal = slug => formalSlugs.has(slug)
const visibleLevel = (level, visibility) => isFormal(level.slug) || (visibility[level.slug] ?? defaultVisible(level.teachingMap))

// Map order is advisory. Standalone trials have no predecessor.
function prerequisitesFor (levels) {
  const result = {}
  let previous
  for (const level of [...levels].sort(compareLevels)) {
    const trial = level.teachingMap.prototype
    result[level.slug] = !trial && previous ? [previous.slug] : []
    if (!trial) previous = level
  }
  return result
}
function completed (level, session) {
  if (session?.achievement?.teachingComplete && session.achievement.gameplayIdentity?.hash === session.gameplayIdentity?.hash && session.achievement.gameplayIdentity?.rules === session.gameplayIdentity?.rules && session.achievement.gameplayIdentity?.policy === session.gameplayIdentity?.policy) return true
  if (typeof session?.teachingComplete === 'boolean') return session.teachingComplete
  const titles = level?.teachingMap.scenarioTitles || []
  if (titles.length > 1) return titles.every((_, i) => !!session?.scenePasses?.[i])
  return session?.state?.complete === true
}
function accessFor (levels, { progress = {}, releases = {}, visibility = {} } = {}) {
  const visible = levels.filter(l => visibleLevel(l, visibility))
  const prerequisites = prerequisitesFor(visible)
  const bySlug = new Map(levels.map(l => [l.slug, l]))
  return Object.fromEntries(levels.map(level => {
    if (isFormal(level.slug)) return [level.slug, { open: true, reason: 'open', message: '', prerequisites: [], missing: [] }]
    const required = prerequisites[level.slug] || []
    const missing = required.filter(slug => !completed(bySlug.get(slug), progress[slug]))
    const reason = !visibleLevel(level, visibility) ? 'hidden' : releases[level.slug] !== true ? 'unreleased' : missing.length ? 'prerequisite' : 'open'
    const message = reason === 'hidden' ? '此关尚未显示，请返回地图。' : reason === 'unreleased' ? '此关尚未开放，请等待老师发布。' : reason === 'prerequisite' ? `先完成「${missing.map(slug => bySlug.get(slug).name).join('」「')}」的全部场景，才能进入本关。` : ''
    return [level.slug, { open: reason === 'open', reason, message, prerequisites: required, missing }]
  }))
}
module.exports = { prerequisitesFor, accessFor, completed, visibleLevel, isFormal, catalog }
