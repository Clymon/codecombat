const { gatehousePose } = require('./interaction-rules')
function displayedGatehouse (gate, guard, age) {
  const accepted = ['opening', 'open'].includes(guard?.teachingGateStatus) ? guard.teachingGateMessageAt : null
  return gatehousePose(gate, guard?.teachingCalledAt, accepted, age)
}

function gateOpening (gate, guard, age) {
  if (guard?.teachingGateStatus === 'open') return 1
  if (guard?.teachingGateStatus === 'opening' && guard.pos) {
    const travel = Math.hypot(gate.aside[0] - gate.at[0], gate.aside[1] - gate.at[1])
    if (travel) return Math.min(1, Math.hypot(guard.pos.x - gate.at[0], guard.pos.y - gate.at[1]) / travel)
  }
  if (gate.openedAt != null) return Math.max(0, Math.min(1, age - gate.openedAt))
  return 0
}

// The lowered beam spans the road. The counterweight and the guard share the upper post.
function drawCrossingArm (ink, gate, lift, camera) {
  const z = 10 * camera.zoom
  const pivot = camera.worldToCanvas({ x: gate.at[0] - 1.6, y: gate.at[1] + 4.8 })
  const rest = camera.worldToCanvas({ x: gate.at[0] - 1.6, y: gate.at[1] - 4.8 })
  for (const p of [pivot, rest]) {
    ink.beginFill('#69513d').drawRect(p.x - 0.35 * z, p.y - 1.65 * z, 0.7 * z, 1.65 * z).endFill()
    ink.beginFill('#c3986c').drawRect(p.x - 0.52 * z, p.y - 1.85 * z, 1.04 * z, 0.38 * z).endFill()
  }
  const angle = lift * Math.PI / 2
  const dx = (rest.x - pivot.x + 1.15 * z) * Math.cos(angle)
  const dy = (rest.y - pivot.y) * Math.cos(angle) - 8.5 * z * Math.sin(angle)
  const x = pivot.x; const y = pivot.y - 1.45 * z
  const band = (from, to, color, weight) => ink.setStrokeStyle(weight * z, 'butt').beginStroke(color)
    .moveTo(x + dx * from, y + dy * from).lineTo(x + dx * to, y + dy * to).endStroke()
  band(-0.12, 1, '#493c31', 0.79); band(-0.12, 1, '#e7c47d', 0.51)
  for (const n of [0.08, 0.38, 0.68, 0.91]) band(n, n + 0.085, '#984c3d', 0.52)
  ink.beginFill('#5b605c').drawCircle(x, y, 0.48 * z).endFill()
  ink.beginFill('#f4ca80').drawCircle(x, y, 0.18 * z).endFill()
}

function drawGatehouse (ink, gate, guard, hero, world, camera) {
  const pose = displayedGatehouse(gate, guard, world.age)
  const p = camera.worldToCanvas({ x: pose.doorX, y: pose.doorY })
  const z = 10 * camera.zoom
  const rect = (x, y, w, h, c) => ink.beginFill(c).drawRect(p.x + x * z, p.y + y * z, w * z, h * z).endFill()
  const poly = (coords, color) => {
    ink.beginFill(color)
    coords.forEach(([x, y], i) => ink[i ? 'lineTo' : 'moveTo'](p.x + x * z, p.y + y * z))
    ink.closePath().endFill()
  }
  // Stone steps link the doorway to the speaking tile, even before the code runs.
  rect(-1.8, -0.05, 3.6, 0.56, '#a79e83'); rect(-2.15, 0.5, 4.3, 0.47, '#c2b99a')
  rect(-2.45, 0.96, 4.9, 0.48, '#aa9e82')
  rect(-4.4, -5.45, 8.8, 5.45, '#71513b'); rect(-4.08, -5.38, 8.16, 5.04, '#c6a77a')
  rect(-4.2, -5.3, 0.32, 5.3, '#6b4a38'); rect(3.83, -5.3, 0.37, 5.3, '#6b4a38')
  rect(-3.82, -0.82, 7.65, 0.46, '#97724f')
  rect(-1.32, -4.6, 2.66, 4.6, '#503b32')
  rect(-1.09, -4.36, 2.18, 4.36, '#292c2a')
  const doorWidth = 2.18 * (1 - pose.door) + 0.14 * pose.door
  rect(-1.09, -4.36, doorWidth, 4.35, '#875e41')
  if (pose.door < 0.8) {
    rect(-1.07, -3.66, doorWidth, 0.22, '#b88557')
    rect(-1.08 + doorWidth * 0.77, -2.07, 0.17, 0.27, '#eed295')
  }
  poly([[-4.94, -5.45], [-3.91, -6.99], [3.55, -6.99], [4.93, -5.45], [4.68, -5.1], [-4.7, -5.1]], '#574947')
  poly([[-4.7, -5.51], [-3.79, -6.79], [3.46, -6.79], [4.63, -5.51]], '#925744')
  rect(-4.77, -5.54, 9.5, 0.24, '#ca865b')
  rect(-3.79, -4.21, 2.15, 2.19, '#6b503b')
  rect(-3.62, -4.05, 1.82, 1.81, pose.visible < 1 ? '#ffdc84' : '#d6ba78')
  if (!pose.visible) {
    // A peaked cap behind the lit pane indicates someone is on duty.
    rect(-3.3, -3.45, 0.95, 0.18, '#645a47'); rect(-3.15, -3.71, 0.56, 0.38, '#75694e')
    rect(-3.03, -3.31, 0.44, 0.53, '#75694e'); rect(-3.33, -2.86, 0.94, 0.63, '#766b4d')
  }
  rect(-3.68, -3.13, 1.96, 0.13, '#896a48'); rect(-3.85, -2.16, 2.28, 0.21, '#8e6544')
  // A lantern hangs on the roadside; its glow draws attention to the window.
  rect(1.67, -4.45, 1.45, 0.2, '#67503e'); rect(2.69, -4.33, 0.12, 0.5, '#584635')
  rect(2.25, -3.83, 1.04, 0.22, '#665440'); rect(2.39, -3.61, 0.77, 0.79, '#ffd27a'); rect(2.32, -2.87, 0.95, 0.18, '#805638')
  if (hero?.pos && Math.abs(hero.pos.x - gate.approach[0]) < 1 && !guard?.teachingCalledAt) {
    const pulse = (1 + Math.sin(performance.now() / 440)) / 2
    ink.setStrokeStyle(0.13 * z).beginStroke('rgba(255,222,139,' + (0.35 + pulse * 0.52) + ')')
      .arc(p.x - 2.75 * z, p.y - 3.2 * z, (1.48 + 0.28 * pulse) * z, -2.88, -1.85).endStroke()
  }
  return pose
}

function drawGateBolts (ink, gates, world, camera, gatehouse) {
  const z = 10 * camera.zoom
  for (const gate of gates || []) {
    const guard = world.getThangByID(gate.id)
    if (gatehouse) {
      drawCrossingArm(ink, gate, displayedGatehouse(gate, guard, world.age).lift, camera)
      continue
    }
    const open = gateOpening(gate, guard, world.age)
    const horizontalRoad = gate.at[0] !== gate.approach[0]
    const towards = horizontalRoad ? Math.sign(gate.approach[0] - gate.at[0]) : Math.sign(gate.approach[1] - gate.at[1])
    const p = camera.worldToCanvas({
      x: gate.at[0] + (horizontalRoad ? towards * 1.6 : 0),
      y: gate.at[1] + (horizontalRoad ? 0 : towards * 1.6),
    })
    const dx = horizontalRoad ? 0 : 4.8 * z
    const dy = horizontalRoad ? 4.8 * z * camera.y2x : 0
    const light = open === 1 ? '#93f6ce' : '#f5a467'
    for (const side of [-1, 1]) {
      const x = p.x + dx * side; const y = p.y + dy * side
      const tipX = p.x + dx * side * open; const tipY = p.y + dy * side * open
      ink.beginFill('#302b29').drawEllipse(x - z * 0.9, y - z * 0.2, z * 1.8, z * 0.9).endFill()
      if (open < 1) {
        ink.setStrokeStyle(z * 0.63, 'butt').beginStroke('#342e2b').moveTo(x, y - z * 0.55).lineTo(tipX, tipY - z * 0.55).endStroke()
        ink.setStrokeStyle(z * 0.29, 'butt').beginStroke('#c69859').moveTo(x, y - z * 0.68).lineTo(tipX, tipY - z * 0.68).endStroke()
      }
      ink.beginFill('#383530').drawRect(x - z * 0.65, y - z * 1.4, z * 1.3, z * 1.5).endFill()
      ink.beginFill('#998365').drawRect(x - z * 0.8, y - z * 1.5, z * 1.6, z * 0.43).endFill()
      ink.beginFill(light).drawRect(x - z * 0.36, y - z * 1.03, z * 0.72, z * 0.45).endFill()
    }
  }
}

// Keep a guard's reply readable while paused, without re-announcing a seen line on replay.
function showGateBubble (reply, world, message, stamp, now) {
  if (reply.world !== world || world.age < reply.age) reply.active = null
  reply.world = world
  reply.age = world.age
  if (!message || !Number.isFinite(stamp) || stamp <= 0 || stamp > world.age + 0.0001) return false
  if (reply.active !== message) {
    reply.active = message
    reply.until = reply.shownMessages.has(message) ? 0 : now + Math.max(4500, Array.from(message).length * 230)
    reply.shownMessages.add(message)
  }
  return now < reply.until
}

module.exports = { drawGateBolts, gateOpening, showGateBubble, displayedGatehouse, drawGatehouse }
