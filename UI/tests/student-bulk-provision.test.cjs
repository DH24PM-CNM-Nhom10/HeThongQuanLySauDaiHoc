const {test}=require('node:test'),assert=require('node:assert/strict');
const {plan}=require('../../api/scripts/seed-student-accounts.cjs');
test('Bulk provisioning preserves existing passwords and disabled states and selects only missing masters',()=>{
 const old={maHocVien:'CH1',passwordHash:'unchanged',active:false};const before=JSON.stringify(old);
 const result=plan([{maHocVien:'CH1',hoTen:'A',trinhDo:'Thạc sĩ'},{maHocVien:'CH2',hoTen:'B',trinhDo:'Thạc sĩ'},{maHocVien:'NCS1',hoTen:'C',trinhDo:'Tiến sĩ'}],[old]);
 assert.equal(result.kept,1);assert.equal(result.skipped,1);assert.equal(result.total,2);assert.deepEqual(result.additions,[{maHocVien:'CH2',username:'ch2@student.agu.edu.vn'}]);assert.equal(JSON.stringify(old),before);
});
test('Bulk provisioning uses saved email and rejects duplicate identities and cross-role email conflicts',()=>{
 const row={maHocVien:'CH2',hoTen:'B',trinhDo:'Thạc sĩ',email:' Person@Example.edu.vn '};assert.equal(plan([row],[]).additions[0].username,'person@example.edu.vn');
 assert.throws(()=>plan([row,row],[]));assert.throws(()=>plan([row],[],[{username:'person@example.edu.vn'}]));assert.throws(()=>plan([{...row,email:'bad'}],[]));
});
