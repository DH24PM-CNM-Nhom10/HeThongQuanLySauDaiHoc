const {test}=require('node:test'),assert=require('node:assert/strict');
const templates=require('../../shared/data/agu-student-document-forms.json');
const {documentForms,latestForms,validateFormValues,displayFormValue}=require('../../shared/document-forms.cjs');
function sample(field){
 if(field.type==='table')return JSON.stringify([Object.fromEntries(field.columns.map(column=>[column.key,column.key==='month'?'1':sample(column)]))]);
 if(field.defaultValue)return field.defaultValue;
 if(field.type==='date')return '2026-12-02';
 if(field.type==='month')return '2027-01';
 if(field.type==='number')return '1';
 if(field.type==='select')return field.options[0];
 return 'Thông tin kiểm thử';
}
test('All ten supplied sources map to fourteen separate templates, with valid student fields and repeating tables',()=>{
 assert.equal(templates.length,14);assert.equal(new Set(templates.flatMap(form=>form.sourceFiles.map(source=>source.file))).size,10);
 for(const form of templates){
  assert.equal(new Set(form.fields.map(field=>field.key)).size,form.fields.length);
  assert.ok(form.fields.length<=60);assert.ok(form.sourceFiles.every(source=>/^[a-f0-9]{64}$/.test(source.sha256)));
  const values=Object.fromEntries(form.fields.map(field=>[field.key,sample(field)]));
  assert.doesNotThrow(()=>validateFormValues(form,values),form.id);
 }
 const review=templates.find(form=>form.id==='advisor-review-submission');
 assert.ok(review.instructions.includes('không')||review.instructions.includes('Không'));
 assert.ok(!review.fields.some(field=>/conclusion|reviewer|approved|evaluation/.test(field.key)));
});
test('New school templates merge without replacing any saved version or custom field',()=>{
 const original={id:'bachelor',version:3,fields:[{key:'custom',label:'Cũ',type:'text',required:true}]},store={documentForms:[original]};const before=JSON.stringify(store);
 assert.equal(latestForms(store).find(form=>form.id==='bachelor'),original);
 assert.equal(latestForms(store).filter(form=>form.sourceFiles).length,14);
 assert.equal(JSON.stringify(store),before);assert.equal(documentForms(store).filter(form=>form.id==='bachelor').length,1);
});
test('Tables reject undeclared staff columns, blank entries, invalid dates and malformed JSON; exports render human-readable answers',()=>{
 const form=templates.find(form=>form.id==='thesis-progress-report'),values=Object.fromEntries(form.fields.map(field=>[field.key,sample(field)]));
 for(const rows of ['invalid','[]',JSON.stringify([{}]),JSON.stringify([{month:'7',date:'2026-12-02',content:'A'}]),JSON.stringify([{month:'1',date:'2026-02-30',content:'A'}]),JSON.stringify([{month:'1',date:'2026-12-02',content:'A',advisor_approval:'Đã duyệt'}])])assert.throws(()=>validateFormValues(form,{...values,monthly_progress:rows}));
 const field=form.fields.find(field=>field.key==='monthly_progress');const text=displayFormValue(field,values.monthly_progress);assert.ok(text.includes('Tháng thứ: 1'));assert.ok(!text.includes('{'));
});
