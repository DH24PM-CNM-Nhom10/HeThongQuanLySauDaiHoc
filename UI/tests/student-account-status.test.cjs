const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {readStore,saveStore}=require('../../shared/system-store.cjs');
const {readAccounts,syncStudentAccountStatus,provisionProfileAccount}=require('../../shared/account-files.cjs');
test('Status changes persist account locks, revoke sessions, preserve passwords and never automatically reopen accounts',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'qldt-status-')),previous=process.env.QLDT_DATA_ROOT;
 try{
  process.env.QLDT_DATA_ROOT=root;fs.mkdirSync(path.join(root,'UI'));fs.mkdirSync(path.join(root,'api'));
  const students=['Đang học','Đã tốt nghiệp','Thôi học','Xóa tên','Quá hạn'].map((trangThai,i)=>({maHocVien:'S'+i,trangThai}));
  fs.writeFileSync(path.join(root,'UI/db.json'),JSON.stringify({students}));
  fs.writeFileSync(path.join(root,'api/.student-accounts.local.json'),JSON.stringify(students.map(s=>({maHocVien:s.maHocVien,active:true,passwordHash:'preserved',sessionVersion:2}))));
  saveStore(readStore());const rows=readAccounts('student');assert.deepEqual(rows.map(a=>a.active),[true,false,false,false,true]);
  assert.equal(rows[1].sessionVersion,3);assert.ok(rows.every(a=>a.passwordHash==='preserved'));
  syncStudentAccountStatus(readStore());assert.equal(readAccounts('student')[1].sessionVersion,3);
  const store=readStore();store.students[1].trangThai='Đang học';saveStore(store);assert.equal(readAccounts('student')[1].active,false);
  const before=JSON.stringify(readAccounts('student'));assert.throws(()=>syncStudentAccountStatus({students:[{maHocVien:'S0',trangThai:'Thôi học'}]},()=>{throw Error('save failed')}));assert.equal(JSON.stringify(readAccounts('student')),before);
  provisionProfileAccount('student',{maHocVien:'S9',email:'s9@example.edu.vn',trangThai:'Đã tốt nghiệp'},{students:[]},'office',()=>{});assert.equal(readAccounts('student').find(a=>a.maHocVien==='S9').active,false);
 }finally{if(previous===undefined)delete process.env.QLDT_DATA_ROOT;else process.env.QLDT_DATA_ROOT=previous;fs.rmSync(root,{recursive:true,force:true});}
});
