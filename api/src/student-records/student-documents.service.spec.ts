import { addFormField } from '../../../shared/document-forms.cjs';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request } from 'express';
import {
  StudentDocumentsService,
  type DocumentUpload,
} from './student-documents.service';
import { StudentRecordsService } from './student-records.service';
import { TrainingOfficeService } from '../training-office/training-office.service';
import { readStore, saveStore } from '../common/data-store';

describe('Lưu trữ và xét duyệt hồ sơ thực tế', () => {
  let root: string,
    previous: string | undefined,
    previousUpload: string | undefined;
  let service: StudentDocumentsService;
  const request = (code = 'S1', manager = false) =>
    ({
      headers: { 'x-student': code, 'x-manager': manager ? 'yes' : '' },
    }) as unknown as Request;
  const body = {
    kind: 'bachelor',
    title: 'Văn bằng đại học',
    serial: 'VB001',
    issuer: 'Trường đại học',
    issuedAt: '2024-01-01',
  };
  const file: DocumentUpload = {
    originalname: 'van-bang.pdf',
    mimetype: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7 test fixture'),
    size: 21,
  };
  beforeEach(() => {
    previous = process.env.QLDT_DATA_ROOT;
    previousUpload = process.env.QLDT_UPLOAD_DIR;
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'qldt-documents-'));
    fs.mkdirSync(path.join(root, 'UI'));
    fs.mkdirSync(path.join(root, 'api'));
    fs.writeFileSync(
      path.join(root, 'UI/db.json'),
      JSON.stringify({
        students: [
          { maHocVien: 'S1', hoTen: 'Học viên 1' },
          { maHocVien: 'S2', hoTen: 'Học viên 2' },
        ],
      }),
    );
    process.env.QLDT_DATA_ROOT = root;
    delete process.env.QLDT_UPLOAD_DIR;
    service = new StudentDocumentsService(
      {
        fromRequest: (req: Request) => {
          const code = req.headers['x-student'];
          if (!code) throw new UnauthorizedException();
          return { maHocVien: code };
        },
      } as unknown as StudentRecordsService,
      {
        fromRequest: (req: Request) => {
          if (req.headers['x-manager'] !== 'yes')
            throw new UnauthorizedException();
          return { username: 'office' };
        },
      } as unknown as TrainingOfficeService,
    );
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.QLDT_DATA_ROOT;
    else process.env.QLDT_DATA_ROOT = previous;
    if (previousUpload === undefined) delete process.env.QLDT_UPLOAD_DIR;
    else process.env.QLDT_UPLOAD_DIR = previousUpload;
    if (
      !path
        .resolve(root)
        .startsWith(path.resolve(os.tmpdir()) + path.sep + 'qldt-documents-')
    )
      throw new Error('Unexpected test directory');
    fs.rmSync(root, { recursive: true });
  });
  it('lưu tệp và metadata qua lần tải lại, không lộ đường dẫn nội bộ', () => {
    const result = service.upload(request(), body, file);
    expect(result.data).not.toHaveProperty('storedName');
    expect(result.data).not.toHaveProperty('checksum');
    expect(readStore().studentDocuments).toHaveLength(1);
    expect(service.list(request()).data).toHaveLength(1);
    expect(service.file(request(), String(result.data.id)).buffer).toEqual(
      file.buffer,
    );
    expect(readStore().documentHistory[0].action).toBe('submit');
  });
  it('chặn đọc, nộp, thu hồi và duyệt hồ sơ của người khác', () => {
    const doc = service.upload(request(), body, file).data;
    expect(service.list(request('S2')).data).toEqual([]);
    expect(() => service.list(request('S2'), 'S1')).toThrow(ForbiddenException);
    expect(() => service.file(request('S2'), String(doc.id))).toThrow(
      ForbiddenException,
    );
    expect(() =>
      service.upload(request('S2'), { ...body, maHocVien: 'S1' }, file),
    ).toThrow(ForbiddenException);
    expect(() => service.remove(request('S2'), String(doc.id), 0)).toThrow(
      ForbiddenException,
    );
    expect(() =>
      service.review(request(), String(doc.id), {
        status: 'approved',
        revision: 0,
      }),
    ).toThrow(UnauthorizedException);
  });
  it('kiểm tra nội dung tệp, dung lượng, ngày cấp và bản nộp trùng', () => {
    expect(() =>
      service.upload(request(), body, {
        ...file,
        buffer: Buffer.from('executable'),
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      service.upload(request(), body, { ...file, originalname: 'bad.exe' }),
    ).toThrow(BadRequestException);
    expect(() =>
      service.upload(request(), body, {
        ...file,
        buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      service.upload(request(), { ...body, issuedAt: '2026-02-30' }, file),
    ).toThrow(BadRequestException);
    service.upload(request(), body, file);
    expect(() => service.upload(request(), body, file)).toThrow(
      ConflictException,
    );
    expect(readStore().studentDocuments).toHaveLength(1);
  });
  it('lưu quyết định và lý do; kiểm tra phiên bản; giữ minh chứng đã công nhận', () => {
    const doc = service.upload(request(), body, file).data,
      id = String(doc.id),
      staff = request('', true);
    expect(() =>
      service.review(staff, id, { status: 'rejected', revision: 0 }),
    ).toThrow(BadRequestException);
    expect(() =>
      service.review(staff, id, { status: 'approved', revision: 4 }),
    ).toThrow(ConflictException);
    service.review(staff, id, { status: 'approved', revision: 0 });
    expect(service.list(request()).data[0].status).toBe('approved');
    expect(() => service.remove(request(), id, 1)).toThrow(ConflictException);
    expect(readStore().documentHistory).toHaveLength(2);
  });
  it('thu hồi có lịch sử và không còn tải được tệp; nộp lại sau từ chối được phép', () => {
    const first = service.upload(request(), body, file).data;
    service.review(request('', true), String(first.id), {
      status: 'rejected',
      reason: 'Bản scan thiếu trang',
      revision: 0,
    });
    const second = service.upload(request(), body, file).data;
    service.remove(request(), String(second.id), 0);
    expect(service.list(request()).data).toHaveLength(1);
    expect(() => service.file(request(), String(second.id))).toThrow();
    expect(readStore().documentHistory.at(-1).action).toBe('withdraw');
  });
  it('xóa tệp mới tạo nếu ghi metadata bị xung đột', () => {
    fs.mkdirSync(path.join(root, 'UI/db.json.lock'));
    expect(() => service.upload(request(), body, file)).toThrow(
      'Dữ liệu đang được cập nhật',
    );
    expect(
      fs.readdirSync(path.join(root, 'api/storage/student-documents')),
    ).toEqual([]);
    expect(readStore().studentDocuments).toEqual([]);
  });
  it('office inbox uses submission dates in Vietnam, includes both boundaries and preserves student ownership', () => {
    const first = service.upload(request(), body, file).data;
    const second = service.upload(request('S2'), body, file).data;
    const store = readStore();
    store.studentDocuments.find((row) => row.id === first.id).createdAt =
      '2026-12-01T17:00:00.000Z';
    store.studentDocuments.find((row) => row.id === second.id).createdAt =
      '2026-12-02T16:59:59.999Z';
    store.studentDocuments.push({
      ...store.studentDocuments[0],
      id: 'outside',
      createdAt: '2026-12-02T17:00:00.000Z',
    });
    saveStore(store);
    const filters = { from: '2026-12-02', to: '2026-12-02' };
    const inbox = service.list(request('', true), undefined, filters);
    expect(inbox.data).toHaveLength(2);
    expect(inbox.data[0].receivedBy).toBe('training_office');
    expect(service.list(request(), undefined, filters).data).toHaveLength(1);
    expect(
      service.list(request('', true), undefined, { ...filters, search: 'S2' })
        .data,
    ).toHaveLength(1);
    expect(() =>
      service.list(request('', true), undefined, {
        from: '2026-12-03',
        to: '2026-12-02',
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      service.list(request('', true), undefined, { from: '2026-02-30' }),
    ).toThrow(BadRequestException);
    expect(() =>
      service.upload(request('', true), { ...body, maHocVien: 'S1' }, file),
    ).toThrow(ForbiddenException);
  });
  it('new fields create immutable versions and never rewrite old or legacy submissions',()=>{
    // Schema changes are deployment operations, not a manager API.
    const publish = (input: any) => {
      const store = readStore();
      const form = addFormField(store, input, 'deployment', 'field_' + input.baseVersion);
      saveStore(store);
      return form;
    };
    const first=service.upload(request(),body,file).data;
    const before=JSON.stringify(readStore().studentDocuments[0]);
    expect(first.formVersion).toBe(1);
    const published=publish({formId:'bachelor',baseVersion:1,label:'Loại bằng',type:'select',required:true,options:['Chính quy','Liên thông']});
    expect(published.version).toBe(2);
    const key=published.fields.at(-1)!.key;
    expect(JSON.stringify(readStore().studentDocuments[0])).toBe(before);
    expect(()=>service.upload(request(),{...body,formId:'bachelor',formVersion:'1'},file)).toThrow(ConflictException);
    const nextFile={...file,buffer:Buffer.from('%PDF-1.7 second submission')};
    expect(()=>service.upload(request(),{...body,formId:'bachelor',formVersion:'2',values:JSON.stringify(body)},nextFile)).toThrow(BadRequestException);
    const values={title:body.title,serial:body.serial,issuer:body.issuer,issuedAt:body.issuedAt,[key]:'Chính quy'};
    const second=service.upload(request(),{...body,formId:'bachelor',formVersion:'2',values:JSON.stringify(values)},nextFile).data;
    expect(second.formVersion).toBe(2);expect((second.formValues as any)[key]).toBe('Chính quy');
    expect((first.formSnapshot as any).fields.some((field: { key: string })=>field.key===key)).toBe(false);
    expect(()=>publish({formId:'bachelor',baseVersion:1,label:'Khác',type:'text',required:false})).toThrow('Biểu mẫu đã thay đổi');
    const store=readStore();store.studentDocuments.push({id:'legacy',maHocVien:'S1',kind:'bachelor',title:'Hồ sơ cũ',createdAt:'2025-01-01T00:00:00Z',status:'submitted',revision:0});saveStore(store);
    publish({formId:'bachelor',baseVersion:2,label:'Ghi chú bổ sung',type:'text',required:false});
    expect(service.list(request()).data.find(row=>row.id==='legacy')).not.toHaveProperty('formSnapshot');
    expect(JSON.stringify(readStore().studentDocuments[0])).toBe(before);
  });

  it('accepts a school template with repeating rows and prevents forging the owner or submitting authority-only columns',()=>{
    const forms=service.forms(request());expect(forms.defaults.maHocVien).toBe('S1');
    const form=forms.data.find(row=>row.id==='thesis-revision-explanation')!;
    const values=Object.fromEntries(form.fields.map(field=>[field.key,field.defaultValue||(field.key==='student_code'?'S1':field.type==='date'?'2026-12-02':field.type==='table'?JSON.stringify([{feedback:'Trang 1: sửa tên',revised:'Đã sửa'}]):'Kê khai')]));
    const payload={kind:form.kind,title:form.name,formId:form.id,formVersion:'1',values:JSON.stringify(values)};
    expect(()=>service.upload(request(),{...payload,values:JSON.stringify({...values,student_code:'S2'})},file)).toThrow(ForbiddenException);
    expect(()=>service.upload(request(),{...payload,values:JSON.stringify({...values,revisions:JSON.stringify([{feedback:'A',revised:'B',chair_approved:'yes'}])})},file)).toThrow(BadRequestException);
    const result=service.upload(request(),payload,file).data;
    expect(result.formVersion).toBe(1);expect((result.formSnapshot as any).sourceFiles).toHaveLength(1);
    expect((result.formValues as any).revisions).toContain('Trang 1');
    // The same bundle can be attached to a different template, but not submitted twice to this template.
    const another=forms.data.find(row=>row.id==='evidence')!;
    expect(()=>service.upload(request(),{kind:'evidence',title:'Tài liệu liên quan',formId:another.id,formVersion:'1'},file)).not.toThrow();
    expect(()=>service.upload(request(),payload,file)).toThrow(ConflictException);
  });

  it('manages form metadata through immutable versions and retires forms without changing submissions', () => {
    const manager = request('', true);
    expect(() => service.saveForm(request(), {name: 'Mẫu mới'})).toThrow(UnauthorizedException);
    const original = service.upload(request(), body, file).data;
    const snapshot = JSON.stringify(original);
    const input = { name: 'Văn bằng mới', instructions: 'Kiểm tra thông tin.', group: 'certificates', templateId: 'bachelor' };
    const created = service.saveForm(manager, input).data;
    expect(created.version).toBe(1);
    expect(created.fields).toEqual(service.forms(manager).data.find(form => form.id === 'bachelor')!.fields);
    expect(() => service.saveForm(manager, input)).toThrow(BadRequestException);
    expect(() => service.saveForm(manager, {...input, name: 'Khác', templateId: 'missing'})).toThrow(BadRequestException);
    expect(() => service.saveForm(manager, {...input, baseVersion: 0}, created.id)).toThrow(ConflictException);
    const edited = service.saveForm(manager, {...input, name: 'Văn bằng đã sửa', baseVersion: 1, fields: []}, created.id).data;
    expect(edited.version).toBe(2);
    expect(edited.fields).toEqual(created.fields);
    expect(readStore().documentForms.find(form => form.id === created.id && form.version === 1)!.name).toBe('Văn bằng mới');
    const values = {title: body.title, serial: body.serial, issuer: body.issuer, issuedAt: body.issuedAt};
    const payload = {...body, formId: created.id, formVersion: '2', values: JSON.stringify(values)};
    const submitted = service.upload(request(), payload, file).data;
    expect(submitted.formVersion).toBe(2);
    expect(() => service.deactivateForm(request(), created.id, 2)).toThrow(UnauthorizedException);
    expect(() => service.deactivateForm(manager, created.id, 1)).toThrow(ConflictException);
    service.deactivateForm(manager, created.id, 2);
    expect(service.forms(request()).data.some(form => form.id === created.id)).toBe(false);
    expect(service.forms(manager).data.find(form => form.id === created.id)!.active).toBe(false);
    expect(() => service.upload(request(), payload, {...file, buffer: Buffer.from('%PDF-new')})).toThrow(BadRequestException);
    expect(JSON.stringify(service.list(request()).data.find(row => row.id === original.id))).toBe(snapshot);
    expect(service.list(request()).data.find(row => row.id === submitted.id)!.formVersion).toBe(2);
    expect(readStore().documentHistory.some(row => row.action === 'deactivate-form')).toBe(true);
    expect(() => service.setFormActive(request(),created.id,3,true)).toThrow(UnauthorizedException);
    expect(() => service.setFormActive(manager,created.id,3,'true')).toThrow(BadRequestException);
    expect(() => service.setFormActive(manager,created.id,2,true)).toThrow(ConflictException);
    const reopened=service.setFormActive(manager,created.id,3,true).data;
    expect(reopened.active).toBe(true);expect(reopened.version).toBe(4);
    expect(service.forms(request()).data.some(form=>form.id===created.id)).toBe(true);
    expect(service.upload(request(),{...payload,formVersion:'4'},{...file,buffer:Buffer.from('%PDF-reopened')}).data.formVersion).toBe(4);
    expect(service.list(request()).data.find(row=>row.id===submitted.id)!.formVersion).toBe(2);
    expect(readStore().documentHistory.some(row=>row.action==='reactivate-form')).toBe(true);
  });

  it('creates independent custom fields, validates student answers, and preserves historical submissions',()=>{
    const manager=request('',true),name='Đăng ký hoạt động học thuật';
    const input={name,group:'personal',instructions:'Điền theo thông tin thực tế.',fields:[
      {label:'Đơn vị công tác',type:'text',required:true,key:'title',profileKey:'maHocVien'},
      {label:'Ngày tham gia',type:'date',required:false},
      {label:'Hình thức tham gia',type:'select',required:true,options:['Trực tiếp','Trực tuyến']},
    ]};
    expect(()=>service.saveForm(request(),input)).toThrow(UnauthorizedException);
    const created=service.saveForm(manager,input).data;
    expect(created.customFields).toBe(true);expect(created.kind).toBe('evidence');expect(created.templateId).toBeUndefined();
    expect(created.fields).toHaveLength(4);expect(new Set(created.fields.map((field:any)=>field.key)).size).toBe(4);
    expect(created.fields[1].key).not.toBe('title');expect(created.fields[1].profileKey).toBeUndefined();
    expect(service.forms(request()).data.some(form=>form.id===created.id)).toBe(true);
    const keys=created.fields.map((field:any)=>field.key);
    const values={title:name,[keys[1]]:'Trường A',[keys[2]]:'2026-12-03',[keys[3]]:'Trực tuyến'};
    const payload={kind:'evidence',title:name,formId:created.id,formVersion:'1',values:JSON.stringify(values)};
    expect(()=>service.upload(request(),{...payload,values:JSON.stringify({...values,[keys[1]]:''})},file)).toThrow(BadRequestException);
    expect(()=>service.upload(request(),{...payload,values:JSON.stringify({...values,[keys[3]]:'Không tồn tại'})},file)).toThrow(BadRequestException);
    expect(()=>service.upload(request(),{...payload,values:JSON.stringify({...values,unknown:'fake'})},file)).toThrow(BadRequestException);
    const submitted=service.upload(request(),payload,file).data;
    expect(submitted.formValues).toEqual(values);
    const snapshot=JSON.stringify(submitted.formSnapshot);
    service.saveForm(manager,{name:'Tên mới',group:'personal',instructions:'Hướng dẫn mới',baseVersion:1},created.id);
    expect(JSON.stringify(service.list(request()).data.find(row=>row.id===submitted.id)!.formSnapshot)).toBe(snapshot);
    const renamed=service.forms(manager).data.find(form=>form.id===created.id)!;
    expect(renamed.fields.find(field=>field.key==='title')!.defaultValue).toBe('Tên mới');
    const invalid=[[],[{label:'',type:'text',required:true}],[{label:'A',type:'html',required:true}],[{label:'A',type:'text',required:'yes'}],[{label:'A',type:'select',required:true,options:[]}],[{label:'A',type:'select',required:true,options:['X','X']}],[{label:'A',type:'text',required:false},{label:'a',type:'text',required:false}],Array.from({length:60},(_,i)=>({label:'A'+i,type:'text',required:false}))];
    for(const fields of invalid) expect(()=>service.saveForm(manager,{...input,name:'Mẫu lỗi',fields})).toThrow(BadRequestException);
  });

  it('appends fields to an existing form without rewriting its keys, old schema or old submissions',()=>{
    const manager=request('',true),oldForm=service.forms(manager).data.find(form=>form.id==='bachelor')!;
    const original=service.upload(request(),body,file).data,oldSnapshot=JSON.stringify(original.formSnapshot);
    const fieldsBefore=JSON.stringify(oldForm.fields);
    const input={name:oldForm.name,group:'certificates',instructions:'Bổ sung thông tin cho hồ sơ mới.',baseVersion:oldForm.version,additionalFields:[{label:'Hình thức đào tạo',type:'select',required:true,options:['Chính quy','Vừa làm vừa học']}]};
    expect(()=>service.saveForm(request(),input,'bachelor')).toThrow(UnauthorizedException);
    const updated=service.saveForm(manager,input,'bachelor').data;
    expect(updated.version).toBe(oldForm.version+1);
    expect(JSON.stringify(updated.fields.slice(0,oldForm.fields.length))).toBe(fieldsBefore);
    expect(JSON.stringify(oldForm.fields)).toBe(fieldsBefore);
    const added=updated.fields.at(-1)!;
    const answers={title:body.title,serial:body.serial,issuer:body.issuer,issuedAt:body.issuedAt};
    const payload={...body,formId:'bachelor',formVersion:String(updated.version),values:JSON.stringify(answers)};
    const nextFile={...file,buffer:Buffer.from('%PDF-new-fields')};
    expect(()=>service.upload(request(),payload,nextFile)).toThrow(BadRequestException);
    const submitted=service.upload(request(),{...payload,values:JSON.stringify({...answers,[added.key]:'Chính quy'})},nextFile).data;
    expect((submitted.formValues as any)[added.key]).toBe('Chính quy');
    expect(JSON.stringify(service.list(request()).data.find(row=>row.id===original.id)!.formSnapshot)).toBe(oldSnapshot);
    expect(()=>service.saveForm(manager,input,'bachelor')).toThrow(ConflictException);
    expect(()=>service.saveForm(manager,{...input,baseVersion:updated.version,additionalFields:[{label:oldForm.fields[0].label,type:'text',required:false}]},'bachelor')).toThrow(BadRequestException);
    expect(()=>service.saveForm(manager,{...input,baseVersion:updated.version,additionalFields:Array.from({length:60},(_,i)=>({label:'F'+i,type:'text',required:false}))},'bachelor')).toThrow(BadRequestException);
    const metadata=service.saveForm(manager,{...input,baseVersion:updated.version,additionalFields:[]},'bachelor').data;
    expect(metadata.fields).toEqual(updated.fields);
  });

  it('requests supplements with a reason, preserves the original file, and accepts the corrected submission',()=>{
    const submitted=service.upload(request(),body,file).data;
    expect(()=>service.review(request(),String(submitted.id),{status:'supplement_requested',revision:0,reason:'Bổ sung trang còn thiếu'})).toThrow(UnauthorizedException);
    expect(()=>service.review(request('',true),String(submitted.id),{status:'supplement_requested',revision:0,reason:''})).toThrow(BadRequestException);
    const reviewed=service.review(request('',true),String(submitted.id),{status:'supplement_requested',revision:0,reason:'Bổ sung trang còn thiếu'}).data;
    expect(reviewed.status).toBe('supplement_requested');expect(reviewed.reviewReason).toBe('Bổ sung trang còn thiếu');expect(reviewed.revision).toBe(1);
    expect(service.file(request(),String(submitted.id)).buffer).toEqual(file.buffer);
    expect(()=>service.review(request('',true),String(submitted.id),{status:'approved',revision:0})).toThrow(ConflictException);
    const corrected=service.upload(request(),body,file).data;
    expect(corrected.id).not.toBe(submitted.id);expect(corrected.status).toBe('submitted');
    expect(service.list(request()).data).toHaveLength(2);
  });

  it('archives only the chosen form and filters with preserved submission metadata and private file access',()=>{
    const first=service.upload(request(),body,file).data;
    service.upload(request(),{...body,kind:'evidence',formId:'evidence',formVersion:'1',values:JSON.stringify({title:body.title,serial:body.serial,issuer:body.issuer,issuedAt:body.issuedAt})},file);
    expect(()=>service.archive(request(),{form:'form:bachelor'})).toThrow(UnauthorizedException);
    expect(()=>service.archive(request('',true),{})).toThrow(BadRequestException);
    const plan=service.archive(request('',true),{form:'form:bachelor',stage:'pending'});
    expect(plan.files).toHaveLength(1);expect(plan.csv).toContain(String(first.id));
    expect(plan.csv).not.toContain('storedName');expect(plan.csv).not.toContain(root);
    expect(JSON.parse(plan.manifest).documents).toBe(1);
    expect(()=>service.archive(request('',true),{form:'form:bachelor',stage:'processed'})).toThrow();
    expect(()=>service.archive(request('',true),{form:'form:bachelor',from:'2026-02-30'})).toThrow(BadRequestException);
    fs.unlinkSync(plan.files[0].source);
    expect(()=>service.archive(request('',true),{form:'form:bachelor'})).toThrow(BadRequestException);
  });

});
