import fs from 'node:fs';
import path from 'node:path';
import { statuses, type DocumentFilters } from '../../../shared/student-documents.cjs';
import { displayFormValue } from '../../../shared/document-forms.cjs';

function segment(value: unknown, fallback: string) {
  const name = String(value || '').normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\.{2,}/g, '_').replace(/[. ]+$/g, '').trim().slice(0, 100);
  return name && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) ? name : fallback;
}
function csvCell(value: unknown) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function documentArchivePlan(documents: Record<string, any>[], directory: string, filters: DocumentFilters) {
  const root = path.resolve(directory);
  const files = documents.map(row => {
    if (!/^[a-f0-9-]{36}\.(pdf|jpg|png)$/.test(String(row.storedName))) throw new Error('Có hồ sơ thiếu tệp gốc hợp lệ; không thể tạo bộ lưu trữ đầy đủ.');
    const source = path.resolve(root, row.storedName);
    const real = fs.realpathSync(source);
    if (path.dirname(real) !== fs.realpathSync(root) || !fs.statSync(real).isFile()) throw new Error('Tệp lưu trữ không hợp lệ.');
    const ext = path.extname(row.storedName);
    const base = segment(path.basename(String(row.fileName || ''), path.extname(String(row.fileName || ''))), 'tai_lieu');
    const name = [segment(row.formSnapshot?.name || row.formId || row.kind, 'ho_so'), segment(row.khoaHoc, 'chua_ro_khoa'), segment(row.lop, 'chua_ro_lop'), segment(row.maHocVien, 'hoc_vien'), segment(row.id, 'luot_nop') + '__v' + segment(row.formVersion || 'legacy', 'legacy') + '__' + base + ext].join('/');
    return { source, name, row };
  });
  const headers = ['Mã tiếp nhận','Mã học viên','Họ tên','Lớp','Khóa','Biểu mẫu','Phiên bản','Ngày nộp','Trạng thái','Ý kiến xử lý','Người xử lý','SHA-256 tệp gốc','Tệp trong bộ lưu trữ','Thông tin kê khai'];
  const csv = '\uFEFF' + [headers, ...files.map(({name,row}) => [row.id,row.maHocVien,row.hoTen,row.lop,row.khoaHoc,row.formSnapshot?.name || row.title,row.formVersion || 'legacy',row.createdAt,statuses[row.status] || row.status,row.reviewReason,row.reviewedBy,row.checksum,name,
    (row.formSnapshot?.fields || []).filter((field: any) => !field.hidden).map((field: any) => field.label + ': ' + displayFormValue(field,row.formValues?.[field.key])).join('\n')])].map(row => row.map(csvCell).join(',')).join('\r\n');
  return { files: files.map(({source,name}) => ({source,name})), csv,
    manifest: JSON.stringify({ generatedAt: new Date().toISOString(), filters, documents: documents.length, students: new Set(documents.map(row => row.maHocVien)).size, note: 'Mỗi tệp tương ứng một lượt nộp; danh_sach.csv liên kết mã tiếp nhận với đường dẫn trong ZIP. Giữ nguyên tệp gốc và phiên bản biểu mẫu.' },null,2) };
}
