const { completed } = require('./level-access')
const { compareLevels } = require('./curriculum')
const { renderAmbience } = require('./world-ambience')
// Stable geography: hiding or reopening a lesson never moves the other landmarks.
const regions = [
  { section: 1, name: '村口训练场', subtitle: '送信 · 报信 · 领取物资', label: [264, 385] },
  { section: 2, name: '岔路庭院', subtitle: '分燃料 · 算余量 · 选路', label: [256, 70] },
  { section: 3, name: '机关工坊', subtitle: '点灯 · 救鲸 · 机关编号', label: [713, 70] },
  { section: 4, name: '信标营地', subtitle: '信标 · while · 守住营地', label: [675, 385] },
]
const positions = {
  4: [120, 560],
  5: [215, 560],
  1: [310, 560],
  2: [405, 560],
  26: [405, 460],
  27: [265, 460],
  7: [120, 460],
  8: [120, 320],
  50: [255, 320],
  30: [390, 320],
  9: [390, 228],
  31: [120, 228],
  10: [120, 138],
  11: [255, 138],
  12: [390, 138],
  3: [560, 138],
  6: [710, 138],
  13: [860, 138],
  28: [860, 228],
  29: [560, 228],
  14: [560, 320],
  15: [710, 320],
  16: [860, 320],
  17: [860, 460],
  18: [760, 460],
  19: [660, 460],
  32: [560, 460],
  33: [560, 560],
  20: [710, 560],
  21: [860, 560],
}
const isComplete = session => completed(null, session)
const indexOf = level => level.teachingMap.index || Number(level.slug.slice(-2))
const titleOf = level => level.name.replace(/^训练营[①②③④⑤⑥]：|^第\d+节 · /g, '')
function routeFor (levels) {
  const nodes = levels.filter(l => positions[indexOf(l)] && !l.teachingMap.prototype).sort(compareLevels)
  const edges = nodes.slice(1).map((to, i) => ({ from: nodes[i], to }))
  return { nodes, edges }
}
function renderMap ({ levels, progress, releases = {}, tasks = new Map(), next, numbers, escapeHtml: e }) {
  const { nodes, edges } = routeFor(levels)
  const visibleRegions = regions.filter(r => nodes.some(l => l.teachingMap.section === r.section))
  const point = l => positions[indexOf(l)]
  const road = ({ from, to }) => {
    const [x1, y1] = point(from); const [x2, y2] = point(to)
    const d = `M ${x1} ${y1} L ${x2} ${y2}`
    const lit = isComplete(progress[from.slug]); const done = lit && isComplete(progress[to.slug])
    return `<path class="map-road ${done ? 'walked' : lit ? 'available-road' : ''}" d="${d}"/>`
  }
  return `<section class="world-map" aria-label="新手村地图"><div class="map-toolbar"><p>点击地点查看任务，再进入关卡。</p><div><button type="button" data-map-home>定位建议下一站</button><button type="button" data-map-zoom="out" aria-label="缩小地图">−</button><button type="button" data-map-zoom="in" aria-label="放大地图">＋</button></div></div>
  <nav class="region-nav" aria-label="地图区域">${visibleRegions.map(r => `<a href="#chapter-${r.section}" data-region="${r.section}">${r.name}</a>`).join('')}${levels.some(l => l.teachingMap.prototype) ? '<a href="#chapter-5" data-region="5">独立试炼区</a>' : ''}</nav>
  <div class="map-viewport" tabindex="0" aria-label="可滚动的新手村地图"><div class="map-canvas" data-next="${e(next?.slug || '')}">
    <img class="map-art" src="/teaching/assets/scenery/starter-village-map-v1.jpg" width="1536" height="1024" alt="新手村鸟瞰：左下村口训练场、左上岔路庭院、右上机关工坊、右下信标营地，由桥梁相连" fetchpriority="high">
    ${renderAmbience()}
    <svg class="map-roads" viewBox="0 0 1000 666.667" aria-hidden="true">${edges.map(road).join('')}</svg>
    ${visibleRegions.map(r => `<a class="map-region-label" href="#chapter-${r.section}" data-region="${r.section}" style="left:${r.label[0] / 10}%;top:${r.label[1] * 0.15}%"><strong>${r.section} · ${r.name}</strong><small>${r.subtitle}</small></a>`).join('')}
    ${nodes.map(l => {
      const [x, y] = point(l); const done = isComplete(progress[l.slug])
      const state = done ? '已完成' : releases[l.slug] ? '可进入' : '待解锁'; const n = numbers.get(l.slug) + 1
      return `<a class="map-node ${done ? 'completed' : releases[l.slug] ? 'unlocked' : 'locked'} ${next?.slug === l.slug ? 'next-node' : ''} ${tasks.has(l.slug) ? 'class-task' : ''}" href="#${e(l.slug)}" data-level="${e(l.slug)}" data-section="${l.teachingMap.section}" style="left:${x / 10}%;top:${y * 0.15}%" aria-label="${n} ${e(titleOf(l))}，${state}${l.teachingMap.tutorial ? '，教学引导' : ''}" title="${e(titleOf(l))} · ${state}">${next?.slug === l.slug ? '<img class="map-traveler" src="/teaching/assets/characters/deepseek.png" alt="下一站">' : ''}<span class="node-disc">${String(n).padStart(2, '0')}</span>${done ? '<span class="node-completion" aria-hidden="true">✓</span>' : ''}${l.teachingMap.tutorial ? '<span class="node-guide" aria-hidden="true">学</span>' : ''}<span class="node-task-tag" ${tasks.has(l.slug) ? '' : 'hidden'}>本节任务</span><span class="node-tooltip">${e(titleOf(l))}<small>${state}</small></span></a>`
    }).join('')}
  </div></div><div class="map-legend"><span><i class="legend-done"></i>已完成</span><span><i class="legend-open"></i>可进入</span><span><i class="legend-class-task"></i>本节任务</span><span>学：新技能引导</span></div><p class="map-footnote">按编号走完全部正式关，也可以先进入老师布置的关卡。金色标记是老师布置的本节任务。</p>
  ${levels.some(l => l.teachingMap.prototype) ? `<nav class="trial-nav" aria-label="独立试炼区"><strong>独立试炼区</strong>${levels.filter(l => l.teachingMap.prototype).map(l => `<a href="#${e(l.slug)}" class="${tasks.has(l.slug) ? 'class-task' : ''}" data-level="${e(l.slug)}">${e(titleOf(l))}<span class="node-task-tag" ${tasks.has(l.slug) ? '' : 'hidden'}>本节任务</span><small>${!releases[l.slug] ? '等待老师开放' : isComplete(progress[l.slug]) ? '已完成' : '可进入'}</small></a>`).join('')}</nav>` : ''}</section>`
}
module.exports = { regions, positions, routeFor, renderMap, isComplete, titleOf }
