// All moving props follow the recorded world frame, including when the replay is scrubbed.
const { dockDelivery } = require('./interaction-rules')
const { chargeState } = require('./charge-view')
const RESCUE_WATERLINE = -0.7
const clamp = n => Math.max(0, Math.min(1, n))
// Rotate the rigid board about its shore pin. All coordinates are in the
// side view, so its tip meets the deck without changing the board's length.
function gangwayTip (deckX, deckY, fraction) {
  const length = Math.hypot(deckX, deckY)
  const raised = -Math.PI * 0.485
  const angle = raised + (Math.atan2(deckY, deckX) - raised) * clamp(fraction)
  return { x: Math.cos(angle) * length, y: Math.sin(angle) * length }
}

// Offsets in the underwater cutaway share the drawing scale (10 × camera zoom).
function rescueRig (state, age, motionTime = age) {
  const target = state.target ?? 3
  const t = state.moving ? clamp((age - state.at) / state.duration) : 1
  const depth = state.moving ? state.from + (state.to - state.from) * t : state.depth || 0
  const water = RESCUE_WATERLINE; const metre = 1.36; const hookX = 10.5
  const tip = water + depth * metre; const netY = water + (state.caught ? depth : target) * metre
  // A short tail kick pulls the loose mesh, then the ring settles back at its measured depth.
  const kickPhase = clamp((motionTime % 3.6) / 1.25)
  const kick = state.caught || state.freedAt != null ? 0 : Math.sin(Math.PI * kickPhase) ** 2 * Math.sin(2 * Math.PI * kickPhase)
  const netX = hookX + (depth < target ? 0.42 * kick : 0)
  const settle = state.to > state.from && !state.moving ? (age - state.at - state.duration) / 0.48 : 1
  const sway = settle > 0 && settle < 1 ? 0.45 * Math.sin(2 * Math.PI * settle) * (1 - settle) : 0
  return {
    target,
    depth,
    water,
    metre,
    hookX,
    tip,
    netY,
    netX,
    kick,
    sonar: [1.7, -1.57],
    hook: [hookX - 0.4 + sway, tip - 0.23],
    net: [netX, netY],
  }
}

function drawRiver (ink, design, hero, world, camera, motionTime = world.age) {
  if (!design.river) return []
  const { mode, count } = design.river
  const project = (x, y) => camera.worldToCanvas({ x, y })
  const z = 10 * camera.zoom
  const age = world.age
  const filled = chargeState(hero)
  const departure = hero?.teachingExitStartedAt
  const travel = departure > 0 ? clamp((age - departure) / 2.2) : 0
  const rect = (p, x, y, w, h, color) => ink.beginFill(color).drawRect(p.x + x * z, p.y + y * z, w * z, h * z).endFill()
  const oval = (p, x, y, w, h, color) => ink.beginFill(color).drawEllipse(p.x + x * z, p.y + y * z, w * z, h * z).endFill()
  const line = (p, x, y, xx, yy, color, width) => ink.setStrokeStyle(width * z, 'round').beginStroke(color).moveTo(p.x + x * z, p.y + y * z).lineTo(p.x + xx * z, p.y + yy * z).endStroke()
  const poly = (p, coords, color) => {
    ink.beginFill(color).moveTo(p.x + coords[0][0] * z, p.y + coords[0][1] * z)
    for (const [x, y] of coords.slice(1)) ink.lineTo(p.x + x * z, p.y + y * z)
    ink.closePath().endFill()
  }
  const sack = (p, x, y, s) => {
    const at = { x: p.x + x * z, y: p.y + y * z }
    poly(at, [[-1.8, -0.1], [-2, -1], [-1.55, -2.5], [-0.55, -3.3], [-0.95, -3.9], [0.9, -3.75], [0.5, -3.25], [1.55, -2.45], [2, -0.8], [1.62, -0.1]].map(([a, b]) => [a * s, b * s]), '#987047')
    oval(at, -1.55 * s, -2.9 * s, 2.9 * s, 2.6 * s, '#d5ab70')
    line(at, -0.6 * s, -3.2 * s, 0.6 * s, -3.25 * s, '#674936', 0.25 * s)
    line(at, -0.65 * s, -1.1 * s, 0.5 * s, -2.2 * s, '#f6d391', 0.22 * s)
  }
  const worker = (p, x, y, wave, stride = 0) => {
    const at = { x: p.x + x * z, y: p.y + y * z }
    rect(at, -0.65 - stride, -1.15, 0.5, 1.15, '#4f493f'); rect(at, 0.2 + stride, -1.15, 0.5, 1.15, '#4f493f')
    rect(at, -0.9, -2.65, 1.8, 1.7, '#466d71'); rect(at, -0.62, -3.65, 1.3, 1.13, '#d6a37b')
    rect(at, -1.05, -3.8, 2.1, 0.37, '#7a593a'); rect(at, -0.55, -4.12, 1.1, 0.4, '#be925a')
    line(at, 0.8, -2.45, 1.5, wave ? -3.4 : -1.8, '#dbb082', 0.35)
  }
  const labels = []
  if (mode === 'channel') {
    const passed = hero?.teachingBuoys || 0
    const [dock, bank] = design.exit
    const progress = passed ? passed - 1 + clamp((age - hero.teachingBuoyAt) / 0.65) : 0
    for (let band = 0; band < 3; band++) {
      const drift = Math.sin(motionTime * 0.3 + band) * 1.4
      const mist = project(dock + band * 12 + drift, bank + 19 + (band % 2) * 2)
      oval(mist, -7, -0.7, 15, 1.35, 'rgba(224,239,230,0.32)')
    }
    const boat = project(dock + (count - progress) * 11, bank + 15)
    boat.y += Math.sin(motionTime * 2.5) * z * 0.16
    oval(boat, -4.1, 0, 8.5, 1.15, '#55999a')
    poly(boat, [[-4.6, -1.7], [-2.2, -1], [4.1, -1.1], [3.2, 0.8], [-2.7, 0.8]], '#714b35')
    rect(boat, 0, -3.1, 2.3, 2, '#e1a450')
    worker(boat, -1.2, -0.8, passed === count)
    for (let i = 0; i < count; i++) {
      const buoy = project(dock + (count - i - 1) * 11, bank + 10)
      buoy.y += Math.sin(motionTime * 2 + i) * z * 0.18
      const color = i < passed ? '#81e9ad' : i === passed ? '#ffe487' : '#adc4c4'
      oval(buoy, -1.1, -0.3, 2.2, 0.9, '#aa6546')
      rect(buoy, -0.3, -2, 0.6, 2, '#654d3a')
      oval(buoy, -0.65, -2.8, 1.3, 1.3, color)
      labels.push({ text: String(count - i), x: buoy.x, y: buoy.y - 4.1 * z, color })
    }
    const radio = project(dock, bank + 3.5)
    rect(radio, -1, -1.8, 2, 2, '#755439')
    line(radio, 0, -1.5, 0, -3.7, '#5c5545', 0.35)
    poly(radio, [[-0.45, -3.6], [1.35, -4.4], [1.35, -2.8]], '#d59d50')
    return labels
  }
  if (mode === 'rescue') {
    const p = project(...design.exit)
    const s = JSON.parse(hero?.teachingRescue || '{}')
    const { target, depth, water, metre, hookX, tip, netY, netX, kick, hook, sonar } = rescueRig(s, age, motionTime)
    const swim = s.freedAt == null ? 0 : clamp((age - s.freedAt) / 1.45)
    // A few bubbles rise from the whale toward the same waterline the gauge measures.
    for (let j = 0; j < 4; j++) {
      const rise = (motionTime * 0.33 + j / 4) % 1
      const bx = 16.5 + swim * 8 + Math.sin(rise * 6 + j) * 0.34
      const by = water + (1 - rise) * Math.max(0.2, target * metre + 0.4 - swim * 3)
      oval(p, bx, by, 0.14 + 0.10 * rise, 0.18 + 0.10 * rise, '#9acfc4')
    }
    // Crane, sonar dial and pulley sit immediately beside the hero.
    rect(p, 1.4, -6.2, 0.65, 6.5, '#765740')
    line(p, 1.8, -3.2, 5.8, -6, '#b69a6e', 0.48)
    rect(p, 1.45, -6.3, 9.35, 0.63, '#bc925d')
    oval(p, hookX - 0.68, -6.72, 1.36, 1.36, '#524939')
    for (let spoke = 0; spoke < 4; spoke++) {
      const angle = depth * Math.PI / 3 + spoke * Math.PI / 2
      line(p, hookX, -6.04, hookX + 0.52 * Math.cos(angle), -6.04 + 0.52 * Math.sin(angle), '#dbbc83', 0.13)
    }
    rect(p, 0.45, -2.35, 2.5, 1.7, '#414d4d')
    oval(p, sonar[0] - 0.65, sonar[1] - 0.61, 1.35, 1.25, '#9be0be')
    line(p, 1.7, -1.57, 2, -1.95, '#2f6d5d', 0.16)
    for (let j = 1; j <= 6; j++) line(p, 4, water + j * metre, 4.7, water + j * metre, '#b2d5c4', 0.16)
    const whaleY = water + target * metre + 1.1 + Math.sin(motionTime * 3) * 0.1 - kick * 0.42 - swim * 3
    const wx = 14.2 + kick * 0.9 + swim * 8
    const tail = swim ? Math.sin(age * 7) * 0.55 : kick * 1.2
    poly(p, [[wx - 2, whaleY], [wx - 4.5, whaleY - 1.35 + tail], [wx - 4.1, whaleY + tail], [wx - 4.65, whaleY + 0.65 + tail], [wx - 2, whaleY + 0.7]], '#5f9bb6')
    oval(p, wx - 2.75, whaleY - 1.45, 6.2, 3.1, '#76b6d1')
    oval(p, wx - 1.6, whaleY + 0.55, 4.5, 1.15, '#bce2df')
    oval(p, wx + 1.86, whaleY - 0.65, 0.48, 0.54, '#21374a')
    oval(p, wx + 1.94, whaleY - 0.60, 0.15, 0.15, '#fff3d7')
    poly(p, [[wx - 0.4, whaleY + 0.45], [wx - 1.1, whaleY + 1.96], [wx + 0.8, whaleY + 0.9]], '#548daa')
    const hem = netY + 2.45 - kick * 0.35
    for (let j = 0; j < 4; j++) {
      const x = netX + j * 0.81
      line(p, x, netY, x + 2.5 + kick, hem, '#cfb58b', 0.15)
      line(p, x + 2.5, netY, x + kick, hem, '#cfb58b', 0.15)
    }
    line(p, netX, netY, netX + 5.2, netY, '#dec594', 0.22)
    oval(p, netX - 0.45, netY - 0.38, 0.9, 0.76, '#ffd36e')
    oval(p, netX - 0.21, netY - 0.17, 0.42, 0.34, '#574e36')
    // A reflection crosses the metal itself just as the tip reaches the ring.
    const contactAge = s.caught ? age - s.at : age - (s.at + s.duration)
    if ((depth === target || s.caught) && contactAge >= 0 && contactAge < 0.42) {
      const angle = Math.PI + contactAge / 0.42 * Math.PI
      const x = netX + Math.cos(angle) * 0.32; const y = netY + Math.sin(angle) * 0.26
      line(p, x - 0.08, y, x + 0.08, y - 0.04, '#fffadd', 0.16)
    }
    line(p, hookX - 0.4, -5.95, hook[0], tip - 0.45, '#443f39', 0.19)
    line(p, hook[0], tip - 0.45, hook[0], tip + 0.1, '#f7eee1', 0.25)
    line(p, hook[0], tip + 0.1, hook[0] + 0.55, tip - 0.08, '#f7eee1', 0.25)
    if (s.read && !depth && !swim) labels.push({ text: '网环 ' + target + ' 米', x: p.x + 5.6 * z, y: p.y - 7.6 * z, color: '#fff4c6' })
    if (depth > 0 && !s.caught && s.moving !== 'liftHook') {
      // Measure between the two actual depths. Keep the caption visible after the program stops.
      const gauge = hookX + 1.2
      line(p, gauge, tip, gauge, netY, '#ffdf86', 0.13)
      for (const y of [tip, netY]) line(p, gauge - 0.35, y, gauge + 0.35, y, '#ffdf86', 0.18)
      for (let j = Math.floor(depth) + 1; j < target; j++) {
        const y = water + j * metre
        line(p, gauge, y, gauge + 0.22, y, '#ffdf86', 0.12)
      }
      const reached = Math.floor(depth + 0.00001)
      const gap = target - reached
      const lowering = s.moving === 'lowerHook' && reached < s.to
      const text = lowering ? '放钩中…' : '钩深 ' + reached + ' 米'
      const detail = lowering ? '' : gap > 0 ? '还差 ' + gap + ' 米' : gap < 0 ? '已低过网环 ' + (-gap) + ' 米' : '已对准网环'
      const x = p.x + 20.5 * z; const y = p.y + (water + 0.38) * z
      const width = Math.max(86, detail.length * 14 + 8)
      ink.beginFill('#173b4d').drawRoundRect(x - width / 2, y - 3, width, detail ? 40 : 21, 5).endFill()
      labels.push({ text, x, y, color: '#fff9e5' })
      if (detail) labels.push({ text: detail, x, y: y + 18, color: '#ffe18a' })
    }
    return labels
  }
  if (mode === 'sack') {
    const p = project(design.river.store[0], design.river.store[1])
    rect(p, -2.9, -4.6, 5.9, 5, '#826248'); rect(p, -2.35, -4.1, 4.65, 4.3, '#403c33')
    poly(p, [[-3.6, -4.3], [-0.4, -7], [3.6, -4.4]], '#985942'); rect(p, -3.2, -4.5, 6.4, 0.45, '#d09a66')
    worker(p, 3.2, -0.25, travel > 0)
    const bag = project(hero?.teachingSackX || design.river.sack[0], design.river.sack[1])
    sack(bag, 0, 0, 1.32)
    return labels
  }
  const [ex, ey] = design.exit
  const moored = mode === 'winch'
  const boat = moored ? project(ex + 6, ey + 9.8) : project(ex + travel * 8, ey + 13 + travel * 3)
  if (!moored) boat.y += Math.sin(age * 2) * z * 0.15
  oval(boat, -6.6, 0, 13.7, 1.9, '#4f8888')
  poly(boat, [[-7, -1.5], [-4.5, -0.8], [4.6, -0.8], [7, -1.8], [5.3, 0.65], [2.8, 1.3], [-4.2, 1.25]], '#624833')
  line(boat, -5.8, -1.1, 5.8, -1.1, '#e0b476', 0.4)
  if (!moored) worker(boat, 3.7, -1, travel > 0)
  for (const [i, plate] of (design.chargePlates || []).entries()) {
    const p = project(...plate.at); const state = filled.plates[i] || {}
    const recoil = state.occupied ? 0 : (state.releasedFrom || 0) * clamp(1 - (age - state.interruptedAt) / 0.45)
    const frac = state.complete ? 1 : clamp(Math.max(state.elapsed || 0, recoil) / plate.seconds)
    oval(p, -2.9, -0.85, 5.8, 1.7, '#6f5a43'); oval(p, -2.55, -1, 5.1, 1.3, frac ? '#c49854' : '#a38460')
    const device = project(plate.at[0], plate.at[1] + 7)
    if (mode === 'winch') {
      rect(device, -1.55, -2.35, 0.55, 2.4, '#6b503c'); rect(device, 0.94, -2.35, 0.55, 2.4, '#6b503c')
      oval(device, -1.45, -3, 2.9, 2.8, '#6b5340')
      for (let spoke = 0; spoke < 6; spoke++) {
        const angle = spoke * Math.PI / 3 + frac * Math.PI
        line(device, 0, -1.65, Math.cos(angle) * 1.2, -1.65 + Math.sin(angle) * 1.2, '#dfb777', 0.23)
      }
      const hinge = project(ex - 2, ey + 8.5)
      // A short fixed pier reaches out from the bank at deck height.
      const shore = project(ex - 2, ey + 3.4)
      const pierDepth = (shore.y - hinge.y) / z
      rect(hinge, -2.6, 0, 4.0, pierDepth, '#a38159')
      for (let j = 1; j < 4; j++) line(hinge, -2.6, pierDepth * j / 4, 1.4, pierDepth * j / 4, '#806348', 0.12)
      rect(hinge, -2.68, 0, 0.18, pierDepth, '#ceab78')
      const deckX = (boat.x - hinge.x) / z - 0.6
      const deckY = (boat.y - hinge.y) / z - 1
      const tip = gangwayTip(deckX, deckY, frac)
      const mastTop = -Math.hypot(deckX, deckY) - 1.4
      // Rope runs from the drum over a high pulley to an eye on the far end.
      rect(hinge, -2.0, mastTop, 0.48, -mastTop, '#694f3a')
      line(hinge, -1.94, -1.4, -3.0, -0.08, '#785a40', 0.35)
      line(hinge, (device.x - hinge.x) / z, (device.y - hinge.y) / z - 1.65, -1.78, mastTop, '#7d603d', 0.15)
      line(hinge, -1.78, mastTop, tip.x * 0.86 - 0.22, tip.y * 0.86 - 0.28, '#805b35', 0.17)
      oval(hinge, -2.18, mastTop - 0.4, 0.8, 0.8, '#504a3d')
      oval(hinge, -1.92, mastTop - 0.14, 0.28, 0.28, '#dfba80')
      rect(hinge, -2.5, -0.16, 3.5, 0.65, '#79624a')
      rect(boat, -1.65, -1.15, 2.25, 0.37, '#eac891')
      // Three long planks share a continuous dark edge. Their near ends stay bolted down.
      const widthX = -1.5; const widthY = -1.02
      poly(hinge, [[0, 0], [tip.x, tip.y], [tip.x, tip.y + 0.49], [0, 0.49]], '#624532')
      poly(hinge, [[0, 0], [widthX, widthY], [tip.x + widthX, tip.y + widthY], [tip.x, tip.y]], '#d3a26a')
      for (const part of [0.33, 0.67]) line(hinge, widthX * part, widthY * part, tip.x + widthX * part, tip.y + widthY * part, '#98704b', 0.10)
      line(hinge, 0, 0, tip.x, tip.y, '#f5ce8e', 0.18)
      line(hinge, tip.x + widthX, tip.y + widthY, tip.x, tip.y, '#47565a', 0.36)
      oval(hinge, -0.58, -0.62, 1.16, 1.16, '#474e49')
      oval(hinge, -0.23, -0.27, 0.46, 0.46, '#e5bd77')
      // Step off the gangway onto the quay, then put the load down on its pallet.
      const pallet = { x: hinge.x + 1.1 * z, y: shore.y + 1.35 * z }
      rect(pallet, -1.45, -0.27, 2.9, 0.27, '#886746')
      rect(pallet, -1.19, 0, 0.38, 0.2, '#634e39')
      rect(pallet, 0.81, 0, 0.38, 0.2, '#634e39')
      const { crossing, ontoQuay, lowerSack } = dockDelivery(state, age)
      const x = deckX * (1 - crossing) - 0.54 + 0.55 * ontoQuay
      const y = deckY * (1 - crossing) - 0.3 + (pierDepth + 1.45) * ontoQuay
      const gait = Math.sin((crossing * 3 + ontoQuay * 2) * Math.PI * 2)
      const bob = 0.12 * Math.abs(gait)
      worker(hinge, x, y - bob, lowerSack === 1, gait * 0.33)
      const carriedX = x + 0.7; const carriedY = y - 1.54 - bob
      sack(hinge, carriedX + (1.1 - carriedX) * lowerSack, carriedY + (pierDepth + 1.08 - carriedY) * lowerSack, 0.55)
    } else {
      rect(device, -0.28, -4.7, 0.56, 4.8, '#624f42')
      if (frac) oval(device, -3, -7.4, 6, 5.5, 'rgba(255,211,109,' + (frac * 0.35) + ')')
      rect(device, -0.85, -5.65, 1.7, 1.65, frac ? '#ffda79' : '#51656a')
      poly(device, [[-1.2, -5.68], [0, -6.6], [1.2, -5.68]], '#655344')
      const fog = project(plate.at[0], ey + 12)
      if (!state.complete) oval(fog, -5 + Math.sin(age * 0.7 + i) * 0.6, -1, 9.5, 1.4, 'rgba(225,236,228,0.72)')
    }
    if (frac > 0 && !(moored && state.complete)) ink.setStrokeStyle(0.26 * z).beginStroke('#ffe4a2').arc(p.x, p.y - z, 1.65 * z, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2).endStroke()
  }
  if (mode === 'lamps' || mode === 'order') {
    if (mode === 'lamps' && travel > 0) {
      const bay = project(ex + 4, ey + 23)
      const burst = Math.sin(Math.PI * travel)
      for (const side of [-1, 1]) {
        const x = side * burst
        line(bay, 0, 0, x * 0.45, -burst * 1.7, '#e7fbef', 0.24)
        oval(bay, x * 1.2, -burst * 1.8, 0.38, 0.32, '#d7f5e9')
      }
      oval(bay, -2.1 * travel, 0, 4.2 * travel, 0.22, '#badbd0')
    }
    const peg = project(ex + 2, ey + 4)
    rect(peg, -0.4, -1.2, 0.8, 1.3, '#755a40')
    if (!travel) {
      ink.setStrokeStyle(z * 0.19).beginStroke('#cbaa76').moveTo(peg.x, peg.y - z)
        .quadraticCurveTo(peg.x - 2 * z, peg.y + 0.3 * z, boat.x - 4 * z, boat.y - z).endStroke()
    } else {
      const wake = project(ex, ey + 12)
      oval(wake, -3 + travel, -0.3, 6 + travel * 2, 0.32, '#b4d3c8')
    }
  }
  if (mode === 'order') {
    const sign = project(design.start[0], design.start[1] + 5)
    rect(sign, -0.25, -2.1, 0.5, 2.2, '#6d5039'); rect(sign, -2.7, -4.8, 5.4, 2.9, '#6b503e'); rect(sign, -2.45, -4.55, 4.9, 2.35, '#f4daa4')
    labels.push({ text: count + ' 袋', x: sign.x, y: sign.y - 3.4 * z, color: '#4f392d' })
    const loaded = hero?.teachingLoaded || 0; const last = hero?.teachingLiftAt
    const lifting = last >= 0 && age >= last && age < last + 0.85
    const shore = project(ex, ey + 3)
    for (let i = 0; i < 4 - loaded - (lifting ? 1 : 0); i++)sack(shore, -3.5 + i * 1.25, 0, 0.62)
    for (let i = 0; i < loaded; i++)sack(boat, -3.5 + i * 1.5, -0.9, 0.67)
    if (lifting) { const t = clamp((age - last) / 0.85); sack({ x: shore.x + (boat.x - shore.x) * t, y: shore.y + (boat.y - shore.y) * t }, -2, -Math.sin(Math.PI * t) * 3, 0.7) }
  }
  return labels
}
module.exports = { drawRiver, gangwayTip, rescueRig, RESCUE_WATERLINE }
