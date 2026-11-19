const { RESCUE_WATERLINE } = require('./river-view')
const { drawCellCorners } = require('./grid-space')
// Screen-space painting at a low pixel resolution keeps the rural scenery crisp.
// Only the trail, structures and terrain borders use world coordinates.
function paintCountryside (canvas, design, cells, camera) {
  const ctx = canvas.getContext('2d')
  const w = canvas.width; const h = canvas.height
  const sx = w / camera.canvasWidth; const sy = h / camera.canvasHeight
  const r = Math.round
  const p = (x, y) => {
    const pixel = camera.worldToCanvas({ x, y })
    return [r(pixel.x * sx), r(pixel.y * sy)]
  }
  const u = 10 * camera.zoom * sx
  const rect = (x, y, width, height, color) => {
    ctx.fillStyle = color
    ctx.fillRect(r(x), r(y), Math.max(1, r(width)), Math.max(1, r(height)))
  }
  const poly = (points, color) => {
    ctx.fillStyle = color
    ctx.beginPath(); ctx.moveTo(r(points[0][0]), r(points[0][1]))
    for (const pt of points.slice(1)) ctx.lineTo(r(pt[0]), r(pt[1]))
    ctx.closePath(); ctx.fill()
  }
  const slab = (x, y, width, depth, color) => {
    const [left, top] = p(x, y + depth)
    const [right, bottom] = p(x + width, y)
    rect(left, top, right - left, bottom - top, color)
  }
  let seed = 7801 + design.index
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const dusk = design.river?.mode === 'lamps'
  const horizon = Math.round(h * 0.20)

  rect(0, 0, w, h, dusk ? '#c3aaa2' : '#b6d9d1')
  for (const [cx, cy, span] of [[0.20, 0.065, 0.09], [0.68, 0.045, 0.12], [0.88, 0.10, 0.075]]) {
    const x = cx * w; const y = cy * h; const size = span * w
    rect(x, y, size, 3, '#f3eed3'); rect(x + size * 0.12, y - 2, size * 0.68, 3, '#f8f2da')
    rect(x + size * 0.31, y - 4, size * 0.26, 3, '#f8f2da')
  }
  // Distant ridges recede into the cool sky, while foreground grass is warmer.
  for (const [base, amplitude, freq, color] of [[-0.06, 0.035, 8, '#93b7ac'], [-0.018, 0.024, 11, '#749b86'], [0.023, 0.018, 9, '#547e68']]) {
    for (let x = 0; x < w; x += 3) {
      const y = horizon + h * (base + amplitude * (Math.sin(freq * x / w + freq) + 0.35 * Math.cos(freq * 2.4 * x / w)))
      rect(x, y, 3, h - y, color)
    }
  }
  if (design.river?.mode === 'rescue') {
    const [, deckY] = p(...design.exit)
    const [startX, startY] = p(...design.start)
    const surface = deckY + RESCUE_WATERLINE * u
    const far = horizon + h * 0.035
    // Open water reaches the canvas edges. Its cutaway shares the hook's zero-depth line.
    const sea = ctx.createLinearGradient(0, far, 0, h)
    sea.addColorStop(0, '#9ebeb4')
    sea.addColorStop(Math.max(0.01, Math.min(0.97, (surface - far) / (h - far))), '#60a9aa')
    sea.addColorStop(1, '#244b63')
    rect(0, far, w, h - far, sea)
    const deep = ctx.createLinearGradient(0, surface, 0, h)
    deep.addColorStop(0, '#4b999f'); deep.addColorStop(0.25, '#367886'); deep.addColorStop(1, '#1c455b')
    rect(0, surface, w, h - surface, deep)
    // Broken wave crests increase in length toward the viewer.
    for (let i = 0; i < 100; i++) {
      const t = random(); const x = random() * w
      rect(x, far + (surface - far) * t, 1 + t * (2 + random() * 8), 1, i % 3 ? '#85bdb5' : '#b4d4c7')
    }
    for (let x = 0; x < w; x += 5) {
      const wave = Math.sin(x / (5 * u)) * 0.18 * u
      rect(x, surface + wave - 1, 5, 1, '#b2d9ca')
    }
    // A distant sail gives the bay scale without putting another object on the route.
    const mast = w * 0.83; const boatY = far + (surface - far) * 0.32; const sail = Math.min(u * 2.7, (surface - far) * 0.35)
    rect(mast, boatY - sail, 1, sail, '#638583')
    poly([[mast - 1, boatY - sail], [mast - 1, boatY - 2], [mast - sail * 0.65, boatY - 2]], '#e2dbbd')
    poly([[mast + 1, boatY - sail * 0.74], [mast + 1, boatY - 2], [mast + sail * 0.39, boatY - 2]], '#bcbeaa')
    poly([[mast - sail * 0.8, boatY], [mast + sail * 0.65, boatY], [mast + sail * 0.45, boatY + 2], [mast - sail * 0.49, boatY + 2]], '#688986')

    // A sloping seabed, well below the deepest possible rescue, continues into open sea.
    const bed = x => Math.max(surface + 10.8 * u, h * (0.85 + 0.055 * Math.sin(x / w * 5.8) + 0.04 * x / w))
    const posts = [[design.start[0] - 4, design.start[1] - 5], [design.start[0] + 4, design.start[1] - 5],
      [design.exit[0] - 4, design.exit[1] - 5], [design.exit[0] + 4.9, design.exit[1] - 5]]
    for (const [px, py] of posts) {
      const [x, y] = p(px, py); const length = bed(x) - y + 2
      rect(x - 0.36 * u, y, 0.72 * u, length, '#566c65')
      rect(x - 0.36 * u, y, 0.2 * u, length, '#86907b')
    }
    const bedLine = []
    for (let x = 0; x < w + 6; x += 5) bedLine.push([x, bed(x)])
    poly([...bedLine, [w, h], [0, h]], '#365b61')
    for (let i = 0; i < 65; i++) {
      const x = random() * w; const y = bed(x) + random() * 0.12 * h
      rect(x, y, 1 + random() * 4, 1, i % 2 ? '#527575' : '#294f58')
    }
    for (const x of [w * 0.19, w * 0.25, w * 0.76, w * 0.91, w * 0.94]) {
      const y = bed(x) + 2
      for (let j = 0; j < 4; j++) {
        const root = x + j * 1.7; const height = (1 + random() * 2.4) * u
        poly([[root, y], [root - 1, y - height * 0.45], [root + 2, y - height * 0.72], [root + 1, y - height], [root + 4, y - height * 0.68], [root + 2, y - height * 0.35], [root + 2, y]], '#31666b')
      }
    }

    // The approach is on a rocky headland, with the L-shaped timber pier tied into it.
    const coast = [[0, startY - 3 * u], [startX - 8 * u, startY - 4 * u], [startX - 5 * u, startY - 2 * u],
      [startX - 4 * u, startY + u], [startX + 2 * u, startY + 2.4 * u], [startX + 3 * u, startY + 6 * u],
      [startX + 1 * u, startY + 9 * u], [startX + 4 * u, h]]
    poly([...coast.map(([x, y]) => [x + 1.2 * u, y + 1.8 * u]), [0, h]], '#526665')
    poly([...coast, [0, h]], '#9d987b')
    poly([[0, startY - 3 * u], ...coast.slice(1, 6), [startX - 1.4 * u, startY + 5 * u], [0, startY + 7 * u]], '#a1a775')
    for (let i = 0; i < 45; i++) {
      const x = random() * Math.max(0, startX - 7 * u); const y = startY + 2 * u + random() * 6 * u
      rect(x, y, 1 + random() * 4, 1, i % 2 ? '#b3af88' : '#888f70')
    }
    // Sand leads from the left bank directly onto the first deck board.
    poly([[0, startY + 0.1 * u], [startX, startY - 1.7 * u], [startX, startY + 1.4 * u], [0, startY + 3.2 * u]], '#ccba91')
    for (const { x, y } of cells) {
      slab(x - 6, y - 6, 12, 12, '#755b46')
      for (let j = 0; j < 6; j++) {
        slab(x - 5.9, y - 5.8 + j * 2, 11.8, 1.82, ['#bc956a', '#c9a579', '#b99167'][j % 3])
        const [gx, gy] = p(x - 4 + random() * 3, y - 5 + j * 2)
        rect(gx, gy, (1 + random() * 2) * u, 1, '#a98763')
      }
    }
    return
  }
  const groundTop = horizon + Math.round(h * 0.043)
  rect(0, groundTop, w, h - groundTop, '#8fa464')
  for (let x = 0; x < w; x += 3) rect(x, groundTop - random() * 2, 3, 4, '#a9b975')
  for (let i = 0; i < w * h / 82; i++) {
    const x = random() * w; const y = groundTop + random() * (h - groundTop)
    const color = ['#849c60', '#809659', '#9cad6a', '#a5b572'][i % 4]
    rect(x, y, 1 + random() * 5, 1, color)
    if (i % 5 === 0) { rect(x + 1, y - 1, 1, 2, color); rect(x + 3, y - 2, 1, 2, color) }
  }
  const tree = (x, y, size) => {
    const s = size
    const crown = (dx, dy, factor, color) => {
      const a = s * factor; const cx = x + dx * s; const cy = y + dy * s
      poly([[cx - a, cy], [cx - a, cy - a * 0.36], [cx - a * 0.7, cy - a * 0.36], [cx - a * 0.7, cy - a * 0.7], [cx - a * 0.42, cy - a * 0.7], [cx - a * 0.42, cy - a], [cx + a * 0.32, cy - a], [cx + a * 0.32, cy - a * 0.72], [cx + a * 0.68, cy - a * 0.72], [cx + a * 0.68, cy - a * 0.46], [cx + a * 0.92, cy - a * 0.46], [cx + a * 0.92, cy], [cx + a * 0.57, cy], [cx + a * 0.57, cy + a * 0.14], [cx - a * 0.52, cy + a * 0.14], [cx - a * 0.52, cy]], color)
    }
    rect(x - s * 0.64, y - 1, s * 1.6, s * 0.12, '#708852')
    rect(x - s * 0.12, y - s * 0.87, s * 0.28, s * 0.88, '#615c3f')
    rect(x - s * 0.11, y - s * 0.58, s * 0.08, s * 0.57, '#95815a')
    crown(0, -0.68, 1, '#426e52'); crown(-0.17, -0.93, 0.82, '#608651')
    crown(-0.24, -1.13, 0.5, '#819951'); crown(0.38, -0.96, 0.36, '#74934e')
  }
  // Trees frame the clearing. Their roots stay outside the playable corridor.
  const pathLeft = p(design.start[0] - 6, 0)[0]
  const pathRight = p(design.index === 4 ? design.gates[0].at[0] + 4 : design.exit[0] + 6, 0)[0]
  for (const [x, y, size] of [[pathLeft - 4.2 * u, h * 0.51, 3.8], [pathRight + 5.5 * u, h * 0.48, 4.6], [pathRight + 10 * u, h * 0.61, 4.5], [pathLeft - 8 * u, h * 0.84, 5.1]]) tree(x, y, size * u)
  // Recently harvested strips flank the lower meadow. Broken stalks give the
  // granary a reason to be here while keeping the terrain outside the trail legible.
  const stubbleX = design.index === 4 ? w * 0.64 : w * 0.07
  const stubbleY = h * 0.82
  for (let row = 0; row < 5; row++) {
    const y = stubbleY + row * h * 0.03
    const x = stubbleX - row * 1.5
    const length = w * (0.24 + row * 0.014)
    poly([[x, y], [x + length, y - 4], [x + length - 3, y - 1], [x - 2, y + 3]], '#a69d63')
    for (let j = 3; j < length - 2; j += 6 + random() * 4) {
      const top = y - 4 * j / length
      rect(x + j, top - 2, 1, 3, '#b0a267')
      rect(x + j - 1, top - 3, 1, 2, '#cebd7d')
    }
  }
  const mitre = (x, y, size) => { rect(x, y + 1, size + 2, size - 1, '#8a8e6e'); rect(x + 1, y, size, size - 2, '#bcc0a0') }
  for (let i = 0; i < 24; i++) mitre(random() * w, groundTop + random() * (h - groundTop), 2 + random() * 2)

  // A small timber granary with an open, visibly empty bin. The route is painted
  // afterwards so the roof never obscures a destination or a moving character.
  if (!design.river) {
    const bx = design.index === 4 ? 8 : design.exit[0] + 1
    const by = design.index === 4 ? 28 : design.exit[1] + 14
    const [barnX, barnY] = p(bx, by); const s = u * 0.83
    const timber = (x, y, width, height, color) => rect(barnX + s * x, barnY + s * y, width * s, height * s, color)
    const roof = (points, color) => poly(points.map(([x, y]) => [barnX + x * s, barnY + y * s]), color)
    timber(-5, -0.4, 11, 0.8, '#728350')
    timber(-4.3, -5.5, 8.6, 5.4, '#a87950')
    timber(-4.25, -4.9, 0.48, 4.9, '#76553e'); timber(3.75, -4.9, 0.48, 4.9, '#76553e')
    for (let i = 0; i < 4; i++) timber(-3.73, -4.55 + i * 1.0, 7.5, 0.16, '#c69769')
    timber(-1.5, -3.4, 3.15, 3.25, '#574a39'); timber(-1.1, -2.8, 2.35, 2.7, '#444438')
    roof([[-5.3, -5.15], [-1.6, -8.1], [3.1, -8.1], [5.5, -5.1]], '#855b42')
    for (let i = 0; i < 3; i++) timber(-3.4 + i * 0.63, -6.07 - i * 0.61, 7.7 - i * 1.5, 0.28, '#bd8957')
    timber(-5.15, -5.15, 10.5, 0.45, '#664f3b')
    timber(-3.4, -4.24, 1.48, 1.4, '#624d38'); timber(-3.24, -4.1, 0.94, 0.92, '#dac28b')
    timber(-2.87, -4.12, 0.16, 1.0, '#866642')
    timber(1.72, -3.25, 1.42, 3.04, '#a28259')
    roof([[1.76, -3.04], [1.92, -3.12], [3.0, -0.48], [2.83, -0.44]], '#c2a475')
    for (let i = 0; i < 8; i++) timber(-2.86 + i * 0.83, -5.8, 0.15, 0.54, '#976943')
    timber(3.1, -1.33, 2.8, 1.33, '#896b48'); timber(3.02, -1.42, 3.05, 0.27, '#dcb684')
  }
  if (design.river && design.river.mode !== 'sack') {
    const bank = p(0, 18)[1]
    const far = Math.min(bank - 5, Math.max(0, p(0, 36)[1]))
    rect(0, far, w, bank - far, design.river.mode === 'lamps' ? '#668b90' : '#75a8a5')
    rect(0, far - 2, w, 2, '#899e79'); rect(0, bank - 2, w, 2, '#c2bb8a')
    for (let i = 0; i < 120; i++) rect(random() * w, far + random() * (bank - far), 2 + random() * 8, 1, '#9ac2b6')
  }
  // Dirt banks follow the exact walkable cells. Vegetation never implies another tile.
  const occupied = new Set(cells.map(cell => cell.x + ',' + cell.y))
  const has = (x, y) => occupied.has(x + ',' + y)
  for (const { x, y } of cells) slab(x - 6, y - 6, 12, 12, '#a58658')
  for (const { x, y } of cells) {
    const left = has(x - 12, y) ? 0 : 0.4
    const bottom = has(x, y - 12) ? 0 : 0.65
    const right = has(x + 12, y) ? 0 : 0.4
    const top = has(x, y + 12) ? 0 : 0.4
    slab(x - 6 + left, y - 6 + bottom, 12 - left - right, 12 - bottom - top, '#d5b782')
    for (let j = 0; j < 18; j++) {
      const [px, py] = p(x - 5 + random() * 10, y - 5 + random() * 10)
      rect(px, py, (0.18 + random() * 0.34) * u, 1, j % 3 ? '#c5a775' : '#e8cc96')
    }
  }
  for (const { x, y } of cells) {
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        if (has(x + 12 * dx, y) || has(x, y + 12 * dy)) continue
        const corner = (a, b) => p(x + dx * (6 - a), y + dy * (6 - b))
        poly([corner(0, 0), corner(1.0, 0), corner(1.0, 0.34), corner(0.4, 0.34), corner(0.4, 0.94), corner(0, 0.94)], '#8fa464')
      }
    }
  }
  // Short fences mark the outer boundaries. The guard stands beside the eastern bend.
  function fence (x1, y1, x2, y2) {
    const [x, y] = p(x1, y1); const [xx, yy] = p(x2, y2)
    const post = (left, base) => {
      rect(left - 0.25 * u, base - 2.0 * u, 0.53 * u, 2.0 * u, '#735d3d')
      rect(left - 0.25 * u, base - 2.03 * u, 0.47 * u, 0.36 * u, '#d1ad72')
    }
    ctx.strokeStyle = '#947546'; ctx.lineWidth = Math.max(1, r(0.37 * u))
    ctx.beginPath(); ctx.moveTo(x, y - 1.38 * u); ctx.lineTo(xx, yy - 1.38 * u); ctx.stroke()
    post(x, y); post(xx, yy)
  }
  if (design.index === 4) {
    fence(6, 19, 16, 19); fence(31, 20, 31, 29)
    fence(18, 4.5, 28.5, 4.5)
  } else if (!design.river) {
    fence(30, 19, 35, 19); fence(36, 19, 36, 26)
    fence(36, 1, 36, 5.3)
    const [x, y] = p(36, 18)
    rect(x - 0.38 * u, y - 5.8 * u, 0.76 * u, 5.8 * u, '#644e39')
    poly([[x + 0.4 * u, y - 5.7 * u], [x + 3.4 * u, y - 5.7 * u], [x + 2.5 * u, y - 5.04 * u], [x + 3.4 * u, y - 4.42 * u], [x + 0.4 * u, y - 4.42 * u]], '#ac5943')
    const [dx, dy] = design.exit
    for (let i = 0; i < 5; i++) slab(dx - 4.6, dy - 4.5 + i * 1.8, 9.2, 1.6, i % 2 ? '#bd9866' : '#c9a673')
  }
  // A few near-field clumps and wildflowers give the foreground a different scale.
  for (let i = 0; i < w / 6; i++) {
    const x = random() * w; const y = h * (0.82 + random() * 0.18)
    rect(x, y - 2, 1, 4, '#758e51'); rect(x + 2, y - 3, 1, 3, '#789658')
    if (i % 5 === 0) { rect(x - 1, y - 3, 3, 2, '#e7d69a'); rect(x, y - 3, 1, 1, '#d9ab60') }
  }
}
// Small stones mark a one-command stride. Thin corner marks travel with the hero.
function drawTrailGrid (ink, cells, hero, camera) {
  const point = (x, y) => camera.worldToCanvas({ x, y })
  const seen = new Set(cells.map(cell => cell.x + ',' + cell.y))
  const z = 10 * camera.zoom
  for (const { x, y } of cells) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (!seen.has((x + 12 * dx) + ',' + (y + 12 * dy))) continue
      for (const offset of [-4.3, -3.7, 3.7, 4.3]) {
        const q = point(x + dx * 6 + dy * offset, y + dy * 6 + dx * offset)
        ink.beginFill('#99865d').drawEllipse(q.x - 0.27 * z, q.y, 0.54 * z, 0.21 * z).endFill()
      }
    }
  }
  if (!hero?.pos || hero.health <= 0) return
  const x = Math.round(hero.pos.x / 12) * 12; const y = Math.round(hero.pos.y / 12) * 12
  if (!seen.has(x + ',' + y)) return
  drawCellCorners(ink, [x, y], camera, '#f8df97', Math.max(1, z * 0.18))
}
module.exports = { paintCountryside, drawTrailGrid }
