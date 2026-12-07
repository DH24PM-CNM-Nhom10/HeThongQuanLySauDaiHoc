const {test} = require('node:test');
const assert = require('node:assert/strict');
const {STUDENT_STATUSES, studentStatus, validateStudentStatus} = require('../../shared/student-status.cjs');
const {plan} = require('../../scripts/migrate-student-statuses.cjs');
const {transition,applyStatusDecisions} = require('../../shared/academic-workflow.cjs');

test('Enrollment accepts exactly three statuses and never treats a thesis defense as graduation',()=>{
  assert.deepEqual(STUDENT_STATUSES.map(row=>row.label),['Đang học','Đã tốt nghiệp','Quá hạn']);
  for(const {key,label} of STUDENT_STATUSES){assert.equal(validateStudentStatus(label),null);assert.equal(studentStatus({trangThai:label}),key);}
  for(const label of ['Xóa tên','Bảo lưu','Tạm dừng','Thôi học','Hoàn thành','',null,'__proto__']) assert.ok(validateStudentStatus(label));
  assert.equal(studentStatus({trangThai:'Đang học',ngayBaoVe:'2026-11-01'}),'studying');
});

test('Approved migration changes only removed enrollment statuses and preserves original records',()=>{
  const rows=[{maHocVien:'S1',trangThai:'Xóa tên',email:'a@example.edu.vn'},{maHocVien:'S2',trangThai:'Đang học'},{maHocVien:'S3',trangThai:'Đã tốt nghiệp'}];
  const before=JSON.stringify(rows),changes=plan({students:rows},'2026-12-02');
  assert.equal(changes.length,1);assert.equal(changes[0].after.trangThai,'Quá hạn');assert.equal(changes[0].before.trangThai,'Xóa tên');assert.equal(changes[0].after.email,rows[0].email);assert.equal(JSON.stringify(rows),before);
  assert.equal(plan({students:[changes[0].after,...rows.slice(1)]},'2026-12-02').length,0);
  assert.throws(()=>plan({students:[{trangThai:'Tạm dừng'}]},'2026-12-02'));
});

test('Removed status transitions cannot be created or applied from old scheduled decisions',()=>{
  const student={maHocVien:'S1',trangThai:'Đang học'},store={students:[student]};
  for(const to of ['reserved','paused','left','withdrawn','completed']) assert.throws(()=>transition(store,{code:'S1',to},'office'));
  store.statusDecisions=[{maHocVien:'S1',from:'studying',to:'reserved',status:'scheduled',effectiveDate:'2026-12-01'}];
  assert.equal(applyStatusDecisions(store,'2026-12-02'),true);
  assert.equal(store.statusDecisions[0].status,'conflict');assert.equal(student.trangThai,'Đang học');
});
