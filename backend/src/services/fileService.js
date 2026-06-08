const path = require('path');
const fs = require('fs');
const fileRepo = require('../repositories/projectFileRepo');
const { getProject, canViewProject, isProjectMember } = require('../utils/permissions');
const { recordActivityEvent } = require('../events');

const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, '../../data/uploads');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function saveFileContent(fileId, versionNumber, content) {
  const filename = `${fileId}_v${versionNumber}.txt`;
  const storagePath = path.join(UPLOAD_DIR, filename);
  fs.writeFileSync(storagePath, content, 'utf8');
  return { storagePath, size: Buffer.byteLength(content, 'utf8') };
}

function uploadFile(projectId, userId, data) {
  const project = getProject(projectId);
  if (!project) throw Object.assign(new Error('项目不存在'), { statusCode: 404 });
  if (!isProjectMember(projectId, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  if (!data.name?.trim()) throw Object.assign(new Error('文件名不能为空'), { statusCode: 400 });
  if (!data.content) throw Object.assign(new Error('文件内容不能为空'), { statusCode: 400 });

  const file = fileRepo.create({
    projectId,
    taskId: data.taskId,
    milestoneId: data.milestoneId,
    name: data.name.trim(),
    fileType: data.fileType || 'document',
    uploadedBy: userId,
  });

  const { storagePath, size } = saveFileContent(file.id, 1, data.content);
  const version = fileRepo.createVersion({
    fileId: file.id,
    versionNumber: 1,
    storagePath,
    size,
    mimeType: data.mimeType || 'text/plain',
    changeNote: data.changeNote || '初始版本',
    uploadedBy: userId,
  });
  fileRepo.setCurrentVersion(file.id, version.id);

  recordActivityEvent({
    projectId,
    actorId: userId,
    entityType: 'project_file',
    entityId: file.id,
    eventType: 'FILE_UPLOADED',
    payload: { name: file.name, version: 1 },
  });

  return { ...file, current_version: version };
}

function listFiles(projectId, userId) {
  if (!canViewProject(projectId, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  return fileRepo.findByProject(projectId);
}

function addVersion(fileId, userId, data) {
  const file = fileRepo.findById(fileId);
  if (!file) throw Object.assign(new Error('文件不存在'), { statusCode: 404 });
  if (!isProjectMember(file.project_id, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  if (!data.content) throw Object.assign(new Error('文件内容不能为空'), { statusCode: 400 });

  const nextVersion = fileRepo.getLatestVersionNumber(fileId) + 1;
  const { storagePath, size } = saveFileContent(fileId, nextVersion, data.content);
  const version = fileRepo.createVersion({
    fileId,
    versionNumber: nextVersion,
    storagePath,
    size,
    mimeType: data.mimeType || 'text/plain',
    changeNote: data.changeNote || `版本 ${nextVersion}`,
    uploadedBy: userId,
  });
  fileRepo.setCurrentVersion(fileId, version.id);

  recordActivityEvent({
    projectId: file.project_id,
    actorId: userId,
    entityType: 'project_file',
    entityId: fileId,
    eventType: 'FILE_VERSION_ADDED',
    payload: { version: nextVersion },
  });

  return version;
}

function getFileVersions(fileId, userId) {
  const file = fileRepo.findById(fileId);
  if (!file) throw Object.assign(new Error('文件不存在'), { statusCode: 404 });
  if (!canViewProject(file.project_id, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  return fileRepo.findVersions(fileId);
}

function downloadFile(fileId, userId) {
  const file = fileRepo.findById(fileId);
  if (!file) throw Object.assign(new Error('文件不存在'), { statusCode: 404 });
  if (!canViewProject(file.project_id, userId)) {
    throw Object.assign(new Error('权限不足'), { statusCode: 403 });
  }
  const version = fileRepo.findVersionById(file.current_version_id);
  if (!version || !fs.existsSync(version.storage_path)) {
    throw Object.assign(new Error('文件版本不存在'), { statusCode: 404 });
  }
  const content = fs.readFileSync(version.storage_path, 'utf8');
  return {
    file,
    version,
    content,
  };
}

module.exports = { uploadFile, listFiles, addVersion, getFileVersions, downloadFile };
