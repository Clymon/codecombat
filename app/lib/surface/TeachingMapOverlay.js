const { showGateBubble, drawGatehouse } = require('teaching/gate-view')
const { paintCountryside, drawTrailGrid } = require('teaching/countryside-view')
const { drawRiver } = require('teaching/river-view')
const { drawStrings } = require('teaching/string-view')
const { drawPostLetter, drawGrainConvoy } = require('teaching/post-letter-view')
const { tagPose } = require('teaching/tag-view')
// Read-only map annotations for our original local teaching levels.
// All positions use the native CodeCombat camera and replay world state.
const { cellsFor, drawGrid, HERO_SCALE } = require('teaching/grid-space')
const createjs = require('lib/createjs-parts')
const { visibleSpeech, MAX_VISIBLE } = require('teaching/speech-stack')
const { taskFeedback, drawTaskFeedback, routeMessage } = require('teaching/task-feedback')
const { drawChargePlates } = require('teaching/charge-view')
const { drawItems } = require('teaching/item-view')
const { drawDungeonDevices } = require('teaching/dungeon-devices')
const { drawAdventure } = require('teaching/adventure-view')
const { durations, exitPose } = require('teaching/exit-effects')
const { applyHeroFrame } = require('teaching/hero-animation')
const VillageDialogue = require('teaching/dialogue-view')
const MapInspector = require('teaching/map-inspector-view')
const LessonGame = require('teaching/lesson-game')
module.exports = class TeachingMapOverlay {
  constructor (surface, design) {
    this.surface = surface
    surface.zoomToHero = false
    this.design = design
    this.cells = cellsFor(design)
    this.outdoor = design.terrain === 'outdoor'
    const root = document.getElementById('level-view')
    root?.classList.add('local-teaching-level')
    if (!document.getElementById('teaching-layout-style')) {
      const style = document.createElement('style')
      style.id = 'teaching-layout-style'
      style.textContent = '#level-view.local-teaching-level{overflow:clip!important} #level-view.local-teaching-level #goals-view{top:52px!important;left:8px!important;transform:none!important;max-width:300px;font-size:14px}'
      document.head.appendChild(style)
    }
    if (root && design.world?.heroId === 'deepseek') this.dialogue = new VillageDialogue(root, design, surface, { autoIntro: false, autoEntry: true, story: true })

    if (root) {
      this.inspector = new MapInspector(root, design, surface, { dialogue: this.dialogue })
      this.lesson = new LessonGame(root, design, surface)
    }

    this.container = new createjs.Container()
    this.container.mouseEnabled = false
    this.container.mouseChildren = false
    // A cached canvas is supported by StageGL and sits between floor and walls/actors.
    // The normal canvas is always above the hero, so ground props must not live there.
    this.floorInk = new createjs.Shape()
    this.floorInk.mouseEnabled = false
    this.ink = new createjs.Shape()
    this.container.addChild(this.ink)
    // Only inscriptions carrying game data remain in the world; instructions live in the journal.
    this.labels = (design.inscriptions || []).map(label => {
      const box = new createjs.Shape()
      const text = new createjs.Text(label.text, 'bold 14px Georgia', '#e2cca0')
      text.textAlign = 'center'; text.textBaseline = 'middle'
      this.container.addChild(box, text)
      return { ...label, box, text }
    })
    this.switchNumbers = [...(design.switches || []), ...(design.decoySwitches || [])].map(sw => {
      const text = new createjs.Text(String(sw.number), 'bold 15px Georgia', '#d7c79f')
      text.textAlign = 'center'; text.textBaseline = 'middle'; this.container.addChild(text)
      return { sw, text }
    })
    this.gateReplies = (design.gates || []).map(gate => {
      const box = new createjs.Shape()
      const text = new createjs.Text('', 'bold 16px Arial', '#fff7df')
      text.textAlign = 'center'; text.textBaseline = 'middle'; text.lineWidth = 220; text.lineHeight = 22
      this.container.addChild(box, text)
      return { gate, box, text, shownMessages: new Set() }
    })
    this.message = new createjs.Text('', 'bold 16px Arial', '#ffe2d1')
    this.message.textAlign = 'center'
    this.container.addChild(this.message)
    this.speech = Array.from({ length: MAX_VISIBLE }, () => {
      const holder = new createjs.Container()
      const box = new createjs.Shape()
      const line = new createjs.Text('', 'bold 15px Arial', '#fff9e9')
      line.textAlign = 'center'
      line.textBaseline = 'middle'
      line.lineWidth = 220
      line.lineHeight = 19
      holder.addChild(box, line)
      holder.visible = false
      this.container.addChild(holder)
      return { holder, box, line }
    })
    this.adventureLabels = Array.from({ length: 24 }, () => {
      const text = new createjs.Text('', 'bold 14px Arial', '#fff0cf')
      text.textAlign = 'center'; text.visible = false; this.container.addChild(text); return text
    })
    surface.webGLStage.setClearColor(this.outdoor ? '#8fa464' : '#181613')
    surface.normalStage.addChild(this.container)
    this.onResize = () => {
      cancelAnimationFrame(this.resizeFrame)
      this.resizeFrame = requestAnimationFrame(() => { this.update(); surface.normalStage.update() })
    }
    window.addEventListener('resize', this.onResize)
  }

  update () {
    const { camera, world } = this.surface
    this.surface.zoomToHero = false
    if (this.lastWorld !== world || this.lastCanvasWidth !== camera.canvasWidth || this.lastCanvasHeight !== camera.canvasHeight) {
      this.lastWorld = world
      this.lastCanvasWidth = camera.canvasWidth
      this.lastCanvasHeight = camera.canvasHeight
      let width = (this.design.size[0] + 12) * (this.design.tutorial ? 1.32 : 1)
      let height = this.design.size[1] + 12
      if (this.outdoor && !this.design.river) {
        width = (this.design.index === 4 ? 50 : 61)
        height = (this.design.index === 4 ? 43 : 36)
      }
      const aspect = camera.canvasWidth * camera.y2x / camera.canvasHeight
      if (width / height > aspect) height = width / aspect
      else width = height * aspect
      const cx = this.outdoor && !this.design.river ? (this.design.index === 4 ? 23 : 30) : this.design.size[0] / 2 - (this.design.tutorial ? width * 0.12 : 0)
      const cy = this.outdoor && !this.design.river ? (this.design.index === 4 ? 21 : 17) : this.design.size[1] / 2
      camera.setBounds([{ x: cx - width / 2, y: cy - height / 2 }, { x: cx + width / 2, y: cy + height / 2 }])
      camera.zoomTo(camera.worldToSurface({ x: cx, y: cy }), camera.canvasWidth / (width * 10), 0)
    }
    const g = this.ink.graphics.clear()
    const hero = world.getThangByID('Hero Placeholder')
    this.dialogue?.update(hero, world)
    const feedback = taskFeedback(this.design, hero, world)
    this.message.text = routeMessage(this.design, hero?.teachingFailure, world, hero) || (feedback.showOnMap ? feedback.status : '')
    this.message.x = camera.canvasWidth / 2
    const normalCanvas = this.surface.normalCanvas?.[0]
    const canvasTop = normalCanvas?.getBoundingClientRect().top || 0
    this.message.lineWidth = Math.max(180, Math.min(1000, camera.canvasWidth - 70))
    this.message.lineHeight = 22
    this.message.y = Math.min(camera.canvasHeight, window.innerHeight - canvasTop) - 56
    this.updateSpeech(hero, world.age, camera)
    this.updateGateReplies(world, camera)
    for (const label of this.labels) {
      const p = camera.worldToCanvas(label); const w = label.text.getMeasuredWidth() + 18
      label.text.x = p.x; label.text.y = p.y
      label.box.graphics.clear().setStrokeStyle(2).beginStroke('#756953').beginFill('#39382f')
        .drawRect(p.x - w / 2, p.y - 12, w, 24).endFill().endStroke()
    }
    if (this.design.world?.heroId === 'deepseek') applyHeroFrame(this.surface.lankBoss.lanks['Hero Placeholder'], hero, world.age)
    this.updateDeparture(hero, world, camera)
    const floorGraphics = this.floorInk.graphics.clear()
    if (this.outdoor) drawTrailGrid(floorGraphics, this.cells, hero, camera)
    else drawGrid(floorGraphics, this.cells, hero, camera)
    if (this.design.sensor?.tag) {
      const pose = tagPose(hero, world.age)
      const opened = pose.opened
      for (const label of this.labels) if (['待拆封', '拆封中…', '已拆封', '已取签'].includes(label.text.text)) label.text.text = opened ? '已取签' : pose.opening ? '拆封中…' : '待拆封'
      const tag = this.design.sensor.tag; const p = camera.worldToCanvas({ x: tag.at[0], y: tag.at[1] }); const z = 10 * camera.zoom
      floorGraphics.setStrokeStyle(2).beginStroke('#3c2918').beginFill('#865531').drawRoundRect(p.x - 3.4 * z, p.y - 2.2 * z, 6.8 * z, 3.3 * z, 3).endFill().endStroke()
      floorGraphics.beginFill('#cba362').drawRect(p.x - 2.6 * z, p.y - 2.2 * z, 0.6 * z, 3.3 * z).drawRect(p.x + 2 * z, p.y - 2.2 * z, 0.6 * z, 3.3 * z).endFill()
      // Lid rises off the box; torn red seal halves move with it.
      const lift = pose.lid * 3.5 * z
      floorGraphics.beginFill('#30251d').drawRect(p.x - 2.8 * z, p.y - 2 * z, 5.6 * z, 1.1 * z).endFill()
      floorGraphics.setStrokeStyle(2).beginStroke('#54381f').beginFill('#b4854b').drawRect(p.x - 3.5 * z, p.y - 2.5 * z - lift, 7 * z, 1.5 * z).endFill().endStroke()
      floorGraphics.beginFill('#bc4540').drawRect(p.x - 0.45 * z, p.y - 2.5 * z - lift, 0.9 * z, 1.2 * z).drawRect(p.x - 0.45 * z, p.y - z, 0.9 * z, 1.5 * z).endFill()
      if (pose.paper > 0 && !(hero?.teachingExitStartedAt >= 0)) {
        const hand = camera.worldToCanvas(hero.pos)
        const transfer = pose.paper * pose.paper
        const x = p.x + (hand.x + 1.8 * z - p.x) * transfer
        const y = p.y - (2 + 2.8 * pose.paper) * z + ((hand.y - 3 * z) - (p.y - (2 + 2.8 * pose.paper) * z)) * transfer
        floorGraphics.beginFill('#f9e6b5').drawRect(x - 1.2 * z, y, 2.4 * z, 2 * z * pose.paper).endFill()
        floorGraphics.setStrokeStyle(2).beginStroke('#90714d').moveTo(x - 0.7 * z, y + 0.6 * z).lineTo(x + 0.7 * z, y + 0.6 * z).endStroke()
      }
      if (pose.opening && hero?.pos) {
        const hand = camera.worldToCanvas(hero.pos)
        const reach = Math.sin(Math.PI * Math.min(1, pose.progress / 0.65))
        floorGraphics.setStrokeStyle(Math.max(2, 0.3 * z)).beginStroke('#f3d7ba').moveTo(hand.x + z, hand.y - 3 * z).lineTo(hand.x + z, hand.y - (3 + 4 * reach) * z).endStroke()
        floorGraphics.setStrokeStyle(3).beginStroke('#f4d178').arc(p.x, p.y - 6 * z, z, -Math.PI / 2, -Math.PI / 2 + pose.progress * Math.PI * 2).endStroke()
      }
    }
    const post = this.design.index === 4 && this.design.exitStyle === 'post' && this.design.gates?.[0]
    if (post) feedback.target = null
    drawTaskFeedback(floorGraphics, g, this.design, hero, world, camera, feedback)
    if (post) drawPostLetter(floorGraphics, g, this.design, hero, world, camera)
    if (this.design.exitStyle === 'delivery') {
      const gate = this.design.gates[0]
      const pose = drawGatehouse(floorGraphics, gate, world.getThangByID(gate.id), hero, world, camera)
      const lank = this.surface.lankBoss.lanks[gate.id]
      if (lank?.sprite) {
        lank.sprite.alpha = pose.visible
        if (lank.healthBar) lank.healthBar.alpha = pose.visible
        for (const mark of Object.values(lank.marks || {})) mark.updateAlpha(pose.visible)
      }
      drawGrainConvoy(floorGraphics, g, this.design, hero, world, camera)
    }
    // The current cell replaces the large native circular selection marker.
    this.surface.lankBoss.selectionMark?.toggle(false)
    if (!this.design.river && this.design.adventure?.mode !== 'defend') drawDungeonDevices(floorGraphics, this.design, hero, world, camera, g)
    const idleRescue = this.design.river?.mode === 'rescue' && !this.surface.scrubbing &&
      (!this.surface.playing || this.surface.currentFrame >= world.frames.length - 1)
    const motionTime = idleRescue ? performance.now() / 1000 : world.age
    const labels = [...drawStrings(g, floorGraphics, this.design, hero, world, camera), ...(this.design.river ? drawRiver(floorGraphics, this.design, hero, world, camera, motionTime) : drawChargePlates(floorGraphics, g, this.design, hero, world, camera)), ...drawAdventure(g, floorGraphics, this.design, hero, world, camera, this.surface), ...drawItems(floorGraphics, g, this.design, hero, world, camera)]
    this.inspector?.update(hero, world, g, motionTime)
    this.adventureLabels.forEach((text, i) => { text.visible = !!labels[i]; if (labels[i]) Object.assign(text, labels[i]) })
    const stage = this.surface.webGLStage; const obstacles = this.surface.lankBoss.layerAdapters.Obstacle.container
    if (this.floorInk.parent !== stage) stage.addChildAt(this.floorInk, stage.getChildIndex(obstacles))
    if (this.outdoor) this.updateCountryside(stage, camera)
    this.floorInk.scaleX = camera.canvasScaleFactorX
    this.floorInk.scaleY = camera.canvasScaleFactorY
    const width = Math.ceil(camera.canvasWidth); const height = Math.ceil(camera.canvasHeight)
    if (this.floorWidth !== width || this.floorHeight !== height) {
      this.floorInk.cache(0, 0, width, height)
      this.floorWidth = width; this.floorHeight = height
    } else this.floorInk.updateCache()
    for (const { sw, text } of this.switchNumbers) {
      const p = camera.worldToCanvas({ x: sw.at[0], y: sw.at[1] })
      text.x = p.x; text.y = p.y + 3
    }
    const patrol = this.design.guard
    const guard = patrol && world.getThangByID(patrol.id)
    if (!guard || !guard.pos) return
    const p = camera.worldToCanvas(guard.pos)
    const ground = camera.worldToCanvas({ x: guard.pos.x, y: guard.pos.y })
    const rx = patrol.radius * 10 * camera.zoom
    const ry = rx * camera.y2x
    g.setStrokeStyle(2).beginStroke('#ff786a').beginFill('rgba(242,77,59,0.15)')
      .drawEllipse(ground.x - rx, ground.y - ry, rx * 2, ry * 2).endFill().endStroke()
    // The patrol is visible through its movement and danger radius, not a drawn solution path.
    g.beginFill('#ff786a').drawCircle(p.x, p.y - 32, 4)
  }

  playbackRate () {
    if (!this.outdoor) return 1
    const world = this.surface.world
    const hero = world.getThangByID('Hero Placeholder')
    const recent = (stamp, duration) => stamp > 0 && world.age >= stamp && world.age < stamp + duration
    if (this.design.index === 4) {
      if (recent(hero?.teachingLetterAt, 0.55) || recent(hero?.teachingCompletedAt, 1)) return 0.35
    } else if (this.design.index === 5) {
      const guard = world.getThangByID(this.design.gates[0].id)
      if (guard?.teachingGateStatus === 'opening' || recent(hero?.teachingExitStartedAt, durations.delivery)) return 0.55
    }
    return 1
  }

  updateCountryside (stage, camera) {
    const { canvasWidth, canvasHeight } = camera
    if (!canvasWidth || !canvasHeight) return
    const origin = camera.worldToCanvas({ x: 0, y: 0 })
    const projection = [canvasWidth, canvasHeight, camera.zoom, origin.x, origin.y].join('/')
    if (this.outdoorProjection !== projection) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.min(canvasWidth, 520)
      canvas.height = Math.max(1, Math.round(canvasHeight * canvas.width / canvasWidth))
      paintCountryside(canvas, this.design, this.cells, camera)
      if (this.countryside) {
        stage.releaseTexture?.(this.countryside.image)
        this.countryside.image = canvas
      } else {
        this.countryside = new createjs.Bitmap(canvas)
        this.countryside.mouseEnabled = false
        stage.addChildAt(this.countryside, stage.getChildIndex(this.floorInk))
      }
      this.outdoorProjection = projection
    }
    this.countryside.scaleX = camera.canvasScaleFactorX * canvasWidth / this.countryside.image.width
    this.countryside.scaleY = camera.canvasScaleFactorY * canvasHeight / this.countryside.image.height
  }

  destroy () {
    if (this.countryside) {
      this.surface.webGLStage.releaseTexture?.(this.countryside.image)
      this.countryside.parent?.removeChild(this.countryside)
    }
    window.removeEventListener('resize', this.onResize)
    cancelAnimationFrame(this.resizeFrame)
    this.lesson?.destroy()
    this.inspector?.destroy()
    this.dialogue?.destroy()
  }

  updateDeparture (hero, world, camera) {
    const lank = this.surface.lankBoss.lanks['Hero Placeholder']
    if (!lank?.sprite || !hero?.pos) return
    const pose = exitPose(this.design, hero.teachingExitStartedAt, world.age)
    if (!pose.active && !this.departureWasActive) return
    // Reset from the replay frame each tick; replaying backwards restores the whole hero.
    lank.lastPos = null
    lank.updatePosition(); lank.updateScale(true); lank.updateAlpha()
    const anchor = lank.getWorldPosition(); const from = camera.worldToSurface(anchor)
    const to = camera.worldToSurface({ x: anchor.x + pose.dx, y: anchor.y + pose.dy, z: anchor.z - pose.sink })
    lank.sprite.x += to.x - from.x; lank.sprite.y += to.y - from.y
    lank.sprite.scaleX *= pose.scale; lank.sprite.scaleY *= pose.scale; lank.sprite.alpha *= pose.alpha
    for (const mark of Object.values(lank.marks || {})) mark.updateAlpha((hero.alpha ?? 1) * pose.alpha)
    for (const mark of [this.surface.lankBoss.selectionMark, this.surface.lankBoss.targetMark]) if (mark?.lank === lank) mark.updateAlpha(pose.active ? 0 : 1)
    if (lank.healthBar) lank.healthBar.alpha = pose.active ? 0 : (hero.alpha ?? 1)
    this.departureWasActive = pose.active
  }

  updateGateReplies (world, camera) {
    for (const reply of this.gateReplies) {
      const guard = world.getThangByID(reply.gate.id)
      const state = guard?.teachingGateStatus || 'waiting'
      const open = state === 'open'
      const message = guard?.teachingGateMessage || ''
      let visible = !!message && !!guard?.pos
      if (this.design.exitStyle === 'delivery') {
        visible = this.dialogue?.ready && showGateBubble(reply, world, message, guard?.teachingGateMessageAt, performance.now()) && visible
      }
      reply.text.visible = reply.box.visible = visible
      if (!visible) continue
      const p = camera.worldToCanvas(guard.pos)
      const width = 238; const height = 58; const left = Math.max(8, Math.min(p.x + 18, camera.canvasWidth - width - 12)); const top = Math.max(12, p.y - Math.max(132, 105 * camera.zoom + 68))
      const lines = message.split('\n').flatMap(part => Array.from(part).reduce((rows, char, i) => { if (!rows.length || (rows[rows.length - 1].length >= 13 && !/[，。！？、；：）]/.test(char))) rows.push(''); rows[rows.length - 1] += char; return rows }, []))
      reply.text.text = lines.join('\n'); reply.text.x = left + width / 2; reply.text.y = top + (height - (lines.length - 1) * 22) / 2
      const color = open || state === 'opening' ? '#a2edbb' : state === 'waiting' ? '#efd296' : '#ffae9d'
      reply.box.graphics.clear().setStrokeStyle(2).beginStroke(color).beginFill('rgba(25,40,48,0.96)')
        .moveTo(left + 9, top).lineTo(left + width - 9, top).quadraticCurveTo(left + width, top, left + width, top + 9)
        .lineTo(left + width, top + height - 9).quadraticCurveTo(left + width, top + height, left + width - 9, top + height)
        .lineTo(left + 34, top + height).lineTo(left + 15, top + height + 11).lineTo(left + 18, top + height)
        .lineTo(left + 9, top + height).quadraticCurveTo(left, top + height, left, top + height - 9)
        .lineTo(left, top + 9).quadraticCurveTo(left, top, left + 9, top).closePath()
    }
  }

  updateSpeech (hero, age, camera) {
    const { world, currentFrame } = this.surface
    const atEnd = currentFrame >= (world?.frames?.length || 1) - 1
    if (atEnd) {
      if (this.endWorld !== world || this.endFrame !== currentFrame || !this.endAt) {
        this.endWorld = world
        this.endFrame = currentFrame
        this.endAt = Date.now()
      }
      age += (Date.now() - this.endAt) / 1000
    } else {
      this.endAt = null
    }
    const messages = visibleSpeech(hero?.teachingSpeechLog, age)
    for (const speech of this.speech) speech.holder.visible = false
    if (!messages.length || !hero?.pos) return
    const p = camera.worldToCanvas(hero.pos)
    const canvas = this.surface.normalCanvas?.[0]
    const rect = canvas?.getBoundingClientRect()
    const visibleBottom = rect ? Math.min(camera.canvasHeight, window.innerHeight - rect.top) : camera.canvasHeight
    const heights = messages.map(item => {
      const codePoints = Array.from(item.text)
      return codePoints.length > 48 ? `${codePoints.slice(0, 47).join('')}…` : item.text
    })
    const bubbleHeight = 47
    // The complete stack stays above the hero's head, including each short tip.
    const bottom = Math.min(p.y - Math.max(80, 280 * HERO_SCALE * camera.zoom + 16), visibleBottom - 12)
    const left = p.x + 20
    messages.forEach((item, index) => {
      const speech = this.speech[index]
      const y = bottom - (messages.length - index - 0.5) * bubbleHeight
      speech.holder.visible = true
      speech.holder.alpha = item.alpha
      speech.holder.x = left
      speech.holder.y = y
      speech.line.text = heights[index]
      const width = Math.max(94, Math.min(252, speech.line.getMeasuredWidth() + 28))
      speech.line.x = width / 2
      speech.line.y = 0
      // One continuous outline leaves no seam across the base of the tip.
      speech.box.graphics.clear().setStrokeStyle(2)
        .beginStroke(index === messages.length - 1 ? '#ffe69b' : '#b9d7e7')
        .beginFill('rgba(23,35,45,0.94)')
        .moveTo(9, -21).lineTo(width - 9, -21)
        .quadraticCurveTo(width, -21, width, -12)
        .lineTo(width, 12).quadraticCurveTo(width, 21, width - 9, 21)
        .lineTo(34, 21).lineTo(15, 32).lineTo(18, 21)
        .lineTo(9, 21).quadraticCurveTo(0, 21, 0, 12)
        .lineTo(0, -12).quadraticCurveTo(0, -21, 9, -21)
        .closePath()
    })
  }
}
