const fileService = require('../services/fileService');
const { handleServiceError, ok } = require('./helpers');

function list(req, res) {
  try {
    return ok(res, fileService.listFiles(req.projectId, req.user.id));
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function upload(req, res) {
  try {
    const file = fileService.uploadFile(req.projectId, req.user.id, req.body);
    return ok(res, file, '文件上传成功');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function versions(req, res) {
  try {
    return ok(res, fileService.getFileVersions(Number(req.params.id), req.user.id));
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function addVersion(req, res) {
  try {
    const version = fileService.addVersion(Number(req.params.id), req.user.id, req.body);
    return ok(res, version, '新版本上传成功');
  } catch (err) {
    return handleServiceError(res, err);
  }
}

function download(req, res) {
  try {
    const result = fileService.downloadFile(Number(req.params.id), req.user.id);
    return ok(res, {
      file: result.file,
      version: result.version,
      content: result.content,
    });
  } catch (err) {
    return handleServiceError(res, err);
  }
}

module.exports = { list, upload, versions, addVersion, download };
