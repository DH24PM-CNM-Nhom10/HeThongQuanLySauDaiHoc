const accountTestFs = require('node:fs'), accountTestOs = require('node:os'), accountTestPath = require('node:path');
const accountTestRoot = accountTestFs.mkdtempSync(accountTestPath.join(accountTestOs.tmpdir(), 'qldt-auto-account-routes-'));
process.env.QLDT_DATA_ROOT = accountTestRoot;
require('node:test').after(() => accountTestFs.rmSync(accountTestRoot, {recursive:true, force:true}));
global.fetch=async(_url,options)=>Response.json({user:{role:'training_office'}},{status:options?.headers?.cookie?.includes('agu_training_office_session=fixture')?200:401});
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const XLSX = require('xlsx');
const { NextRequest } = require('next/server');
const { studentCohort, filterStudents } = require('../../shared/student-profile.cjs');
const root = path.resolve(__dirname, '..'), cache = new Map();
let store, writes;
process.env.AGU_SESSION_SECRET = 'student-management-tests-secret-at-least-32-characters';
function load(file) {
  if (file.endsWith('.cjs')) return require(file);
  file += '.ts';
  if (file === path.join(root, 'lib/store.ts')) return { getStore: () => store, saveStoreToFile: () => writes++ };
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} }; cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => name.startsWith('.') ? load(path.resolve(path.dirname(file), name)) : require(name), module, module.exports);
  return module.exports;
}
const entity = load(path.join(root, 'app/api/[entity]/route')), exportRoute = load(path.join(root, 'app/api/export/route'));
const auth = load(path.join(root, 'lib/agu-auth'));
const ctx = { params: Promise.resolve({ entity: 'students' }) };
function request(method, url, body, cookie) {
  return new NextRequest('http://localhost:3000' + url, { method, headers: { 'content-type': 'application/json', cookie: cookie || 'agu_training_office_session=fixture' }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
function fixture() {
  store = { students: [
    { maHocVien: 'S1', hoTen: 'Học viên 1', lop: 'L1', maNganh: 'N1', tenNganh: 'Ngành 1', khoaHoc: 'K25', ngayNhapHoc: '2025-09-01', trangThai: 'Đang học' },
    { maHocVien: 'S2', hoTen: 'Học viên 2', lop: 'L1', maNganh: 'N1', tenNganh: 'Ngành 1', khoaHoc: 'K25', trangThai: 'Đã tốt nghiệp' },
    { maHocVien: 'S3', hoTen: 'Học viên 3', lop: 'L2', maNganh: 'N2', tenNganh: 'Ngành 2', khoaHoc: 'K24', trangThai: 'Đang học' },
  ], catalogs: [{ kind: 'major', code: 'N1', name: 'Ngành 1' }, { kind: 'class', code: 'L1', majorCode: 'N1' }, { kind: 'cohort', code: 'K25' }, { kind: 'study_mode', code: 'Chính quy' }], teachers: [], studentHistory: [], gradebooks: [], studentDocuments: [] }; writes = 0;
}
test('List pagination and Excel export apply the same major/cohort/status/search filters', async () => {
  fixture(); const query = 'major=N1&cohort=K25&status=studying&search=S1';
  const result = await (await entity.GET(request('GET', '/api/students?' + query), ctx)).json();
  assert.equal(result.pagination.total, 1); assert.equal(result.data[0].maHocVien, 'S1');
  const response = await exportRoute.GET(request('GET', '/api/export?entity=students&' + query));
  assert.equal(response.status, 200);
  const book = XLSX.read(Buffer.from(await response.arrayBuffer()), { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]]);
  assert.equal(rows.length, 1); assert.equal(rows[0]['Mã học viên'], 'S1'); assert.equal(rows[0]['Khóa đào tạo'], 'K25');
});
test('New personal and academic information is validated and recorded in history', async () => {
  fixture();
  const response = await entity.PUT(request('PUT', '/api/students', { maHocVien: 'S1', email: 'student@example.edu.vn', soDienThoai: '0901234567', diaChi: 'Địa chỉ', donViCongTac: 'Đơn vị', hinhThucDaoTao: 'Chính quy', thoiGianDaoTao: '24', ngayDuKienTotNghiep: '2027-09-01', ngayHetHan: '2029-08-31' }), ctx);
  assert.equal(response.status, 200); assert.equal(store.students[0].thoiGianDaoTao, '24'); assert.equal(writes, 1);
  assert.equal(store.studentHistory[0].action, 'update');
  assert.equal((await entity.PUT(request('PUT', '/api/students', { maHocVien: 'S1', thoiGianDaoTao: '-1' }), ctx)).status, 400);
  assert.equal((await entity.PUT(request('PUT', '/api/students', { maHocVien: 'S1', ngayHetHan: '2020-01-01' }), ctx)).status, 400);
});
test('Cohort inference preserves legacy data', () => {
  assert.equal(studentCohort({ ngayNhapHoc: '2018' }), '2018');
  assert.equal(studentCohort({ khoaHoc: 'K26', ngayNhapHoc: '2025-09-01' }), 'K26');
  assert.equal(filterStudents([{ maHocVien: 'S1', trangThai: 'Quá hạn' }], { status: 'overdue' }).length, 1);
});
test('Training office access is verified by the server and limited to authorized management operations', async () => {
  fixture(); const original = global.fetch;
  try {
    global.fetch = async () => Response.json({ user: { role: 'training_office' } });
    const cookie = 'agu_training_office_session=fixture';
    assert.equal((await entity.GET(request('GET', '/api/students', undefined, cookie), ctx)).status, 200);
    assert.equal((await exportRoute.GET(request('GET', '/api/export?entity=students', undefined, cookie))).status, 200);
    assert.equal((await entity.GET(request('GET', '/api/teachers', undefined, cookie), { params: Promise.resolve({ entity: 'teachers' }) })).status, 200);
    global.fetch = async () => Response.json({ message: 'Invalid session' }, { status: 401 });
    assert.equal((await entity.GET(request('GET', '/api/students', undefined, cookie), ctx)).status, 403);
  } finally { global.fetch = original; }
});

test('Thesis updates save only progress fields, validate dates and advisors, and reject stale edits', async () => {
  fixture();
  const route = load(path.join(root, 'app/api/students/thesis/route'));
  const { thesisValues } = require('../../shared/thesis-progress.cjs');
  store.teachers = [{ hoten: 'Giảng viên 1' }];
  const previous = thesisValues(store.students[0]);
  const send = (changes, before = previous, cookie) => route.PATCH(request('PATCH', '/api/students/thesis', { maHocVien: 'S1', changes, previous: before }, cookie));
  assert.equal((await send({ trangThai: 'Đã tốt nghiệp' })).status, 400);
  assert.equal((await send({ tenLuanVan: 'Đề tài', gvHuongDan1: 'Không có' })).status, 400);
  assert.equal((await send({ tenLuanVan: 'Đề tài', ngayQD: '2026-02-30' })).status, 400);
  assert.equal((await send({ tenLuanVan: 'Đề tài', ngayQD: '2026-12-01', ngayBaoVe: '2026-11-01' })).status, 400);
  assert.equal((await send({ tenLuanVan: 'Đề tài' }, previous, 'invalid=cookie')).status, 403);
  assert.equal(writes, 0);
  const response = await send({ tenLuanVan: 'Đề tài', gvHuongDan1: 'Giảng viên 1', ngayQD: '2026-11-01' });
  assert.equal(response.status, 200); assert.equal(writes, 1);
  assert.equal(store.students[0].tenLuanVan, 'Đề tài');
  assert.equal(store.students[0].trangThai, 'Đang học');
  assert.equal(store.students[1].tenLuanVan, undefined);
  assert.equal(store.studentHistory[0].action, 'update-thesis');
  assert.equal((await send({ tenLuanVan: 'Đề tài ghi đè' })).status, 409);
  assert.equal(writes, 1);
});


test('Office saves supplementary records and exports graduation and language recognition separately', async () => {
  fixture();
  const changes = { maHocVien: 'S1', danToc: 'Kinh', namTuyenSinh: '2025', trangThai: 'Đã tốt nghiệp', ngayChuyenTrangThai: '2026-11-01', ngayTotNghiep: '2026-10-20', soQDTN: '123/QD', ngayQDTN: '2026-11-01', loaiTotNghiep: 'Giỏi', trangThaiCDRTA: 'Đã công nhận', chuanDauRaTA: 'Bậc 3/6', ngayCongNhanCDRTA: '2026-09-10', soQDCongNhanCDRTA: '45/QD', ghiChuCDRTA: 'Đối chiếu hồ sơ chính thức' };
  const response = await entity.PUT(request('PUT', '/api/students', changes), ctx);
  assert.equal(response.status, 200);
  for (const [key, value] of Object.entries(changes)) assert.equal(store.students[0][key], value);
  assert.equal(store.studentHistory[0].before.trangThai, 'Đang học');
  assert.equal(store.studentHistory[0].after.ngayQDTN, '2026-11-01');
  const exported = await exportRoute.GET(request('GET', '/api/export?entity=students&search=S1'));
  const book = XLSX.read(Buffer.from(await exported.arrayBuffer()), { type: 'buffer' });
  const row = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]])[0];
  assert.equal(row['Ngày tốt nghiệp'], '2026-10-20');
  assert.equal(row['Ngày quyết định tốt nghiệp'], '2026-11-01');
  assert.equal(row['Số quyết định tốt nghiệp'], '123/QD');
  assert.equal(row['Công nhận chuẩn đầu ra ngoại ngữ'], 'Đã công nhận');
  assert.equal(row['Dân tộc'], 'Kinh');
});

test('Invalid new dates, decision pairs and unconfirmed language recognition never write data', async () => {
  for (const fields of [
    { namTuyenSinh: '20x5' }, { danToc: {} }, { ngayQDTN: '2026-02-30', soQDTN: '123' },
    { soQDTN: '123' }, { ngayQDTN: '2026-11-01' },
    { trangThai: 'Bảo lưu' }, { trangThai: 'Bảo lưu', ngayChuyenTrangThai: '2024-01-01' },
    { trangThaiCDRTA: 'Đã công nhận' },
    { trangThaiCDRTA: 'Đã công nhận', chuanDauRaTA: 'B1', ngayCongNhanCDRTA: '2026-02-30' },
    { trangThaiCDRTA: 'Chưa công nhận', ngayCongNhanCDRTA: '2026-11-01' },
    { trangThaiCDRTA: 'Tự động đạt' }, { ghiChuCDRTA: 'x'.repeat(2001) },
  ]) {
    fixture();
    const response = await entity.PUT(request('PUT', '/api/students', { maHocVien: 'S1', ...fields }), ctx);
    assert.equal(response.status, 400, JSON.stringify(fields));
    assert.equal(writes, 0); assert.equal(store.studentHistory.length, 0);
  }
});

test('Recognition and graduation metadata do not automatically graduate a student or invent legacy data', async () => {
  fixture();
  assert.equal((await entity.PUT(request('PUT', '/api/students', { maHocVien: 'S1', trangThaiCDRTA: 'Đã công nhận', chuanDauRaTA: 'Bậc 3/6', ngayCongNhanCDRTA: '2026-11-01', soQDTN: '123', ngayQDTN: '2026-11-02' }), ctx)).status, 200);
  assert.equal(store.students[0].trangThai, 'Đang học');
  assert.equal(store.students[0].ngayTotNghiep, undefined);
  assert.equal(store.students[0].danToc, undefined);
  assert.equal((await entity.PUT(request('PUT', '/api/students', { maHocVien: 'S2', hoTen: 'Tên được sửa' }), ctx)).status, 200);
  assert.equal(store.students[1].ngayQDTN, undefined);
  assert.equal(store.students[1].trangThaiCDRTA, undefined);
  const denied = await entity.PUT(request('PUT', '/api/students', { maHocVien: 'S1', trangThaiCDRTA: 'Chưa công nhận' }, 'agu_student_session=fixture'), ctx);
  assert.equal(denied.status, 403);
});


test('Adding a student creates the email account with normalized-name password and rejects missing email', async () => {
  fixture();
  const profile = { maHocVien: 'SNEW', hoTen: 'Học viên mới', lop: 'L1', maNganh: 'N1', tenNganh: 'Ngành 1', trangThai: 'Đang học', ngayNhapHoc:'2026-12-02' };
  assert.equal((await entity.POST(request('POST', '/api/students', profile), ctx)).status, 400);
  assert.equal(writes, 0);
  const response = await entity.POST(request('POST', '/api/students', {...profile, email:' New.Student@Example.edu.vn '}), ctx);
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.equal(result.account.username, 'new.student@example.edu.vn');
  assert.equal(JSON.stringify(result).includes('passwordHash'), false);
  const account = require('../../shared/account-files.cjs').readAccounts('student').find(a=>a.maHocVien==='SNEW');
  const [,salt,digest] = account.passwordHash.split('$');
  assert.equal(require('node:crypto').scryptSync('hocvienmoi', Buffer.from(salt,'hex'),64).toString('hex'), digest);
  assert.equal(store.students.at(-1).email, 'new.student@example.edu.vn');
  assert.equal(account.mustChangePassword, true);
});


test('Retired admissions, workforce and classification mutations enforce permissions and never change data',async()=>{
 fixture();store.classifications=[{code:'14',name:'Historical'}];store.admissionPlans=[{year:'2026'}];
 const before=JSON.stringify(store),route=load(path.join(root,'app/api/training-management/route'));
 for(const type of ['admissions','classification','workforce']){
  for(const method of ['POST','PUT','DELETE']){
   assert.equal((await route[method](request(method,'/api/training-management',{type},'invalid=cookie'))).status,403);
   assert.equal((await route[method](request(method,'/api/training-management',{type}))).status,410);
  }
 }
 for(const type of ['admissions','workforce'])assert.equal((await route.GET(request('GET','/api/training-management?type='+type))).status,410);
 const reference=await route.GET(request('GET','/api/training-management?type=classification'));assert.equal(reference.status,200);
 assert.equal(JSON.stringify(store),before);assert.equal(writes,0);
});

test('Thesis decisions persist through both student and thesis workflows and export',async()=>{
 fixture();const route=load(path.join(root,'app/api/students/thesis/route'));const {thesisValues}=require('../../shared/thesis-progress.cjs');
 const changes={loaiDeTai:'Đề án',tenLuanVan:'Đề án ứng dụng',soQDGiaoDeTai:'01/QD',soQDChamLV:'02/QD',ngayQDChamLV:'2026-11-30',mienBaoVe:'Có',canCuMienBaoVe:'Quyết định chính thức'};
 const r=await route.PATCH(request('PATCH','/api/students/thesis',{maHocVien:'S1',changes,previous:thesisValues(store.students[0])}));assert.equal(r.status,200);
 assert.equal(store.students[0].loaiDeTai,'Đề án');assert.equal(store.students[0].trangThai,'Đang học');
 assert.equal((await entity.PUT(request('PUT','/api/students',{maHocVien:'S1',canCuMienBaoVe:''}),ctx)).status,400);
 const exported=await exportRoute.GET(request('GET','/api/export?entity=students&search=S1'));const book=XLSX.read(Buffer.from(await exported.arrayBuffer()),{type:'buffer'});const row=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]])[0];assert.equal(row['Loại đề tài'],'Đề án');assert.equal(row['Số quyết định giao đề tài'],'01/QD');
});


test('Graduation and language filters match the exported learner list',async()=>{
 fixture();Object.assign(store.students[0],{trangThaiCDRTA:'Đã công nhận',chuanDauRaTA:'B1',ngayCongNhanCDRTA:'2026-11-01',soQDTN:'123',ngayQDTN:'2026-11-30'});
 for(const query of ['recognition=recognized','graduation=recorded']){
 const result=await(await entity.GET(request('GET','/api/students?'+query),ctx)).json();assert.equal(result.pagination.total,1);assert.equal(result.data[0].maHocVien,'S1');
 const r=await exportRoute.GET(request('GET','/api/export?entity=students&'+query));const book=XLSX.read(Buffer.from(await r.arrayBuffer()),{type:'buffer'});const rows=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]]);assert.equal(rows.length,1);assert.equal(rows[0]['Mã học viên'],'S1');
 }
 assert.equal(filterStudents(store.students,{recognition:'pending'}).length,2);
});


test('Office exports all submitted documents for the inclusive Vietnam date range with matching filters and no private paths',async()=>{
 fixture();
 store.studentDocuments=Array.from({length:12},(_,i)=>({id:'D'+i,maHocVien:'S1',hoTen:'Học viên 1',kind:'bachelor',title:'Bằng đại học '+i,status:'submitted',createdAt:'2026-12-02T16:59:59.999Z',fileName:'bang.pdf',storedName:'private-secret.pdf',checksum:'private-hash'}));
 store.studentDocuments.push({...store.studentDocuments[0],id:'before',createdAt:'2026-12-01T16:59:59.999Z'});
 store.studentDocuments.push({...store.studentDocuments[0],id:'after',createdAt:'2026-12-02T17:00:00.000Z'});
 store.studentDocuments.push({...store.studentDocuments[0],id:'deleted',deletedAt:'2026-12-02T12:00:00Z'});
 const query='/api/export?entity=studentDocuments&from=2026-12-02&to=2026-12-02&kind=bachelor&status=submitted&search=S1';
 assert.equal((await exportRoute.GET(request('GET',query,undefined,'invalid=cookie'))).status,403);
 const response=await exportRoute.GET(request('GET',query));assert.equal(response.status,200);
 assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 const book=XLSX.read(Buffer.from(await response.arrayBuffer()),{type:'buffer'});
 const rows=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]]);
 assert.equal(rows.length,12);assert.equal(rows[0]['Mã học viên'],'S1');assert.equal(rows[0]['Tệp đính kèm'],'bang.pdf');
 assert.ok(!JSON.stringify(rows).includes('private-secret'));assert.ok(!JSON.stringify(rows).includes('private-hash'));
 assert.equal((await exportRoute.GET(request('GET','/api/export?entity=studentDocuments&from=2026-12-03&to=2026-12-02'))).status,400);
 assert.equal((await exportRoute.GET(request('GET','/api/export?entity=studentDocuments&from=2026-02-30'))).status,400);
 assert.equal((await exportRoute.GET(request('GET','/api/export?entity=studentDocuments&status=approved'))).status,404);
 assert.equal(writes,0);
});


test('Document Excel keeps old form answers and includes appended fields from newer snapshots',async()=>{
 fixture();store.studentDocuments=[1,2].map(version=>({id:'FORM'+version,maHocVien:'S1',hoTen:'Học viên 1',kind:'bachelor',title:'Bằng',createdAt:'2026-12-02T00:00:00Z',status:'submitted',formId:'bachelor',formVersion:version,formSnapshot:{name:'Văn bằng đại học',version,fields:version===1?[{key:'title',label:'Tên hồ sơ'}]:[{key:'title',label:'Tên hồ sơ'},{key:'field_new',label:'Thông tin mới'}]},formValues:version===1?{title:'Cũ'}:{title:'Mới',field_new:'Giá trị mới'}}));
 const response=await exportRoute.GET(request('GET','/api/export?entity=studentDocuments'));
 assert.equal(response.status,200);const book=XLSX.read(Buffer.from(await response.arrayBuffer()),{type:'buffer'}),rows=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{defval:''});
 const old=rows.find(row=>row['Phiên bản biểu mẫu']===1),current=rows.find(row=>row['Phiên bản biểu mẫu']===2);
 assert.equal(old['Văn bằng đại học — Tên hồ sơ'],'Cũ');assert.equal(old['Văn bằng đại học — Thông tin mới'],'');assert.equal(current['Văn bằng đại học — Thông tin mới'],'Giá trị mới');
});


test('Admission changes recalculate deadlines and APIs reject manual overrides',async()=>{
 fixture();
 const response=await entity.PUT(request('PUT','/api/students',{maHocVien:'S1',ngayNhapHoc:'2024-02-29'}),ctx);assert.equal(response.status,200);
 assert.equal(store.students[0].ngayDuKienTotNghiep,'2026-02-28');assert.equal(store.students[0].ngayHetHan,'2028-02-28');
 assert.equal((await entity.PUT(request('PUT','/api/students',{maHocVien:'S1',ngayHetHan:'2028-02-29'}),ctx)).status,400);
 assert.equal((await entity.PUT(request('PUT','/api/students',{maHocVien:'S1',ngayNhapHoc:''}),ctx)).status,400);
 const exported=await exportRoute.GET(request('GET','/api/export?entity=students&search=S1'));assert.equal(exported.status,200);
 const book=XLSX.read(Buffer.from(await exported.arrayBuffer()),{type:'buffer'}),row=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]])[0];
 assert.equal(row['Thời hạn đào tạo'],'2026-02-28');assert.equal(row['Thời hạn đào tạo tối đa'],'2028-02-28');
});


test('Student profile API rejects enrollment statuses removed from the shared list',async()=>{
  fixture();
  for(const trangThai of ['Xóa tên','Bảo lưu','Tạm dừng','Thôi học','Hoàn thành','']) {
    assert.equal((await entity.PUT(request('PUT','/api/students',{maHocVien:'S1',trangThai,ngayChuyenTrangThai:'2026-12-02'}),ctx)).status,400);
  }
  assert.equal(writes,0);assert.equal(store.students[0].trangThai,'Đang học');
  assert.equal((await entity.PUT(request('PUT','/api/students',{maHocVien:'S1',trangThai:'Quá hạn',ngayChuyenTrangThai:'2026-12-02'}),ctx)).status,200);
});


test('Each student page edits and exports only its own business fields', async()=>{
  fixture();
  const {studentPageScope,studentPageValues}=load(path.join(root,'lib/student-page-scope'));
  const fields=load(path.join(root,'lib/schemas')).ENTITY_SCHEMAS.students.fields;
  const language=studentPageScope('language',fields),graduation=studentPageScope('graduation',fields),profile=studentPageScope('students',fields);
  assert.ok(language.editFields.every(field=>['trangThaiCDRTA','chuanDauRaTA','ngayCongNhanCDRTA','soQDCongNhanCDRTA','ghiChuCDRTA'].includes(field.key)));
  assert.ok(!profile.editFields.some(field=>['soQDTN','trangThaiCDRTA','tenLuanVan','gvHuongDan1'].includes(field.key)));
  assert.ok(graduation.editFields.some(field=>field.key==='soQDTN'));
  assert.ok(!graduation.editFields.some(field=>['email','tenLuanVan','trangThaiCDRTA','lop'].includes(field.key)));
  assert.deepEqual(studentPageValues('language',fields,{email:'ignored@example.edu.vn',soQDTN:'ignored',tenLuanVan:'ignored',trangThaiCDRTA:'Đã công nhận'}),{trangThaiCDRTA:'Đã công nhận'});
  for(const view of ['students','language','graduation']) {
    const response=await exportRoute.GET(request('GET','/api/export?entity=students&view='+view));
    assert.equal(response.status,200);
    const book=XLSX.read(Buffer.from(await response.arrayBuffer()),{type:'buffer'}),sheet=book.Sheets[book.SheetNames[0]];
    const headers=XLSX.utils.sheet_to_json(sheet,{header:1})[0];
    assert.deepEqual(headers,studentPageScope(view,fields).detailFields.map(field=>field.label));
  }
  assert.equal((await exportRoute.GET(request('GET','/api/export?entity=students&view=unknown'))).status,400);
});


test('Form, stage, class and cohort filters keep per-template Excel archives consistent',async()=>{
 fixture();store.studentDocuments=[
  {id:'D1',maHocVien:'S1',hoTen:'Học viên 1',kind:'evidence',formId:'form-a',title:'Mẫu A',status:'approved',createdAt:'2026-12-03T01:00:00Z'},
  {id:'D2',maHocVien:'S1',hoTen:'Học viên 1',kind:'evidence',formId:'form-b',title:'Mẫu B',status:'approved',createdAt:'2026-12-03T01:00:00Z'},
  {id:'D3',maHocVien:'S3',hoTen:'Học viên 3',kind:'evidence',formId:'form-a',title:'Mẫu A',status:'supplement_requested',createdAt:'2026-12-03T01:00:00Z'},
 ];
 const response=await exportRoute.GET(request('GET','/api/export?entity=studentDocuments&form=form%3Aform-a&stage=processed&classCode=L1&cohort=K25'));
 assert.equal(response.status,200);
 const book=XLSX.read(Buffer.from(await response.arrayBuffer()),{type:'buffer'}),rows=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]]);
 assert.equal(rows.length,1);assert.equal(rows[0]['Mã tiếp nhận'],'D1');
});
