const TYPES = ['text', 'textarea', 'date', 'month', 'number', 'select'];

function customDocumentFields(input, name, createKey) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 59)
    throw new Error('Biểu mẫu cần từ 1 đến 59 trường thông tin.');
  const labels = new Set();
  const fields = input.map(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Trường thông tin không hợp lệ.');
    const label = typeof raw.label === 'string' ? raw.label.trim().normalize('NFC') : '';
    const type = raw.type;
    if (!label || label.length > 150 || !TYPES.includes(type) || typeof raw.required !== 'boolean')
      throw new Error('Kiểm tra tên, kiểu nhập và yêu cầu bắt buộc của trường.');
    const normalized = label.toLocaleLowerCase('vi');
    if (labels.has(normalized)) throw new Error('Tên trường thông tin không được trùng nhau.');
    labels.add(normalized);
    const options = type === 'select' && Array.isArray(raw.options)
      ? raw.options.map(value => typeof value === 'string' ? value.trim() : '') : [];
    if (type === 'select' && (!options.length || options.length > 50 || options.some(value => !value || value.length > 150) || new Set(options).size !== options.length))
      throw new Error('Danh sách chọn cần từ 1 đến 50 lựa chọn khác nhau, tối đa 150 ký tự mỗi lựa chọn.');
    return { key: createKey(), label, type, required: raw.required, ...(type === 'select' ? { options } : {}) };
  });
  return [{ key: 'title', label: 'Tên biểu mẫu', type: 'text', required: true, hidden: true, readOnly: true, defaultValue: name }, ...fields];
}

function appendDocumentFields(existing, input, createKey) {
  if (!Array.isArray(input) || input.length + existing.length > 60)
    throw new Error('Biểu mẫu không được vượt quá 60 trường thông tin.');
  if (!input.length) return [...existing];
  const additions = customDocumentFields(input, '', createKey).slice(1);
  const labels = new Set(existing.map(field => field.label.trim().normalize('NFC').toLocaleLowerCase('vi')));
  for (const field of additions) {
    if (labels.has(field.label.toLocaleLowerCase('vi'))) throw new Error('Tên trường đã có trong biểu mẫu.');
    labels.add(field.label.toLocaleLowerCase('vi'));
  }
  return [...existing, ...additions];
}
module.exports = { customDocumentFields, appendDocumentFields };
