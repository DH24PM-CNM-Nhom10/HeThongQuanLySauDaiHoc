const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const moduleValue={exports:{}};
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/document-review.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
vm.runInThisContext(`(function(module,exports){${code}\n})`)(moduleValue,moduleValue.exports);
const {nextReviewDocument}=moduleValue.exports;

test('Review advances to the next pending record and skips already processed records',()=>{
 const rows=[{id:'a',status:'submitted'},{id:'b',status:'approved'},{id:'c',status:'submitted'}];
 assert.deepEqual(nextReviewDocument(rows,'a',''),{id:'c',page:1});
 assert.deepEqual(nextReviewDocument(rows,'c',''),{id:'a',page:1});
 assert.equal(nextReviewDocument(rows,'missing',''),null);
});
test('Pending filters use the new page boundaries after the processed record disappears',()=>{
 const rows=Array.from({length:21},(_,i)=>({id:String(i),status:'submitted'}));
 assert.deepEqual(nextReviewDocument(rows,'9','submitted'),{id:'10',page:1});
 assert.deepEqual(nextReviewDocument(rows,'9',''),{id:'10',page:2});
});
test('The final pending record does not advance to a processed record',()=>{
 assert.equal(nextReviewDocument([{id:'a',status:'submitted'},{id:'b',status:'rejected'}],'a',''),null);
});


test('Different custom forms remain separate even when their generic kind is the same',()=>{
 const {documentFormGroups,filterDocuments}=require('../../shared/student-documents.cjs');
 const rows=[{id:'a',maHocVien:'S1',kind:'evidence',formId:'a',status:'submitted',createdAt:'2026-12-03',lop:'L1',khoaHoc:'K25'},
 {id:'a2',maHocVien:'S1',kind:'evidence',formId:'a',status:'approved',createdAt:'2026-12-02',lop:'L1',khoaHoc:'K25'},
 {id:'b',maHocVien:'S2',kind:'evidence',formId:'b',status:'supplement_requested',createdAt:'2026-12-03',lop:'L2',khoaHoc:'K26'},
 {id:'old',maHocVien:'S3',kind:'evidence',status:'rejected',createdAt:'2025-12-01'}];
 const groups=documentFormGroups(rows,[{id:'a',name:'Mẫu A',active:false},{id:'b',name:'Mẫu B'}]);
 assert.equal(groups.length,3);const a=groups.find(group=>group.key==='form:a');assert.equal(a.total,2);assert.equal(a.studentCount,1);assert.equal(a.active,false);
 assert.deepEqual(filterDocuments(rows,{form:'form:a',stage:'processed',classCode:'L1',cohort:'K25'}).map(row=>row.id),['a2']);
 assert.deepEqual(filterDocuments(rows,{form:'form:b',stage:'supplement'}).map(row=>row.id),['b']);
 assert.deepEqual(filterDocuments(rows,{form:'legacy:evidence'}).map(row=>row.id),['old']);
 assert.equal(rows[0].formId,'a');
});
