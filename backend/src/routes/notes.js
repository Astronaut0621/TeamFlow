const express = require('express');
const { auth } = require('../middleware/auth');
const { requireProjectMember } = require('../middleware/permission');
const noteRepo = require('../repositories/projectNoteRepo');
const { success, fail } = require('../utils/response');
const { recordActivityEvent } = require('../events');

const router = express.Router({ mergeParams: true });
router.use(auth);

router.get('/', requireProjectMember('id'), (req, res) => {
  const notes = noteRepo.findByProject(req.projectId).map((n) => ({
    ...n,
    metadata: n.metadata ? JSON.parse(n.metadata) : null,
  }));
  return success(res, notes);
});

router.post('/', requireProjectMember('id'), (req, res) => {
  const { title, content, noteType, metadata } = req.body;
  if (!title?.trim()) return fail(res, 400, '纪要标题不能为空');

  const note = noteRepo.create({
    projectId: req.projectId,
    authorId: req.user.id,
    title: title.trim(),
    content,
    noteType,
    metadata,
  });

  recordActivityEvent({
    projectId: req.projectId,
    actorId: req.user.id,
    entityType: 'project_note',
    entityId: note.id,
    eventType: 'NOTE_CREATED',
    payload: { title: note.title },
  });

  return success(res, note, '纪要创建成功');
});

module.exports = router;
