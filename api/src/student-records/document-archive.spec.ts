import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { inflateRawSync } from 'node:zlib';
import type { Request, Response } from 'express';
import { documentArchivePlan } from './document-archive';
import { StudentDocumentsController } from './student-documents.controller';
import type { StudentDocumentsService } from './student-documents.service';

describe('Bộ tài liệu lưu trữ hồ sơ', () => {
  let directory: string;
  beforeEach(() => { directory=fs.mkdtempSync(path.join(os.tmpdir(),'qldt-document-archive-')); });
  afterEach(() => { fs.rmSync(directory,{recursive:true,force:true}); });
  function plan() {
    const storedName='aabbccdd-1234-1234-1234-aabbccddeeff.pdf';
    fs.writeFileSync(path.join(directory,storedName),'%PDF-original');
    return documentArchivePlan([{id:'submission-1',maHocVien:'CH1',hoTen:'=HYPERLINK("evil")',lop:'L1',khoaHoc:'K25',kind:'evidence',formId:'form-a',formVersion:2,formSnapshot:{name:'Mẫu A/2026',fields:[]},status:'approved',fileName:'../Tai_lieu.pdf',storedName,checksum:'abc123',createdAt:'2026-12-03T01:00:00Z'}],directory,{form:'form:form-a'});
  }
  it('makes safe paths and a CSV index without private storage paths or executable cells',()=>{
    const result=plan();expect(result.files[0].name).not.toContain('..');expect(result.files[0].name).toContain('CH1/submission-1__v2__');
    expect(result.csv).toContain("'=HYPERLINK");expect(result.csv).not.toContain(directory);
    expect(JSON.parse(result.manifest)).toMatchObject({documents:1,students:1,filters:{form:'form:form-a'}});
    expect(()=>documentArchivePlan([{storedName:'../escape.pdf'}],directory,{})).toThrow();
  });
  it('streams a valid ZIP containing original bytes and an index for every archived submission',async()=>{
    const result=plan(),controller=new StudentDocumentsController({archive:()=>result} as unknown as StudentDocumentsService);
    const chunks:Buffer[]=[],headers:Record<string,string>={};
    const response=new PassThrough() as PassThrough & {setHeader:(key:string,value:string)=>void};
    response.setHeader=(key,value)=>{headers[key]=value;};response.on('data',chunk=>chunks.push(Buffer.from(chunk)));
    const completed=new Promise<void>((resolve,reject)=>{response.on('end',resolve);response.on('error',reject);});
    await controller.archive({} as Request,{form:'form:form-a'},response as unknown as Response);await completed;
    const zip=Buffer.concat(chunks),entries=new Map<string,Buffer>();
    // Read sizes from the central directory: streamed ZIPs use data descriptors.
    const end=zip.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
    expect(end).toBeGreaterThan(0);
    let offset=zip.readUInt32LE(end+16);
    for(let index=0;index<zip.readUInt16LE(end+10);index++) {
      expect(zip.readUInt32LE(offset)).toBe(0x02014b50);
      const method=zip.readUInt16LE(offset+10),size=zip.readUInt32LE(offset+20);
      const nameLength=zip.readUInt16LE(offset+28),extraLength=zip.readUInt16LE(offset+30),commentLength=zip.readUInt16LE(offset+32);
      const name=zip.subarray(offset+46,offset+46+nameLength).toString();
      const local=zip.readUInt32LE(offset+42);
      const start=local+30+zip.readUInt16LE(local+26)+zip.readUInt16LE(local+28);
      const compressed=zip.subarray(start,start+size);
      expect([0,8]).toContain(method);
      entries.set(name,method===8?inflateRawSync(compressed):compressed);
      offset+=46+nameLength+extraLength+commentLength;
    }
    expect(entries.get(result.files[0].name)?.toString()).toBe('%PDF-original');
    expect(entries.get('danh_sach.csv')?.toString()).toBe(result.csv);
    expect(entries.has('thong_tin_bo_ho_so.json')).toBe(true);
    expect(headers['Content-Type']).toBe('application/zip');expect(headers['Cache-Control']).toBe('private, no-store');
  });
});
