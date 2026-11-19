const clamp = n => Math.max(0, Math.min(1, n))
const ease = n => { const t = clamp(n); return t * t * (3 - 2 * t) }
const reached = (at, age) => Number.isFinite(at) && at > 0 && age >= at

function letterStage (hero, age) {
  if (reached(hero?.teachingCompletedAt, age)) return 'sent'
  return reached(hero?.teachingLetterAt, age) ? 'hero' : 'guard'
}

function handoffPose (letterAt, guard, age) {
  const blocked = guard.teachingGateStatus === 'blocked'
  const received = reached(letterAt, age)
  const progress = received ? clamp((age - letterAt) / 0.38) : 0
  const sinceImpact = age - guard.teachingGateMessageAt
  const impact = blocked && sinceImpact >= 0 ? Math.max(0, 1 - sinceImpact / 0.38) : 0
  const wave = !blocked && !received && age >= 0.15 && age < 1.25
    ? Math.sin((age - 0.15) / 1.1 * Math.PI) ** 2
    : 0
  return { progress: progress * progress * (3 - 2 * progress), blocked, impact, wave }
}

function drawEnvelope (ink, x, y, z) {
  const w = 2.4 * z; const h = 1.6 * z
  ink.setStrokeStyle(Math.max(1.2, 0.15 * z)).beginStroke('#573a27').beginFill('#ffe3a1')
    .drawRect(x - w / 2, y - h / 2, w, h).endFill().endStroke()
  ink.setStrokeStyle(Math.max(1, 0.1 * z)).beginStroke('#b0804b').moveTo(x - w / 2, y - h / 2)
    .lineTo(x, y + h * 0.08).lineTo(x + w / 2, y - h / 2).endStroke()
  ink.beginFill('#87293b').drawCircle(x, y + h * 0.08, 0.39 * z).endFill()
  ink.beginFill('#e85d50').drawCircle(x - 0.05 * z, y, 0.21 * z).endFill()
}

// The rack stands at the side of its receiving cell, leaving the walking lane free.
function perchAt (design) {
  if (design.index === 4) return [design.exit[0] + 3.4, design.exit[1] + 1.9]
  const gate = design.gates[0]
  return [gate.at[0] + 4.1, gate.at[1] + 3.6]
}

function drawPerch (ink, x, y, z) {
  ink.beginFill('#46352f').drawRect(x - 0.34 * z, y - 3 * z, 0.68 * z, 3 * z).endFill()
  ink.beginFill('#bf955f').drawRect(x - 0.22 * z, y - 3 * z, 0.22 * z, 2.9 * z).endFill()
  ink.setStrokeStyle(0.28 * z, 'round').beginStroke('#866447')
    .moveTo(x, y - 1.65 * z).lineTo(x + z, y - 2.72 * z).endStroke()
  ink.beginFill('#493529').drawRoundRect(x - 1.65 * z, y - 3.07 * z, 3.3 * z, 0.53 * z, 0.15 * z).endFill()
  ink.beginFill('#d8ac69').drawRect(x - 1.5 * z, y - 3.03 * z, 3 * z, 0.17 * z).endFill()
  // A red tie matches the pigeon's leg band at the other village gate.
  ink.beginFill('#ac413c').drawRect(x - 0.42 * z, y - 2.35 * z, 0.84 * z, 0.33 * z).endFill()
}

// A white racing pigeon with a blue-grey neck, two dark wing bars and a red leg band.
function drawPigeon (ink, x, y, z, flight, age) {
  const polygon = (fill, points) => {
    ink.beginFill(fill).moveTo(x + points[0][0] * z, y + points[0][1] * z)
    for (const [dx, dy] of points.slice(1)) ink.lineTo(x + dx * z, y + dy * z)
    ink.closePath().endFill()
  }
  const bob = flight ? 0 : Math.sin(age * 3.3) * 0.045
  y += bob * z
  ink.setStrokeStyle(0.15 * z, 'round').beginStroke('#ba6557')
    .moveTo(x - 0.25 * z, y - 0.37 * z).lineTo(x - 0.2 * z, y).lineTo(x - 0.47 * z, y)
    .moveTo(x + 0.24 * z, y - 0.37 * z).lineTo(x + 0.29 * z, y).lineTo(x + 0.53 * z, y).endStroke()
  polygon('#535d71', [[-0.65, -1.1], [-2.05, -1.22], [-2, -0.93], [-1.72, -0.94], [-1.85, -0.72], [-0.62, -0.54]])
  ink.setStrokeStyle(0.15 * z).beginStroke('#4e5a6a').beginFill('#e7e4d7')
    .drawEllipse(x - 1.28 * z, y - 1.65 * z, 2.45 * z, 1.38 * z).endFill().endStroke()
  polygon('#6c9595', [[0.35, -1.65], [0.71, -1.95], [1.16, -1.68], [0.93, -1.18], [0.57, -1.02]])
  ink.setStrokeStyle(0.12 * z).beginStroke('#516273').beginFill('#fcf4de')
    .drawCircle(x + 0.91 * z, y - 1.85 * z, 0.57 * z).endFill().endStroke()
  polygon('#cf9560', [[1.36, -1.95], [1.93, -1.77], [1.39, -1.67]])
  ink.beginFill('#252734').drawCircle(x + 1.09 * z, y - 1.97 * z, 0.12 * z).endFill()
  const wingTip = flight ? -1.75 - 1.42 * Math.sin(age * 29) : -1.02
  polygon('#758598', [[0.38, -1.29], [-0.45, -1.61], [-1.62, wingTip], [-1.1, wingTip + 0.12], [-1.37, wingTip + 0.37], [-0.49, -0.63], [0.12, -0.8]])
  polygon('#abbac0', [[0.16, -1.35], [-0.43, -1.43], [-1.26, wingTip + 0.06], [-0.55, -0.96]])
  ink.beginFill('#aa4140').drawRect(x - 0.37 * z, y - 0.27 * z, 0.33 * z, 0.16 * z).endFill()
}

function drawPostLetter (floor, ink, design, hero, world, camera) {
  const gate = design.gates[0]
  const guard = world.getThangByID(gate.id)
  if (!guard?.pos || !hero?.pos) return
  const age = world.age
  const pose = handoffPose(hero.teachingLetterAt, guard, age)
  const sent = letterStage(hero, age) === 'sent'
  const sinceSent = sent ? age - hero.teachingCompletedAt : 0
  const z = 10 * camera.zoom
  const tile = camera.worldToCanvas({ x: gate.approach[0], y: gate.approach[1] })
  const actor = camera.worldToCanvas(guard.pos); const player = camera.worldToCanvas(hero.pos)
  const [rackX, rackY] = perchAt(design)
  const rack = camera.worldToCanvas({ x: rackX, y: rackY })
  drawPerch(ink, rack.x, rack.y, z)
  const flight = clamp((sinceSent - 0.28) / 0.71)
  const birdX = rack.x + (camera.canvasWidth - rack.x + 6 * z) * (flight * flight)
  const birdY = rack.y - 3.1 * z - Math.sin(flight * Math.PI / 2) * 5.8 * z
  const birdScale = z * (1 - 0.48 * flight)
  if (flight < 1) drawPigeon(ink, birdX, birdY, birdScale, flight > 0, age)
  // Two brass bootprints are inlaid into the receiving tile, below all actors.
  for (const offset of [-1, 1]) {
    const x = tile.x; const y = tile.y + offset * 1.4 * z * camera.y2x
    floor.beginFill('#59452f').drawEllipse(x - 1.1 * z, y - 0.43 * z, 2.45 * z, 0.86 * z)
      .drawRect(x - 1.9 * z, y - 0.32 * z, 0.55 * z, 0.64 * z).endFill()
    floor.beginFill('#eac780').drawEllipse(x - 0.94 * z, y - 0.30 * z, 2.1 * z, 0.6 * z).endFill()
  }
  const guardX = actor.x - (2.1 + 0.48 * pose.wave) * z
  const guardY = actor.y - (1.55 + 0.7 * pose.wave) * z
  const heroX = player.x + 1.8 * z; const heroY = player.y - 1.15 * z
  const t = pose.progress
  const x = guardX + (heroX - guardX) * t
  const y = guardY + (heroY - guardY) * t - Math.sin(Math.PI * t) * 1.8 * z
  if (pose.wave > 0 || (t > 0 && t < 1)) {
    ink.setStrokeStyle(0.55 * z, 'round').beginStroke('#9f4531').moveTo(actor.x - z, actor.y - 1.4 * z).lineTo(guardX, guardY).endStroke()
  }
  const pass = ease(sinceSent / 0.25)
  if (flight < 1) {
    const scale = z + (birdScale * 0.74 - z) * pass
    drawEnvelope(ink, x + (birdX - x) * pass, y + (birdY + birdScale * 0.66 - y) * pass, scale)
  }
  if (pose.blocked) {
    const palmX = actor.x - 2.25 * z; const palmY = guardY - 1.7 * z
    ink.beginFill('#492c25').drawRoundRect(palmX - 0.59 * z, palmY - 0.8 * z, 1.18 * z, 1.6 * z, 0.25 * z).endFill()
    ink.beginFill('#ffd59d').drawRoundRect(palmX - 0.42 * z, palmY - 0.66 * z, 0.84 * z, 1.25 * z, 0.19 * z)
      .drawCircle(palmX - 0.5 * z, palmY + 0.04 * z, 0.29 * z).endFill()
    if (pose.impact > 0) {
      const burst = 1 - pose.impact
      ink.setStrokeStyle(Math.max(1, pose.impact * z * 0.23)).beginStroke('#ffe6a3')
      for (const angle of [-1.1, -0.35, 0.45]) {
        const dx = Math.cos(angle) * z; const dy = Math.sin(angle) * z
        ink.moveTo(heroX + (1.5 + burst) * dx, heroY + (1.5 + burst) * dy)
          .lineTo(heroX + (2.5 + burst) * dx, heroY + (2.5 + burst) * dy)
      }
      ink.endStroke()
    }
  }
}

function cartAt (design, hero) {
  return [hero?.teachingCartX || design.gates[0].approach[0] - 5, design.start[1] - 3]
}

function drawPorter (ink, cartX, groundY, z, distance) {
  const x = cartX - 4.9 * z
  const y = groundY
  const stride = Math.sin(distance * Math.PI / 2.8)
  const lift = Math.abs(stride) * 0.16
  const limb = (color, weight, points) => {
    ink.setStrokeStyle(weight * z, 'round', 'round').beginStroke(color)
    points.forEach(([dx, dy], index) => ink[index ? 'lineTo' : 'moveTo'](x + dx * z, y + dy * z))
    ink.endStroke()
  }
  const cloth = (color, points) => {
    ink.beginFill(color)
    points.forEach(([dx, dy], index) => ink[index ? 'lineTo' : 'moveTo'](x + dx * z, y + (dy - lift) * z))
    ink.closePath().endFill()
  }
  for (const foot of [-1, 1]) {
    const step = foot * stride
    const toe = foot * 0.52 + step * 0.83
    const heel = -0.12 - Math.max(0, step) * 0.48
    limb(foot < 0 ? '#404656' : '#535b62', 0.55, [[0, -1.95 - lift], [toe * 0.48 + 0.15, -0.98], [toe, heel]])
    limb('#48392e', 0.43, [[toe - 0.05, heel], [toe + 0.43, heel]])
  }
  cloth('#30625f', [[-0.63, -3.65], [0.45, -3.85], [0.83, -3.05], [0.48, -1.72], [-0.9, -1.85]])
  cloth('#deac64', [[-0.75, -2.34], [0.6, -2.18], [0.52, -1.94], [-0.8, -2.06]])
  cloth('#e8b38a', [[-0.25, -4.98], [0.76, -4.96], [0.78, -4.53], [1.03, -4.33], [0.73, -4.29], [0.62, -3.79], [0, -3.7], [-0.33, -4.12]])
  cloth('#574539', [[-0.47, -4.93], [0.11, -4.94], [-0.05, -4.26], [-0.42, -4.24]])
  cloth('#b88846', [[-1.24, -4.89], [-0.62, -5.11], [-0.15, -5.73], [0.46, -5.78], [1.15, -5.09], [1.6, -4.93], [0.46, -4.79]])
  cloth('#d5a762', [[-1.1, -4.94], [-0.48, -5.12], [0.94, -5.13], [1.42, -4.95]])
  cloth('#674e39', [[-0.54, -5.13], [-0.42, -5.29], [0.94, -5.28], [1.08, -5.13]])
  ink.beginFill('#43342b').drawCircle(x + 0.57 * z, y - (4.52 + lift) * z, 0.105 * z).endFill()
  cloth('#e4bf7c', [[0.03, -3.74], [0.59, -3.8], [0.77, -3.55], [0.35, -3.38]])
  limb('#487975', 0.5, [[0.29, -3.5 - lift], [0.92, -2.65 - lift]])
  limb('#e3a679', 0.4, [[0.92, -2.65 - lift], [1.38, -1.77], [1.63, -1.46]])
}

function drawGrainCart (ink, x, y, z, distance) {
  const timber = '#935c32'; const iron = '#3e3d3c'
  // Two sacks of wheat rise above the planked sides of the handcart.
  for (const [offset, lift] of [[-1.12, 0.33], [0.97, 0]]) {
    const sx = x + offset * z; const sy = y - (1.75 + lift) * z
    ink.setStrokeStyle(0.16 * z).beginStroke('#684a34').beginFill('#dfb979')
      .moveTo(sx - 0.37 * z, sy - 1.48 * z).lineTo(sx - 0.56 * z, sy - 1.94 * z)
      .lineTo(sx + 0.58 * z, sy - 1.91 * z).lineTo(sx + 0.37 * z, sy - 1.49 * z)
      .quadraticCurveTo(sx + 1.5 * z, sy, sx + 0.8 * z, sy + 0.39 * z)
      .lineTo(sx - 0.78 * z, sy + 0.39 * z).quadraticCurveTo(sx - 1.49 * z, sy, sx - 0.37 * z, sy - 1.48 * z)
      .closePath().endFill().endStroke()
    ink.beginFill('#8e5344').drawRect(sx - 0.45 * z, sy - 1.55 * z, 0.9 * z, 0.2 * z).endFill()
    ink.setStrokeStyle(0.12 * z, 'round').beginStroke('#a87f4d')
      .moveTo(sx, sy - 0.01 * z).lineTo(sx, sy - 1.16 * z)
      .moveTo(sx, sy - 0.38 * z).lineTo(sx - 0.29 * z, sy - 0.7 * z)
      .moveTo(sx, sy - 0.64 * z).lineTo(sx + 0.28 * z, sy - 0.95 * z).endStroke()
  }
  ink.setStrokeStyle(0.35 * z, 'round').beginStroke('#634d39')
    .moveTo(x - 2 * z, y - z).lineTo(x - 3.42 * z, y - 1.5 * z).endStroke()
  ink.setStrokeStyle(0.18 * z).beginStroke('#4f4133').beginFill(timber)
    .drawRoundRect(x - 2.52 * z, y - 1.85 * z, 5.04 * z, 1.2 * z, 0.22 * z).endFill().endStroke()
  ink.beginFill('#cca270').drawRect(x - 2.48 * z, y - 1.88 * z, 4.96 * z, 0.22 * z).endFill()
  ink.beginFill(iron).drawRect(x - 1.83 * z, y - 1.68 * z, 0.26 * z, 1.02 * z)
    .drawRect(x + 1.57 * z, y - 1.68 * z, 0.26 * z, 1.02 * z).endFill()
  for (const dx of [-1.55, 1.55]) {
    const cx = x + dx * z; const cy = y - 0.57 * z
    ink.setStrokeStyle(0.17 * z).beginStroke(iron).beginFill('#b1875a').drawCircle(cx, cy, 0.67 * z).endFill().endStroke()
    ink.setStrokeStyle(0.12 * z).beginStroke('#654733')
    for (let i = 0; i < 4; i++) {
      const angle = distance / 0.67 + i * Math.PI / 2
      ink.moveTo(cx, cy).lineTo(cx + Math.cos(angle) * 0.56 * z, cy + Math.sin(angle) * 0.56 * z)
    }
    ink.endStroke().beginFill('#e2c084').drawCircle(cx, cy, 0.18 * z).endFill()
  }
}

function drawGrainConvoy (floor, ink, design, hero, world, camera) {
  const [rackX, rackY] = perchAt(design)
  const rack = camera.worldToCanvas({ x: rackX, y: rackY })
  const z = 10 * camera.zoom
  drawPerch(ink, rack.x, rack.y, z)
  drawPigeon(ink, rack.x, rack.y - 3.1 * z, z, false, world.age)
  drawEnvelope(ink, rack.x, rack.y - 2.65 * z, z * 0.74)
  const [x, y] = cartAt(design, hero)
  const cart = camera.worldToCanvas({ x, y })
  const distance = x - (design.gates[0].approach[0] - 5)
  floor.beginFill('rgba(43,31,27,0.30)').drawEllipse(cart.x - 2.75 * z, cart.y - 0.55 * z, 5.9 * z, 0.98 * z).endFill()
  drawPorter(ink, cart.x, cart.y, z, distance)
  drawGrainCart(ink, cart.x, cart.y, z, distance)
}

module.exports = { drawPostLetter, drawGrainConvoy, letterStage, handoffPose, perchAt, cartAt }
