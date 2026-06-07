function success(res, data = null, message = 'success') {
  return res.json({ code: 200, message, data });
}

function fail(res, code = 400, message = '请求失败') {
  return res.status(code >= 400 && code < 600 ? code : 400).json({
    code,
    message,
    data: null,
  });
}

module.exports = { success, fail };
