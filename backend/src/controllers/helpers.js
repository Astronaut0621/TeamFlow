const { success, fail } = require('../utils/response');

function handleServiceError(res, err) {
  const code = err.statusCode || 500;
  return fail(res, code, err.message || '服务器内部错误');
}

function ok(res, data, message = 'success') {
  return success(res, data, message);
}

module.exports = { handleServiceError, ok };
