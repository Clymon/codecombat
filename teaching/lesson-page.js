/* global fetch */
;(function () {
  const $ = selector => document.querySelector(selector)
  const teacher = document.body.dataset.role === 'teacher'; const selected = new Set()
  let state; let pending = false; let navigating = false; let connectionOkay = false
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const phaseName = { present: '呈现任务', explain: '短讲示范', practice: '动手练习', review: '总结迁移' }
  const api = teacher ? '/teaching/teacher/lesson' : '/teaching/room'
  const notice = message => { $('#notice').textContent = message }
  async function post (path, data = {}) {
    const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, roomId: state?.id, revision: state?.revision, formToken: $('meta[name=form-token]').content }) })
    const result = await response.json(); if (!response.ok) throw new Error(result.message || '操作失败，请重试。'); return result
  }
  async function leaveTo (url) {
    if (navigating) return
    navigating = true
    window.lessonHub?.close()
    await window.lessonCabin?.depart()
    window.lessonHub?.close()
    location.assign(url)
  }
  async function act (path, data) {
    if (pending) return
    pending = true
    try { const result = await post(path, data); notice('已完成'); if (result.url) await leaveTo(result.url); else await refresh() } catch (e) { notice(e.message); await refresh() } finally { pending = false }
  }
  function renderTeacher () {
    $('#room-status').textContent = state.status === 'live' ? `${phaseName[state.phase]} · 自由探索始终开放 · ${state.controlling ? '本设备控制' : '本设备仅查看'}` : state.status === 'ended' ? '本节课已结束，记录已保存。可以开始新的课堂。' : '尚未开课'
    document.querySelectorAll('[data-action]').forEach(b => { b.disabled = b.dataset.action === 'start' ? state.status === 'live' : b.dataset.action === 'takeover' ? !state.id || state.controlling : state.status !== 'live' || !state.controlling })
    document.querySelectorAll('#publish-task-button,#send-hint,#hint-all').forEach(b => { b.disabled = pending || !state.controlling || state.status !== 'live' })
    const students = state.students || []; const counts = {}
    for (const p of students) counts[p.stage] = (counts[p.stage] || 0) + 1
    const masters = students.filter(p => p.mastered).length
    $('#counts').innerHTML = `<span>最近任务已完成 ${students.filter(p => p.results?.[p.task]?.complete).length} / ${students.length}</span><span>最近任务独立完成 ${masters} / ${students.length}</span>` + Object.entries(counts).map(([label, n]) => `<span>${esc(label)} ${n}人</span>`).join('')
    $('#students').innerHTML = students.map(p => `<tr><td><input type="checkbox" data-student="${esc(p.id)}" aria-label="选择${esc(p.id)}" ${selected.has(p.id) ? 'checked' : ''}></td><td>${esc(p.id)}</td><td>${esc(p.taskTitle || p.stage)}</td><td>${esc(p.offeredTitle || '暂无推荐')}</td><td>${p.mastered ? '独立完成' : p.pending ? '待补验收' : p.results?.[p.task]?.complete ? '任务已完成' : p.assisted ? '已获操作帮助' : p.task ? '正在完成任务' : '自由探索'}</td><td>${esc(p.lastError || '暂无报错记录')}</td><td><button data-code="${esc(p.id)}">查看</button></td></tr>`).join('') || '<tr><td colspan="7">等待学生登录并进入本节课。</td></tr>'
    $('#assignment-history').innerHTML = (state.assignments || []).slice().reverse().map(a => `<p><strong>${esc(a.title)}</strong> · ${esc(new Date(a.publishedAt).toLocaleString())} · ${a.classId === state.id ? '本次课堂' : '往次课堂'} · ${a.mode === 'rechallenge' ? '重新挑战' : '认可已有完成'} · ${a.targets === 'all' ? '全班（含稍后进入）' : esc(a.targets.join('、'))} · 已完成 ${Object.keys(a.outcomes || {}).length} 人 ${a.withdrawnAt ? '已撤回' : `<button data-withdraw="${esc(a.id)}" ${!state.controlling ? 'disabled' : ''}>撤回任务</button>`}${a.note ? '<br>' + esc(a.note) : ''}</p>`).join('') || '<p>还没有发布记录。</p>'
    const errors = {}; for (const p of students) if (p.lastError) errors[p.lastError] = (errors[p.lastError] || 0) + 1
    $('#hint-history').innerHTML = '<h3>共同卡点</h3>' + (Object.entries(errors).map(([err, n]) => `<p>${n}人：${esc(err)}</p>`).join('') || '<p>暂无已报告的错误。</p>') + '<h3>最近发送</h3>' + (state.hints || []).slice(-20).reverse().map(h => `<p>${esc(h.studentId)} · ${h.level}级 · ${h.seenAt ? '学生已查看' : h.deliveredAt ? '已送达' : '待送达'} · ${esc(h.text)}</p>`).join('')
  }
  async function renderStudent () {
    const recommendation = state.recommendation
    $('#lesson-title').textContent = state.title
    $('#lesson-status').textContent = state.status === 'live' ? `${phaseName[state.phase]} · 任务和地图都可以自由选择。` : '课堂任务长期保留，也可以随时自由探索。'
    $('#task-title').textContent = recommendation?.detail.title || '老师还没有发布任务'
    $('#task-description').textContent = recommendation?.detail.brief || recommendation?.detail.goal || '可以先去地图选关，或继续上次冒险。'
    $('#assignment-note').hidden = !recommendation?.note; $('#assignment-note').textContent = recommendation?.note || ''
    $('#enter').hidden = true
    $('#next-task').hidden = true
    $('#skip-basic').hidden = true
    $('#need-help').hidden = true
    $('#result').textContent = recommendation?.complete ? '这项推荐已经完成，随时可以重玩。' : ''
    $('#recommendation-title').textContent = recommendation?.detail.title || '暂无教师推荐 · 可以自由探索'
    const recommended = $('#recommended-enter')
    recommended.disabled = !recommendation
    recommended.textContent = recommendation?.complete ? '已完成 · 再玩一次' : recommendation?.mode === 'rechallenge' ? '开始重新挑战' : '进入推荐任务'
    recommended.dataset.assignment = recommendation?.id || ''
    const groups = [false, true].map(previous => {
      const list = (state.assignments || []).filter(a => a.previousClass === previous)
      return list.length ? `<h3>${previous ? '往次课堂' : '本次课堂'}</h3>` + list.slice().reverse().map(a => `<article class="assignment-item"><h4>${esc(a.detail.title)}</h4><p>${a.withdrawnAt ? '已撤回' : a.complete ? '已完成' : a.started ? '进行中' : '待完成'}${a.mode === 'rechallenge' ? ' · 重新挑战' : ''}${a.id === recommendation?.id ? ' · 最新推荐' : ''}</p>${a.note ? `<p>${esc(a.note)}</p>` : ''}<button data-assignment="${esc(a.id)}" ${a.withdrawnAt ? 'disabled' : ''}>${a.withdrawnAt ? '已撤回' : a.complete ? '再玩一次' : a.started ? '继续任务' : '进入任务'}</button></article>`).join('') : ''
    })
    $('#assignment-list').innerHTML = groups.join('') || '<p>还没有课堂任务。地图随时可以打开。</p>'
    $('#student-hints').hidden = !state.hints.length
    $('#hints').innerHTML = state.hints.map(h => `<article class="hint"><p>${esc(h.text)}</p>${h.code ? `<pre>${esc(h.code)}</pre>` : ''}<button data-seen="${h.id}">${h.seenAt ? '已查看 · 可以重看' : '我已查看'}</button></article>`).join('')
    const drafts = window.CabinDrafts.list(window, state.studentId)
    $('#cabin-drafts').hidden = !drafts.length
    const signature = drafts.map(d => d.slug + d.savedAt).join(':')
    if ($('#draft-list').dataset.version !== signature) {
      $('#draft-list').dataset.version = signature
      $('#draft-list').innerHTML = drafts.map(d => `<details><summary>${esc(d.slug)} · ${esc(new Date(d.savedAt).toLocaleString())} · 展开代码</summary><pre>${esc(d.code)}</pre></details>`).join('')
    }
    const returned = new URLSearchParams(location.search).get('return')
    if (returned === 'local-draft') notice('服务器未能保存，已回到小屋。代码草稿已保留在本机，可在“学习记录”中查看。')
    if (returned === 'unsaved' || returned === 'editor-unavailable') notice('已回到小屋。这次未能保存代码，也未能在浏览器中保留草稿。')
    window.lessonCabin?.update(state)
    window.lessonHub?.update(state)
    for (const h of state.hints.filter(h => !h.deliveredAt)) await post('/teaching/room/ack', { hintId: h.id, kind: 'delivered' })
  }
  async function refresh () {
    try {
      const response = await fetch(api + '/state', { cache: 'no-store' })
      if (response.status === 401) { location.assign(teacher ? '/teaching/teacher/login' : '/teaching'); return }
      if (!response.ok) throw new Error('暂时无法同步课堂，请检查连接。')
      state = await response.json(); if (!connectionOkay) notice(''); connectionOkay = true; if (teacher) renderTeacher(); else await renderStudent()
    } catch (e) { connectionOkay = false; notice(e.message); window.lessonCabin?.offline() }
  }
  document.addEventListener('change', event => { const id = event.target.dataset.student; if (id) event.target.checked ? selected.add(id) : selected.delete(id) })
  document.addEventListener('click', async event => {
    const entry = event.target.closest('#enter')
    if (entry) { event.preventDefault(); if (state) await leaveTo(entry.href); return }
    const b = event.target.closest('button'); if (!b || b.disabled) return
    if (b.dataset.assignment) return act('/teaching/room/move', { assignmentId: b.dataset.assignment })
    if (b.dataset.withdraw) return act(api + '/command', { action: 'withdraw', assignmentId: b.dataset.withdraw })
    if (b.dataset.action) return act(api + '/command', { action: b.dataset.action, phase: b.dataset.phase })
    if (b.id === 'select-all') { state.students.forEach(p => selected.add(p.id)); return renderTeacher() }
    if (b.id === 'clear') { selected.clear(); return renderTeacher() }
    if (['send-hint', 'hint-all'].includes(b.id)) return act(api + '/command', { action: 'hint', targets: b.id === 'hint-all' ? 'all' : [...selected], level: Number($('#hint-level').value), text: $('#hint-text').value, code: $('#hint-code').value })
    if (b.dataset.code) {
      try { const r = await fetch(api + '/code/' + b.dataset.code); const data = await r.json(); if (!r.ok) throw new Error(data.message); $('#code-title').textContent = b.dataset.code + ' · ' + data.title; $('#student-code').textContent = data.code || '尚未保存代码'; $('#code-dialog').showModal() } catch (e) { notice(e.message) }
    }
    if (b.id === 'close-code') $('#code-dialog').close()
    if (b.dataset.review) return act('/teaching/room/review', { task: b.dataset.review })
    if (b.dataset.seen) return act('/teaching/room/ack', { hintId: b.dataset.seen, kind: 'seen' })
    if (['next-task', 'skip-basic', 'need-help'].includes(b.id)) return act('/teaching/room/move', { action: b.id === 'skip-basic' ? 'independent' : b.id === 'need-help' ? 'help' : 'next', assignmentId: b.id === 'next-task' ? state.offeredTask?.assignmentId : undefined })
  })
  if (teacher) {
    const updatePublisher = () => {
      $('#publish-ids-label').hidden = $('#publish-audience').value !== 'ids'
      $('#publish-goal').textContent = '任务目标：' + $('#publish-task').selectedOptions[0].dataset.goal
    }
    $('#publish-task').onchange = updatePublisher; $('#publish-audience').onchange = updatePublisher; updatePublisher()
    $('#publish-form').onsubmit = async event => {
      event.preventDefault()
      if (pending || !state?.controlling || state.status !== 'live') return
      const targets = $('#publish-audience').value === 'all' ? 'all' : [...new Set($('#publish-ids').value.trim().split(/[\s,，;；]+/).filter(Boolean))]
      if (targets !== 'all' && (!targets.length || targets.length > 200 || targets.some(id => !/^\d{4,20}$/.test(id)))) { $('#publish-result').textContent = '请填写4—20位数字学号，用换行、空格或逗号分隔；最多200人。'; return }
      pending = true; $('#publish-task-button').disabled = true
      try {
        await post(api + '/command', { action: 'assign', task: $('#publish-task').value, targets, note: $('#publish-note').value, mode: $('#publish-mode').value })
        $('#publish-result').textContent = '已发送「' + $('#publish-task').selectedOptions[0].textContent + '」。' + (targets === 'all' ? '全班及稍后进入的学生都会收到。' : targets.length + '位学生会收到，尚未进入课堂的学生将在进入时收到。') + '学生可以继续当前冒险，准备好后进入新任务。'
      } catch (error) { $('#publish-result').textContent = error.message } finally { pending = false; await refresh() }
    }
  }
  window.lessonNavigate = leaveTo
  async function poll () { await refresh(); setTimeout(poll, 1500) }
  poll()
})()
