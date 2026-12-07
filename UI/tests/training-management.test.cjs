const {test}=require('node:test');const assert=require('node:assert/strict');
const {validateThesisMetadata}=require('../../shared/training-management.cjs');
const reference=require('../data/tt74.json');
test('TT74 reference has unique codes and every child has the correct parent',()=>{
 assert.equal(reference.length,553);assert.equal(new Set(reference.map(r=>r.code)).size,reference.length);
 for(const r of reference){assert.equal(r.code.length,{field:2,group:4,major:6}[r.kind]);if(r.parentCode)assert.ok(reference.some(p=>p.code===r.parentCode&&r.code.startsWith(p.code)));}
});
test('Thesis metadata requires official exemption reasons, paired decisions and real dates',()=>{
 assert.equal(validateThesisMetadata({loaiDeTai:'Đề án',soQDChamLV:'123',ngayQDChamLV:'2026-11-01',mienBaoVe:'Có',canCuMienBaoVe:'Quyết định 456'}),null);
 for(const r of [{loaiDeTai:'Luận án'},{mienBaoVe:'Có'},{soQDChamLV:'123'},{soQDChamLV:'123',ngayQDChamLV:'2026-02-30'},{ngayGiaHan:'not-a-date'}])assert.ok(validateThesisMetadata(r));
});
