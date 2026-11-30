const {test}=require('node:test');const assert=require('node:assert/strict');
const {classify,saveAdmission,admissionSummary,workforce,validateThesisMetadata}=require('../../shared/training-management.cjs');
const reference=require('../data/tt74.json');
function store(){return {classifications:[{code:'14',kind:'field',name:'Lĩnh vực',parentCode:'',revision:0},{code:'1401',kind:'group',name:'Nhóm ngành',parentCode:'14',revision:0}],teachers:[],admissionPlans:[],catalogs:[{kind:'major',code:'8480201',name:'Công nghệ thông tin'},{kind:'major',code:'9620110',name:'Tiến sĩ'}]};}
test('TT74 reference has unique codes and every child has the correct parent',()=>{
 assert.equal(reference.length,553);assert.equal(new Set(reference.map(r=>r.code)).size,reference.length);
 for(const r of reference){assert.equal(r.code.length,{field:2,group:4,major:6}[r.kind]);if(r.parentCode)assert.ok(reference.some(p=>p.code===r.parentCode&&r.code.startsWith(p.code)));}
});
test('Classification mutations reject stale edits, invalid parents and linked deletion',()=>{
 const s=store();classify(s,{code:'140101',name:'Giáo dục học',parentCode:'1401'});
 assert.throws(()=>classify(s,{code:'140102',name:'X',parentCode:'9999'}));
 assert.throws(()=>classify(s,{code:'140101',name:'X',parentCode:'1401',revision:5}),/thay đổi/);
 assert.throws(()=>classify(s,{code:'14',revision:0},true),/liên kết/);
 s.teachers.push({maPhanLoaiTT74:'140101'});assert.throws(()=>classify(s,{code:'140101',revision:0},true),/liên kết/);
 s.teachers=[];classify(s,{code:'140101',revision:0},true);assert.ok(!s.classifications.some(r=>r.code==='140101'));
});
function plan(){return {year:'2026',majorCode:'8480201',annualTarget:35,target1:35,admitted1:14,enrolled1:14,target2:21,admitted2:2,enrolled2:1,existingLearners:62,capacity:66};}
test('Admissions use declared capacity and avoid double-counting remaining second-round targets',()=>{
 const s=store(),row=saveAdmission(s,plan()),r=admissionSummary(row);
 assert.equal(r.enrolled,15);assert.equal(r.admitted,16);assert.equal(r.scale,77);assert.equal(r.remaining,-11);assert.equal(r.rate,15/35);assert.equal(r.rate2,1/21);
 assert.throws(()=>saveAdmission(s,plan()),/tồn tại/);
 assert.equal(saveAdmission(s,{...plan(),revision:0,capacity:''}).capacity,null);
 assert.equal(admissionSummary({...row,annualTarget:0,target2:0,capacity:null}).rate,null);
 assert.equal(admissionSummary({...row,capacity:null}).remaining,null);
 for(const bad of [{enrolled1:15},{annualTarget:-1},{capacity:2.5},{year:'2026x'},{majorCode:'9620110'},{admitted1:true}])assert.throws(()=>saveAdmission(store(),{...plan(),...bad}));
});
test('Workforce counts academic ranks separately from degrees and deduplicates multi-major membership',()=>{
 const rows=[{shcc:'T1',hoten:'A',t_hham:'Giáo sư',t_tdcmon:'Tiến sĩ',t_dvi:'Khoa A',nganhThamGiaGiangDay:'8480201;8480201;8420201'},{shcc:'T2',hoten:'B',t_hham:'Phó giáo sư',t_tdcmon:'Tiến sĩ',t_dvi:'Khoa B'}];
 const all=workforce(rows);assert.equal(all.total,2);assert.equal(all.groups.find(r=>r.category==='Học vị'&&r.label==='Tiến sĩ').count,2);
 assert.equal(all.groups.find(r=>r.category==='Ngành tham gia giảng dạy'&&r.label==='8480201').count,1);
 const filtered=workforce(rows,'Khoa A');assert.equal(filtered.total,1);assert.equal(filtered.groups.find(r=>r.label==='Giáo sư').rate,1);
});
test('Thesis metadata requires official exemption reasons, paired decisions and real dates',()=>{
 assert.equal(validateThesisMetadata({loaiDeTai:'Đề án',soQDChamLV:'123',ngayQDChamLV:'2026-11-01',mienBaoVe:'Có',canCuMienBaoVe:'Quyết định 456'}),null);
 for(const r of [{loaiDeTai:'Luận án'},{mienBaoVe:'Có'},{soQDChamLV:'123'},{soQDChamLV:'123',ngayQDChamLV:'2026-02-30'},{ngayGiaHan:'not-a-date'}])assert.ok(validateThesisMetadata(r));
});
