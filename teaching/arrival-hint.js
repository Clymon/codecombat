// Read the displayed replay frame; hints never invoke a hero command.
const rules = require('./interaction-rules')
const { chargeState } = require('./charge-view')
const { letterStage } = require('./post-letter-view')
const stateOf = value => value ? (JSON.parse(value) || {}) : {}
const strings = {
  bridge: ['把取出的三个符文装进桥槽。', 'hero.buildBridge(runes)'],
  loom: ['把编好的节拍敲给石像听。', 'hero.playTune(tune)'],
  rescue: ['把找到的洞口编号交给吊索。', 'hero.rescue(position)'],
  purify: ['把清理好的识别码送给水泵。', 'hero.purify(clean)'],
  dispatch: ['用订单里的物品名和数量装车。', 'hero.pack(item, amount)'],
}
function actionAt (o, d, h, world) {
  if (!h?.pos || h.health <= 0 || (h.teachingCompletedAt > 0 && world.age >= h.teachingCompletedAt) ||
      (h.teachingExitStartedAt > 0 && world.age >= h.teachingExitStartedAt)) return null
  const near = (at, radius) => at && Math.hypot(h.pos.x - at[0], h.pos.y - at[1]) <= radius
  const hint = (key, text, code) => ({ key, text, code, objectId: o.id })
  const name = JSON.stringify(o.name)
  switch (o.kind) {
    case 'river': {
      if (o.id === 'sack' && near([o.at[0] - 12, o.at[1]], 1) && o.at[0] < d.river.store[0]) return hint('push', '现在向右走一步，麦袋也会向仓门挪一格。', 'hero.moveRight()')
      if (d.river.mode !== 'rescue' || !near(o.approach, 2) || !h.teachingRescue) break
      const s = stateOf(h.teachingRescue)
      if (s.moving || s.freedAt != null) break
      if (s.shortCastDepth) {
        if (o.id !== 'hook') break
        const where = s.depth ? `钩到 ${s.shortCastDepth} 米了` : `刚才放了 ${s.shortCastDepth} 米就收钩了`
        const gap = s.read ? `，离金环还差 ${s.target - s.shortCastDepth} 米。` : '，还没够到金环。先测深。'
        return hint('repeat-lower', where + gap + '重跑会从水面开始。把原来的放钩改成下面的循环，每轮放 1 米。',
          'depth = hero.readDepth()\nfor i in range(depth):\n    hero.lowerHook()')
      }
      if (o.id === 'net' && s.depth === s.target) return hint('lift', '钩尖和金环一样深了。现在收钩，把网提起来。', 'hero.liftHook()')
      if (!s.read && o.id === 'sonar' && s.depth < s.target) return hint('measure', '到绞盘了。先测一测网环有多深。', 'depth = hero.readDepth()')
      if (s.read && o.id === 'hook' && s.depth < s.target) return hint('lower', '转一下绞盘，吊钩就下降一米。', 'hero.lowerHook()')
      if (o.id === 'net' && s.depth > s.target) return hint('reel-back', '钩尖过了金环。先把空钩收回来，再重新放。', 'hero.liftHook()')
      break
    }
    case 'charge': {
      if (!near(o.at, o.radius)) break
      const plate = chargeState(h).plates[o.index]
      if (plate && !plate.complete && rules.chargePlate(h.pos, o, plate, h.health).occupied) {
        return hint('wait', d.river?.mode === 'lamps' ? '站在这块踏板上等一秒。灯亮了，再去下一盏。' : d.river?.mode === 'winch' ? '在踏板上等一秒。跳板落到船边，搬粮人就会上岸。' : '踩住石板，等圆环转满。', 'hero.wait()')
      }
      break
    }
    case 'switch':
      if (rules.pressSwitch(h.pos, d.switches, d.decoySwitches, h.teachingPressedCount || 0, o.number).ready) return hint('press', '站对了。把脚下的编号交给开关。', 'hero.press(' + o.number + ')')
      break
    case 'gate':
      if (d.exitStyle === 'post' && near(o.approach, 1) && letterStage(h, world.age) === 'hero') {
        return hint('carry-letter', '信在你手里了。向上走一格，鸽子会带信起飞。', 'hero.moveUp()')
      }
      if (o.locked || o.open || !rules.gateSpeech(h.pos, o, d.walls).ready) break
      if (o.tagAnswer) {
        if (stateOf(h.teachingObservation).name !== 'readTag') break
        const first = o.tagAnswer === 'first'
        return hint('say-' + o.tagAnswer, first ? '区域岗在听。报出封签的第一个字。' : '尾号岗在听。报出封签的最后一位。', first ? 'print(label[0])' : 'print(label[-1])')
      }
      if (o.password) return hint('say', d.exitStyle === 'delivery' ? '站在窗下喊“粮车到了”，屋里的守卫会出来抬杆。' : '守卫在听。说出通行口令。', 'print(' + JSON.stringify(o.password) + ')')
      break
    case 'supply':
      if (!near(o.approach, 1.1)) break
      if (rules.takeItems(h.pos, o, stateOf(h.teachingInventory), o.name).ready) return hint('take', '打开箱子，把领到的数量存下来。', 'count = hero.take(' + name + ')')
      break
    case 'receiver': {
      if (!near(o.approach, 1.1)) break
      if (rules.giveItems(h.pos, d.inventory, stateOf(h.teachingInventory), { name: o.name, receiverIndex: o.index }).status === 'needs-amount') return hint('give', '到交付位置了。把要交的数量填在名字后面。', 'hero.give(' + name + ', 数量)')
      break
    }
    case 'tag': {
      if (Math.abs(h.pos.x - o.at[0]) > 0.6 || Math.abs(h.pos.y - o.at[1] + 12) > 0.6) break
      const tag = stateOf(h.teachingTag)
      if (o.requiresOpen && tag.openedAt == null) return tag.startedAt == null ? hint('open-tag', '站在箱子前了。打开箱盖，取下纸签。', 'hero.openTag(' + name + ')') : null
      if (stateOf(h.teachingObservation).name !== 'readTag') return hint('read-tag', '读出纸签上的文字，存起来带去核验。', 'label = readTag(' + name + ')')
      break
    }
    case 'string': {
      if (!near(o.approach, 0.8)) break
      const s = stateOf(h.teachingStrings)
      if (s.complete || (s.event && s.event.finishedAt == null)) break
      if (o.id === 'string-delivery') return s.cargo ? hint('deliver', '车到营地了。在这里卸货。', 'hero.deliver()') : null
      if (!s.read) return hint('read-object', '站到装置前了。先读出这次的文字。', 'text = hero.readObject(' + name + ')')
      const action = strings[d.stringMission.mode]
      if (action && !s.cargo) return hint(d.stringMission.mode, ...action)
      break
    }
    case 'signal':
    case 'enemy':
    case 'door': {
      const actor = { ...o.state, kind: o.kind, id: o.target, at: o.at }
      if (o.kind === 'signal' && rules.signalSpeech(h.pos, [actor], { targetId: o.target }).ready) return hint('light-signal', '到信号台跟前了。喊一声点火。', 'print("点火")')
      if (d.apis?.includes('attack') && rules.attackTarget(h.pos, [actor], o.target).inRange) return hint('attack', o.kind === 'door' ? '靠近牢门了。指定这扇门，敲开它。' : (d.apis.includes('findNearestEnemy') ? '敌人靠近了。先找出面前的目标。' : '敌人进入攻击距离了。可以对它出手。'), o.kind === 'enemy' && d.apis.includes('findNearestEnemy') ? 'enemy = hero.findNearestEnemy()' : 'hero.attack(' + JSON.stringify(o.target) + ')')
      break
    }
  }
  return null
}
module.exports = { actionAt }
