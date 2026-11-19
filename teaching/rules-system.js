/* global System, TeachingAdventure, TeachingLearning, TeachingInventory, TeachingInteractions, TeachingStrings */
// Original local map rules. Rendered walls and these bounds share one source.
class TeachingRules extends System {
  start () {
    const hero = this.world.getThangByID('Hero Placeholder')
    if (hero && this.stringMission) this.strings = new TeachingStrings(this, hero, this.stringMission)
    this.prepareTag()
    this.installSpeech(hero)
    this.installSensors(hero)
    if (hero && this.stringMission && !this.strings) this.strings = new TeachingStrings(this, hero, this.stringMission)
    if (hero && this.learningContract && !this.learning) this.learning = new TeachingLearning(this, hero, this.learningContract)
    if (hero && this.inventoryConfig && !this.inventory) this.inventory = new TeachingInventory(this, hero, this.inventoryConfig, TeachingInteractions)
    if (this.inventory) for (const id of ['reach-exit', 'deliver-supplies', 'take-supplies']) this.world.goalManager.setGoalState(id, 'incomplete')
    if (hero && this.adventureConfig) this.adventure = new TeachingAdventure(this, hero, TeachingInteractions)
    // Native idle/move completion may call unblock while our custom attack/wait
    // is still running. Keep its Future alive until the custom action finishes.
    if (hero?.unblock) {
      const nativeUnblock = hero.unblock; const rules = this
      hero.unblock = function (...args) {
        if (rules.strings?.busy && this.currentPlan?.methodName === rules.strings.busy.name) return
        if (this.currentPlan?.methodName === 'openTag' && this.teachingOpeningUntil != null) return
        if (rules.rescue?.moving && this.currentPlan?.methodName === rules.rescue.moving) return
        if (this.currentPlan?.methodName === 'loadSack' && this.teachingLiftingUntil != null) return
        if ((this.currentPlan?.methodName === 'attack' && rules.adventure?.swing) || (this.currentPlan?.methodName === 'wait' && this.teachingWaitUntil != null)) return
        if (this.currentPlan?.methodName === '__classroomTick' && this.teachingLoopTimes?.[this.currentPlan.methodArgs[0]] === this.world.age) return
        return nativeUnblock.apply(this, args)
      }
    }
  }

  prepareTag () {
    const tag = this.sensor?.tag
    if (!tag?.randomized || this.tagPrepared) return
    this.tagPrepared = true
    const pick = values => values[this.world.rand.rand(values.length)]
    const text = pick(tag.regions) + '-' + pick(tag.items) + '-' + this.world.rand.rand(10) + pick(tag.suffixes)
    // Generate once per simulation; reading twice and replaying frames keep the same package.
    this.sensor = { ...this.sensor, tag: { ...tag, text } }
    this.gates = this.gates.map(gate => gate.tagAnswer ? { ...gate, answers: gate.tagAnswer === 'both' ? [text[0], text[text.length - 1]] : [gate.tagAnswer === 'first' ? text[0] : text[text.length - 1]], answerIndex: 0 } : gate)
  }

  fail (hero, message) {
    if (this.failed) return
    this.failed = true
    hero.teachingFailure = message
    this.world.goalManager.setGoalState('stay-safe', 'failure')
    hero.plansDisabled = true
    hero.setAction?.('idle')
    this.world.endWorld?.(false, 0.8, true)
  }

  guardPosition (time) {
    const g = this.guard
    if (!g) return null
    const offset = g.amplitude * Math.sin(time * g.speed + (g.phase || 0))
    return { x: g.x + (g.axis === 'y' ? 0 : offset), y: g.y + (g.axis === 'y' ? offset : 0) }
  }

  nextSafe (hero) {
    // Use the same patrol function and radius as collision and replay rendering.
    // Conservatively require the whole next square to remain clear for 1.8 s.
    for (let t = 0; t <= 1.8; t += 0.025) {
      const guard = this.guardPosition(this.world.age + t)
      for (let d = 0; d <= 12; d += 0.5) {
        const x = hero.pos.x + d; const y = hero.pos.y
        if (guard && Math.hypot(x - guard.x, y - guard.y) < this.guard.radius + 1) return false
        if ((this.hazards || []).some(([hx, hy]) => Math.hypot(x - hx, y - hy) < 3)) return false
      }
    }
    return true
  }

  installSensors (hero) {
    if (!hero || hero.teachingSensorsInstalled) return
    hero.teachingSensorsInstalled = true
    if (hero.snapPoints?.length) hero.stopOnSnapArrival = true
    const rules = this
    const expose = (name, fn) => {
      hero[name] = fn
      hero.apiProperties = (hero.apiProperties || []).filter(p => p !== name)
      hero.apiOwnMethods = Array.from(new Set([...(hero.apiOwnMethods || []), name]))
    }
    const exposeQuery = (name, fn) => expose(name, (...args) => {
      const availability = TeachingInteractions.query(name, { args })
      if (!availability.ready) throw new Error(availability.message)
      return fn(...args)
    })
    if (this.river?.mode === 'rescue') this.installRescue(hero, expose)
    else if (this.river) {
      hero.addTrackedProperties?.(['teachingSackX', 'number'], ['teachingLoaded', 'number'], ['teachingLiftAt', 'number'])
      hero.teachingSackX = this.river.sack?.[0] || 0
      hero.teachingLoaded = 0
      hero.teachingLiftAt = -1
      for (const key of ['teachingSackX', 'teachingLoaded', 'teachingLiftAt']) hero.keepTrackedProperty?.(key)
      if (this.river.mode === 'channel') {
        hero.addTrackedProperties?.(['teachingBuoys', 'number'], ['teachingBuoyAt', 'number'])
        hero.teachingBuoys = 0
        hero.teachingBuoyAt = -1
        hero.keepTrackedProperty?.('teachingBuoys')
        hero.keepTrackedProperty?.('teachingBuoyAt')
      }
      if (this.river.mode === 'order') {
        expose('readOrder', () => {
          if (Math.hypot(hero.pos.x - 12, hero.pos.y - 12) > 2) throw new Error('订单牌在起点。先在牌前读袋数，再去装货。')
          return rules.river.count
        })
        expose('loadSack', function () {
          if (Math.hypot(this.pos.x - rules.exit[0], this.pos.y - rules.exit[1]) > 3) {
            rules.fail(this, '还够不到船。走到右端的装货位，再搬粮袋。')
            return 'done'
          }
          if (this.teachingLiftingUntil == null) {
            if (this.teachingLoaded >= rules.river.count) {
              rules.fail(this, '订单已经装满了，多出的粮袋要留给下一趟。')
              return 'done'
            }
            this.setTargetPos?.(null)
            this.intent = undefined
            if (this.velocity) { this.velocity.x = 0; this.velocity.y = 0 }
            this.rotation = Math.PI / 2
            this.keepTrackedProperty?.('rotation')
            this.teachingLiftAt = rules.world.age
            this.teachingLiftingUntil = rules.world.age + 0.85
            this.setAction?.('idle')
          }
          if (rules.world.age + 1e-9 >= this.teachingLiftingUntil) {
            this.teachingLoaded++
            this.teachingLiftingUntil = null
            return 'done'
          }
        })
        hero.plannifyMethod?.('loadSack')
      }
    }
    exposeQuery('pathOpen', direction => rules.sensor?.open?.[direction] === true)
    exposeQuery('pathLength', () => rules.sensor?.length || 0)
    exposeQuery('readSignal', () => rules.sensor?.signal || 0)
    hero.addTrackedProperties?.(['teachingTag', 'string'])
    hero.keepTrackedProperty?.('teachingTag')
    expose('openTag', function (name) {
      const tag = rules.sensor?.tag
      if (!tag || name !== tag.name) throw new Error('找不到这只货箱，请点击货箱确认名称。')
      if (Math.abs(this.pos.x - tag.at[0]) > 0.6 || Math.abs(this.pos.y - (tag.at[1] - 12)) > 0.6) throw new Error('先走到货箱正下方紧邻的一格，再拆封。')
      const prior = JSON.parse(this.teachingTag || '{}')
      if (prior.openedAt != null) return 'done'
      if (this.teachingOpeningUntil == null) {
        this.teachingOpeningUntil = this.world.age + 1.2
        this.teachingTag = JSON.stringify({ startedAt: this.world.age, duration: 1.2, openedAt: null })
      }
      this.setTargetPos?.(null)
      this.intent = undefined
      if (this.velocity) { this.velocity.x = 0; this.velocity.y = 0 }
      this.rotation = Math.PI / 2
      this.keepTrackedProperty?.('rotation')
      this.setAction?.('idle')
      if (this.world.age + 1e-9 >= this.teachingOpeningUntil) {
        this.teachingTag = JSON.stringify({ ...JSON.parse(this.teachingTag), openedAt: this.world.age })
        this.teachingOpeningUntil = null
        return 'done'
      }
    })
    hero.plannifyMethod?.('openTag')
    expose('readTag', name => {
      const tag = rules.sensor?.tag
      if (!tag || name !== tag.name) throw new Error('找不到这张封签，请检查对象名称。')
      if (tag.requiresOpen && JSON.parse(hero.teachingTag || '{}').openedAt == null) throw new Error('货箱还没有打开。先走到箱子正下方一格，用 hero.openTag("货箱封签") 拆封。')
      hero.teachingObservation = JSON.stringify({ name: 'readTag', value: tag.text, text: `读到封签：${tag.text}`, at: rules.world.age })
      hero.keepTrackedProperty?.('teachingObservation')
      return tag.text
    })
    exposeQuery('atBeacon', () => Math.hypot(hero.pos.x - rules.exit[0], hero.pos.y - rules.exit[1]) < 1)
    exposeQuery('nextTileSafe', () => rules.nextSafe(hero))
    expose('press', number => {
      const availability = TeachingInteractions.pressSwitch(hero.pos, rules.switches, rules.decoySwitches, rules.pressedCount, number)
      if (!availability.ready) {
        if (availability.lethal) { hero.health = 0; hero.keepTrackedProperty?.('health') }
        rules.fail(hero, availability.message)
        if (availability.lethal) { hero.setAction?.('die'); hero.keepTrackedProperty?.('action') }
        return false
      }
      rules.pressedCount = (rules.pressedCount || 0) + 1
      hero.teachingPressedCount = rules.pressedCount
      if (rules.pressedCount === rules.switches.length) rules.world.goalManager.setGoalState('press-switches', 'success')
      return true
    })
    // Sensor readings and switch responses are replayed beside the map, not hidden in a log.
    for (const name of ['pathOpen', 'nextTileSafe', 'readSignal', 'pathLength', 'press']) {
      const original = hero[name]
      expose(name, function (...args) {
        const result = original.apply(this, args)
        const direction = { right: '右', left: '左', up: '上', down: '下' }[args[0]] || ''
        const label = { pathOpen: `${direction}路开放`, nextTileSafe: '下一格安全', readSignal: '徽章能量', pathLength: '前方格数', press: '开关启动' }[name]
        const value = result === true ? 'True（是）' : result === false ? 'False（否）' : String(result)
        this.teachingObservation = JSON.stringify({ name, value: result, text: name === 'press' ? `${args[0]} 号开关${result ? '已点亮' : '没有启动'}` : `${label}：${value}`, at: rules.world.age })
        return result
      })
    }
    hero.addTrackedProperties?.(['teachingObservation', 'string'])
    hero.keepTrackedProperty?.('teachingObservation')
    // A repeated loop check in the same frame yields until the next world tick.
    // A real action has already advanced time, so it needs no extra waiting.
    expose('__classroomTick', function (id) {
      this.teachingLoopTimes ||= Object.create(null)
      if (this.teachingLoopTimes[id] === this.world.age) return
      this.teachingLoopTimes[id] = this.world.age
      return 'done'
    })
    hero.plannifyMethod?.('__classroomTick')
    hero.addTrackedProperties?.(['teachingWait', 'string'])
    hero.keepTrackedProperty?.('teachingWait')
    expose('wait', function (seconds = 1) {
      if (!Number.isInteger(seconds) || seconds < 0 || seconds > 30) {
        rules.fail(this, 'wait 的秒数请填0到30之间的整数，例如 hero.wait(3)；不填时等待1秒。')
        return 'done'
      }
      if (this.teachingWaitUntil == null) {
        this.teachingWaitUntil = this.world.age + seconds
        this.teachingWait = JSON.stringify({ startedAt: this.world.age, seconds, finishedAt: null })
      }
      // Idle animation alone does not stop native movement inertia.
      this.setTargetPos?.(null)
      this.intent = undefined
      if (this.velocity) { this.velocity.x = 0; this.velocity.y = 0 }
      this.setAction?.('idle')
      if (this.world.age + 1e-9 >= this.teachingWaitUntil) {
        this.teachingWait = JSON.stringify({ ...JSON.parse(this.teachingWait), finishedAt: this.world.age })
        this.teachingWaitUntil = null
        return 'done'
      }
    })
    hero.plannifyMethod?.('wait')
    for (const name of ['moveRight', 'moveLeft', 'moveUp', 'moveDown', 'wait']) {
      const original = hero[name]
      if (typeof original !== 'function') continue
      hero[name] = function (...args) {
        if (!this.currentPlan) {
          if (name !== 'wait') rules.actionCount = (rules.actionCount || 0) + 1
          if (name !== 'wait' && rules.actionCount > (rules.maxActions || 30)) {
            rules.fail(this, '循环超过安全次数：检查 while 的条件是否会变成 False，以及循环内是否更新了变量。')
            return 'done'
          }
          if (rules.singleStep && name !== 'wait' && args[0] != null && args[0] !== 1) {
            rules.fail(this, '这段通道一次只能前进一格。')
            return 'done'
          }
        }
        if (!this.currentPlan) {
          const interception = rules.interceptGate(this, name, args)
          if (interception?.stop) return 'done'
          if (interception?.args) args = interception.args
        }
        return original.apply(this, args)
      }
    }
    hero.addTrackedProperties?.(['teachingPressedCount', 'number'])
    hero.teachingPressedCount = 0
    hero.keepTrackedProperty?.('teachingPressedCount')
  }

  gateReply (gate, message, status) {
    const guard = this.world.getThangByID(gate.id)
    if (!guard) return
    if (!guard.teachingGateTracked) {
      guard.teachingGateTracked = true
      if (this.exitStyle === 'delivery') {
        guard.addTrackedProperties?.(['alpha', 'number'])
        guard.alpha = 0
        guard.keepTrackedProperty?.('alpha')
      }
      guard.addTrackedProperties?.(['teachingGateMessage', 'string'], ['teachingGateStatus', 'string'], ['teachingGateMessageAt', 'number'])
      for (const property of ['teachingGateMessage', 'teachingGateStatus', 'teachingGateMessageAt']) guard.keepTrackedProperty?.(property)
    }
    guard.teachingGateMessage = message
    guard.teachingGateMessageAt = this.world.age
    guard.teachingGateStatus = status
  }

  takePostLetter (hero) {
    const pickup = this.checkpoints?.[0]
    if (!pickup || this.checkpointCount || Math.hypot(hero.pos.x - pickup[0], hero.pos.y - pickup[1]) >= 2) return
    hero.teachingLetterAt = this.world.age
    hero.teachingCheckpointCount = this.checkpointCount = 1
    this.world.goalManager.setGoalState('checkpoint-1', 'success')
    const post = this.gates?.[0]
    if (post?.greeting) this.gateReply(post, post.greeting, 'waiting')
  }

  stopAtPost (hero, gate, steps = 1) {
    if (this.failed) return
    const pickup = this.exitStyle === 'post'
    const message = gate.answers ? '封签还没核对好，先告诉我需要的信息。' : gate.locked ? '此路关闭，请走开放的路线。' : '站住！没有口令，不能过去。'
    if (pickup) this.takePostLetter(hero)
    hero.setTargetPos?.(null)
    hero.intent = undefined
    if (hero.velocity) { hero.velocity.x = 0; hero.velocity.y = 0 }
    if (this.exitStyle === 'delivery') {
      this.fail(hero, '横杆还没抬起。站在亮窗下，朝屋里喊“粮车到了”。')
      return
    }
    this.gateReply(gate, pickup ? '慢一点！你撞到我的盾了。' : message, 'blocked')
    if (pickup) {
      hero.health = Math.max(0, hero.health - 20)
      hero.keepTrackedProperty?.('health')
      this.fail(hero, steps > 1 ? `这条命令要向右走 ${steps} 格。第一格接到了信，第二格被盾牌挡住了。从拐角向上走到鸽架。` : '接过信后又向前走了一步，撞上了盾牌。从这里向上走，上坡就是鸽架。')
      return
    }
    this.fail(hero, gate.wrongHint || (gate.locked ? '守卫拦住了这条路：检查条件和移动方向。' : '守卫挡住了去路。走到他面前交谈，再修改程序试一次。'))
  }

  interceptGate (hero, name, args) {
    if (name === 'wait') return null
    const vectors = { moveRight: [1, 0], moveLeft: [-1, 0], moveUp: [0, 1], moveDown: [0, -1] }
    const v = vectors[name]; const steps = args[0] ?? 1
    if (!v || typeof steps !== 'number') return null
    const dx = v[0] * steps * 12; const dy = v[1] * steps * 12; const length2 = dx * dx + dy * dy
    if (!length2) return null
    for (const gate of this.gates || []) {
      if (gate.openedAt != null) continue
      const gx = gate.at[0] - hero.pos.x; const gy = gate.at[1] - hero.pos.y; const t = (gx * dx + gy * dy) / length2
      if (t <= 0 || t > 1.01 || Math.hypot(gx - dx * t, gy - dy * t) > 3) continue
      const distance = Math.hypot(hero.pos.x - gate.approach[0], hero.pos.y - gate.approach[1])
      if (distance < 2) { this.stopAtPost(hero, gate, steps); return { stop: true } }
      const ax = gate.approach[0] - hero.pos.x; const ay = gate.approach[1] - hero.pos.y
      const along = (ax * v[0] + ay * v[1]) / 12
      if (along > 0 && Math.abs(ax * v[1] - ay * v[0]) < 2) {
        hero.teachingPendingPost = { gate, steps }
        return { args: [along] }
      }
    }
    return null
  }

  installSpeech (hero) {
    if (!hero || hero.teachingSpeechInstalled || typeof hero.say !== 'function') return
    hero.teachingSpeechInstalled = true
    hero.addTrackedProperties?.(['teachingSpeechLog', 'string'])
    hero.teachingSpeechLog = '[]'
    hero.keepTrackedProperty?.('teachingSpeechLog')
    const rules = this
    const originalSay = hero.say
    hero.say = function (...args) {
      if (typeof args[0] === 'boolean') args[0] = args[0] ? 'True' : 'False'
      const newMessage = !this.currentPlan && args[0] != null
      const result = originalSay.apply(this, args)
      if (newMessage) {
        const messages = JSON.parse(this.teachingSpeechLog || '[]')
        const event = { time: this.world.age, text: String(this.sayMessage ?? args[0]), x: this.pos.x, y: this.pos.y }
        messages.push(event)
        rules.receiveSpeech(event, this)
        this.teachingSpeechLog = JSON.stringify(messages.slice(-4))
      }
      return result
    }
  }

  canTalkToGate (event, gate) {
    return TeachingInteractions.gateSpeech(event, gate, this.walls || []).canHear
  }

  receiveSpeech (event, hero) {
    if (this.failed) return
    if (this.river?.mode === 'channel') {
      const next = this.river.count - hero.teachingBuoys
      if (next <= 0) return
      if (Math.hypot(event.x - this.exit[0], event.y - this.exit[1]) > 2) {
        hero.teachingFailure = '船上听不清。到岸台的话筒前报号。'
      } else if (event.text.trim() !== String(next)) {
        hero.teachingFailure = '船停在雾里。船头下一座亮着黄灯的浮标是 ' + next + ' 号。'
      } else {
        hero.teachingBuoys++
        hero.teachingBuoyAt = event.time
        hero.teachingFailure = ''
      }
      return
    }
    this.adventure?.hear(event)
    this.spoken = (this.spoken || []).concat(event.text)
    const gates = this.gates || []
    const nearby = gates.find(g => this.canTalkToGate(event, g))
    if (!nearby) {
      const responses = gates.filter(g => !g.locked && g.openedAt == null).map(g => TeachingInteractions.gateSpeech(event, g, this.walls || []))
      const refusal = responses.find(r => r.status === 'blocked') || responses[0]
      if (refusal) hero.teachingFailure = this.exitStyle === 'delivery' ? '这里离值房太远，屋里听不见。向右走到亮窗下再喊。' : refusal.message
      return
    }
    if (nearby.locked || nearby.openedAt != null) return
    if (this.exitStyle === 'delivery') {
      if (!event.text.trim()) return
      if (nearby.calledAt == null) {
        nearby.calledAt = event.time
        const guard = this.world.getThangByID(nearby.id)
        guard.addTrackedProperties?.(['teachingCalledAt', 'number'])
        guard.teachingCalledAt = event.time
        guard.keepTrackedProperty?.('teachingCalledAt')
      }
      if (event.text !== nearby.password) {
        this.gateReply(nearby, nearby.greeting, 'waiting')
        hero.teachingFailure = nearby.routeHints.announce
        return
      }
    }
    if (nearby.answers) {
      const index = nearby.answerIndex || 0
      if (event.text !== nearby.answers[index]) {
        this.gateReply(nearby, event.text.length > 1 ? '我收到了一整段文字，只需要指定的一个字符。' : nearby.greeting, 'rejected')
        hero.teachingFailure = '守卫还在等封签上的指定字符，请检查索引位置。'
        if (nearby.tagAnswer) {
          this.gateReply(nearby, '信息与这只货箱不符，这批先退回。重新读取封签，再来核对。', 'rejected')
          this.fail(hero, '本次核对未通过。请从 readTag() 读到的文字中取值；重新运行会换一只货箱。')
        }
        return
      }
      nearby.answerIndex = index + 1
      hero.teachingFailure = ''
      if (nearby.answerIndex < nearby.answers.length) this.gateReply(nearby, nearby.answerPrompt, 'waiting')
      else { this.gateReply(nearby, '封签核对好了，我来给你让路。', 'opening'); nearby.openedAt = event.time }
      return
    }
    if (['你好', '口令', '口令是什么', '请问口令'].includes(event.text)) {
      this.gateReply(nearby, nearby.passwordHint || `你是来送信的吧？\n暗号是“${nearby.password}”。`, 'waiting')
      hero.teachingFailure = ''
      return
    }
    if (event.text !== nearby.password) {
      this.gateReply(nearby, nearby.wrongReply || '口令不对，不能通行。', 'rejected')
      hero.teachingFailure = nearby.wrongHint || '守卫摇了摇头。先向守卫打个招呼，再听他的答复。'
      return
    }
    this.gateReply(nearby, nearby.successReply || '口令正确，请通行。', 'opening')
    nearby.openedAt = event.time
    hero.teachingFailure = ''
  }

  faceToward (guard, target) {
    const dx = target.x - guard.pos.x; const dy = target.y - guard.pos.y
    if (Math.hypot(dx, dy) < 0.1) return
    const desired = Math.atan2(dy, dx)
    const current = Number.isFinite(guard.rotation) ? guard.rotation : desired
    const delta = Math.atan2(Math.sin(desired - current), Math.cos(desired - current))
    const step = 8 * (this.world.dt || 0.05)
    guard.rotation = current + Math.max(-step, Math.min(step, delta))
    guard.keepTrackedProperty?.('rotation')
  }

  updateGates (hero) {
    for (const gate of this.gates || []) {
      const guard = this.world.getThangByID(gate.id)
      if (!guard) continue
      if (!guard.teachingGateStatus) this.gateReply(gate, '', 'waiting')
      if (this.exitStyle !== 'delivery' && this.exitStyle !== 'post' && (!gate.locked || gate.greeting) && !gate.greeted && gate.openedAt == null && guard.teachingGateStatus === 'waiting' && Math.hypot(hero.pos.x - gate.approach[0], hero.pos.y - gate.approach[1]) < 2) {
        gate.greeted = true
        this.gateReply(gate, gate.greeting || '站住，来者何人？请报口令。', 'waiting')
      }
      if (this.exitStyle === 'delivery') {
        const pose = TeachingInteractions.gatehousePose(gate, gate.calledAt, gate.openedAt, this.world.age)
        guard.alpha = pose.visible
        guard.pos.x = pose.x
        guard.pos.y = pose.y
        guard.action = pose.moving ? 'move' : 'idle'
        this.faceToward(guard, pose.moving || (pose.lift > 0 && pose.lift < 1) ? { x: gate.at[0], y: gate.at[1] + 4.8 } : hero.pos)
        guard.keepTrackedProperty?.('action')
        guard.hasMoved = true
        if (pose.lift === 1 && guard.teachingGateStatus !== 'open') {
          guard.teachingGateStatus = 'open'
          this.world.goalManager.setGoalState(`gate-${gate.id}`, 'success')
        }
        if (gate.openedAt == null && Math.hypot(hero.pos.x - gate.at[0], hero.pos.y - gate.at[1]) < 4) this.stopAtPost(hero, gate)
        continue
      }
      const amount = gate.openedAt == null ? 0 : Math.min(1, Math.max(0, (this.world.age - gate.openedAt) / 1.0))
      guard.pos.x = gate.at[0] + (gate.aside[0] - gate.at[0]) * amount
      guard.pos.y = gate.at[1] + (gate.aside[1] - gate.at[1]) * amount
      guard.action = amount > 0 && amount < 1 ? 'move' : 'idle'
      // Face visitors while talking and step aside without turning our back on them.
      const nearby = Math.hypot(hero.pos.x - guard.pos.x, hero.pos.y - guard.pos.y) <= 26
      this.faceToward(guard, nearby ? hero.pos : { x: gate.approach[0], y: gate.approach[1] })
      guard.keepTrackedProperty?.('action')
      guard.hasMoved = true
      if (amount === 1) guard.teachingGateStatus = 'open'
      if (amount === 1 && !gate.locked) this.world.goalManager.setGoalState(`gate-${gate.id}`, 'success')
      if (amount < 1 && Math.hypot(hero.pos.x - guard.pos.x, hero.pos.y - guard.pos.y) < 4) {
        hero.pos.x = gate.approach[0]; hero.pos.y = gate.approach[1]
        this.stopAtPost(hero, gate)
      }
    }
  }

  updateGrainCart (hero) {
    const gate = this.gates[0]
    if (hero.teachingCartX == null) {
      hero.addTrackedProperties?.(['teachingCartX', 'number'])
      hero.teachingCartX = gate.approach[0] - 5
      hero.keepTrackedProperty?.('teachingCartX')
    }
    if (this.failed || this.world.getThangByID(gate.id)?.teachingGateStatus !== 'open') return
    const parkingX = this.exit[0]
    const docking = hero.teachingExitStartedAt >= 0 && this.world.age >= hero.teachingExitStartedAt
    // The porter keeps a short gap behind the guide. Once she signals arrival
    // he closes that gap and parks beside her in the unloading bay.
    const target = docking ? parkingX : Math.min(parkingX, hero.pos.x - 5)
    const step = 12 * this.world.dt
    hero.teachingCartX += Math.max(0, Math.min(step, target - hero.teachingCartX))
  }

  updateDeparture (hero) {
    const elapsed = this.world.age - hero.teachingExitStartedAt
    const walking = this.exitStyle === 'stairs' && elapsed >= 0 && elapsed < this.exitDuration
    hero.setAction?.(walking ? 'move' : 'idle')
    if (walking) {
      const direction = this.exitDirection || [1, 0]
      hero.rotation = Math.atan2(direction[1], direction[0])
      hero.keepTrackedProperty?.('rotation')
    }
    hero.keepTrackedProperty?.('action')
    const delivered = this.exitStyle !== 'delivery' || hero.teachingCartX >= this.exit[0] - 0.01
    if (elapsed >= this.exitDuration && delivered && !this.safetyDone) {
      this.safetyDone = true
      hero.teachingCompletedAt = this.world.age
      this.world.goalManager.setGoalState('reach-exit', 'success')
      this.world.goalManager.setGoalState('stay-safe', 'success')
    }
    return hero.pos.x + hero.pos.y
  }

  recordHeroVisual (hero) {
    if (!hero) return
    if (!hero.teachingVisualInstalled) {
      hero.teachingVisualInstalled = true
      hero.addTrackedProperties?.(['teachingVisual', 'string'])
      hero.keepTrackedProperty?.('teachingVisual')
    }
    const now = this.world.age
    const previous = this.heroVisual || {}
    const moving = previous.pos && Math.hypot(hero.pos.x - previous.pos.x, hero.pos.y - previous.pos.y) > 0.001
    const departing = hero.teachingExitStartedAt >= 0 && now >= hero.teachingExitStartedAt
    const action = hero.health <= 0 ? 'die' : this.adventure?.swing?.started != null ? 'attack' : moving || (departing && hero.action === 'move') ? 'move' : 'idle'
    const swingAt = action === 'attack' ? this.adventure.swing.started : null
    // Native locomotion can stop at contact before the failure rule fires.
    // This records contact for dialogue only; it never changes collision or damage.
    const wallContact = (this.walls || []).some(w => Math.abs(hero.pos.x - w.x) <= w.halfWidth + 1.2 && Math.abs(hero.pos.y - w.y) <= w.halfHeight + 1.2)
    const state = {
      action,
      since: action === 'attack' ? swingAt : action === previous.action ? previous.since : now,
      hurtAt: previous.health != null && hero.health < previous.health ? now : previous.hurtAt,
      diedAt: hero.health <= 0 ? (previous.diedAt ?? now) : null,
      wallAt: previous.wallAt ?? (wallContact ? now : this.boundaryHitAt ?? null),
      issue: hero.teachingFailure || '',
      issueAt: hero.teachingFailure ? (hero.teachingFailure === previous.issue ? previous.issueAt : now) : null,
      // Record the actual successful frame, not the final world's precomputed result.
      completedAt: previous.completedAt ?? (this.world.goalManager?.getGoalState?.('stay-safe') === 'success' && this.world.goalManager?.getGoalState?.('reach-exit') === 'success' ? now : null),
    }
    this.heroVisual = { ...state, health: hero.health, pos: { x: hero.pos.x, y: hero.pos.y } }
    hero.teachingVisual = JSON.stringify(state)
  }

  update () {
    try { return this.updateRules() } finally { this.recordHeroVisual(this.world.getThangByID('Hero Placeholder')) }
  }

  updateChargePlates (hero) {
    const plates = this.chargePlates
    if (!plates?.length) return true
    const now = this.world.age
    if (!this.chargeState) {
      this.chargeState = { plates: plates.map(() => ({ elapsed: 0, occupied: false, complete: false, interruptedAt: -1 })), lit: 0, occupied: false, complete: false }
      hero.addTrackedProperties?.(['teachingCharge', 'string'])
      hero.keepTrackedProperty?.('teachingCharge')
      this.world.goalManager.setGoalState('charge-plate', 'incomplete')
    }
    const dt = Math.max(0, now - (this.chargeUpdatedAt ?? now))
    this.chargeUpdatedAt = now
    plates.forEach((plate, index) => {
      const state = this.chargeState.plates[index]
      const { occupied, complete } = TeachingInteractions.chargePlate(hero.pos, plate, state, hero.health)
      if (!complete) {
        if (occupied) {
          if (!state.occupied) state.startedAt = now
          if (state.occupied) state.elapsed = Math.min(plate.seconds, state.elapsed + dt)
          state.complete = state.elapsed + 1e-9 >= plate.seconds
          if (state.complete) { state.elapsed = plate.seconds; state.completedAt = now }
        } else {
          if (state.elapsed > 0) { state.interruptedAt = now; state.releasedFrom = state.elapsed }
          state.elapsed = 0
        }
      }
      state.occupied = occupied
    })
    this.chargeState.lit = this.chargeState.plates.filter(p => p.complete).length
    this.chargeState.occupied = this.chargeState.plates.some(p => p.occupied && !p.complete)
    this.chargeState.complete = this.chargeState.lit === plates.length
    if (this.chargeState.complete) this.world.goalManager.setGoalState('charge-plate', 'success')
    hero.teachingCharge = JSON.stringify(this.chargeState)
    return this.chargeState.complete
  }

  installRescue (hero, expose) {
    const state = this.rescue = { target: 2 + this.world.rand.rand(4), depth: 0, read: false, freedAt: null, moving: null }
    hero.addTrackedProperties?.(['teachingRescue', 'string'])
    const record = () => { hero.teachingRescue = JSON.stringify(state) }
    record()
    hero.keepTrackedProperty?.('teachingRescue')
    const nearWinch = () => Math.hypot(hero.pos.x - this.exit[0], hero.pos.y - this.exit[1]) <= 2
    expose('readDepth', () => {
      if (!nearWinch()) throw new Error('测深仪装在岸边的绞盘上。先走到绞盘旁。')
      state.read = true
      record()
      return state.target
    })
    for (const name of ['lowerHook', 'liftHook']) {
      expose(name, () => {
        if (!nearWinch()) { this.fail(hero, '够不到绞盘。沿小路走到绞盘旁再操作。'); return 'done' }
        if (state.freedAt != null) return 'done'
        if (!state.moving) {
          const lowering = name === 'lowerHook'
          if (lowering && state.depth === 6) { this.fail(hero, '钩已经碰到水底了。测一下网环的深度，再决定放几米。'); return 'done' }
          state.from = state.depth
          state.to = lowering ? state.depth + 1 : 0
          state.at = this.world.age
          state.duration = lowering ? 0.55 : 0.55 + state.depth * 0.15
          state.shortCastDepth = 0
          state.moving = name
          state.caught = !lowering && state.depth === state.target
          state.miss = ''
          if (!lowering && !state.caught) {
            const gap = state.target - state.depth
            state.miss = '钩在网环' + (gap > 0 ? '上方' : '下方') + Math.abs(gap) + '米，收回的是空钩。'
          }
          hero.teachingFailure = ''
          hero.rotation = 0
          hero.keepTrackedProperty?.('rotation')
          record()
        }
        if (this.world.age + 1e-9 < state.at + state.duration) return
        state.depth = state.to
        state.moving = null
        if (state.caught) state.freedAt = this.world.age
        hero.teachingFailure = state.miss
        record()
        return 'done'
      })
      hero.plannifyMethod?.(name)
    }
  }

  updateRescue (hero) {
    const state = this.rescue
    if (state.freedAt != null && this.world.age >= state.freedAt + 1.45 && !this.safetyDone) {
      this.safetyDone = true
      hero.teachingCompletedAt = this.world.age
      this.world.goalManager.setGoalState('reach-exit', 'success')
      this.world.goalManager.setGoalState('stay-safe', 'success')
    } else if (hero.plansAreFinished && state.freedAt == null && !state.moving) {
      const atWinch = Math.hypot(hero.pos.x - this.exit[0], hero.pos.y - this.exit[1]) <= 2
      // Keep the last cast depth if the student already reeled in an empty hook.
      const castDepth = state.miss ? state.from : state.depth
      if (atWinch && castDepth > 0 && castDepth < state.target && !state.shortCastDepth) {
        state.shortCastDepth = castDepth
        hero.teachingRescue = JSON.stringify(state)
      }
      if (hero.teachingFailure) return
      if (!atWinch) hero.teachingFailure = '小鲸鱼还困在网里。走到绞盘旁，测出网环的深度。'
      else if (state.depth === state.target) hero.teachingFailure = '钩已经对准网环。收钩，把网提起来。'
      else if (state.depth > 0 && state.depth < state.target) {
        hero.teachingFailure = state.read
          ? `钩在水下 ${state.depth} 米，离金环还差 ${state.target - state.depth} 米。`
          : `钩在水下 ${state.depth} 米，还没够到金环。先用绞盘测深。`
      } else if (state.depth) hero.teachingFailure = '钩停在水下' + state.depth + '米。看看它和网环是否一样深。'
      else hero.teachingFailure = state.read ? '网环在水下' + state.target + '米，钩还在水面。' : '测深仪就在手边，可以测网环的深度。'
    }
  }

  updateDockDelivery (hero) {
    const plate = this.chargeState.plates[0]
    if (!plate.complete) {
      if (hero.plansAreFinished && !plate.occupied) {
        hero.teachingFailure = plate.interruptedAt >= 0
          ? '刚才离开早了，木板又抬起来了。在踏板上等一秒，让木板搭上船。'
          : '木板还吊着。到踏板上站一秒，让搬粮人有路上岸。'
      }
      return
    }
    hero.teachingFailure = ''
    if (this.safetyDone || !TeachingInteractions.dockDelivery(plate, this.world.age).delivered) return
    this.safetyDone = true
    hero.teachingCompletedAt = this.world.age
    this.world.goalManager.setGoalState('reach-exit', 'success')
    this.world.goalManager.setGoalState('stay-safe', 'success')
  }

  updateRiver (hero) {
    if (!this.river) return true
    if (this.river.mode === 'channel') return hero.teachingBuoys === this.river.count && this.world.age >= hero.teachingBuoyAt + 0.65
    if (this.river.mode === 'order') return hero.teachingLoaded === this.river.count
    if (this.river.mode !== 'sack') return true
    const [door, lane] = this.river.store
    const x = hero.pos.x
    if (Math.abs(hero.pos.y - lane) < 1.5 && this.riverLastX != null && x > this.riverLastX) {
      const bagStart = this.sackTile ?? this.river.sack[0]
      const contact = bagStart - 5
      if (this.riverLastX <= contact && x > contact) this.pushingSack = true
      if (this.pushingSack) {
        const fraction = Math.min(1, Math.max(0, (x - contact) / 4.3))
        hero.teachingSackX = Math.min(door, Math.max(hero.teachingSackX, bagStart + 12 * fraction))
        if (fraction === 1) { this.sackTile = hero.teachingSackX; this.pushingSack = false }
      }
    }
    this.riverLastX = x
    return hero.teachingSackX >= door - 0.65
  }

  updateRules () {
    const hero = this.world.getThangByID('Hero Placeholder')
    if (!hero || !this.world.goalManager) return 0
    this.installSpeech(hero)
    this.installSensors(hero)
    if (hero && this.stringMission && !this.strings) this.strings = new TeachingStrings(this, hero, this.stringMission)
    if (hero && this.learningContract && !this.learning) this.learning = new TeachingLearning(this, hero, this.learningContract)
    if (hero && this.inventoryConfig && !this.inventory) this.inventory = new TeachingInventory(this, hero, this.inventoryConfig, TeachingInteractions)
    if (!this.initialized) {
      this.initialized = true
      this.checkpointCount = 0
      for (let i = 0; i < (this.checkpoints || []).length; i++) this.world.goalManager.setGoalState(`checkpoint-${i + 1}`, 'incomplete')
      if (this.exit) this.world.goalManager.setGoalState('reach-exit', 'incomplete')
      hero.addTrackedProperties?.(['teachingCheckpointCount', 'number'], ['teachingExitReady', 'boolean'], ['teachingFailure', 'string'], ['teachingExitOpenedAt', 'number'], ['teachingExitStartedAt', 'number'], ['teachingCompletedAt', 'number'])
      if (this.exitStyle === 'post') {
        hero.addTrackedProperties?.(['teachingLetterAt', 'number'])
        hero.teachingLetterAt = -1
        hero.keepTrackedProperty?.('teachingLetterAt')
      }
      hero.teachingCheckpointCount = 0
      hero.teachingExitReady = false
      hero.teachingExitOpenedAt = -1
      hero.teachingExitStartedAt = -1
      hero.teachingCompletedAt = -1
      hero.teachingFailure = hero.teachingFailure || ''
      for (const key of ['teachingCheckpointCount', 'teachingExitReady', 'teachingFailure', 'teachingExitOpenedAt', 'teachingExitStartedAt', 'teachingCompletedAt']) hero.keepTrackedProperty?.(key)
    }
    if (this.inventory) {
      this.world.goalManager.setGoalState('deliver-supplies', this.inventory.ready() ? 'success' : 'incomplete')
      this.world.goalManager.setGoalState('take-supplies', this.inventory.claimed ? 'success' : 'incomplete')
    }
    if (this.exitStyle === 'delivery') this.updateGrainCart(hero)
    if (hero.teachingExitStartedAt >= 0) return this.updateDeparture(hero)
    this.strings?.update()
    this.adventure?.update()
    if (this.adventure && (this.failed || this.adventureConfig.mode === 'defend')) return hero.pos.x + hero.pos.y
    this.updateGates(hero)
    for (const i of (this.inventoryConfig?.receivers || []).keys()) {
      const npc = this.world.getThangByID(`Item Recipient ${i + 1}`)
      if (npc) this.faceToward(npc, hero.pos)
    }
    if (this.exitStyle === 'post' && !this.failed) this.takePostLetter(hero)
    const pendingPost = hero.teachingPendingPost
    if (pendingPost && Math.hypot(hero.pos.x - pendingPost.gate.approach[0], hero.pos.y - pendingPost.gate.approach[1]) < 1.8) {
      hero.teachingPendingPost = null
      this.stopAtPost(hero, pendingPost.gate, pendingPost.steps)
    }
    const patrol = this.guard
    const guard = patrol && this.world.getThangByID(patrol.id)
    if (guard) {
      const position = this.guardPosition(this.world.age)
      guard.pos.x = position.x
      guard.pos.y = position.y
      guard.action = 'move'
      const forward = Math.cos(this.world.age * patrol.speed + (patrol.phase || 0)) >= 0
      const direction = forward ? 1 : -1
      this.faceToward(guard, { x: position.x + (patrol.axis === 'y' ? 0 : direction), y: position.y + (patrol.axis === 'y' ? direction : 0) })
      guard.keepTrackedProperty?.('action')
      guard.hasMoved = true
    }
    if (this.world.age > 36 && !hero.plansAreFinished) this.fail(hero, '运行时间超过36秒：检查停止条件；等待后要重新检测。')
    if (this.expectedSpeech && JSON.stringify(this.spoken || []) === JSON.stringify(this.expectedSpeech)) this.world.goalManager.setGoalState('show-values', 'success')
    const target = hero.targetPos
    const remaining = target ? Math.hypot(target.x - hero.pos.x, target.y - hero.pos.y) : 0
    const travelled = this.previousPos ? Math.hypot(hero.pos.x - this.previousPos.x, hero.pos.y - this.previousPos.y) : Infinity
    this.blockedFor = remaining > 2 && travelled < 0.002 ? (this.blockedFor || 0) + (this.world.dt || 0.05) : 0
    this.previousPos = { x: hero.pos.x, y: hero.pos.y }
    if (!this.failed) {
      const b = this.bounds || { x1: 0, y1: 0, x2: 72, y2: 56 }
      const outside = hero.pos.x < b.x1 || hero.pos.x > b.x2 || hero.pos.y < b.y1 || hero.pos.y > b.y2
      // A small body radius detects wall contact, rather than an invisible trap.
      const contactRadius = this.exitStyle === 'post' ? 1.2 : 0.9
      const touchesWall = (this.walls || []).some(w => Math.abs(hero.pos.x - w.x) < w.halfWidth + contactRadius && Math.abs(hero.pos.y - w.y) < w.halfHeight + contactRadius)
      const spotted = guard && Math.hypot(hero.pos.x - guard.pos.x, hero.pos.y - guard.pos.y) < patrol.radius
      const spikes = (this.hazards || []).some(([x, y]) => Math.hypot(hero.pos.x - x, hero.pos.y - y) < 3)
      if (!this.adventure && (outside || touchesWall || spotted || spikes || this.blockedFor > 0.5)) {
        if (!spotted && !spikes) this.boundaryHitAt = this.world.age
        if (spikes) hero.health = 0
        hero.teachingFailure = spikes ? '碰到尖刺了：换一条路线，再运行。' : spotted ? '进入守卫红圈了：从安全走廊绕行。' : (this.singleStep ? '已经走到墙边：检查循环次数或 while 中减少变量的那一行。' : '前面是石墙：修改移动方向，再运行。')
        if (this.river && !spotted && !spikes) hero.teachingFailure = '这一步走出了土路。看一眼路的方向，改这条移动命令再试。'
        if (this.exitStyle === 'delivery' && !spotted && !spikes) hero.teachingFailure = '粮车只能沿村道进村。看看脚下的路，别往路外走。'
        if (this.exitStyle === 'post' && !spotted && !spikes) {
          hero.health = Math.max(0, hero.health - 20)
          hero.keepTrackedProperty?.('health')
          hero.teachingFailure = this.checkpointCount ? '走到了田埂外。接信的拐角上方有一条小路，沿它上坡。' : '走到了田埂外。守卫在起点右边一格，先找他接信。'
        }
        this.failed = true
        this.world.goalManager.setGoalState('stay-safe', 'failure')
        hero.plansDisabled = true
        hero.setAction?.('idle')
        this.world.endWorld?.(false, 0.8, true)
      } else {
        const checkpoints = this.checkpoints || []
        const point = checkpoints[this.checkpointCount]
        if (point && Math.hypot(hero.pos.x - point[0], hero.pos.y - point[1]) < 2) {
          this.world.goalManager.setGoalState(`checkpoint-${++this.checkpointCount}`, 'success')
          hero.teachingCheckpointCount = this.checkpointCount
        }
        if (this.river?.mode === 'rescue') {
          this.updateRescue(hero)
          return hero.pos.x + hero.pos.y
        }
        const chargeReady = this.updateChargePlates(hero)
        if (this.river?.mode === 'winch') {
          this.updateDockDelivery(hero)
          return hero.pos.x + hero.pos.y
        }
        const riverReady = this.updateRiver(hero)
        const extraReady = riverReady && chargeReady && (!(this.switches || []).length || this.world.goalManager.getGoalState('press-switches') === 'success') && (!this.expectedSpeech || JSON.stringify(this.spoken || []) === JSON.stringify(this.expectedSpeech))
        const ready = (!this.strings || this.strings.ready()) && (!this.inventory || this.inventory.ready()) && (!this.adventure || this.adventure.ready()) && extraReady && this.checkpointCount === checkpoints.length && (this.noGems || this.world.goalManager.getGoalState('collect-parcels') === 'success') && (this.gates || []).every(g => g.locked || this.world.goalManager.getGoalState(`gate-${g.id}`) === 'success')
        if (ready && !hero.teachingExitReady) hero.teachingExitOpenedAt = this.world.age
        if (!ready) hero.teachingExitOpenedAt = -1
        hero.teachingExitReady = ready
        const atExit = this.exit && remaining < 1 && (Math.hypot(hero.pos.x - this.exit[0], hero.pos.y - this.exit[1]) < 2 ||
          (this.exitStyle === 'delivery' && Math.hypot(hero.pos.x - this.gates[0].at[0], hero.pos.y - this.gates[0].at[1]) < 2))
        if (!this.river && atExit && !ready && (!hero.teachingFailure || hero.teachingFailure.startsWith('出口尚未启动：'))) {
          if (this.exitStyle === 'post') hero.teachingFailure = ''
          else if (this.chargePlates?.length && !chargeReady) hero.teachingFailure = '出口尚未启动：还有石板没有点亮。回到暗着的石板上，停留1秒。'
          else if (this.inventory) {
            const pending = this.inventory.receivers.find(r => !r.delivered)
            const reason = !this.inventory.claimed ? '先打开补给箱，领取物品。' : pending ? `${pending.name}还需要 ${pending.amount} ${this.inventoryConfig.unit}${this.inventoryConfig.item}，走到它前面交付。` : `物品已交齐，但显示的剩余数量不对。每交出一块，把 remaining 减1再输出；应依次显示 ${(this.expectedSpeech || []).join('、')}。`
            hero.teachingFailure = '出口尚未启动：' + reason
          } else hero.teachingFailure = this.adventure ? '出口的封印还没有解除。查看左上角尚未完成的目标。' : '出口的封印还没有解除。看看有没有没亮的石板或遗落的宝石。'
        }
        const routeGate = this.gates?.[0]
        const routeHints = routeGate?.routeHints
        if (hero.plansAreFinished && routeHints && !this.failed) {
          // A rejected or distant call keeps its more specific response.
          if (!hero.teachingFailure || Object.values(routeHints).includes(hero.teachingFailure)) {
            hero.teachingFailure = routeGate.openedAt != null ? (atExit ? '' : routeHints.enter) : this.checkpointCount ? routeHints.announce : routeHints.approach
          }
        } else if (!this.river && hero.plansAreFinished && !ready && !this.failed) {
          const pendingItem = this.inventory?.receivers.find(r => !r.delivered)
          const nextSwitch = (this.switches || [])[this.pressedCount || 0]
          if (this.chargePlates?.length && !chargeReady) hero.teachingFailure = this.chargeState.occupied ? '' : '石板还没有全部点亮。每块都要走到上面停留1秒，再去出口。'
          else if (this.inventory && !this.inventory.claimed) hero.teachingFailure = '补给箱还没有打开。先领取物品，再完成交付。'
          else if (pendingItem) hero.teachingFailure = `还没有给${pendingItem.name}交齐物品。它需要 ${pendingItem.amount} ${this.inventoryConfig.unit}${this.inventoryConfig.item}；走到它前面再 give。`
          else if (nextSwitch) hero.teachingFailure = `程序执行完了，还有 ${this.switches.length - (this.pressedCount || 0)} 个开关没启动。下一块是 ${nextSwitch.number} 号；走到上面以后还需要 press。`
          else if (this.checkpointCount < checkpoints.length) hero.teachingFailure = `程序执行完了，只点亮 ${this.checkpointCount} / ${checkpoints.length} 块石板。出口还没有电；继续完成剩下的移动。`
          else if (!this.noGems && this.world.goalManager.getGoalState('collect-parcels') !== 'success') hero.teachingFailure = '宝石还在地图上，出口不会启动。取到宝石后再离开。'
        }
        if (this.chargePlates?.length && (chargeReady || this.chargeState.occupied) && (hero.teachingFailure?.startsWith('石板还没有全部点亮') || hero.teachingFailure?.startsWith('出口尚未启动：'))) hero.teachingFailure = ''
        if (ready && (hero.teachingFailure?.startsWith('出口的封印') || hero.teachingFailure?.startsWith('出口尚未启动：'))) hero.teachingFailure = ''
        if (this.exitStyle === 'post' && hero.plansAreFinished) {
          hero.teachingFailure = !this.checkpointCount ? '信还在守卫手里。向右一格找他接信。' : atExit ? '' : '信拿到了。从守卫面前的拐角向上走，鸽架在坡顶。'
        }
        if (['sack', 'lamps'].includes(this.river?.mode) && hero.plansAreFinished && !this.failed) {
          const mode = this.river.mode
          hero.teachingFailure = ready && atExit ? '' : mode === 'sack' ? '仓门在右边。绕到粮袋左侧，再向右推。' : TeachingInteractions.lampHint(this.chargeState)
        }
        if (ready && atExit && (!this.requireFinished || hero.plansAreFinished)) {
          if (this.learning && !this.learning.accept()) return
          if (this.exitDuration > 0) {
            // Let the grille finish opening, then play the departure before awarding success.
            hero.teachingExitStartedAt = Math.max(this.world.age, hero.teachingExitOpenedAt + 0.7)
            return this.updateDeparture(hero)
          }
          if (hero.teachingCompletedAt < 0) {
            hero.teachingCompletedAt = this.world.age
          }
          this.world.goalManager.setGoalState('reach-exit', 'success')
        }
        if (!this.safetyDone && ready && (!this.exit || this.world.goalManager.getGoalState('reach-exit') === 'success')) {
          this.safetyDone = true
          this.world.goalManager.setGoalState('stay-safe', 'success')
        }
      }
    }
    return hero.pos.x + hero.pos.y + (guard ? guard.pos.x : 0)
  }
}
// The engine evaluates this script and uses its final expression as the system class.
// eslint-disable-next-line no-unused-expressions
TeachingRules
