const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { course, tasks, hints: templates } = require('./lesson-curriculum')
const root = () => path.resolve(process.env.TEACHING_STATE_DIR || path.join(__dirname, 'state'))
const read = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { if (e.code === 'ENOENT') return null; throw e } }
function write (file, data) {
  const temp = file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp'
  fs.mkdirSync(path.dirname(file), { recursive: true })
  try { fs.writeFileSync(temp, JSON.stringify(data), { mode: 0o600 }); fs.renameSync(temp, file) } catch (error) { throw new (require('./student-accounts').PersistenceError)(error) } finally { fs.rmSync(temp, { force: true }) }
}
class RoomError extends Error { constructor (status, message) { super(message); this.status = status } }
function load () {
  const room = read(path.join(root(), 'lesson-room.json')) || { id: null, status: 'waiting', revision: 0, students: {}, hints: [], assignments: [] }
  if (room.schema === 2) return room
  const archives = path.join(root(), 'lesson-archive')
  if (room.id) {
    const original = path.join(root(), 'lesson-migration-originals', room.id + '.json')
    if (!fs.existsSync(original)) write(original, room)
  }
  const older = fs.existsSync(archives) ? fs.readdirSync(archives).filter(n => /^[a-f0-9]{24}\.json$/.test(n)).map(n => read(path.join(archives, n))).filter(Boolean).sort((a, b) => a.startedAt - b.startedAt) : []
  const assignments = new Map(); const students = {}; const hints = new Map()
  for (const source of [...older, room]) {
    for (const a of source.assignments || []) assignments.set(a.id, { ...a, classId: a.classId || source.id, classStartedAt: a.classStartedAt || source.startedAt, mode: a.mode || 'ordinary', outcomes: a.outcomes || {} })
    for (const [id, p] of Object.entries(source.students || {})) {
      students[id] = { ...students[id], ...p, results: { ...students[id]?.results, ...p.results }, assisted: { ...students[id]?.assisted, ...p.assisted } }
      for (const task of new Set([p.task, ...Object.keys(p.results || {})].filter(t => tasks[t]))) {
        if ((source.assignments || []).some(a => a.task === task && applies(a, id))) continue
        const key = `legacy-${source.id}-${task}`
        if (!assignments.has(key)) assignments.set(key, { id: key, task, targets: [], classId: source.id, classStartedAt: source.startedAt, publishedAt: source.startedAt, mode: 'ordinary', note: '', accepted: {}, outcomes: {} })
        assignments.get(key).targets.push(id)
      }
    }
    for (const h of source.hints || []) hints.set(h.id, h)
  }
  Object.assign(room, { schema: 2, assignments: [...assignments.values()], students, hints: [...hints.values()] })
  return save(room)
}
function applies (assignment, id) { return assignment.targets === 'all' || assignment.targets.includes(id) }
function availableAssignments (room, id) { return room.assignments.filter(a => !a.withdrawnAt && applies(a, id)) }
function sameIdentity (a, b) { return !!a && !!b && a.policy === b.policy && a.rules === b.rules && a.hash === b.hash }
function completed (session) { return require('./level-access').completed(null, session) }
function syncProgress (id, progress) {
  const room = join(id); const p = room.students[id]; let changed = false
  for (const a of availableAssignments(room, id)) {
    const session = progress[tasks[a.task].slug]
    const outcome = a.outcomes[id]
    if (outcome && !sameIdentity(outcome.gameplayIdentity, session?.gameplayIdentity)) { delete a.outcomes[id]; changed = true }
    if (a.mode !== 'rechallenge' && completed(session) && !a.outcomes[id]) {
      a.outcomes[id] = { complete: true, at: Date.now(), gameplayIdentity: session.gameplayIdentity, creditedPrior: true }
      p.results[a.task] = a.outcomes[id]; changed = true
    }
  }
  for (const [task, result] of Object.entries(p.results)) {
    if (result.gameplayIdentity && !sameIdentity(result.gameplayIdentity, progress[tasks[task]?.slug]?.gameplayIdentity)) { delete p.results[task]; changed = true }
  }
  const last = Object.entries(progress).filter(([, s]) => s.lastOpenedAt).sort((a, b) => b[1].lastOpenedAt.localeCompare(a[1].lastOpenedAt))[0]
  if (last && p.lastAdventure !== last[0]) { p.lastAdventure = last[0]; changed = true }
  if (changed) save(room)
  return room
}
function importProgress (id) {
  const accounts = require('./student-accounts'); const progress = accounts.readProgress(id)
  const current = load(); const sources = new Set([current.id, ...current.assignments.map(a => a.classId)].filter(Boolean))
  const marker = path.join(root(), 'lesson-imports', id + '.json'); const imported = read(marker) || {}
  let count = 0; let changed = false
  for (const roomId of sources) {
    for (const kind of ['lesson-progress', 'lesson-review']) {
      const key = kind + '/' + roomId
      if (imported[key] || count >= 100) continue
      const legacy = read(path.join(root(), kind, roomId, id + '.json')) || {}
      for (const [slug, session] of Object.entries(legacy)) {
        if (!progress[slug]) progress[slug] = session
        else if (JSON.stringify(progress[slug]) !== JSON.stringify(session)) {
          progress[slug].importedSnapshots ||= []
          if (!progress[slug].importedSnapshots.some(s => s.source === key)) progress[slug].importedSnapshots.push({ source: key, session })
        }
        changed = true
      }
      imported[key] = true; count++
    }
  }
  if (changed) accounts.saveProgress(id, progress)
  if (count) write(marker, imported)
  return progress
}
function save (room, bump = false) { if (bump) room.revision++; write(path.join(root(), 'lesson-room.json'), room); return room }
function requireLive (room) { if (room.status !== 'live') throw new RoomError(409, '当前没有正在进行的课堂。') }
function control (room, teacher, revision) {
  if (room.controller !== teacher.id) throw new RoomError(409, '此设备目前仅查看，请先接管课堂。')
  if (Number(revision) !== room.revision) throw new RoomError(409, '课堂状态已经更新，请查看最新状态后再操作。')
}
function latestAssignment (room, id) { return availableAssignments(room, id).at(-1) }
function join (id) {
  const room = load()
  if (room.students[id]) return room
  room.students[id] = { task: null, attempt: 1, results: {}, assisted: {}, lastError: '', joinedAt: Date.now() }
  return save(room)
}
function command (teacher, input) {
  let room = load()
  if (input.action === 'start') {
    if (room.status === 'live') throw new RoomError(409, '课堂已经开始，请先结束当前课堂。')
    if (Number(input.revision) !== room.revision) throw new RoomError(409, '课堂状态已更新，请刷新。')
    if (room.id && !fs.existsSync(path.join(root(), 'lesson-archive', room.id + '.json'))) write(path.join(root(), 'lesson-archive', room.id + '.json'), room)
    room = { ...room, id: crypto.randomBytes(12).toString('hex'), status: 'live', revision: room.revision, controller: teacher.id, controllerUser: teacher.user, courseId: course.id, group: 0, phase: 'present', paused: false, gathered: false, gatherEvent: null, startedAt: Date.now() }
    return save(room, true)
  }
  if (input.action !== 'withdraw' && input.action !== 'takeover') requireLive(room)
  if (input.action === 'takeover') {
    room.controller = teacher.id; room.controllerUser = teacher.user
    return save(room, true)
  }
  control(room, teacher, input.revision)
  if (input.action === 'phase') {
    if (!['present', 'explain', 'practice', 'review'].includes(input.phase)) throw new RoomError(400, '未知课堂环节。')
    room.phase = input.phase
  } else if (input.action === 'gather') { room.gatherEvent = { id: crypto.randomBytes(12).toString('hex'), at: Date.now() }; room.phase = 'explain' } else if (input.action === 'pause') room.phase = 'explain'
  else if (input.action === 'resume') { room.paused = false; room.gathered = false; room.phase = 'practice' } else if (input.action === 'advance') {
    if (room.group + 1 >= course.groups.length) throw new RoomError(409, '已经是最后一组，可以进入总结或结束课堂。')
    room.group++; room.phase = 'explain'
  } else if (input.action === 'end') { room.status = 'ended'; room.paused = false; room.endedAt = Date.now() } else if (input.action === 'assign') {
    if (!Object.hasOwn(tasks, input.task)) throw new RoomError(400, '请选择有效任务。')
    const all = input.targets === 'all'
    if (!all && (!Array.isArray(input.targets) || !input.targets.length || input.targets.length > 200 || input.targets.some(id => typeof id !== 'string' || !/^\d{4,20}$/.test(id)))) throw new RoomError(400, '请填写4—20位数字学号；最多200人。学生无需提前进入课堂。')
    const note = typeof input.note === 'string' ? input.note.trim() : ''
    if (note.length > 400) throw new RoomError(400, '任务说明最多400字。')
    const assignment = { id: crypto.randomBytes(12).toString('hex'), task: input.task, targets: all ? 'all' : [...new Set(input.targets)], note, publishedAt: Date.now(), classId: room.id, classStartedAt: room.startedAt, mode: input.mode === 'rechallenge' ? 'rechallenge' : 'ordinary', accepted: {}, outcomes: {}, attempts: {} }
    room.assignments ||= []; room.assignments.push(assignment)
    if (all) { const group = course.groups.findIndex(g => Object.hasOwn(g.tasks, input.task)); if (group >= 0) room.group = group }
  } else if (input.action === 'withdraw') {
    const assignment = room.assignments.find(a => a.id === input.assignmentId)
    if (!assignment) throw new RoomError(404, '任务不存在。')
    assignment.withdrawnAt ||= Date.now()
  } else if (input.action === 'hint') {
    const ids = input.targets === 'all' ? Object.keys(room.students) : input.targets
    if (!Array.isArray(ids) || !ids.length || ids.length > 200 || ids.some(id => !room.students[id])) throw new RoomError(400, '请先选择已进入课堂的学生。')
    if (![1, 2, 3].includes(Number(input.level))) throw new RoomError(400, '提示级别须为1、2或3。')
    const text = typeof input.text === 'string' ? input.text.trim() : ''; const code = typeof input.code === 'string' ? input.code.trim() : ''
    if (text.length > 800 || code.length > 1200) throw new RoomError(400, '提示太长，请保留一个明确操作。')
    for (const id of new Set(ids)) {
      const p = room.students[id]; const template = templates(p.task)[Number(input.level) - 1]
      if (!template) continue
      room.hints.push({ id: crypto.randomBytes(12).toString('hex'), studentId: id, task: p.task, attempt: p.attempt || 1, attemptId: p.currentAttemptId, level: Number(input.level), text: text || template.text, code: code || template.code || '', target: template.target, sentAt: Date.now(), deliveredAt: null, seenAt: null })
      if ((Number(input.level) >= 2 || code)) {
        p.assisted[p.task] = true
        if (p.currentAttemptId) { p.attemptAssistance ||= {}; p.attemptAssistance[p.currentAttemptId] = true }
      }
    }
  } else throw new RoomError(400, '未知课堂操作。')
  return save(room, true)
}
function currentTasks (studentId) {
  const room = load()
  if (room.status !== 'live') return []
  const active = availableAssignments(room, studentId).filter(a => a.classId === room.id)
  return active.map(a => ({ slug: tasks[a.task].slug, title: tasks[a.task].title, id: a.id })).reverse()
}
function studentView (id) {
  const room = load(); const p = room.students[id]
  const assignments = room.assignments.filter(a => applies(a, id)).map(a => ({ ...a, targets: undefined, accepted: undefined, outcomes: undefined, attempts: undefined, detail: { id: a.task, ...tasks[a.task] }, previousClass: a.classId !== room.id, complete: !!a.outcomes[id]?.complete, started: !!a.accepted[id] }))
  const recommendation = room.status === 'live' ? assignments.findLast(a => !a.previousClass && !a.withdrawnAt) : null
  return { studentId: id, id: room.id, status: room.status, revision: room.revision, title: course.title, phase: room.phase, gathered: false, paused: false, gatherEvent: room.gatherEvent, assignments, recommendation, lastAdventure: p?.lastAdventure || null, task: tasks[p?.task] ? { id: p.task, ...tasks[p.task], note: p.assignmentNote || '' } : null, progress: Object.entries(p?.results || {}).filter(([, r]) => r.complete).map(([id, result]) => ({ id, title: tasks[id]?.title, ...result })), result: p?.results[p.task], offeredTask: recommendation ? { ...recommendation.detail, assignmentId: recommendation.id, note: recommendation.note } : null, next: recommendation ? { task: recommendation.task, detail: recommendation.detail } : null, reviewTasks: [], hints: room.hints.filter(h => h.studentId === id && h.task === p?.task && (h.attemptId ? h.attemptId === p.currentAttemptId : (h.attempt || 1) === (p.attempt || 1))).map(({ studentId, ...h }) => h) }
}
function entry (id, assignmentId) {
  const room = join(id)
  const assignment = assignmentId ? availableAssignments(room, id).find(a => a.id === assignmentId) : latestAssignment(room, id)
  if (!assignment) throw new RoomError(409, '任务已撤回或尚未发布，请查看任务板或自由选图。')
  return assignment
}
function move (id, roomId, action, assignmentId, attemptId) {
  const assignment = entry(id, assignmentId); const room = load(); const a = room.assignments.find(a => a.id === assignment.id); const p = room.students[id]
  a.accepted[id] ||= Date.now(); a.attempts ||= {}
  if (attemptId) a.attempts[id] = attemptId
  p.task = a.task; p.acceptedAssignmentId = a.id; p.assignmentNote = a.note; p.lastError = ''
  p.currentAttemptId = attemptId || `ordinary:${a.task}`
  p.assisted[a.task] = p.attemptAssistance?.[p.currentAttemptId] ?? (a.mode === 'rechallenge' ? false : !!p.assisted[a.task])
  save(room)
  return `/play/level/${tasks[a.task].slug}?codeLanguage=python`
}
function acknowledge (id, roomId, hintId, kind) {
  const room = load()
  if (room.id !== roomId || !['delivered', 'seen'].includes(kind)) throw new RoomError(409, '提示已经过期。')
  const hint = room.hints.find(h => h.id === hintId && h.studentId === id)
  if (!hint) throw new RoomError(404, '提示不存在。')
  if (!hint.deliveredAt) hint.deliveredAt = Date.now()
  if (kind === 'seen') hint.seenAt ||= Date.now()
  return save(room)
}
function access (id, slug, operation) { return load().assignments.some(a => applies(a, id) && (!a.withdrawnAt || operation === 'save') && tasks[a.task]?.slug === slug) ? { allowed: true } : null }
function progressFile (roomId, id, review = false) {
  if (!/^[a-f0-9]{24}$/.test(roomId) || !/^\d{4,20}$/.test(id)) throw new RoomError(400, '课堂记录身份无效。')
  return path.join(root(), review ? 'lesson-review' : 'lesson-progress', roomId, id + '.json')
}
function store (roomId, review = false) {
  return { readProgress: id => read(progressFile(roomId, id, review)) || {}, saveProgress: (id, data) => write(progressFile(roomId, id, review), data) }
}
function visit (id, slug, attemptId) {
  const room = join(id); const p = room.students[id]
  const task = Object.keys(tasks).find(t => tasks[t].slug === slug) || null
  const currentAttemptId = attemptId || (task ? `ordinary:${task}` : null)
  if (p.lastAdventure === slug && p.task === task && p.currentAttemptId === currentAttemptId) return
  p.lastAdventure = slug; p.task = task; p.currentAttemptId = currentAttemptId
  if (task && attemptId) p.assisted[task] = !!p.attemptAssistance?.[attemptId]
  save(room)
}
function record (roomId, id, slug, session) {
  const room = join(id); const p = room.students[id]
  if (!p.lastAdventure || p.lastAdventure === slug) p.lastError = session.learningFeedback || ''
  if (session.teachingComplete && session.gameplayIdentity) {
    for (const a of availableAssignments(room, id).filter(a => tasks[a.task].slug === slug)) {
      if (a.mode === 'rechallenge' && (!a.attempts?.[id] || a.attempts[id] !== session.assignmentAttemptId)) continue
      const assisted = a.mode === 'rechallenge' ? !!p.attemptAssistance?.[a.attempts[id]] : !!p.assisted[a.task]
      const independent = !['basic', 'remedial', 'challenge'].includes(a.task) && !assisted
      a.outcomes[id] = { complete: true, independent, assisted, at: Date.now(), gameplayIdentity: session.gameplayIdentity }
      p.results[a.task] = a.outcomes[id]
    }
  }
  save(room)
}
function reportError (id, roomId, message) {
  const room = load(); if (room.id !== roomId || !room.students[id]) return
  room.students[id].lastError = String(message || '').slice(0, 500); save(room)
}
module.exports = { RoomError, load, currentTasks, join, command, studentView, move, entry, acknowledge, access, store, record, reportError, syncProgress, importProgress, completed, visit }
