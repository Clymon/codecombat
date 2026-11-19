const { actionCue } = require('./action-cue')
const atlas = require('./assets/characters/deepseek-actions-v1.json')
const clamp = (v, low, high) => Math.max(low, Math.min(v, Math.max(low, high)))

function placeDemo (hero, target, bounds, width, height, avoid = []) {
  const obstacles = [hero, target].filter(Boolean).map(p => ({ left: p.x - 28, right: p.x + 28, top: p.y - 68, bottom: p.y + 20 })).concat(avoid)
  const candidates = [[hero.x + 42, hero.y - height - 24], [hero.x - width - 42, hero.y - height - 24], [hero.x + 42, hero.y + 26], [hero.x - width - 42, hero.y + 26], [bounds.left + 8, bounds.top + 8], [bounds.right - width - 8, bounds.top + 8]]
  return candidates.map(([x, y]) => {
    const left = clamp(x, bounds.left + 8, bounds.right - width - 8); const top = clamp(y, bounds.top + 8, bounds.bottom - height - 8)
    const overlap = obstacles.reduce((sum, r) => sum + Math.max(0, Math.min(left + width, r.right) - Math.max(left, r.left)) * Math.max(0, Math.min(top + height, r.bottom) - Math.max(top, r.top)), 0)
    return { left, top, score: overlap * 100 + Math.hypot(left + width / 2 - hero.x, top + height / 2 - hero.y) }
  }).sort((a, b) => a.score - b.score)[0]
}

class ActionDemo {
  constructor (root, design, surface, showCommands, context = {}) {
    this.root = root; this.design = design; this.surface = surface; this.context = context
    this.playback = 'idle'; this.elapsed = 0; this.clipDuration = 5800
    this.seenKey = `action-demo-v1:${design.slug || design.index}:${design.scenarioIndex || 0}`
    try { this.consumed = window.sessionStorage.getItem(this.seenKey) === 'seen' } catch (_) {}
    if (!document.getElementById('action-demo-style')) {
      const style = document.createElement('style'); style.id = 'action-demo-style'
      style.textContent = '.action-demo{position:fixed;z-index:14;box-sizing:border-box;width:268px;padding:10px 12px;background:#183139f5;border:2px solid #d6c285;border-radius:16px;color:#fff2cd;box-shadow:0 8px 25px #0008;font:14px/1.45 Arial,sans-serif}.action-demo[hidden],.action-cue-target[hidden],.action-demo-tail[hidden]{display:none!important}.action-demo header{display:flex;align-items:center;justify-content:space-between;gap:8px}.action-demo header strong{font-size:15px;color:#ffe29a}.action-demo button{color:#dbf4ed;background:#274951;border:1px solid #83b9aa;border-radius:5px;padding:3px 7px;font-size:12px}.action-demo canvas{display:block;width:100%;height:104px;background:#12282e;border-radius:8px;margin-top:7px}.action-demo p{font-size:15px;margin:7px 0}.action-demo footer{display:flex;justify-content:space-between;align-items:center;gap:8px}.action-demo footer span{font-size:11px;color:#b9cfbf}.action-cue-target{position:fixed;z-index:13;pointer-events:none;width:58px;height:28px;border:3px solid #ffe59c;border-radius:50%;box-shadow:0 0 0 5px #84ddc744,0 0 18px #ffe59c88;transform:translate(-50%,-50%)}.action-cue-target span{position:absolute;left:10px;top:-41px;font-size:30px;line-height:32px;filter:drop-shadow(0 2px 2px #000)}.action-demo-tail{position:fixed;z-index:13;pointer-events:none;width:16px;height:16px;background:#183139;border:2px solid #d6c285;transform:rotate(45deg)}'
      document.head.append(style)
    }
    this.shell = document.createElement('section'); this.shell.className = 'action-demo'; this.shell.hidden = true; this.shell.setAttribute('aria-label', '下一步动作示范'); this.shell.setAttribute('role', 'region')
    this.shell.innerHTML = '<header><strong>下一步 · 动作示范</strong><button type="button" class="action-demo-close" aria-label="关闭动作示范">收起</button></header><canvas width="480" height="272" aria-label="独立动作示意，不是现场回放"></canvas><p class="action-demo-caption"></p><div class="action-demo-transport"><button type="button" class="action-demo-play">播放</button><button type="button" class="action-demo-replay">重播</button><span class="action-demo-phase">准备</span></div><progress class="action-demo-progress" max="4200" value="0" aria-label="演示播放进度"></progress><button type="button" class="action-demo-intro" hidden>重看入场演示</button><footer><span>由你写代码执行</span><button type="button" class="action-demo-commands">查看命令</button></footer>'
    this.marker = document.createElement('div'); this.marker.className = 'action-cue-target'; this.marker.hidden = true; this.marker.setAttribute('aria-hidden', 'true'); this.marker.innerHTML = '<span>👇</span>'
    this.tail = document.createElement('div'); this.tail.className = 'action-demo-tail'; this.tail.hidden = true; this.tail.setAttribute('aria-hidden', 'true')
    root.append(this.tail, this.marker)
    ;(context.host || root).append(this.shell)
    if (context.host) { this.shell.classList.add('action-demo-embedded'); this.shell.querySelector('header').hidden = true }
    const extraStyle = document.createElement('style'); extraStyle.textContent = '.action-demo-transport{display:flex;align-items:center;gap:8px;margin-top:8px}.action-demo-phase{margin-left:auto;color:#ffe29a}.action-demo-progress{width:100%;height:6px;display:block;margin:8px 0}.action-demo-embedded{position:static;width:100%!important;padding:0;border:0;box-shadow:none;background:none}.action-demo-embedded canvas{height:170px}.action-demo-embedded[hidden]{display:none!important}.action-demo-embedded [hidden]{display:none!important}.action-demo-intro{margin:8px 0}.action-demo-embedded footer{margin-top:8px}'
    this.extraStyle = extraStyle; document.head.append(extraStyle)
    this.canvas = this.shell.querySelector('canvas')
    this.shell.querySelector('.action-demo-close').onclick = () => this.context.onDismiss ? this.context.onDismiss() : this.close()
    this.shell.querySelector('.action-demo-play').onclick = () => this.playback === 'playing' ? this.pause() : this.play()
    this.shell.querySelector('.action-demo-replay').onclick = () => this.play(true)
    this.shell.querySelector('.action-demo-intro').onclick = () => { this.previewingIntro = true; this.setCue(this.introCue()); this.play(true); this.layout() }
    this.shell.querySelector('.action-demo-commands').onclick = () => { this.close(); showCommands(this.cue?.helpObjectId || this.cue?.objectId || 'progress') }
    this.onKey = e => { if (e.key === 'Escape' && !this.shell.hidden) { this.dismiss(); e.stopPropagation() } }
    this.shell.addEventListener('keydown', this.onKey)
    this.image = new window.Image(); this.image.onload = () => { if (!this.shell.hidden) this.draw(this.elapsed) }; this.image.src = '/teaching/assets/characters/' + atlas.image
    this.motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    this.onMotion = () => { if (this.motion.matches) this.pause() }
    this.motion?.addEventListener?.('change', this.onMotion)
    this.onVisibility = () => { if (document.hidden) this.dismiss() }
    document.addEventListener('visibilitychange', this.onVisibility)
    this.onResize = () => this.layout(); window.addEventListener('resize', this.onResize)
  }

  remember () { this.consumed = true; try { window.sessionStorage.setItem(this.seenKey, 'seen') } catch (_) {} }
  interrupt () { this.remember(); this.close() }
  blocked () {
    return document.hidden || document.body.classList.contains('deepseek-guiding') || this.context.dialogue?.introPending || [...this.root.querySelectorAll('.village-dialogue,.deepseek-guide')].some(el => !el.hidden && window.getComputedStyle(el).display !== 'none')
  }

  update (hero, world, ready) {
    this.hero = hero; this.world = world; this.ready = ready
    if (this.consumed && this.shell.hidden) return
    if (!ready || !hero?.pos || this.blocked()) { this.quietAt = null; this.dismiss(); return }
    if (!this.consumed) {
      if (this.quietAt == null) this.quietAt = Date.now()
      if (Date.now() - this.quietAt > 800) this.open(true)
    }
    if (this.shell.hidden) return
    if (Date.now() - (this.updatedAt || 0) < 100) return
    this.updatedAt = Date.now()
    if (!this.previewingIntro) this.setCue(actionCue(this.design, hero, world))
    this.layout()
  }

  open (automatic = false) {
    if (!this.ready || this.blocked()) return false
    const cue = actionCue(this.design, this.hero, this.world)
    if (!cue) return false
    this.remember(); this.close(); this.previewingIntro = false; this.shell.hidden = false
    this.context.onOpen?.(); this.setCue(cue); this.layout()
    if (this.isAnimated() && !this.motion?.matches) this.play(true)
    if (automatic) this.dismissTimer = setTimeout(() => this.context.onDismiss ? this.context.onDismiss() : this.close(), 9000)
    return true
  }

  isAnimated () { return this.cue && !['look', 'submit'].includes(this.cue.kind) }

  introCue () {
    return actionCue(this.design, { pos: { x: this.design.start[0], y: this.design.start[1] }, health: 100, teachingExitStartedAt: -1, teachingCompletedAt: -1 }, { age: 0, getThangByID: () => null })
  }

  setCue (cue) {
    const identity = [cue.stage, cue.direction, cue.objectId, this.previewingIntro].join(':')
    const changed = identity !== this.clipKey
    this.cue = cue
    if (changed) { this.pause(); this.clipKey = identity; this.elapsed = 0; this.clipSeconds = cue.seconds; this.actionDuration = cue.kind === 'wait' ? Math.max(300, (cue.seconds || 1) * 1000) : 2900; this.clipDuration = this.actionDuration + 2900; this.playback = 'idle' }
    this.shell.dataset.action = cue.kind; this.shell.dataset.stage = cue.stage
    this.shell.querySelector('.action-demo-caption').textContent = (this.previewingIntro ? '入场动作回顾：' : '') + cue.caption
    const animated = this.isAnimated()
    this.canvas.hidden = !animated
    this.shell.querySelector('.action-demo-transport').hidden = !animated
    this.shell.querySelector('.action-demo-progress').hidden = !animated
    this.shell.querySelector('.action-demo-intro').hidden = cue.kind !== 'submit' || ['look', 'submit'].includes(this.introCue()?.kind)
    this.shell.querySelector('header strong').textContent = animated ? '动作演示' : cue.kind === 'submit' ? '本关已完成' : '观察现场'
    if (changed && !this.shell.hidden && animated && !this.motion?.matches) this.play(true)
    else this.draw(this.elapsed)
    this.renderPlayback()
  }

  play (restart = false) {
    if (!this.isAnimated() || this.shell.hidden) return
    this.cancelFrame(); clearTimeout(this.dismissTimer)
    if (restart || this.playback === 'ended') this.elapsed = 0
    this.playback = 'playing'; this.startedAt = Date.now() - this.elapsed; this.animate()
  }

  pause () {
    clearTimeout(this.dismissTimer)
    if (this.playback === 'playing') this.elapsed = Math.min(this.clipDuration, Date.now() - this.startedAt)
    this.cancelFrame(); this.playback = this.elapsed >= this.clipDuration ? 'ended' : 'paused'; this.renderPlayback()
  }

  renderPlayback () {
    if (!this.shell) return
    this.shell.dataset.playback = this.playback
    this.shell.querySelector('.action-demo-play').textContent = this.playback === 'playing' ? '暂停' : this.playback === 'ended' ? '再播放' : '播放'
    this.shell.querySelector('.action-demo-progress').max = this.clipDuration
    this.shell.querySelector('.action-demo-progress').value = this.elapsed
    this.shell.querySelector('.action-demo-phase').textContent = this.elapsed < 700 ? '① 准备' : this.elapsed < 700 + this.actionDuration ? '② 行动' : '③ 结果'
  }

  layout () {
    if (this.shell.hidden || !this.cue) return
    const rect = this.surface.normalCanvas?.[0]?.getBoundingClientRect(); const camera = this.surface.camera
    if (!rect?.width || !camera?.canvasWidth) return
    const point = at => { const p = camera.worldToCanvas({ x: at[0], y: at[1] }); return { x: rect.left + p.x * rect.width / camera.canvasWidth, y: rect.top + p.y * rect.height / camera.canvasHeight } }
    const hero = point(this.cue.from); const target = this.cue.targetAt && point(this.cue.targetAt)
    const playback = document.getElementById('playback-view')?.getBoundingClientRect()
    const bounds = { left: Math.max(0, rect.left), top: Math.max(0, rect.top), right: Math.min(window.innerWidth, rect.right), bottom: Math.min(window.innerHeight, rect.bottom, playback?.height ? playback.top : Infinity) }
    const editor = this.root.querySelector('#code-area')?.getBoundingClientRect()
    if (editor?.width && editor.left > bounds.left) bounds.right = Math.min(bounds.right, editor.left)
    const container = this.context.container || this.shell
    container.style.width = `${Math.min(360, Math.max(180, bounds.right - bounds.left - 16))}px`
    container.style.maxHeight = `${Math.max(180, bounds.bottom - bounds.top - 16)}px`
    const box = this.context.container || this.shell
    const shellRect = box.getBoundingClientRect(); const width = shellRect.width || 340; const height = shellRect.height || 330
    const avoid = ['#goals-view', '.ds-guide-toggle', '#cast-button-view', '.lesson-cabin-call', '.lesson-game-status', '.lesson-hint'].map(s => this.root.querySelector(s)?.getBoundingClientRect()).filter(r => r?.width)
    const position = placeDemo(hero, target, bounds, width, height, avoid)
    box.style.left = `${position.left}px`; box.style.top = `${position.top}px`
    this.marker.hidden = !target || target.x < bounds.left + 30 || target.x > bounds.right - 30 || target.y < bounds.top + 45 || target.y > bounds.bottom - 16
    if (target) { this.marker.style.left = `${target.x}px`; this.marker.style.top = `${target.y}px` }
    const x = clamp(hero.x, position.left + 20, position.left + width - 20)
    const bottom = position.top + height
    this.tail.hidden = !!this.context.host || hero.y < bottom || hero.y - bottom > 100
    this.tail.style.left = `${x - 8}px`; this.tail.style.top = `${bottom - 10}px`
  }

  draw (elapsed) {
    const ctx = this.canvas.getContext('2d'); if (!ctx || !this.cue) return
    const { kind, direction } = this.cue; const seconds = this.clipSeconds
    const t = Math.max(0, Math.min(1, (elapsed - 700) / this.actionDuration))
    ctx.clearRect(0, 0, 480, 272); ctx.save(); ctx.scale(2, 2)
    ctx.strokeStyle = '#658579'; ctx.lineWidth = 1
    const vertical = ['back', 'fore'].includes(direction)
    if (kind === 'move' && vertical) {
      for (let i = 0; i < 2; i++) ctx.strokeRect(78, 39 + i * 50, 84, 44)
      ctx.fillStyle = '#a5c7b5'; ctx.font = '11px Arial'; ctx.fillText(direction === 'back' ? '终点' : '起点', 170, 64); ctx.fillText(direction === 'back' ? '起点' : '终点', 170, 114)
    } else if (kind === 'move') {
      for (let i = 0; i < 2; i++) ctx.strokeRect(29 + i * 90, 64, 86, 22)
      ctx.fillStyle = '#a5c7b5'; ctx.font = '11px Arial'; ctx.fillText(direction === 'left' ? '终点' : '起点', 58, 99); ctx.fillText(direction === 'left' ? '起点' : '终点', 148, 99)
      if (this.design.exitStyle === 'post' && direction === 'right') {
        ctx.fillStyle = '#8f3936'; ctx.fillRect(214, 52, 17, 30); ctx.beginPath(); ctx.arc(222, 44, 9, 0, Math.PI * 2); ctx.fill()
        ctx.strokeStyle = '#e0b471'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(211, 40); ctx.lineTo(211, 83); ctx.stroke()
      }
    } else for (let i = 0; i < 3; i++) ctx.strokeRect(51 + i * 48, 64, 46, 22)
    const vector = kind === 'move' ? ({ right: [90, 0], left: [-90, 0], back: [0, -50], fore: [0, 50] }[direction]) : [0, 0]
    const x = kind === 'move' && vertical ? 120 : kind === 'move' && direction === 'left' ? 162 : 72
    const y = kind === 'move' && vertical ? (direction === 'back' ? 108 : 58) : 67
    if (kind === 'move') {
      ctx.strokeStyle = '#ffe28d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x + vector[0], y + vector[1] + 8, 20, 8, 0, 0, Math.PI * 2); ctx.stroke()
      ctx.fillStyle = '#ffe8ad'; ctx.font = '12px Arial'; ctx.fillText(this.design.index === 4 ? direction === 'back' ? '带信上坡放飞信鸽' : this.cue.objectId === 'perch' ? '带信沿土路向右走' : '到守卫跟前拿信' : t === 1 ? '停在这里' : '走一格', 82, 17)
    }
    if (kind === 'open' || kind === 'take') {
      ctx.fillStyle = '#9f6c39'; ctx.fillRect(139, 54, 41, 28)
      ctx.save(); ctx.translate(139, 54); ctx.rotate(-0.7 * t); ctx.fillStyle = '#d2a55f'; ctx.fillRect(0, -6, 42, 7); ctx.restore()
      ctx.fillStyle = '#f5e3ac'; ctx.fillRect(151, 50 - t * 20, 12, 18)
    } else if (kind === 'wait') {
      ctx.strokeStyle = '#4b6860'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(160, 48, 24, 0, Math.PI * 2); ctx.stroke()
      const fraction = t
      ctx.strokeStyle = '#ffe399'; ctx.beginPath(); ctx.arc(160, 48, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fraction); ctx.stroke()
      ctx.fillStyle = '#ffe8ad'; ctx.font = '13px Arial'; ctx.fillText(seconds == null ? '等候' : seconds + ' 秒', 143, 53)
    } else if (kind === 'read') {
      const px = 144 - t * 26; const py = 57 - t * 22; const width = 12 + t * 43
      ctx.fillStyle = '#f4dfa5'; ctx.fillRect(px, py, width, 30)
      ctx.strokeStyle = '#8c6839'; ctx.strokeRect(px, py, width, 30)
      ctx.fillStyle = '#644a2e'; ctx.font = '14px Arial'; ctx.fillText('文 字', px + 5, py + 20)
    } else if (kind === 'say') {
      ctx.fillStyle = '#718b87'; ctx.fillRect(179, 51, 18, 32); ctx.beginPath(); ctx.arc(188, 44, 10, 0, Math.PI * 2); ctx.fill()
      ctx.globalAlpha = Math.min(1, t * 3); ctx.fillStyle = '#f6e3ac'; ctx.fillRect(98, 12 - t * 4, 67, 29)
      ctx.beginPath(); ctx.moveTo(107, 39 - t * 4); ctx.lineTo(96, 48); ctx.lineTo(119, 39 - t * 4); ctx.fill()
      ctx.fillStyle = '#36504b'; ctx.font = 'bold 17px Arial'; ctx.fillText('…', 120, 29 - t * 4); ctx.globalAlpha = 1
    } else if (kind === 'press') {
      const drop = t * 6
      ctx.fillStyle = '#487f72'; ctx.fillRect(63, 72, 49, 13)
      ctx.fillStyle = t > 0.5 ? '#b4f2c4' : '#b6a77a'; ctx.fillRect(61, 66 + drop, 53, 8)
      ctx.strokeStyle = t > 0.5 ? '#b4f2c4' : '#506a60'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(114, 77); ctx.lineTo(177, 77); ctx.stroke()
      ctx.fillStyle = t > 0.5 ? '#e0ffb8' : '#40564f'; ctx.beginPath(); ctx.arc(183, 74, 9, 0, Math.PI * 2); ctx.fill()
    } else if (kind === 'give') {
      ctx.fillStyle = '#68837d'; ctx.fillRect(166, 54, 40, 29); ctx.fillStyle = '#1c3338'; ctx.fillRect(170, 54, 32, 9)
      for (let i = 0; i < 3; i++) {
        const u = Math.max(0, Math.min(1, t * 1.4 - i * 0.16))
        ctx.fillStyle = '#b4eed6'; ctx.fillRect(103 + u * 74, 58 - Math.sin(u * Math.PI) * 24 + i * 3, 8, 10)
      }
    } else if (kind !== 'move') {
      ctx.fillStyle = '#ecd9a7'; ctx.fillRect(128, 24, 80, 36)
      ctx.fillStyle = '#19363a'; ctx.font = 'bold 14px Arial'; ctx.fillText(kind === 'submit' ? '提交 ✓' : '观察 ?', 138, 47)
    }
    const animation = atlas.animations['move_' + (direction || 'right')]
    const frame = animation.rasterFrames[kind === 'move' && t > 0 && t < 1 ? Math.floor(elapsed / 125) % 4 : 0]
    if (this.image.complete && this.image.naturalWidth) ctx.drawImage(this.image, frame[0], frame[1], frame[2], frame[3], x + vector[0] * t - 40, y + vector[1] * t - 70 + (kind === 'press' ? t * 6 : 0), 80, 80)
    if (kind === 'move' && this.design.index === 4) {
      const handoff = Math.min(1, Math.max(0, (elapsed - 700 - this.actionDuration) / 1200))
      let letterX = 205 - handoff * 34
      let letterY = 54 - 7 * Math.sin(handoff * Math.PI)
      if (direction === 'back') {
        const birdX = 146 + handoff * 60; const birdY = 44 - handoff * 31
        ctx.fillStyle = '#956940'; ctx.fillRect(144, 49, 5, 20); ctx.fillRect(135, 48, 23, 3)
        ctx.strokeStyle = '#f4e9d6'; ctx.lineWidth = 3
        ctx.beginPath(); ctx.ellipse(birdX, birdY, 7, 4, -0.2, 0, Math.PI * 2); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(birdX - 4, birdY); ctx.lineTo(birdX - 10, birdY - 4 - 5 * Math.abs(Math.sin(handoff * Math.PI * 4))); ctx.stroke()
        const handX = x + vector[0] * t + 12; const handY = y + vector[1] * t - 10
        letterX = handX + (birdX - handX) * handoff
        letterY = handY + (birdY + 6 - handY) * handoff
      } else if (this.cue.objectId === 'perch') {
        letterX = x + vector[0] * t + 12; letterY = y - 10
      }
      ctx.fillStyle = '#f3d69b'; ctx.fillRect(letterX - 6, letterY - 4, 12, 8)
      ctx.fillStyle = '#ad4838'; ctx.fillRect(letterX - 2, letterY - 1, 4, 3)
    }
    ctx.restore()
  }

  animate () {
    if (this.playback !== 'playing' || this.shell.hidden || document.hidden) return
    this.elapsed = Math.min(this.clipDuration, Date.now() - this.startedAt)
    this.draw(this.elapsed); this.renderPlayback()
    if (this.elapsed >= this.clipDuration) { this.playback = 'ended'; this.renderPlayback(); this.frame = null; return }
    this.frame = window.requestAnimationFrame?.(() => this.animate())
  }

  cancelFrame () { if (this.frame != null) window.cancelAnimationFrame?.(this.frame); this.frame = null }

  dismiss () { this.context.onDismiss ? this.context.onDismiss() : this.close() }

  close () { clearTimeout(this.dismissTimer); this.pause(); this.shell.hidden = true; this.marker.hidden = true; this.tail.hidden = true }
  destroy () {
    this.close(); this.image.onload = null; this.motion?.removeEventListener?.('change', this.onMotion)
    document.removeEventListener('visibilitychange', this.onVisibility); window.removeEventListener('resize', this.onResize); this.shell.removeEventListener('keydown', this.onKey)
    this.shell.remove(); this.marker.remove(); this.tail.remove(); this.extraStyle.remove()
  }
}
module.exports = { ActionDemo, placeDemo }
