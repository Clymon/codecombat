// The cue and world highlights read the same replay state as the actual goals.
const { drawGateBolts } = require('./gate-view')
const { lampHint } = require('./interaction-rules')
const { chargeState } = require('./charge-view')
const { itemFeedback } = require('./item-view')
const { letterStage } = require('./post-letter-view')
function dispatchHint (d, hero, world) {
  const stage = letterStage(hero, world.age)
  const guard = d.gates?.[0]
  if (stage === 'sent') return { stage: 'done', title: '信鸽出发了', text: '信鸽已飞往北门，可以提交了。' }
  const gateStatus = guard && world.getThangByID(guard.id)?.teachingGateStatus
  if (gateStatus === 'blocked' || hero.health < 100) return { stage: 'error', title: '这次撞到了障碍', text: hero.teachingFailure || '沿土路走，避开田埂和守卫的盾牌。' }
  if (stage === 'hero') {
    const nearStart = hero.pos && Math.abs(hero.pos.x - d.start[0]) < 1
    return { stage: 'deliver', title: '带信去高坡鸽台', text: nearStart ? '信还在你手里。先沿土路向右走，再从守卫面前转向上坡。' : '信到手了。从守卫面前向上走一格，到坡上的鸽台放飞信鸽。', objectId: 'perch' }
  }
  return { stage: 'collect', title: '从守卫手里接信', text: '守卫手里拿着求援信。向右走一格，他会把信递给你。', objectId: guard && 'gate-' + guard.id }
}
function sackProgress (river, hero) {
  const x = hero?.teachingSackX ?? river.sack[0]
  const steps = Math.max(0, Math.ceil((river.store[0] - x) / 12))
  if (!steps) return '麦袋已经进仓了。'
  const behind = hero?.pos && Math.hypot(hero.pos.x - (x - 12), hero.pos.y - river.sack[1]) < 1
  return `麦袋离仓门还差 ${steps} 格。` + (behind ? '继续向右走，每步把麦袋推一格。' : '绕到麦袋左边，再向右推。')
}
function villageStopHint (d, hero) {
  const message = hero?.teachingFailure
  if (!message) return ''
  if (d.river?.mode === 'sack' && message === '仓门在右边。绕到粮袋左侧，再向右推。') return sackProgress(d.river, hero)
  if (d.river?.mode === 'winch' && /^(刚才离开早了，木板|木板还吊着。)/.test(message)) return message
  if (d.river?.mode === 'lamps' && message === lampHint(chargeState(hero))) {
    const state = chargeState(hero)
    if (state.lit === 1 && state.plates[0]?.complete && !state.occupied && state.plates[1]?.interruptedAt < 0) return '第一盏亮了。往右走到第二盏灯下，在踏板上停一秒。'
    return message
  }
  return ''
}
function taskFeedback (d, hero, world) {
  if (d.index === 4 && d.exitStyle === 'post' && hero) {
    const hint = dispatchHint(d, hero, world)
    return { title: hint.title, status: hint.text, observation: '', target: null }
  }
  if (d.index === 5) {
    const goal = d.gates?.[0]; const status = goal && world.getThangByID(goal.id)?.teachingGateStatus
    const text = status === 'opening' ? '守卫正在走向栏杆，车夫等他放行。' : status === 'open' ? '向右一格领车过门，车夫会推车到卸粮坪。' : hero?.pos && Math.abs(hero.pos.x - goal.approach[0]) < 1 ? '站在窗下了。朝屋里喊“粮车到了”。' : '向右走一格，到亮窗下的石阶前。'
    return { title: '给粮车开门', status: text, observation: '', target: null }
  }
  if (d.stringMission) { const h = require('./string-view').stringHint(d, hero); return { title: h.title, status: h.text, target: null, observation: '' } }
  if (d.sensor?.tag) {
    let observation; let unpacked
    try { observation = JSON.parse(hero?.teachingObservation || 'null'); unpacked = JSON.parse(hero?.teachingTag || 'null') } catch (_) {}
    return { title: observation?.name === 'readTag' ? '读取结果' : unpacked ? '货箱封签' : '', status: observation?.name === 'readTag' ? String(observation.value) : unpacked ? unpacked.openedAt != null ? '纸签已取下，可以读取文字' : '正在拆封…' : '', target: null, observation: observation?.name === 'readTag' && d.sensor.tag.showIndices ? [...String(observation.value)].map((c, i) => `${i}:${c}`).join('  ') : '' }
  }
  if (hero?.teachingFailure?.includes('接地线，压下后短路')) return { title: '电路短路', status: '红板连着接地线；重新选择蓝色供电开关', target: null, observation: '' }
  if (d.river) {
    const state = chargeState(hero)
    if (d.river.mode === 'rescue') {
      const s = JSON.parse(hero?.teachingRescue || '{}')
      const status = hero?.teachingFailure || (s.freedAt != null ? '网提起来了，小鲸鱼游出了浅湾。' : s.moving === 'liftHook' ? (s.caught ? '钩住了！绞盘正在把网提起来。' : s.miss) : s.read ? `网环在水下 ${s.target} 米，吊钩已放 ${s.depth} 米。` : '沿小路到绞盘旁，测一测金色网环在水下几米。')
      return { title: '浅湾救鲸', status, target: null, observation: '' }
    }
    if (d.river.mode === 'channel') {
      const next = d.river.count - (hero?.teachingBuoys || 0)
      const status = hero?.teachingFailure || (next ? '船在等 ' + next + ' 号浮标的引航信号。' : '船已通过最后一座浮标，正在靠岸。')
      return { title: '雾港引航', status, target: null, observation: '' }
    }
    if (d.river.mode === 'order') {
      const total = d.river.count
      const loaded = hero?.teachingLoaded || 0
      const atBerth = hero?.pos && Math.hypot(hero.pos.x - d.exit[0], hero.pos.y - d.exit[1]) <= 3
      let status = `这趟要装 ${total} 袋。到右边的装货位搬粮袋。`
      if (loaded === total) status = `${total} 袋粮食已装齐，渡船可以离岸了。`
      else if (atBerth) status = `已装 ${loaded} 袋，还差 ${total - loaded} 袋。用 hero.loadSack() 搬一袋上船。`
      return { title: '照订单装船', status, showOnMap: atBerth, target: null, observation: '' }
    }
    let status
    if (d.river.mode === 'lamps') {
      status = state.plates.length ? lampHint(state) : '走到第一盏灯下的圆踏板上，停一秒把灯点亮。'
    } else if (d.river.mode === 'winch') {
      status = hero?.teachingCompletedAt > 0 && world.age >= hero.teachingCompletedAt ? '麦袋已放在岸边的木托上。' : state.complete ? '跳板搭稳了，搬粮人正在把麦袋搬上岸。' : '船和岸之间还差一块跳板。走上圆踏板，站稳一秒。'
    } else {
      status = d.river.mode === 'sack' ? sackProgress(d.river, hero) : d.quest
    }
    return { title: d.name.split('：').pop(), status, target: null, observation: '' }
  }
  if (d.chargePlates?.length) {
    const state = chargeState(hero)
    const interrupted = state.plates.some(p => !p.complete && p.interruptedAt >= 0)
    return { title: `石板：${state.lit} / ${d.chargePlates.length}`, status: state.complete ? '全部石板亮起，出口已开启' : state.occupied ? '当前石板充能中；亮起后去下一块' : interrupted ? '还有暗着的石板，停留1秒即可点亮' : '每块石板停留1秒，逐块接通出口', target: null, observation: '' }
  }
  if (d.inventory) {
    const state = itemFeedback(d, hero)
    try { state.observation = JSON.parse(hero?.teachingObservation || '{}').text || '' } catch (_) {}
    return state
  }
  const plates = d.switches?.length ? d.switches.map(s => s.at) : d.checkpoints || []
  const count = d.switches?.length ? hero?.teachingPressedCount || 0 : hero?.teachingCheckpointCount || 0
  const missingGem = (d.gems || []).find((at, i) => world.getThangByID(`Parcel ${i + 1}`)?.exists !== false)
  let title = ''; let status = ''; let target = d.exit
  if (d.powerCircuit) {
    title = d.switches?.length ? '启动开关，接通出口' : '踩亮石板，给出口供能'
    target = plates[count] || d.exit
    const atPlate = hero?.pos && Math.hypot(hero.pos.x - target[0], hero.pos.y - target[1]) < 1
    status = `${count} / ${plates.length} 已点亮 · ` + (count === plates.length ? '线路已接通，出口启动' : d.switches?.length && atPlate ? `按下脚下 ${d.switches[count].number} 号：hero.press(编号)` : '下一块石板正在闪光')
  } else if (d.index === 9) {
    title = '开放才取补给，最后向下撤离'
    status = d.sensor?.open?.right ? (missingGem ? '右侧有宝石，取回后返回岔口' : '补给已取得，去下方撤离点') : '门岗关闭，跳过取物，向下撤离'
    target = missingGem || d.exit
  } else if ([10, 11, 12].includes(d.index)) {
    title = d.index === 10 ? '选择开放路线，带宝石离开' : d.index === 11 ? '门开且没有尖刺，才走右路' : '读取徽章能量，选择对应通道'
    status = missingGem ? '守卫挡住的路不能通过；法阵是终点' : '宝石已取得，在法阵上停下'
    // Don't draw an answer arrow through a branch before the student observes it.
    target = null
  }
  let observation = ''
  try { observation = JSON.parse(hero?.teachingObservation || '{}').text || '' } catch (_) {}
  let learning = {}
  try { learning = JSON.parse(hero?.teachingLearning || '{}') } catch (_) {}
  const iterations = Math.max(0, ...Object.values(learning.iterations || {}))
  if (d.powerCircuit && iterations) observation = `for 第 ${iterations} 次执行${observation ? ' · ' + observation : ''}`
  if (hero?.teachingExitStartedAt >= 0) status = d.scenarioTitles?.length > 1 ? `场景 ${(d.scenarioIndex || 0) + 1} / ${d.scenarioTitles.length} 完成 · 提交后继续验证` : '任务完成，正在离开'
  return { title, status, target, observation }
}
function drawTaskFeedback (floor, fg, d, hero, world, camera, state) {
  const point = at => camera.worldToCanvas({ x: at[0], y: at[1] }); const z = 10 * camera.zoom
  if (d.powerCircuit) {
    const plates = d.switches?.length ? d.switches.map(s => s.at) : d.checkpoints || []
    const count = d.switches?.length ? hero?.teachingPressedCount || 0 : hero?.teachingCheckpointCount || 0
    const nodes = [d.start, ...plates, d.exit]
    for (let i = 1; i < nodes.length; i++) {
      const a = point([nodes[i - 1][0], nodes[i - 1][1] + 3]); const b = point([nodes[i][0], nodes[i][1] + 3]); const lit = count >= Math.min(i, plates.length)
      floor.setStrokeStyle(5).beginStroke('#272e30').moveTo(a.x, a.y).lineTo(b.x, b.y).endStroke()
      floor.setStrokeStyle(2).beginStroke(lit ? '#a7f6be' : '#817b67').moveTo(a.x, a.y).lineTo(b.x, b.y).endStroke()
      if (lit) { const t = ((world.age || 0) * 0.8) % 1; floor.beginFill('#edffe7').drawCircle(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 3).endFill() }
    }
  }
  if (d.powerCircuit) {
    const plates = d.switches?.length ? d.switches.map(s => s.at) : d.checkpoints || []
    const count = d.switches?.length ? hero?.teachingPressedCount || 0 : hero?.teachingCheckpointCount || 0
    plates.forEach((at, i) => {
      const a = point([at[0], at[1] + 3]); const b = point(at)
      floor.setStrokeStyle(2).beginStroke(i < count ? '#a7f6be' : '#817b67').moveTo(a.x, a.y).lineTo(b.x, b.y).endStroke()
    })
  }
  if (!(d.terrain === 'outdoor' && d.exitStyle === 'post')) drawGateBolts(floor, d.gates, world, camera, d.exitStyle === 'delivery')
  if (state.target && hero?.teachingExitStartedAt < 0) {
    const p = point(state.target); const pulse = 1 + Math.sin((world.age || 0) * 4) * 0.12; const r = 3.6 * z * pulse
    floor.setStrokeStyle(2).beginStroke('#ffe28c').drawEllipse(p.x - r, p.y - r * camera.y2x, r * 2, r * 2 * camera.y2x).endStroke()
  }
}
function routeMessage (design, message, world, hero) {
  const stopped = villageStopHint(design, hero)
  if (stopped) return stopped
  if (message && design.exitStyle === 'delivery') {
    const route = design.gates?.[0]?.routeHints || {}
    if (message === route.approach) return '向右走一格，到亮窗下的石阶前。'
    if (message === route.announce) return world?.getThangByID(design.gates[0].id)?.teachingCalledAt > 0 ? '守卫出来了。告诉他“粮车到了”，他就去抬杆。' : '窗里亮着灯。站在这里，喊一声“粮车到了”。'
    if (message === route.enter) return '横杆抬起来了。向右走一格，领车夫过门。'
  }
  return message || ''
}
module.exports = { taskFeedback, drawTaskFeedback, dispatchHint, routeMessage, villageStopHint }
