const { nextStepHint } = require('./next-step-hint')
const { villageLesson, mapObjects, describeObject, hitMap, objectPoint, inspectionGlint } = require('./map-inspection')
const { actionAt } = require('./arrival-hint')
const { drawCorners, drawCellCorners } = require('./grid-space')
function markObject (g, object, camera, color) {
  if (!object.offset) return drawCellCorners(g, object.at, camera, color)
  // The cutaway contains small moving parts within one ground tile.
  const p = objectPoint(object, camera); const r = Math.max(6, 15 * camera.zoom)
  drawCorners(g, p.x, p.y, r, r, color)
}
module.exports = class MapInspector {
  constructor (root, design, surface, context = {}) {
    this.root = root; this.design = { ...design, walls: surface.options?.level?.get('systems')?.find(s => s.original === 'facadecccc00000000000001')?.config?.walls || design.walls || [] }; this.surface = surface; this.context = context
    this.glints = new Map()
    this.glintLayer = document.createElement('div')
    this.glintLayer.className = 'map-inspection-glints'
    this.glintLayer.setAttribute('aria-hidden', 'true')
    surface.normalCanvas?.[0]?.after(this.glintLayer)
    this.anchor = document.createElement('div')
    this.anchor.className = 'map-hint-anchor'
    this.anchor.hidden = true
    this.toggle = document.createElement('button')
    this.toggle.className = 'map-inspector-toggle'
    this.toggle.type = 'button'
    this.toggle.textContent = '💡'
    this.toggle.title = '下一步提示'
    this.toggle.setAttribute('aria-label', '下一步提示')
    this.toggle.setAttribute('aria-expanded', 'false')
    this.panel = document.createElement('p')
    this.panel.id = 'map-next-step'
    this.panel.hidden = true
    this.panel.setAttribute('role', 'status')
    this.toggle.setAttribute('aria-controls', this.panel.id)
    this.toggle.onclick = () => this.panel.hidden ? this.open() : this.close()
    this.anchor.append(this.toggle, this.panel)
    this.contextPanel = document.createElement('section'); this.contextPanel.className = 'map-context'; this.contextPanel.hidden = true
    this.contextPanel.setAttribute('aria-label', '地图信息'); this.contextPanel.setAttribute('role', 'status'); this.contextPanel.setAttribute('aria-live', 'polite'); this.contextPanel.setAttribute('aria-atomic', 'true')
    this.contextPanel.innerHTML = '<h3></h3><div class="map-context-content"></div>'
    this.contextContent = this.contextPanel.querySelector('.map-context-content')
    this.hubStyle = document.createElement('style')
    this.hubStyle.textContent = `
      .local-teaching-level .hints-button,.map-hint-anchor[hidden],#map-next-step[hidden]{display:none!important}
      .map-hint-anchor{position:fixed;z-index:9;transform:translateX(-100%)}
      .map-inspector-toggle{display:grid;place-items:center;width:40px;height:40px;border:2px solid #ffd96b;border-radius:50%;background:#392d1b;color:#ffe574;font-size:23px;line-height:1;cursor:pointer;box-shadow:0 2px 6px #0008}
      .map-inspector-toggle:focus-visible{outline:3px solid white;outline-offset:2px}
      #map-next-step{position:absolute;right:calc(100% + 9px);top:0;width:max-content;max-width:var(--hint-width);margin:0;padding:9px 12px;border:1px solid #deb865;border-radius:9px;background:#30291e;color:#fff0c9;font:15px/1.45 system-ui,sans-serif;box-shadow:0 3px 12px #0006;pointer-events:none}
      #map-next-step:after{content:"";position:absolute;top:14px;right:-5px;width:8px;height:8px;transform:rotate(45deg);background:#30291e;border-top:1px solid #deb865;border-right:1px solid #deb865}
    `
    document.head.append(this.hubStyle)
    this.hubStyle.textContent += '.map-context{position:fixed;z-index:16;box-sizing:border-box;width:max-content;padding:10px 13px;overflow:hidden;pointer-events:none;background:#17282ff2;color:#f3ead7;border:1px solid #b5a273;border-radius:14px;box-shadow:0 5px 18px #0006;font:14px/1.5 sans-serif;animation:map-context-float var(--context-duration) both}.map-context[hidden],.map-context [hidden]{display:none!important}.map-context h3{margin:0 0 3px;color:#ffe2a3;font-size:13px}.map-context p{margin:0;overflow-wrap:anywhere}.map-context code{display:block;white-space:pre-wrap;margin-top:4px;padding:3px 6px;border:0;border-radius:4px;background:#0d1a21;color:#c4ffe8;font:600 14px/1.4 monospace;overflow-wrap:anywhere}.map-context.is-ambient{padding:7px 12px;border-radius:20px;color:#e0dfcf}@keyframes map-context-float{0%{opacity:0;transform:translateY(7px) scale(.97)}8%,92%{opacity:1;transform:translateY(0) scale(1)}100%{opacity:0;transform:translateY(-4px) scale(.99)}}@media(prefers-reduced-motion:reduce){.map-context{animation-name:map-context-fade}}@keyframes map-context-fade{0%,100%{opacity:0}8%,92%{opacity:1}}'
    root.append(this.anchor, this.contextPanel)
    if (villageLesson(design) || design.river?.mode === 'rescue') {
      this.hoverBox = document.createElement('div')
      this.hoverBox.className = 'rescue-inspect-target'
      this.hoverBox.hidden = true
      this.glintLayer.append(this.hoverBox)
      this.onPointer = e => {
        this.pointer = e.pointerType !== 'touch' && e.target.tagName === 'CANVAS' ? { x: e.clientX, y: e.clientY } : null
        this.updateHover()
      }
      this.onLeave = () => { this.pointer = null; this.updateHover() }
      root.addEventListener('pointermove', this.onPointer)
      root.addEventListener('pointerleave', this.onLeave)
      root.addEventListener('pointercancel', this.onLeave)
    }
    this.onDown = e => { this.down = { x: e.clientX, y: e.clientY } }
    this.onClick = e => {
      if (!this.ready || document.body.classList.contains('deepseek-guiding') || e.target.tagName !== 'CANVAS' || e.target.closest('.map-inspector,.map-context')) return
      if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6) return
      const rect = surface.normalCanvas?.[0]?.getBoundingClientRect()
      if (!rect?.width || e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return
      const x = (e.clientX - rect.left) * surface.camera.canvasWidth / rect.width; const y = (e.clientY - rect.top) * surface.camera.canvasHeight / rect.height
      const hit = hitMap(this.design, this.objects || [], x, y, surface.camera, surface.camera.canvasWidth / rect.width)
      e.preventDefault(); e.stopPropagation(); this.openContext(hit)
    }
    this.onKey = e => { if (e.key === 'Escape' && (!this.panel.hidden || !this.contextPanel.hidden)) { this.close(); e.stopPropagation() } }
    root.addEventListener('pointerdown', this.onDown, true); root.addEventListener('click', this.onClick, true); root.addEventListener('keydown', this.onKey)
    this.onRun = () => { this.close(false) }
    Backbone.Mediator.subscribe('tome:manual-cast', this.onRun, this)
  }

  blocked () {
    return document.hidden || this.context.dialogue?.introPending || !!this.root.querySelector('.village-dialogue:not([hidden])')
  }

  open () {
    if (!this.ready || this.blocked()) return
    this.closeContext()
    this.panel.textContent = nextStepHint(this.design, this.hero, this.world)
    this.panel.hidden = false
    this.toggle.setAttribute('aria-expanded', 'true')
    clearTimeout(this.hintTimer)
    this.hintTimer = setTimeout(() => this.close(false), 6500)
  }

  close (focus = true) {
    const wasOpen = !this.panel.hidden
    clearTimeout(this.hintTimer)
    this.closeContext()
    this.panel.hidden = true
    this.toggle.setAttribute('aria-expanded', 'false')
    if (focus && wasOpen) this.toggle.focus({ preventScroll: true })
  }

  openContext (hit) {
    this.close(false)
    if (!hit) return
    this.contextHit = hit; this.contextKey = null; this.contextPanel.hidden = false
    this.renderContext(); this.layoutContext()
    if (this.contextPanel.hidden) return
    const duration = this.contextPanel.classList.contains('is-ambient') ? 2000 : Math.max(4000, Math.min(7000, this.contextContent.textContent.length * 115))
    this.contextPanel.style.setProperty('--context-duration', duration + 'ms')
    this.contextPanel.getBoundingClientRect()
    this.contextPanel.style.animation = ''
    this.contextTimer = setTimeout(() => this.closeContext(), duration)
  }

  closeContext () {
    clearTimeout(this.contextTimer); this.contextTimer = null
    this.contextPanel.hidden = true; this.contextHit = null; this.contextKey = null
    this.contextPanel.style.animation = 'none'
  }

  contextObject () {
    return this.contextHit?.kind === 'object' ? this.objects?.find(o => o.id === this.contextHit.objectId) : null
  }

  renderContext () {
    if (this.contextPanel.hidden) return
    const object = this.contextObject()
    if (!object) { this.closeContext(); return }
    const action = actionAt(object, this.design, this.hero, this.world)
    const info = action ? { name: object.name, text: action.text } : describeObject(object, this.design, this.hero, this.world)
    const ambient = object.kind === 'hero'
    const key = JSON.stringify([info.name, info.text, ambient, action?.code])
    if (this.contextKey === key) return
    this.contextKey = key; this.contextPanel.classList.toggle('is-ambient', ambient)
    const heading = this.contextPanel.querySelector('h3'); heading.hidden = ambient; heading.textContent = ambient ? '' : info.name
    this.contextContent.replaceChildren()
    const text = document.createElement('p'); text.textContent = info.text; this.contextContent.append(text)
    if (action) {
      const command = document.createElement('code'); command.textContent = action.code
      this.contextContent.append(command)
    }
  }

  layoutContext () {
    if (this.contextPanel.hidden) return
    const rect = this.surface.normalCanvas?.[0]?.getBoundingClientRect(); const camera = this.surface.camera
    if (!rect?.width) return
    const p = objectPoint(this.contextObject(), camera)
    const x = rect.left + p.x * rect.width / camera.canvasWidth; const y = rect.top + p.y * rect.height / camera.canvasHeight
    const playback = document.getElementById('playback-view')?.getBoundingClientRect()
    const left = Math.max(0, rect.left); const right = Math.min(window.innerWidth, rect.right)
    const top = Math.max(0, rect.top); const bottom = Math.min(window.innerHeight, rect.bottom, playback?.height ? playback.top : Infinity)
    this.contextPanel.style.maxWidth = Math.min(300, right - left - 16) + 'px'; this.contextPanel.style.maxHeight = Math.max(100, bottom - top - 16) + 'px'
    const width = this.contextPanel.offsetWidth; const height = this.contextPanel.offsetHeight
    const px = x + 36 + width <= right - 8 ? x + 36 : x - width - 36
    const py = y - height - 35 >= top + 8 ? y - height - 35 : y + 25
    this.contextPanel.style.left = Math.max(left + 8, Math.min(px, right - width - 8)) + 'px'
    this.contextPanel.style.top = Math.max(top + 8, Math.min(py, bottom - height - 8)) + 'px'
  }

  update (hero, world, ink, motionTime) {
    this.hero = hero; this.world = world; this.objects = mapObjects(this.design, hero, world, motionTime)
    const rect = this.surface.normalCanvas?.[0]?.getBoundingClientRect(); if (!rect?.width) return
    const loader = document.getElementById('level-loading-view'); this.ready = !loader || (loader.classList.contains('unveiled') && !loader.classList.contains('preview-screen'))
    this.anchor.hidden = !this.ready || this.blocked()
    if (this.anchor.hidden && (!this.panel.hidden || !this.contextPanel.hidden)) this.close(false)
    const right = Math.min(rect.right, window.innerWidth)
    this.anchor.style.left = (right - 10) + 'px'
    this.anchor.style.top = (Math.max(rect.top, 0) + 10) + 'px'
    this.anchor.style.setProperty('--hint-width', Math.min(245, Math.max(64, right - Math.max(rect.left, 0) - 80)) + 'px')
    const camera = this.surface.camera
    this.updateGlints(camera, rect)
    if (this.hoverBox) this.updateHover(rect)
    if (!this.contextPanel.hidden) {
      this.renderContext(); this.layoutContext()
      const object = this.contextObject()
      if (object && !object.inspectOnHover) markObject(ink, object, camera, '#ffe09b')
    }
  }

  updateHover (rect = this.surface.normalCanvas[0].getBoundingClientRect()) {
    const camera = this.surface.camera
    let object
    if (this.pointer && this.ready && this.panel.hidden && rect.width && !this.blocked()) {
      const x = (this.pointer.x - rect.left) * camera.canvasWidth / rect.width
      const y = (this.pointer.y - rect.top) * camera.canvasHeight / rect.height
      const hit = hitMap(this.design, this.objects, x, y, camera, camera.canvasWidth / rect.width)
      object = this.objects.find(o => o.inspectOnHover && o.id === hit?.objectId)
    }
    this.hoverBox.hidden = !object
    if (!object) return
    const p = objectPoint(object, camera)
    this.hoverBox.dataset.name = object.name
    this.hoverBox.style.left = p.x * rect.width / camera.canvasWidth + 'px'
    this.hoverBox.style.top = p.y * rect.height / camera.canvasHeight + 'px'
    const size = Math.max(16, camera.zoom * 27 * rect.width / camera.canvasWidth)
    this.hoverBox.style.width = this.hoverBox.style.height = size + 'px'
  }

  updateGlints (camera, rect) {
    this.glintLayer.hidden = !this.ready
    if (!this.ready) return
    const pixel = camera.canvasWidth / rect.width
    const visible = new Set()
    for (const [i, object] of this.objects.entries()) {
      const spot = object.reflectSurface ? objectPoint(object, camera) : inspectionGlint(object, camera, pixel)
      if (!spot) continue
      visible.add(object.id)
      let marker = this.glints.get(object.id)
      if (!marker) {
        marker = document.createElement('span')
        marker.className = object.reflectSurface ? 'rescue-sheen' : 'map-prop-glint'
        if (object.reflectSurface) marker.dataset.surface = object.surface || object.id
        else marker.style.setProperty('--glint-delay', (-i * 830) + 'ms')
        this.glints.set(object.id, marker)
        this.glintLayer.append(marker)
      }
      let position = 'translate(' + spot.x / pixel + 'px, ' + spot.y * rect.height / camera.canvasHeight + 'px)'
      if (object.reflectSurface) {
        // The silhouettes use the same ten-pixel drawing units as the river cutaway.
        position += ' scale(' + camera.zoom / pixel + ', ' + camera.zoom * rect.height / camera.canvasHeight + ')'
      }
      if (marker.style.transform !== position) marker.style.transform = position
    }
    for (const [id, marker] of this.glints) {
      if (visible.has(id)) continue
      marker.remove()
      this.glints.delete(id)
    }
  }

  destroy () {
    this.closeContext()
    this.root.removeEventListener('pointerdown', this.onDown, true); this.root.removeEventListener('click', this.onClick, true); this.root.removeEventListener('keydown', this.onKey)
    Backbone.Mediator.unsubscribe('tome:manual-cast', this.onRun, this)
    if (this.hoverBox) {
      this.root.removeEventListener('pointermove', this.onPointer)
      this.root.removeEventListener('pointerleave', this.onLeave)
      this.root.removeEventListener('pointercancel', this.onLeave)
    }
    this.glintLayer.remove(); this.glints.clear()
    clearTimeout(this.hintTimer); this.contextPanel.remove(); this.anchor.remove(); this.hubStyle.remove()
  }
}
