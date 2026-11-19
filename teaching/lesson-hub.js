/* global fetch */
;(function () {
  const $ = s => document.querySelector(s)
  if (!$('#hub-task')) return
  let state; let exploration; let focusBefore; let openedLink = false
  const panels = { task: $('#hub-task'), map: $('#hub-map'), notebook: $('#hub-notebook') }
  $('#notebook-review').appendChild($('#review-tasks'))
  function close () { for (const p of Object.values(panels)) if (p.open) p.close() }
  async function loadMap () {
    try {
      const response = await fetch('/teaching/room/exploration', { cache: 'no-store' })
      if (!response.ok) throw Error('地图暂时没有加载成功，请关闭后再试。')
      exploration = await response.json()
      $('#hub-map-status').textContent = '地图可以自由探索。带有“本节任务”标记的是老师推荐的关卡。'
      const frame = $('#hub-map-frame'); frame.hidden = false
      if (!frame.getAttribute('src')) frame.src = '/teaching/free?embed=1'
    } catch (e) { $('#hub-map-status').textContent = e.message }
  }
  function open (name) {
    const panel = panels[name]; if (!panel) return
    focusBefore = document.activeElement; close(); panel.showModal()
    if (name === 'map') loadMap()
  }
  function continueAdventure () {
    if (state?.lastAdventure) window.lessonNavigate(`/play/level/${state.lastAdventure}?codeLanguage=python`)
    else open('map')
  }
  document.querySelectorAll('[data-hub-open]').forEach(b => { b.onclick = () => open(b.dataset.hubOpen) })
  document.querySelectorAll('[data-hub-close]').forEach(b => { b.onclick = () => { close(); focusBefore?.focus() } })
  $('#continue-adventure').onclick = continueAdventure
  for (const panel of Object.values(panels)) panel.addEventListener('click', e => { if (e.target === panel) { const r = panel.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close() } })
  window.addEventListener('message', async event => {
    if (event.origin !== location.origin || event.source !== $('#hub-map-frame').contentWindow || event.data?.type !== 'cabin-map-select') return
    await loadMap()
    const level = exploration?.levels?.find(l => l.slug === event.data.slug && l.open)
    if (!level) { $('#hub-map-status').textContent = '这关暂不可进入，请选择已开放的关卡。'; return }
    window.lessonNavigate(`/play/level/${level.slug}?codeLanguage=python`)
  })
  window.lessonHub = {
    open,
    close,
    update (value) {
      state = value
      $('#hub-progress').textContent = '老师发布的任务都会保留。可以选择任何未撤回的任务，最新一项是当前推荐。'
      $('#notebook-progress').textContent = state.progress?.length ? state.progress.map(p => `${p.title}：${p.independent ? '独立完成' : p.assisted ? '借助提示完成' : '已完成'}`).join('；') : '完成记录会保留，换一堂课也可以继续。'
      $('#continue-adventure').textContent = state.lastAdventure ? '继续上次冒险 →' : '去地图开始冒险 →'
      window.lessonCabin?.navigation({ enabled: true, selected: !!state.lastAdventure, label: state.lastAdventure ? '继续冒险 →' : '去地图选关 →', action: continueAdventure })
      const slug = new URLSearchParams(location.search).get('level')
      if (!openedLink && /^local-python-\d{2}$/.test(slug || '')) { openedLink = true; open('map') }
    },
  }
})()
