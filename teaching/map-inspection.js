const { rescueRig } = require('./river-view')
const interactions = require('./interaction-rules')
const { perchAt, cartAt, letterStage, handoffPose } = require('./post-letter-view')
const { commandDocs } = require('./command-docs')
const parse = (value, fallback) => { try { return JSON.parse(value || 'null') || fallback } catch (_) { return fallback } }
function villageLesson (d) {
  return (d.index === 4 && d.exitStyle === 'post') || (d.index === 5 && d.exitStyle === 'delivery') ||
    ['sack', 'winch', 'lamps'].includes(d.river?.mode)
}

// Keep simulation coordinates for commands. Inspection follows the visible face of each prop.
function dressVillageProps (objects, d, hero, world, plates) {
  const age = world?.age || 0
  const finished = [hero?.teachingCompletedAt, hero?.teachingExitStartedAt].some(t => t > 0 && age >= t)
  const face = (o, offset, surface, active = false) => {
    Object.assign(o, { inspectOnHover: true, faceOffset: offset, surface, reflectSurface: !!surface && active && !finished })
  }
  const exit = objects.find(o => o.id === 'exit')
  if (!exit) return
  const mode = d.river?.mode
  if (mode === 'sack') {
    const bag = objects.find(o => o.id === 'sack')
    const remaining = Math.max(0, Math.ceil((d.river.store[0] - bag.at[0]) / 12))
    face(bag, [0, -2.1], 'sack', remaining > 0)
    bag.blurb = remaining ? '仓门在右边。走到麦袋左边紧挨着它，再向右走，每步推一格。' : '麦袋已经进仓了。'
    Object.assign(exit, { name: '粮仓门', at: d.river.store, approach: d.exit, blurb: remaining ? '把麦袋从左往右推进这个门。还要推 ' + remaining + ' 格。' : '麦袋已经进仓了。' })
    face(exit, [0, -2.1])
    return
  }
  if (mode === 'winch' || mode === 'lamps') {
    const pads = objects.filter(o => o.kind === 'charge')
    const next = pads.find(o => !plates?.[o.index]?.complete)
    for (const pad of pads) {
      pad.rail = false
      face(pad, [0, -0.35], 'treadle', pad === next && !plates?.[pad.index]?.occupied)
      const lamp = mode === 'lamps'
      const device = {
        id: 'device-' + pad.index,
        kind: 'river',
        at: [pad.at[0], pad.at[1] + 7],
        name: lamp ? '第' + (pad.index + 1) + '盏航灯' : '绞盘',
        blurb: lamp
          ? (pad.quiet ? '这盏灯已经亮了。' : '灯还灭着。站在灯下的踏板上等一秒。')
          : (pad.quiet ? '跳板搭稳了，搬粮人可以上岸。' : '踩住下方的踏板，绞盘会把跳板放到船边。'),
      }
      face(device, lamp ? [0, -4.82] : [0, -1.65])
      objects.push(device)
    }
    if (mode === 'winch') {
      exit.at = [d.exit[0] - 2, d.exit[1] + 8.5]
      exit.blurb = next ? '船和岸之间还差一块跳板。踩住圆踏板一秒，把板放下来。' : '跳板搭好了，搬粮人自己过桥。'
      face(exit, [0, -0.62])
    } else {
      exit.at = [d.exit[0] + 2, d.exit[1] + 4]
      exit.approach = d.exit
      exit.blurb = next ? '船还系在这里。先点亮三盏灯。' : '灯都亮了。走到缆桩旁，渡船就会出发。'
      face(exit, [0, -0.55], 'bollard', !next)
    }
    return
  }
  const gate = objects.find(o => o.kind === 'gate')
  if (!gate) return
  const perch = objects.find(o => o.id === 'perch')
  if (d.exitStyle === 'post') {
    const stage = letterStage(hero, age)
    const wave = handoffPose(hero?.teachingLetterAt, world?.getThangByID(d.gates[0].id) || {}, age).wave
    face(gate, [-2.1 - 0.48 * wave, -1.55 - 0.7 * wave], 'envelope', stage === 'guard')
    if (perch) face(perch, [0, -2.95], 'perch', stage === 'hero')
    face(exit, [0, 0])
  } else {
    face(gate, [-2.71, -3.15], 'window', !gate.open)
    if (perch) face(perch, [0, -2.95])
    const cart = objects.find(o => o.id === 'cart')
    if (cart) face(cart, [-1.12, -2.65], 'cart-sack', gate.open && !gate.opening)
    face(objects.find(o => o.id === 'barrier'), [0, -1.45])
    face(exit, [0, 0])
  }
}

function mapObjects (d, hero, world, motionTime) {
  const objects = [{ id: 'environment', kind: 'environment', name: '环境与全局函数', at: d.start }]
  if (d.stringMission) { objects.push({ id: 'string-object', kind: 'string', name: d.stringMission.object, at: d.stringMission.at, approach: d.stringMission.approach }); if (d.stringMission.mode === 'dispatch') objects.push({ id: 'string-delivery', kind: 'string', name: '营地', at: d.stringMission.receiver, approach: d.stringMission.deliveryAt }) }
  if (d.sensor?.tag) objects.push({ id: 'tag', kind: 'tag', ...d.sensor.tag })
  objects.push({ id: 'hero', kind: 'hero', name: 'DeepSeek', at: hero?.pos ? [hero.pos.x, hero.pos.y] : d.start, tall: true })
  if (d.river?.mode === 'sack') objects.push({ id: 'sack', kind: 'river', name: '麦袋', at: [hero?.teachingSackX || d.river.sack[0], d.river.sack[1]], blurb: '站到粮袋左边，向右推入仓门。' })
  if (d.river?.mode === 'rescue') {
    const state = parse(hero?.teachingRescue, {})
    const rig = rescueRig(state, world?.age || 0, motionTime)
    const reflectSurface = !state.caught && state.freedAt == null
    objects.push({ id: 'sonar', offset: rig.sonar, inspectOnHover: true, reflectSurface, kind: 'river', name: '测深仪', at: [d.exit[0], d.exit[1] + 3], approach: d.exit, command: 'readDepth', blurb: '测出水面到网环的距离，单位是米。' },
      { id: 'hook', offset: rig.hook, inspectOnHover: true, reflectSurface, kind: 'river', name: '吊钩', at: [d.exit[0] + 9, d.exit[1]], approach: d.exit, command: 'lowerHook', blurb: '在绞盘旁转动手柄，每次放钩一米。' },
      { id: 'net', offset: rig.net, meshCenter: [rig.netX + 2.5 + rig.kick / 2, rig.netY + 1.2], inspectOnHover: true, reflectSurface, kind: 'river', name: '救援网环', at: [d.exit[0] + 14, d.exit[1] - 6], approach: d.exit, command: 'liftHook', blurb: '钩尖与金色网环齐平时，收钩就能提起渔网。' })
  }
  if (d.river?.mode === 'channel') objects.push({ id: 'radio', kind: 'river', name: '岸台话筒', at: [d.exit[0], d.exit[1] + 3.5], approach: d.exit, command: 'say', blurb: '在话筒前报船头下一座浮标的号。' })
  if (d.river?.mode === 'order') objects.push({ id: 'order', kind: 'river', name: '订单牌', at: [d.start[0], d.start[1] + 5], approach: d.start, command: 'readOrder', blurb: '在牌前读这一趟的订货量。' }, { id: 'boat', kind: 'river', name: '粮船', at: [d.exit[0], d.exit[1] + 10], approach: d.exit, command: 'loadSack', blurb: '在装货位每次搬一袋，装够订单上的数量。' })
  const plates = d.chargePlates?.length ? parse(hero?.teachingCharge, {}).plates : null
  for (const [i, plate] of (d.chargePlates || []).entries()) objects.push({ id: `charge-${i}`, kind: 'charge', name: d.river?.mode === 'winch' ? '绞盘踏板' : d.river?.mode === 'lamps' ? `航灯踏板 ${i + 1}` : `充能石板 ${i + 1}`, ...plate, index: i, rail: true, quiet: !!plates?.[i]?.complete })
  for (const sw of [...(d.switches || []), ...(d.decoySwitches || []).map(s => ({ ...s, decoy: true }))]) objects.push({ id: `switch-${sw.number}`, kind: 'switch', name: `${sw.number} 号开关`, ...sw })
  for (const [i, gate] of (d.gates || []).entries()) {
    const actor = world?.getThangByID(gate.id)
    objects.push({ ...gate, id: `gate-${gate.id}`, kind: 'gate', name: gate.name || ((d.gates || []).length > 1 ? `门岗守卫 ${i + 1}` : '门岗守卫'), at: actor?.pos ? [actor.pos.x, actor.pos.y] : gate.at, tall: true, openedAt: actor ? undefined : gate.openedAt, opening: actor?.teachingGateStatus === 'opening', open: actor ? ['open', 'opening'].includes(actor.teachingGateStatus) : gate.openedAt != null })
    if (d.exitStyle === 'delivery') {
      const house = objects[objects.length - 1]
      const { doorX, doorY } = interactions.gatehousePose(gate, null, null, 0)
      Object.assign(house, { name: '北门值房', called: actor?.teachingCalledAt > 0, at: [doorX, doorY], barrierAt: gate.at })
      objects.push({ id: 'barrier', kind: 'barrier', name: '北门横杆', at: gate.at, open: house.open, opening: house.opening })
    }
  }
  if (d.inventory) {
    const inventory = parse(hero?.teachingInventory, {})
    objects.push({ ...d.inventory.supply, id: 'supply', kind: 'supply', tall: true, quiet: !!inventory.claimed })
    d.inventory.receivers.forEach((r, i) => objects.push({ ...r, id: `receiver-${i}`, kind: 'receiver', index: i, tall: true, quiet: !!inventory.receivers?.[i]?.delivered }))
  }
  const adventure = parse(hero?.teachingAdventure, { actors: [] })
  for (const actor of d.adventure?.actors || []) {
    const state = adventure.actors.find(a => a.id === actor.id)
    if ((state && !state.active) || (!state && (actor.spawnAt || 0) > (world?.age || 0))) {
      if (!objects.some(o => o.kind === 'spawn' && o.at[0] === actor.at[0] && o.at[1] === actor.at[1])) objects.push({ id: `spawn-${actor.id}`, kind: 'spawn', name: '增援裂隙', at: actor.at })
      continue
    }
    const thang = world?.getThangByID(actor.id)
    objects.push({ ...actor, id: `actor-${actor.id}`, target: actor.id, kind: actor.kind, name: actor.name || actor.id, at: state?.at || (thang?.pos ? [thang.pos.x, thang.pos.y] : actor.at), tall: true, state })
  }
  if (d.guard) {
    const g = world?.getThangByID(d.guard.id)
    objects.push({ id: 'patrol', kind: 'patrol', name: '巡逻守卫', at: g?.pos ? [g.pos.x, g.pos.y] : [d.guard.x, d.guard.y], tall: true })
  }
  for (const [i, at] of (d.hazards || []).entries()) objects.push({ id: `hazard-${i}`, kind: 'hazard', name: '尖刺', at })
  for (const [i, at] of (d.gems || []).entries()) if (world?.getThangByID(`Parcel ${i + 1}`)?.exists !== false) objects.push({ id: `gem-${i}`, kind: 'gem', name: '宝石', at })
  for (const [i, at] of (d.checkpoints || []).entries()) if (!(d.gates || []).some(g => g.approach?.[0] === at[0] && g.approach?.[1] === at[1])) objects.push({ id: `checkpoint-${i}`, kind: 'checkpoint', name: `石板 ${i + 1}`, at })
  if ((d.index === 4 || d.index === 5) && d.start && d.exit && d.gates?.[0]) {
    objects.push({ id: 'perch', kind: 'perch', name: d.index === 4 ? '高坡鸽台' : '信鸽架', at: perchAt(d), approach: d.index === 4 ? d.exit : undefined, tall: true })
    if (d.index === 5) objects.push({ id: 'cart', kind: 'cart', name: '粮车', at: cartAt(d, hero), tall: true })
  }
  if (d.exit) objects.push({ id: 'exit', kind: 'exit', journalOnly: d.river?.mode === 'rescue', name: d.river ? ({ rescue: '绞盘操作位', sack: '仓门前', winch: '跳板', lamps: '缆桩', order: '装货位', channel: '岸台' }[d.river.mode]) : d.exitStyle === 'delivery' ? '卸粮坪' : d.exitStyle === 'portal' ? '传送法阵' : d.exitStyle === 'beacon' ? '信标' : d.exitStyle === 'post' ? (d.index === 4 ? '放鸽处' : '到岗位置') : '出口', at: d.exit })
  if (villageLesson(d)) dressVillageProps(objects, d, hero, world, plates)
  return objects
}
function describeObject (object, d, hero, world) {
  const docs = commandDocs(d.slug || `local-python-${String(d.index).padStart(2, '0')}`, d, 'python')
  const byName = name => docs.find(doc => doc.name === name)
  const cards = []; let text = ''; let approach = object.approach || object.at; let ready = true
  const add = (name, code, condition, status) => { const doc = byName(name); if (doc) cards.push({ name, code, condition, status, scope: doc.teachingScope, description: doc.description, returns: doc.returns?.description || '' }) }
  const addQuery = (name, code) => {
    const availability = interactions.query(name)
    add(name, code, availability.message, availability.ready ? '无需靠近对象；查询不改变代码目标' : availability.message)
  }
  switch (object.kind) {
    case 'river':
      text = object.blurb
      if (object.command) ready = !!hero?.pos && Math.hypot(hero.pos.x - approach[0], hero.pos.y - approach[1]) <= 2
      if (object.command) add(object.command, 'hero.' + object.command + '()', object.blurb, '')
      break
    case 'string': {
      const state = parse(hero?.teachingStrings, {})
      text = state.complete
        ? d.stringMission.finish
        : object.id === 'string-delivery'
          ? state.cargo ? '把补给车带到旗帜下方，卸下物资。' : '营地还没收到物资，请先按订单装车。'
          : !state.read
              ? `走到${object.name}正下方一格，读取上面的文字。`
              : {
                  bridge: '取出方括号里的三个符文，装进桥槽。',
                  loom: '把读到的节拍敲三遍，再倒着敲一遍。',
                  rescue: '找到回声图里的“人”，把吊索送到对应矿洞。',
                  purify: '去掉两端空格和“毒”，改成大写后启动水泵。',
                  dispatch: state.cargo ? '补给已装车，把车送到营地旗帜下方。' : '按订单中的物品和数量装车。',
                }[d.stringMission.mode]
      for (const name of d.apis || []) add(name, byName(name)?.example.python || '', '在所点装置正下方紧邻一格操作', '点击只查看说明，不会执行代码')
      break
    }
    case 'environment':
      text = '全局函数不需要 hero. 前缀。环境查询返回信息，位置相关的查询以英雄为参照；print 用来输出。'
      for (const doc of docs.filter(doc => doc.teachingScope === 'global')) {
        if (doc.name === 'print') add(doc.name, doc.example.python.split('\n')[0], '任意位置可以说话；守卫只能听见近处的发言', '输出内容；不属于环境查询')
        else addQuery(doc.name, doc.example.python.split('\n')[0])
      }
      approach = null
      break
    case 'tag':
      {
        const reading = parse(hero?.teachingObservation, {})
        const unpacked = parse(hero?.teachingTag, {}).openedAt != null
        text = object.randomized ? reading.name === 'readTag' ? `本次封签：${reading.value}。` : unpacked ? '纸签已取下，可以读取文字。' : '走到货箱正下方一格，拆开封签。' : `封签：${object.text}。`
      }
      if (object.requiresOpen) add('openTag', `hero.openTag("${object.name}")`, '走到货箱正下方紧邻的一格', '近距离拆封 · 动作结束再继续')
      addQuery('readTag', `label = readTag("${object.name}")`)
      approach = object.requiresOpen ? [object.at[0], object.at[1] - 12] : null
      break
    case 'hero':
      text = '我准备好了。'
      for (const name of ['moveRight', 'moveLeft', 'moveUp', 'moveDown', 'wait', 'say']) add(name, byName(name)?.example.python.split('\n')[0], name === 'say' ? '可以随时发言；对方需要在听得到的位置' : d.terrain === 'outdoor' ? '移动时沿着土路走' : '可直接调用；移动会受墙体与危险影响', '英雄动作或感知')
      for (const name of ['findNearestEnemy', 'atBeacon', 'pathLength', 'readSignal']) addQuery(name, byName(name)?.example.python.split('\n')[0])
      approach = null
      break
    case 'charge': {
      const state = parse(hero?.teachingCharge, { plates: [] }).plates[object.index]
      const availability = interactions.chargePlate(hero?.pos, object, state, hero?.health)
      ready = availability.ready
      text = availability.complete ? '亮了，可以继续走啦。' : availability.occupied ? `别急，再等 ${Math.ceil(availability.remaining * 10) / 10} 秒就亮了。` : `站上石板，停留 ${object.seconds} 秒，符文就亮了。`
      if (d.river) text = availability.complete ? (d.river.mode === 'winch' ? '木板已经搭上船，松开踏板也不会抬起来了。' : '这盏灯亮了，可以离开这块踏板。') : d.river.mode === 'winch' ? '踩住踏板一秒，木板会从岸边放下来，搭到船上。' : '走到这块圆踏板上，原地等一秒。圆环转满，头顶的灯就亮了。'
      add('wait', 'hero.wait()', '等待可以随时调用；给此石板充能必须站在它上面', availability.message)
      break
    }
    case 'switch': {
      const availability = interactions.pressSwitch(hero?.pos, d.switches, d.decoySwitches, hero?.teachingPressedCount || 0, object.number)
      ready = availability.ready
      text = object.decoy ? '可以走过，按下会短路。' : availability.status === 'complete' ? '已经接通了。' : '按地面线路的顺序，站到开关上按下它。'
      add('press', `hero.press(${object.number})`, object.decoy ? '这是接地板，不应启动；走过不会触发' : '必须站在这块开关上，并符合开关顺序', availability.message)
      break
    }
    case 'supply': {
      const state = parse(hero?.teachingInventory, {})
      const availability = interactions.takeItems(hero?.pos, object, state, object.name)
      ready = availability.ready
      text = state.claimed ? '箱子已经空了。' : '箱里有补给，到箱子前领取。'
      add('take', `count = hero.take(${JSON.stringify(object.name)})`, '站在箱子正前方的格子；同一箱只能领取一次', availability.message)
      break
    }
    case 'receiver': {
      const state = parse(hero?.teachingInventory, { claimed: false, bag: 0, receivers: d.inventory.receivers })
      const availability = interactions.giveItems(hero?.pos, d.inventory, state, { name: object.name, receiverIndex: object.index })
      ready = availability.ready
      text = state.receivers?.[object.index]?.delivered ? '收齐了，谢谢！' : `需要 ${object.amount}${d.inventory.unit}${d.inventory.item}。`
      add('give', `hero.give(${JSON.stringify(object.name)}, amount)`, '先到收货位置，背包里要有足够物品', availability.message)
      break
    }
    case 'perch':
      if (d.index === 5) {
        text = '这只鸽子把缺粮的消息送到了北门。'
        break
      }
      // The rack and the square beside it describe the same handoff.
      // fall through
    case 'exit':
      if (d.river) { text = object.blurb || d.quest; break }
      if (d.index === 4 && d.exitStyle === 'post') {
        const stage = letterStage(hero, world.age)
        text = stage === 'sent' ? '信鸽已经带着求援信飞走了。' : stage === 'hero' ? '带着信沿土路上坡，到鸽台放飞信鸽。' : '信鸽等在这里。先到右边的守卫跟前拿信。'
        break
      }
      if (d.exitStyle === 'delivery') {
        text = hero?.teachingCompletedAt > 0 && world.age >= hero.teachingCompletedAt ? '粮车已经到了。' : '这是车夫停车卸粮的地方。横杆抬起后，向右走一格，车夫就能推车进村。'
        break
      }
      if (d.exitStyle === 'post') {
        text = hero?.teachingCompletedAt >= 0 && world.age >= hero.teachingCompletedAt ? '已到达，可以提交本关。' : '在这格停下，再往守卫身上走会受伤。'
        break
      }
      text = hero?.teachingExitReady ? '出口开了，过来吧。' : '还没开，先完成本关任务。'
      addQuery('atBeacon', 'arrived = hero.atBeacon()')
      addQuery('isVictory', 'finished = isVictory()')
      break
    case 'cart': {
      const guard = world.getThangByID(d.gates[0].id)
      const status = guard?.teachingGateStatus
      if (hero?.teachingCompletedAt > 0 && world.age >= hero.teachingCompletedAt) { text = '粮车已到卸粮坪。'; break }
      text = status === 'opening' ? '守卫在开门，粮车等他让开。' : status === 'open' ? '车夫在等你带路。沿土路往右走，他就推车跟上。' : '车上装的是村里等的粮食。去亮窗下，喊一声“粮车到了”。'
      break
    }
    case 'barrier':
      text = object.opening ? '守卫正赶来抬杆。' : object.open ? '道口开了，车能过了。' : '横杆放下了。旁边值房的灯还亮着。'
      break
    case 'gate': {
      const availability = interactions.gateSpeech(hero?.pos, object, d.walls || [])
      ready = availability.ready
      text = object.opening ? '等一下，我这就让路。' : object.open ? '已经让开，过去吧。' : object.locked ? '这里不让过，硬闯会受伤。' : '到我面前一格，再报口令。'
      if (d.index === 4 && object.locked && !object.open) {
        const stage = letterStage(hero, world.age)
        text = stage === 'guard' ? '粮仓见底了！到我跟前拿这封求援信。' : stage === 'hero' ? '从我面前沿土路向上走一格，鸽子在坡上等着。' : '鸽子出发了。希望粮车赶得上。'
      }
      if (d.index === 5 && d.exit) {
        text = object.opening ? '稍等，我来开门。' : object.open ? '门开了，带粮车进村吧。' : object.called ? '守卫在门口等你报信。告诉他“粮车到了”。' : '窗里有人。站到窗下的石阶前，朝屋里喊“粮车到了”。'
      }
      if (object.answers && !object.open) text = object.greeting
      for (const direction of Object.keys(d.sensor?.open || {})) addQuery('pathOpen', `opened = pathOpen(${JSON.stringify(direction)})`)
      if (!object.locked && !object.open) add('say', d.index === 5 ? 'hero.say("粮车到了")' : 'hero.say("你好")', d.exitStyle === 'delivery' ? '站在亮窗下的石阶前开口' : d.terrain === 'outdoor' ? '走到守卫面前的土路上再开口' : '到守卫正前方紧邻的一格，且中间不能隔墙', d.exitStyle === 'delivery' ? (ready ? '屋里能听见你。' : '向右走到亮窗下。') : availability.message)
      break
    }
    case 'spawn':
      text = '敌人会从这里出现，红光亮起时小心。'
      addQuery('findNearestEnemy', 'enemy = hero.findNearestEnemy()')
      addQuery('isVictory', 'finished = isVictory()')
      break
    case 'enemy': case 'door': case 'ally': {
      const target = { ...object, ...object.state, id: object.target, at: object.at, active: object.state?.active ?? true, alive: object.state?.alive ?? true }
      const availability = interactions.attackTarget(hero?.pos, [target], object.target)
      ready = availability.ready
      text = ready ? '指定这个目标攻击，英雄会自动走近。' : '目标已倒下，请寻找其他目标。'
      if (object.kind === 'ally') { text = target.alive ? '这是需要保护的同伴。' : '同伴已倒下。'; break }
      add('attack', `hero.attack(${JSON.stringify(object.target)})`, '在代码里填写目标名字（加引号），或查找到的敌人对象', availability.message)
      if (object.kind === 'enemy') addQuery('findNearestEnemy', 'enemy = hero.findNearestEnemy()')
      break
    }
    case 'signal': {
      const signal = { ...object, ...object.state, id: object.target, at: object.at, active: object.state?.active ?? true, alive: object.state?.alive ?? true }
      const availability = interactions.signalSpeech(hero?.pos, [signal], { targetId: object.target })
      ready = availability.ready
      text = availability.status === 'complete' ? '已经点亮，去下一个信号台。' : availability.status === 'inactive' ? '这个信号台已不可用。' : '走到台前，说出口令。'
      add('say', 'hero.say("口令")', '走到台前；把示例文字换成实际口令', availability.message)
      break
    }
    case 'patrol':
      text = '避开他，进入警戒范围会失败。'
      addQuery('nextTileSafe', 'safe = nextTileSafe()')
      break
    case 'hazard': text = '扎脚！碰到会受伤。'; break
    case 'gem': text = '走过来，就能捡起来。'; break
    case 'checkpoint': text = '踩上来就会触发。'; break
  }
  return { id: object.id, name: object.name, text, cards, approach, ready }
}
function objectPoint (o, camera) {
  const at = o.offset ? o.approach : o.at
  const p = camera.worldToCanvas({ x: at[0], y: at[1] })
  const [dx, dy] = o.offset || o.faceOffset || [0, o.tall ? -4 : 0]
  return { x: p.x + dx * 10 * camera.zoom, y: p.y + dy * 10 * camera.zoom }
}

const glintKinds = new Set(['river', 'gate', 'tag', 'charge', 'switch', 'supply', 'receiver', 'string', 'door', 'signal', 'gem', 'perch', 'cart'])

function inspectionGlint (object, camera, pixel = 1) {
  if (object.inspectOnHover || !glintKinds.has(object.kind) || object.quiet || object.open || object.decoy || object.state?.lit || object.state?.alive === false) return null
  const p = objectPoint(object, camera)
  const z = 10 * camera.zoom
  // Keep each star beside its prop and large enough to see at any map zoom.
  const side = object.id === 'hook' ? -1 : 1
  const vertical = object.id === 'sonar' ? 1 : -1
  return {
    x: p.x + side * Math.max(12 * pixel, (object.offset ? 0.8 : 1.3) * z),
    y: p.y + vertical * Math.max(11 * pixel, (object.offset ? 0.5 : 1) * z),
    pixel,
  }
}

function hitObject (objects, x, y, camera, pixel = 1) {
  const z = 10 * camera.zoom; let best; let score = Infinity
  for (const o of objects) {
    if (o.kind === 'environment' || o.journalOnly) continue
    const glint = inspectionGlint(o, camera, pixel)
    if (glint) {
      const distance = (Math.abs(x - glint.x) + Math.abs(y - glint.y) / 1.1) / (13 * pixel)
      if (distance <= 1 && distance * distance < score) { score = distance * distance; best = o }
    }
    if (o.meshCenter) {
      const center = objectPoint({ ...o, offset: o.meshCenter }, camera)
      const distance = ((x - center.x) / (2.75 * z)) ** 2 + ((y - center.y) / (1.4 * z)) ** 2
      if (distance < 1 && distance < score) { score = distance; best = o }
    }
    const centers = [objectPoint(o, camera)]
    if (o.rail) { const r = camera.worldToCanvas({ x: (o.railAt || [o.at[0], o.at[1] + 14])[0], y: (o.railAt || [o.at[0], o.at[1] + 14])[1] }); centers.push({ x: r.x, y: r.y + 0.5 * z }) }
    for (const c of centers) {
      const dx = (x - c.x) / ((o.offset ? 1.55 : o.tall ? 3.3 : 4.2) * z)
      const dy = (y - c.y) / ((o.offset ? 1.25 : o.tall ? 5 : 3.2) * z)
      const d = dx * dx + dy * dy
      if (d <= 1 && d < score) { score = d; best = o }
    }
  }
  return best || null
}
function hitMap (design, objects, x, y, camera, pixel) {
  const object = hitObject(objects, x, y, camera, pixel)
  return object ? { kind: 'object', objectId: object.id } : null
}
module.exports = { villageLesson, mapObjects, describeObject, hitObject, hitMap, objectPoint, inspectionGlint }
