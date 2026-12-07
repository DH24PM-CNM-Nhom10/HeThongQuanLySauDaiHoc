const {test}=require('node:test'),assert=require('node:assert/strict');
const {trainingDeadlines,withTrainingDeadlines}=require('../../shared/training-deadlines.cjs');
const {applyWorkflow}=require('../../shared/thesis-workflow.cjs');
test('Training deadlines add exactly 730 and 1460 days including leap years and imported dates',()=>{
 for(const admission of ['2024-02-29','29/02/2024','45351']){
  assert.deepEqual(trainingDeadlines(admission),{ngayDuKienTotNghiep:'2026-02-28',ngayHetHan:'2028-02-28'});
 }
 for(const admission of ['2023-03-01','2025-11-12','2026-12-02']){
  const result=trainingDeadlines(admission);assert.equal((Date.parse(result.ngayDuKienTotNghiep)-Date.parse(admission))/86400000,730);assert.equal((Date.parse(result.ngayHetHan)-Date.parse(admission))/86400000,1460);
 }
 for(const value of ['',null,'2024','2026-02-30','invalid'])assert.equal(trainingDeadlines(value),null);
});
test('Derived dates preserve previous manual values, do not mutate inputs and leave out-of-scope doctoral records unchanged',()=>{
 const old={maHocVien:'CH1',ngayNhapHoc:'2024-02-29',ngayHetHan:'2035-01-01',trangThai:'Đang học'},before=JSON.stringify(old),updated=withTrainingDeadlines(old);
 assert.equal(JSON.stringify(old),before);assert.equal(updated.ngayHetHan,'2028-02-28');assert.equal(updated.thoiHanTruocTinhTuDong.ngayHetHan,'2035-01-01');assert.deepEqual(withTrainingDeadlines(updated),updated);assert.equal(updated.trangThai,'Đang học');
 const doctorate={maHocVien:'NCS1',trinhDo:'Tiến sĩ',ngayNhapHoc:'2024-02-29'};assert.equal(withTrainingDeadlines(doctorate),doctorate);
});
test('Thesis extensions are stored separately and cannot exceed the fixed maximum training deadline',()=>{
 const student=withTrainingDeadlines({maHocVien:'S1',ngayNhapHoc:'2090-01-01',trangThai:'Đang học'}),store={students:[student],teachers:[]},maximum=student.ngayHetHan;
 assert.throws(()=>applyWorkflow(store,'S1',{manager:false,name:'S1'},{action:'extension_request',revision:0,deadline:'2099-01-01',reason:'Xin gia hạn'}),/tối đa/);
 const request=applyWorkflow(store,'S1',{manager:false,name:'S1'},{action:'extension_request',revision:0,deadline:'2093-01-01',reason:'Xin gia hạn'}).requests[0];
 applyWorkflow(store,'S1',{manager:true,name:'Office'},{action:'approve',revision:1,requestId:request.id,reason:'Theo quyết định'});
 assert.equal(student.ngayHetHan,maximum);assert.equal(student.hanGiaHanLuanVan,'2093-01-01');
});
