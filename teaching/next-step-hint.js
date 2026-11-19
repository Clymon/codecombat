const { actionCue } = require('./action-cue')
const { progressHint } = require('./progress-hint')

function adventureHint (design, hero) {
  const state = JSON.parse(hero.teachingAdventure || '{}')
  const actors = state.actors || design.adventure.actors
  const door = actors.find(a => a.kind === 'door' && a.alive !== false)
  if (door) {
    return door.hp < door.maxHealth
      ? `${door.id}还剩 ${door.hp} 点耐久，再攻击一次。`
      : `用 hero.attack("${door.id}") 敲一下门，看耐久条怎么变。`
  }
  const enemy = actors.find(a => a.kind === 'enemy' && a.alive !== false && (a.active ?? !a.spawnAt))
  if (design.adventure.mode === 'lure' && enemy) return '带追兵绕过陷阱，让它从尖刺上追过来。'
  if (enemy) return '用 hero.findNearestEnemy() 找到眼前的敌人，再攻击它。'
  const signal = actors.find(a => a.kind === 'signal' && !a.lit)
  if (signal) {
    return Math.hypot(hero.pos.x - signal.at[0], hero.pos.y - signal.at[1]) <= 4
      ? '站在台前说“点火”。'
      : `走到还没亮的${signal.id}旁边。`
  }
  if (design.adventure.mode === 'defend' && !state.complete) return '现在没有敌人，等一秒再检查营地。'
  return '前面的路通了，走到出口。'
}

function nextStepHint (design, hero, world) {
  if (!hero?.pos || !world) return '等人物出现后，再点灯泡。'
  if (hero.teachingCompletedAt > 0 && world.age >= hero.teachingCompletedAt) return '点“提交”，保存这次通关结果。'
  if (design.river?.mode === 'channel') {
    if (hero.teachingBuoys >= design.river.count) return '最后一座浮标亮了，看船靠岸。'
    if (Math.hypot(hero.pos.x - design.exit[0], hero.pos.y - design.exit[1]) > 2) return '向右走一格，到岸台的话筒前。'
    return '船头下一座是 ' + (design.river.count - (hero.teachingBuoys || 0)) + ' 号。用 print 报出这个号。'
  }
  if (design.river?.mode === 'order') {
    if (Math.hypot(hero.pos.x - design.exit[0], hero.pos.y - design.exit[1]) > 2) return '起点的牌上写着袋数。读完后，向右走两格到船边。'
    const left = design.river.count - (hero.teachingLoaded || 0)
    return left > 0 ? '还要搬 ' + left + ' 袋。每次 hero.loadSack() 搬一袋。' : '这船已经装齐了。'
  }
  if (design.adventure && !(hero.health <= 0)) return adventureHint(design, hero)
  if (design.stringMission) {
    const state = JSON.parse(hero.teachingStrings || '{}')
    if (state.read && !state.complete && !state.cargo) return design.stringMission.help.split(/[。；]/)[0] + '。'
  }
  if (design.stringMission || design.sensor?.tag) {
    const hint = progressHint(design, hero, world)
    return hint.text.replace(/^这次读到：.*?。/, '').split(/[。；]/)[0] + '。'
  }
  const cue = actionCue(design, hero, world)
  if (cue?.stage === 'error' && hero.teachingFailure) {
    const parts = hero.teachingFailure.split(/[。；]/).filter(Boolean)
    return parts.at(-1) + '。'
  }
  if (cue?.kind === 'move' && cue.caption.includes('在光圈处停下')) return cue.caption.replace('，在光圈处停下', '')
  return cue?.caption || '先运行一次，看看人物停在哪里。'
}
module.exports = { nextStepHint }
