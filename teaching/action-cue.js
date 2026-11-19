const { cellsFor, CELL_SIZE } = require('./grid-space')
const { mapObjects } = require('./map-inspection')
const interactions = require('./interaction-rules')
const { dispatchHint, villageStopHint } = require('./task-feedback')
const { chargeState } = require('./charge-view')
const { itemState } = require('./item-view')
const parse = value => { try { return JSON.parse(value || '{}') } catch (_) { return {} } }
const near = (a, b) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1
const key = at => at.join(',')

function safeStep (d, from, target, world) {
  if (!d.size || !d.corridors || !target) return null
  const cells = cellsFor(d).map(c => [c.x, c.y]); const start = cells.find(at => near(from, at))
  if (!start) return null
  const closed = (d.gates || []).filter(g => {
    const actor = world?.getThangByID(g.id)
    return actor ? actor.teachingGateStatus !== 'open' : g.openedAt == null
  })
  const blocked = (a, b) => {
    for (let i = 1; i <= CELL_SIZE; i++) {
      const x = a[0] + (b[0] - a[0]) * i / CELL_SIZE; const y = a[1] + (b[1] - a[1]) * i / CELL_SIZE
      if ((d.walls || []).some(w => Math.abs(x - w.x) < w.halfWidth + 1 && Math.abs(y - w.y) < w.halfHeight + 1)) return true
      if (closed.some(g => Math.hypot(x - g.at[0], y - g.at[1]) < 3)) return true
      if ((d.hazards || []).some(at => Math.hypot(x - at[0], y - at[1]) < 4)) return true
    }
    return false
  }
  const queue = [{ at: start, first: null }]; const seen = new Set([key(start)])
  for (let i = 0; i < queue.length; i++) {
    const { at, first } = queue[i]
    if (near(at, target)) return first
    for (const next of cells) {
      if (Math.abs(next[0] - at[0]) + Math.abs(next[1] - at[1]) !== CELL_SIZE || seen.has(key(next)) || blocked(at, next)) continue
      seen.add(key(next)); queue.push({ at: next, first: first || next })
    }
  }
  return null
}

function actionCue (d, hero, world) {
  if (!hero?.pos) return null
  const from = [hero.pos.x, hero.pos.y]; const objects = mapObjects(d, hero, world)
  const cue = (kind, object, caption, extra = {}) => ({ stage: `${kind}:${object?.id || 'hero'}`, kind, from, targetAt: object?.at || from, objectId: object?.id || 'hero', caption, ...extra })
  const inspect = (object, caption) => cue('look', object, caption || `先观察${object?.name || '现场'}，查看它的命令。`)
  const move = (object, target = object?.approach || object?.at, caption) => {
    const step = safeStep(d, from, target, world)
    if (!step) return inspect(object, near(from, target) ? '已到这个位置，观察现场结果。' : '先看目标与道路，确认怎样靠近。')
    const direction = step[0] > from[0] ? 'right' : step[0] < from[0] ? 'left' : step[1] > from[1] ? 'back' : 'fore'
    return cue('move', object, caption || `向${{ right: '右', left: '左', back: '上', fore: '下' }[direction]}走一格，在光圈处停下。`, { targetAt: step, direction, helpObjectId: 'hero' })
  }
  const approach = (object, kind, caption, extra = {}) => near(from, object.approach || object.at) ? cue(kind, object, caption, extra) : move(object)
  const exit = () => move(objects.find(o => o.id === 'exit'))
  if (d.index === 4 && d.exitStyle === 'post' && !d.stringMission) {
    const hint = dispatchHint(d, hero, world)
    if (hint.stage === 'done') return cue('submit', null, hint.text, { stage: 'done', targetAt: null })
    if (hint.stage === 'error') return cue('look', null, hint.text, { stage: 'error' })
    const object = objects.find(o => o.id === hint.objectId)
    return move(object, object?.approach, hint.text)
  }
  if (d.river?.mode === 'rescue') {
    const station = objects.find(o => o.id === 'sonar')
    const state = parse(hero.teachingRescue)
    if (state.freedAt != null) return cue('look', station, '看，小鲸鱼游出去了！')
    if (!near(from, d.exit)) return move(station)
    return inspect(station, hero.teachingFailure || (!state.read ? '用绞盘旁的测深仪读出网环深度。' : state.depth === state.target ? '钩尖对准了金色网环。现在收钩。' : '放钩一次下降一米。看看钩尖和网环还差多远。'))
  }
  const delivery = d.exitStyle === 'delivery'
  const routePrompt = delivery && Object.values(d.gates?.[0]?.routeHints || {}).includes(hero.teachingFailure)
  if ((hero.teachingFailure && !routePrompt && !villageStopHint(d, hero)) || hero.health <= 0) return cue('look', null, ((d.index === 4 || delivery) && hero.teachingFailure) || '先看报错与当前执行行，修改代码后再运行。', { stage: 'error' })
  if (delivery && hero.teachingExitStartedAt > 0 && world.age >= hero.teachingExitStartedAt && !(hero.teachingCompletedAt > 0 && world.age >= hero.teachingCompletedAt)) return cue('look', objects.find(o => o.kind === 'cart'), '粮车正在驶入卸粮坪。')
  const completed = hero.teachingCompletedAt >= 0 && world.age >= hero.teachingCompletedAt
  const atPostStart = (d.index === 4 || delivery || ['winch', 'lamps'].includes(d.river?.mode)) && world.age === 0
  if (!atPostStart && (completed || (hero.teachingExitStartedAt >= 0 && world.age >= hero.teachingExitStartedAt))) return cue('submit', null, '任务完成，点击“提交”保存验收结果。', { stage: 'done', targetAt: null })
  if (d.river?.mode === 'sack') {
    const bag = objects.find(o => o.id === 'sack')
    const behind = [bag.at[0] - 12, bag.at[1]]
    return near(from, behind) ? move(bag, bag.at, '向右走一步，麦袋也会向仓门移动一格。') : move(bag, behind, '绕到粮袋左边。')
  }
  if (d.river?.mode === 'order') {
    return near(from, d.start) ? inspect(objects.find(o => o.id === 'order'), '在牌前读袋数，把它存进变量。') : approach(objects.find(o => o.id === 'boat'), 'give', '在装货位每次搬一袋粮。')
  }
  if ([9, 10, 11, 12].includes(d.index)) {
    const supply = objects.find(o => o.id === 'supply')
    if (supply && !itemState(d, hero)?.claimed) return approach(supply, 'take', '领取金币，把实际数量保存到变量。')
    return inspect(supply || objects.find(o => o.kind === 'gate') || objects[0], '先查询路况或读取数量，再用条件判断选择路线。')
  }
  if (d.guard || d.adventure) return inspect(objects.find(o => ['patrol', 'enemy', 'signal', 'door'].includes(o.kind)) || objects[0], '先观察现场对象与危险，再决定行动。')
  if (d.stringMission) {
    const state = parse(hero.teachingStrings); const object = objects.find(o => o.id === 'string-object')
    if (!state.read) return approach(object, 'read', '读取装置上的本次文字，保存到变量。')
    if (state.complete) return exit()
    if (state.cargo) return approach(objects.find(o => o.id === 'string-delivery'), 'give', '在营地前卸下已经装好的物资。')
    return inspect(object, '已经读到文字，按本关要求处理后操作装置。')
  }
  if (d.sensor?.tag) {
    const tag = d.sensor.tag; const object = { ...objects.find(o => o.id === 'tag'), approach: [tag.at[0], tag.at[1] - CELL_SIZE] }
    const opened = parse(hero.teachingTag); const reading = parse(hero.teachingObservation)
    if (tag.requiresOpen && opened.openedAt == null) {
      if (opened.startedAt != null) return cue('open', object, '拆封动作正在进行，等它结束。', { stage: 'opening' })
      return approach(object, 'open', '站在箱前，打开箱盖并取下纸签。')
    }
    if (reading.name !== 'readTag') return cue('read', object, '读取随身纸签的完整文字，保存到变量。', { targetAt: from })
    if (objects.some(o => o.kind === 'gate' && o.opening)) return cue('wait', objects.find(o => o.opening), '守卫正在让开，等通道腾出。')
    const gate = objects.find(o => o.kind === 'gate' && !o.open)
    if (gate) {
      if (gate.locked) return inspect(gate, '这个门岗关闭，先观察任务要求。')
      if (interactions.gateSpeech(hero.pos, gate, d.walls).ready) return cue('say', gate, gate.tagAnswer === 'first' ? '向面前的守卫报出纸签的第一个字符。' : '向面前的守卫报出纸签的最后一个字符。')
      return move(gate)
    }
    return exit()
  }
  if (d.chargePlates?.length) {
    const states = chargeState(hero).plates; const index = d.chargePlates.findIndex((p, i) => !states[i]?.complete)
    if (index < 0 && d.river?.mode === 'winch') return inspect(objects.find(o => o.id === 'exit'), '看搬粮人走下跳板，把麦袋放在岸边。')
    if (index < 0) return exit()
    const object = objects.find(o => o.id === `charge-${index}`)
    const availability = interactions.chargePlate(hero.pos, object, states[index], hero.health)
    if (d.river?.mode === 'lamps') {
      return availability.occupied
        ? cue('wait', object, '在灯下停一秒，等圆环转满。', { seconds: availability.remaining })
        : move(object, object.at, '走到下一盏暗灯的踏板。')
    }
    if (d.river?.mode === 'winch') {
      return availability.occupied
        ? cue('wait', object, '在踏板上等一秒，看木板搭上船。', { seconds: availability.remaining })
        : move(object, object.at, '向右走一格，踩住绞盘前的踏板。')
    }
    return availability.occupied ? cue('wait', object, `留在石板上，再等 ${Number(availability.remaining.toFixed(2))} 秒。`, { seconds: availability.remaining }) : move(object)
  }
  if (d.inventory) {
    const state = itemState(d, hero)
    if (!state) return inspect(objects.find(o => o.id === 'supply'))
    if (!state.claimed) return approach(objects.find(o => o.id === 'supply'), 'take', '从箱子领取物品，保存实际数量。')
    const index = state.receivers.findIndex(r => !r.delivered)
    if (index < 0) return exit()
    const object = { ...objects.find(o => o.id === `receiver-${index}`), ...state.receivers[index] }
    if (state.bag < object.amount) return inspect(object, '背包数量不足，检查领取和分配的代码。')
    return approach(object, 'give', `向${object.name}交付所需物品。`)
  }
  const openingGate = objects.find(o => o.kind === 'gate' && o.opening)
  if (openingGate && delivery) return inspect(openingGate, '守卫正在出屋开栏杆。横杆抬起后就能过。')
  if (openingGate) return cue('wait', openingGate, '守卫正在让开，等通道腾出。')
  const waitingGate = objects.find(o => o.kind === 'gate' && !o.open && !o.locked)
  if (waitingGate) {
    if (delivery && waitingGate.called && near(from, waitingGate.approach)) return cue('say', waitingGate, '守卫出来了。告诉他“粮车到了”。')
    if (interactions.gateSpeech(hero.pos, waitingGate, d.walls).ready) return cue('say', waitingGate, d.index === 5 ? '朝亮窗喊“粮车到了”，看看屋门和栏杆。' : '向面前的守卫说出本关要求的口令。')
    return move(waitingGate, waitingGate.approach, d.index === 5 ? '向右走一格，站到值房窗下的石阶前。' : undefined)
  }
  if (d.index === 5) return move(objects.find(o => o.id === 'exit'), d.gates[0].at, '向右一格领车过门，车夫会自己推到卸粮坪。')
  const sw = d.switches?.[hero.teachingPressedCount || 0]
  if (sw) return approach(objects.find(o => o.id === `switch-${sw.number}`), 'press', `按下脚下的 ${sw.number} 号开关。`)
  const checkpoint = d.checkpoints?.[hero.teachingCheckpointCount || 0]
  if (checkpoint) return move(objects.find(o => o.id === `checkpoint-${hero.teachingCheckpointCount || 0}`) || { id: 'checkpoint', at: checkpoint })
  const gem = objects.find(o => o.kind === 'gem')
  return gem ? move(gem) : exit()
}
module.exports = { actionCue, safeStep }
