const express = require('express')
const path = require('node:path')
const auth = require('./teacher-auth')
const accounts = require('./student-accounts')
const room = require('./lesson-room')
const pages = require('./lesson-pages')
const { tasks } = require('./lesson-curriculum')
const { ProgressError } = require('./learning-progress')
const headers = { 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; frame-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'", 'X-Frame-Options': 'DENY' }
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
function teacher (req, res) {
  const value = auth.current(req)
  if (!value) { res.status(401).json({ message: '请先登录教师账号。', loginUrl: '/teaching/teacher/login' }); return null }
  return value
}
function student (req, res) {
  const value = accounts.currentStudent(req)
  if (!value) res.status(401).json({ message: '请先使用学号登录。' })
  return value
}
function install (app, { readLevel, freeLifecycle }) {
  app.use(['/teaching/room', '/teaching/teacher/lesson'], (req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  const json = express.json({ limit: '12kb' }); const form = express.urlencoded({ extended: false, limit: '3kb' })
  for (const name of ['lesson.css', 'lesson-page.js', 'lesson-cabin.css', 'lesson-cabin.js', 'lesson-drafts.js', 'lesson-hub.js']) app.get('/teaching/' + name, (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(__dirname, name)))
  app.get('/teaching/teacher/login', (req, res) => res.set(headers).type('html').send(pages.login(accounts.formToken(req, res), !!auth.config())))
  app.post('/teaching/teacher/login', form, wrap(async (req, res) => {
    if (!accounts.validForm(req)) return res.sendStatus(403)
    if (!await auth.login(req, res, req.body.user, req.body.password)) return res.status(401).set(headers).type('html').send(pages.login(accounts.formToken(req, res), !!auth.config(), '账号或密码不正确，或尝试过于频繁，请稍后再试。'))
    res.redirect(303, '/teaching/teacher/lesson')
  }))
  app.post('/teaching/teacher/logout', form, (req, res) => {
    if (!accounts.validForm(req)) return res.sendStatus(403)
    auth.logout(req, res); res.redirect(303, '/teaching/teacher/login')
  })
  app.get('/teaching/teacher/lesson', (req, res) => {
    if (!auth.current(req)) return res.redirect('/teaching/teacher/login')
    res.set(headers).type('html').send(pages.teacher(accounts.formToken(req, res)))
  })
  app.get('/teaching/teacher/lesson/state', wrap(async (req, res) => {
    const t = teacher(req, res); if (!t) return
    if (room.load().assignments.length) {
      for (const student of accounts.registeredStudents()) room.syncProgress(student.studentId, await freeLifecycle.readProgress(student.studentId))
    }
    const state = room.load()
    res.json({ ...state, controller: undefined, controlling: state.controller === t.id, assignments: (state.assignments || []).map(a => ({ ...a, title: tasks[a.task].title })), students: Object.entries(state.students).map(([id, p]) => ({ ...p, id, stage: tasks[p.task]?.stage || '自由探索', taskTitle: tasks[p.task]?.title || '自由探索', offeredTitle: tasks[state.assignments.findLast(a => !a.withdrawnAt && (a.targets === 'all' || a.targets.includes(id)))?.task]?.title, mastered: !!p.results[p.task]?.independent, assisted: !!p.assisted[p.task] })) })
  }))
  app.post('/teaching/teacher/lesson/command', json, (req, res, next) => {
    try {
      const t = teacher(req, res); if (!t) return
      if (!accounts.validForm(req)) return res.sendStatus(403)
      const state = room.command(t, req.body)
      res.json({ ok: true, revision: state.revision })
    } catch (e) { next(e) }
  })
  app.get('/teaching/teacher/lesson/code/:id', wrap(async (req, res) => {
    if (!teacher(req, res)) return
    const state = room.load(); const p = state.students[req.params.id]
    if (!p) return res.sendStatus(404)
    const progress = await freeLifecycle.readProgress(req.params.id)
    const slug = tasks[p.task]?.slug || p.lastAdventure
    res.json({ title: tasks[p.task]?.title || readLevel(slug)?.name || '自由探索', code: progress[slug]?.code?.['hero-placeholder']?.plan || '' })
  }))
  app.get('/teaching/room', (req, res) => {
    const s = accounts.currentStudent(req); if (!s) return res.redirect('/teaching')
    room.join(s.studentId)
    res.set(headers).type('html').send(pages.student(accounts.formToken(req, res), s.studentId))
  })
  app.get('/teaching/room/state', wrap(async (req, res) => {
    const s = student(req, res); if (!s) return
    room.join(s.studentId)
    room.syncProgress(s.studentId, await freeLifecycle.readProgress(s.studentId))
    res.json({ ...room.studentView(s.studentId), formToken: accounts.formToken(req, res) })
  }))
  for (const route of ['move', 'ack', 'error', 'review']) {
    app.post('/teaching/room/' + route, json, wrap(async (req, res, next) => {
      try {
        const s = student(req, res); if (!s) return
        if (!accounts.validForm(req)) return res.sendStatus(403)
        if (route === 'review') {
          const assignment = room.studentView(s.studentId).assignments.findLast(a => !a.withdrawnAt && a.task === req.body.task)
          if (!assignment) throw new room.RoomError(403, '任务已撤回或尚未发布。')
          return res.json(await freeLifecycle.enterAssignment(s.studentId, assignment.id))
        }
        if (route === 'move') return res.json(await freeLifecycle.enterAssignment(s.studentId, req.body.assignmentId))
        if (route === 'ack') room.acknowledge(s.studentId, req.body.roomId, req.body.hintId, req.body.kind)
        if (route === 'error') room.reportError(s.studentId, req.body.roomId, req.body.message)
        res.json({ ok: true })
      } catch (e) { next(e) }
    }))
  }
  return {
    lifecycle () { return freeLifecycle },
    guard (req, res, slug) {
      const s = accounts.currentStudent(req)
      return s && room.access(s.studentId, slug)?.allowed ? true : null
    },
    async continuation (req, res, commit) {
      const s = accounts.currentStudent(req)
      if (!s || !room.access(s.studentId, req.params.slug)?.allowed) return false
      if (commit && !accounts.validForm(req)) { res.sendStatus(403); return true }
      const lifecycle = freeLifecycle
      const sessionId = commit ? req.body.sessionId : req.query.sessionId
      const session = await lifecycle.readSession(s.studentId, sessionId)
      if (session.level.original !== readLevel(req.params.slug)?.original) throw new ProgressError(409, { message: '关卡已经改变，请从地图重新进入。' })
      if (!session.state?.complete) { res.status(commit ? 409 : 200).json({ kind: 'retry', label: '返回修改', message: session.learningFeedback || '请先完成本场景并保存。' }); return true }
      if (!session.teachingComplete) {
        const next = await lifecycle.previewContinuation(s.studentId, req.params.slug, sessionId)
        if (commit) res.json(await lifecycle.continue(s.studentId, req.params.slug, sessionId))
        else res.json({ ...next, formToken: accounts.formToken(req, res) })
      } else if (commit) res.json({ url: '/teaching/free?completed=' + encodeURIComponent(req.params.slug) })
      else res.json({ kind: 'classroom', label: '回地图', message: '任务已完成。可以重玩、继续其他任务或自由选图。', formToken: accounts.formToken(req, res) })
      return true
    },
  }
}
module.exports = { install, auth, room, headers }
