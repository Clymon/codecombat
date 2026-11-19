const { renderMap } = require('./world-map')
const { accessFor, completed } = require('./level-access')
const { heroes, npcs } = require('./story-cast')
const { CLASS_NAME } = require('./student-accounts')
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
const { chapters, compareLevels } = require('./curriculum')
const complete = session => completed(null, session)
const playUrl = level => `/play/level/${escapeHtml(level.slug)}?codeLanguage=python`
const hiddenToken = token => `<input type="hidden" name="formToken" value="${escapeHtml(token)}">`
function levelCard (level, index, { progress, access, tasks, formToken }) {
  const d = level.teachingMap; const session = progress[level.slug]; const task = tasks.get(level.slug); const open = access[level.slug].open; const done = complete(session)
  const titles = d.scenarioTitles || []; const passed = Object.keys(session?.scenePasses || {}).length
  const state = done ? (session?.assignmentAttemptId && !session.teachingComplete ? '已完成 · 重新挑战中' : '已完成') : !open && !task ? access[level.slug].message : session ? '进行中' : '可进入'
  return `<article class="level-card ${open || task ? 'unlocked' : 'locked'} ${done ? 'completed' : ''}" id="${escapeHtml(level.slug)}" data-task-only="${access[level.slug].reason === 'hidden'}">
    <div class="card-top"><span class="map-task-label" ${task ? '' : 'hidden'}>本节任务</span><span class="level-number">${String(index + 1).padStart(2, '0')}</span><span class="status ${done ? 'done' : 'available'}">${done ? '✓ ' : ''}${state}</span>${d.tutorial ? '<span class="optional">教学引导</span>' : ''}</div>
    <h3>${escapeHtml(level.name.replace(/^训练营[①②③④⑤⑥]：|^第\d+节 · /g, ''))}</h3>
    <p class="knowledge">${escapeHtml(d.knowledge || '顺序执行与移动')}</p>
    <p class="quest">${escapeHtml(d.quest || d.description || level.description)}</p>
    ${session?.revisionNotice ? `<p class="error" role="status">${escapeHtml(session.revisionNotice)}</p>` : ''}
    ${session?.learningFeedback ? `<p class="error" role="status">${escapeHtml(session.learningFeedback)}</p>` : ''}
    <div class="card-bottom"><form method="post" action="/teaching/map-task/start" target="_top" data-task-entry ${task ? '' : 'hidden'}>${hiddenToken(formToken)}<input type="hidden" name="assignmentId" value="${escapeHtml(task?.id || '')}"><button class="button" type="submit">进入本节任务 →</button></form>${open ? `<a data-free-open="true" class="button ${done ? 'quiet' : ''}" href="${playUrl(level)}" ${task || !open ? 'hidden' : ''}>${done ? '再次挑战' : session ? '继续关卡' : '进入关卡'} →</a>` : ''}</div>
    ${(open || task) && titles.length > 1 ? `<details class="scenes"><summary>场景进度 <strong>${passed} / ${titles.length}</strong><span aria-hidden="true">＋</span></summary><p>${d.allowCodeChanges ? '按题目要求改数据，完成每个场景。' : '同一份代码通过所有场景；改代码后需重新验证。'}</p><div class="scene-list">${titles.map((title, scene) => `<form method="post" action="/teaching/scenario">${hiddenToken(formToken)}<input type="hidden" name="slug" value="${escapeHtml(level.slug)}"><input type="hidden" name="scene" value="${scene}"><input type="hidden" name="sessionId" value="${escapeHtml(session?._id || '')}"><button class="scene-button" type="submit">${session?.scenePasses?.[scene] ? '✓ ' : ''}${escapeHtml(title)} <span aria-hidden="true">→</span></button></form>`).join('')}</div></details>` : ''}
  </article>`
}
module.exports = function accountPage ({ student, levels = [], progress = {}, guidance = [], releases = {}, visibility = {}, showTeacher = false, embedded = false, error = '', formToken = '' }) {
  levels = [...levels].sort(compareLevels)
  const tasks = new Map([...guidance].reverse().map(task => [task.slug, task]))
  const access = accessFor(levels, { progress, releases, visibility })
  levels = levels.filter(l => tasks.has(l.slug) || access[l.slug].reason !== 'hidden')
  const available = Object.fromEntries(levels.map(l => [l.slug, tasks.has(l.slug) || access[l.slug].open]))
  const levelNumbers = new Map(levels.map((level, i) => [level.slug, i]))
  const visibleChapters = chapters.map((c, i) => ({ ...c, number: i + 1 })).filter(c => levels.some(l => (l.teachingMap.section || 1) === c.number))
  const teacherLink = showTeacher ? '<a class="logout" href="/teaching/teacher">教师管理</a>' : ''
  const footer = `<footer>Python 课堂 · ${CLASS_NAME}<span>游戏通用美术：<a href="https://codecombat.com/legal">CodeCombat</a> · CC BY 4.0</span></footer>`
  const brand = '<a class="brand" href="/teaching/free"><span class="brand-mark" aria-hidden="true">Py</span><span>Python 闯关<small>新手村</small></span></a>'
  let content
  if (!student) {
    content = `<div class="masthead">${brand}<span class="class-tag">${CLASS_NAME}</span>${teacherLink}</div>
    <main class="login-layout" id="main">
      <section class="welcome"><p class="eyebrow">你的代码，就是英雄的下一步</p><h1>从新手村出发，<br>写代码，让她行动。</h1><p class="welcome-copy">用 Python 探路、通过门岗、解开机关。<br>观察每一步，找到自己的通关方法。</p>
        <div class="hero-scene" aria-hidden="true"><div class="hero-glow"></div><img src="/teaching/assets/characters/deepseek.png" alt=""><div class="hero-plinth"></div><span class="scene-caption">顺序 · 判断 · 循环</span></div>
      </section>
      <section class="login-panel parchment" aria-labelledby="login-title"><p class="paper-eyebrow">${CLASS_NAME} · 冒险者入口</p><h2 id="login-title">准备好出发了吗？</h2><p class="login-description">输入自己的学号，继续你的冒险。</p>
        ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
        <form method="post" action="/teaching/login">${hiddenToken(formToken)}<label for="login-id">学号</label><input id="login-id" name="studentId" type="text" inputmode="numeric" autocomplete="username" pattern="[0-9]{4,20}" minlength="4" maxlength="20" required placeholder="请输入学号" aria-describedby="login-hint"><p class="field-hint" id="login-hint">无需密码。请使用本人学号，保存每一次进步。</p><button class="button primary" type="submit">进入地图 <span aria-hidden="true">→</span></button></form>
        <p class="login-footnote">第一次进入也直接登录，学习记录会自动保存。</p>
      </section>
    </main>${footer}<script src="/teaching/world-map.js" defer></script>`
  } else {
    const formal = levels.filter(l => !l.teachingMap.prototype)
    const next = formal.find(l => available[l.slug] && !complete(progress[l.slug]))
    const count = formal.filter(l => complete(progress[l.slug])).length
    content = `<header class="masthead">${brand}<div class="identity">${embedded ? '' : '<a class="logout" href="/teaching/room">小屋</a>'}${teacherLink}<span>当前学号：<strong>${escapeHtml(student.studentId)}</strong></span><form method="post" action="/teaching/logout">${hiddenToken(formToken)}<button class="logout" type="submit">退出登录</button></form></div></header>
      <main class="campaign world-campaign" id="main"><section class="world-heading"><div><p class="eyebrow">第一章：新手村 · ${CLASS_NAME}</p><h1>新手村 · 世界地图</h1><p>从村口出发，穿过庭院与工坊，抵达信标营地。</p></div><div class="world-journey"><div class="journey-count"><strong>${count}</strong> / ${formal.length} 关已完成 <span>· 正式关</span></div>${next ? `<a class="world-next" href="#${escapeHtml(next.slug)}" data-level="${escapeHtml(next.slug)}">下一站：${escapeHtml(next.name.replace(/^训练营[①②③④⑤⑥]：|^第\d+节 · /g, ''))} →</a>` : `<p>${count && count === formal.length ? '全部正式关已完成，可选择地点再次挑战。' : '可以选择地点再次挑战。'}</p>`}</div></section>
      <div class="world-layout">${renderMap({ levels, progress, releases: available, tasks, next, numbers: levelNumbers, escapeHtml })}<aside class="world-details" aria-label="选中地点的任务"><div class="inspector-heading"><span>地点与任务</span><button type="button" class="drawer-close" data-map-close aria-label="关闭关卡详情">关闭 ×</button></div><p class="selected-region" id="map-task-title" aria-live="polite"></p>${visibleChapters.map(c => { const i = c.number - 1; const group = levels.filter(l => (l.teachingMap.section || 1) === i + 1); return `<section class="chapter" id="chapter-${i + 1}" aria-labelledby="chapter-title-${i + 1}"><header class="chapter-heading"><div><p>${c.prototype ? '独立试炼区 · 自由练习' : `新手村 · 第 ${i + 1} 小节`} · ${escapeHtml(c.knowledge)}</p><h2 id="chapter-title-${i + 1}">${c.title}</h2></div><span class="chapter-progress">${group.filter(l => complete(progress[l.slug])).length} / ${group.length} 已完成</span></header><div class="level-grid">${group.map(l => levelCard(l, levelNumbers.get(l.slug), { progress, access, tasks, formToken })).join('')}</div></section>` }).join('')}<p class="map-selection-empty" hidden>请选择地图上的关卡。</p></aside></div>
      <details class="party-roster"><summary>同行角色 · DeepSeek 与新手村导师</summary><section class="village-party" aria-label="当前主角与引导人物"><img class="active-hero" src="${heroes[0].image}" alt="DeepSeek 鲸鱼娘，戴钢盆头盔、手持饭勺"><div><p class="eyebrow">当前主角</p><h2>DeepSeek 鲸鱼娘</h2><p>新手村使用 DeepSeek 完成全部练习。</p><details class="future-heroes"><summary>其他主角 · 待解锁</summary><p>后续章节陆续开放。</p><ul>${heroes.filter(h => !h.unlocked).map(h => `<li><img src="${h.image}" alt="" loading="lazy"><span>${h.name}</span><strong>待解锁</strong></li>`).join('')}</ul></details></div><aside class="village-mentor"><img src="${npcs[0].image}" alt="梁文锋 Q 版导师"><div><b>梁文锋 · 新手村导师</b><p>先运行看看。遇到新命令，我再带你试一次。</p></div></aside></section></details>
      </main>${footer}<script src="/teaching/world-map.js" defer></script>`
  }
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${CLASS_NAME} · Python闯关</title><link rel="stylesheet" href="/teaching/classroom.css"></head><body class="${student ? 'campaign-page' + (embedded ? ' cabin-map-embedded' : '') : 'login-page'}"><a class="skip" href="#main">跳到主要内容</a>${content}</body></html>`
}
