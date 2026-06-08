function required(value, fieldName) {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
    return `${fieldName}不能为空`;
  }
  return null;
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function parseId(value, fieldName = 'ID') {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    return { error: `${fieldName}无效` };
  }
  return { id };
}

function pickDefined(obj, keys) {
  const result = {};
  for (const key of keys) {
    if (obj[key] !== undefined) result[key] = obj[key];
  }
  return result;
}

module.exports = { required, isEmail, parseId, pickDefined };
