import { documentArchivePlan } from './document-archive';
import { customDocumentFields, appendDocumentFields } from '../../../shared/custom-document-fields.cjs';
import {
  latestForms,
  publishedForm,
  validateFormValues,
} from '../../../shared/document-forms.cjs';
import { managedDocuments } from '../../../shared/managed-student-documents.cjs';
import {
  validateDocumentDates,
  type DocumentFilters,
} from '../../../shared/student-documents.cjs';
import { studentCohort } from '../../../shared/student-profile.cjs';
import { isMasterStudent } from '../../../shared/masters-scope.cjs';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  projectRoot,
  readStore,
  saveStore,
  studentCode,
} from '../common/data-store';
import { requireManager } from '../common/management-access';
import { TrainingOfficeService } from '../training-office/training-office.service';
import { StudentRecordsService } from './student-records.service';
export type DocumentUpload = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};
const KINDS = ['admission', 'bachelor', 'language', 'informatics', 'evidence'];
@Injectable()
export class StudentDocumentsService {
  constructor(
    private readonly students: StudentRecordsService,
    private readonly office: TrainingOfficeService,
  ) {}
  private actor(req: Request) {
    try {
      const manager = requireManager(req, this.office);
      return { manager: true, code: '', name: manager.username };
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      const student = this.students.fromRequest(req);
      return {
        manager: false,
        code: student.maHocVien,
        name: student.maHocVien,
      };
    }
  }
  private directory() {
    return path.resolve(
      process.env.QLDT_UPLOAD_DIR ||
        path.join(projectRoot(), 'api/storage/student-documents'),
    );
  }
  private publicRecord(row: Record<string, unknown>) {
    const { storedName: _storedName, checksum: _checksum, ...visible } = row;
    return visible;
  }
  list(req: Request, requestedCode?: string, filters: DocumentFilters = {}) {
    const actor = this.actor(req),
      code = actor.manager
        ? String(requestedCode || '')
            .trim()
            .toUpperCase()
        : actor.code;
    if (
      !actor.manager &&
      requestedCode &&
      requestedCode.trim().toUpperCase() !== actor.code
    )
      throw new ForbiddenException('Chỉ được xem hồ sơ của chính mình.');
    const invalid = validateDocumentDates(filters);
    if (invalid) throw new BadRequestException(invalid);
    const store = readStore();
    return {
      success: true,
      canReview: actor.manager,
      forms: actor.manager ? latestForms(store).map(({id,name,active}) => ({id,name,active})) : undefined,
      data: managedDocuments(store, { ...filters, student: code }).map(
        (row) => this.publicRecord(row),
      ),
    };
  }
  archive(req: Request, filters: DocumentFilters) {
    requireManager(req, this.office);
    if (!filters.form) throw new BadRequestException('Chọn một loại hồ sơ hoặc biểu mẫu để lưu trữ.');
    const invalid = validateDocumentDates(filters);
    if (invalid) throw new BadRequestException(invalid);
    const documents = managedDocuments(readStore(), filters);
    if (!documents.length) throw new NotFoundException('Không có hồ sơ phù hợp để lưu trữ.');
    try { return documentArchivePlan(documents, this.directory(), filters); }
    catch { throw new BadRequestException('Có tệp gốc không còn trong kho hoặc không hợp lệ. Vui lòng kiểm tra hồ sơ trước khi xuất bộ lưu trữ.'); }
  }
  forms(req: Request) {
    const actor = this.actor(req),
      store = readStore();
    const student = actor.manager
      ? {}
      : store.students.find((row) => studentCode(row) === actor.code) || {};
    const defaults: Record<string, string> = {};
    for (const key of [
      'hoTen',
      'ngaySinh',
      'noiSinh',
      'maHocVien',
      'lop',
      'tenNganh',
      'khoaHoc',
      'soDienThoai',
      'email',
      'diaChi',
      'gioiTinh',
      'danToc',
      'tenLuanVan',
      'gvHuongDan1',
      'maNganh',
      'soQDGiaoDeTai',
      'ngayQD',
      'donViCongTac',
      'ngayNhapHoc',
      'cccd',
    ])
      defaults[key] = String(student[key] || '');
    if (!actor.manager) defaults.maHocVien = actor.code;
    return {
      success: true,
      canManage: actor.manager,
      data: latestForms(store).filter((form) => actor.manager || form.active !== false),
      defaults,
    };
  }
  saveForm(req: Request, input: Record<string, unknown>, id?: string) {
    const actor = requireManager(req, this.office);
    const store = readStore();
    const forms = latestForms(store);
    const current = id ? forms.find((form) => form.id === id) : undefined;
    if (id && !current) throw new NotFoundException('Không tìm thấy biểu mẫu.');
    if (current && input.baseVersion !== current.version)
      throw new ConflictException('Biểu mẫu đã thay đổi. Hãy tải lại trước khi sửa.');
    const custom = !current && Object.hasOwn(input, "fields");
    const template = current || (custom ? null : forms.find((form) => form.id === input.templateId));
    if (!custom && !template) throw new BadRequestException('Chọn biểu mẫu gốc hợp lệ.');
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const instructions = typeof input.instructions === 'string' ? input.instructions.trim() : '';
    const group = input.group;
    if (!name || name.length > 255 || instructions.length > 4000 ||
      !['personal', 'certificates', 'thesis', 'graduation'].includes(String(group)))
      throw new BadRequestException('Kiểm tra tên, nhóm và hướng dẫn biểu mẫu.');
    if (forms.some((form) => form.id !== id && form.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi')))
      throw new BadRequestException('Tên biểu mẫu đã tồn tại.');
    let customFields;
    if (custom) {
      try { customFields = customDocumentFields(input.fields, name, () => 'field_' + crypto.randomUUID().replace(/-/g, '')); }
      catch (error) { throw new BadRequestException(error instanceof Error ? error.message : 'Các trường biểu mẫu không hợp lệ.'); }
    }
    const next = {
      ...(template ? JSON.parse(JSON.stringify(template)) : {kind: 'evidence', fields: customFields, customFields: true}),
      id: current?.id || 'form-' + crypto.randomUUID(),
      ...(template ? {templateId: template.templateId || template.id} : {}),
      version: current ? current.version + 1 : 1,
      name, instructions, group,
      active: current?.active !== false,
      publishedAt: new Date().toISOString(), publishedBy: actor.username,
    };
    if (current && Object.hasOwn(input, 'additionalFields')) {
      try { next.fields = appendDocumentFields(current.fields, input.additionalFields, () => 'field_' + crypto.randomUUID().replace(/-/g, '')); }
      catch (error) { throw new BadRequestException(error instanceof Error ? error.message : 'Trường bổ sung không hợp lệ.'); }
    }
    if (next.customFields) next.fields = next.fields.map((field: any) => field.key === 'title' ? {...field, defaultValue: name} : field);
    store.documentForms.push(next);
    store.documentHistory.push({ action: current ? 'update-form' : 'create-form', formId: next.id,
      version: next.version, actor: actor.username, at: next.publishedAt });
    saveStore(store);
    return { success: true, data: next };
  }
  deactivateForm(req: Request, id: string, baseVersion: unknown) {
    return this.setFormActive(req, id, baseVersion, false);
  }
  setFormActive(req: Request, id: string, baseVersion: unknown, active: unknown) {
    const actor = requireManager(req, this.office);
    if (typeof active !== 'boolean') throw new BadRequestException('Trạng thái biểu mẫu không hợp lệ.');
    const store = readStore();
    const current = latestForms(store).find((form) => form.id === id);
    if (!current) throw new NotFoundException('Không tìm thấy biểu mẫu.');
    if (baseVersion !== current.version)
      throw new ConflictException('Biểu mẫu đã thay đổi. Hãy tải lại trước khi cập nhật trạng thái.');
    if ((current.active !== false) === active) return { success: true, data: current };
    const next = { ...JSON.parse(JSON.stringify(current)), version: current.version + 1,
      active, publishedAt: new Date().toISOString(), publishedBy: actor.username };
    store.documentForms.push(next);
    store.documentHistory.push({ action: active ? 'reactivate-form' : 'deactivate-form', formId: id, version: next.version,
      actor: actor.username, at: next.publishedAt });
    saveStore(store);
    return { success: true, data: next };
  }
  upload(
    req: Request,
    body: Record<string, unknown>,
    file: DocumentUpload | undefined,
  ) {
    const actor = this.actor(req),
      text = (key: string) =>
        typeof body?.[key] === 'string' ? String(body[key]).trim() : '';
    if (actor.manager)
      throw new ForbiddenException(
        'Hồ sơ bản mềm phải do học viên nộp từ tài khoản của mình.',
      );
    const code = actor.code;
    if (
      !actor.manager &&
      text('maHocVien') &&
      text('maHocVien').toUpperCase() !== code
    )
      throw new ForbiddenException('Không được nộp hồ sơ cho học viên khác.');
    const kind = text('kind'),
      title = text('title'),
      serial = text('serial'),
      issuer = text('issuer'),
      issuedAt = text('issuedAt');
    if (
      !KINDS.includes(kind) ||
      !title ||
      title.length > 255 ||
      serial.length > 255 ||
      issuer.length > 255
    )
      throw new BadRequestException(
        'Kiểm tra loại hồ sơ, tên văn bằng và đơn vị cấp.',
      );
    if (
      issuedAt &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(issuedAt) ||
        !Number.isFinite(Date.parse(issuedAt)) ||
        new Date(issuedAt).toISOString().slice(0, 10) !== issuedAt)
    )
      throw new BadRequestException('Ngày cấp không hợp lệ.');
    if (!file?.buffer?.length || file.buffer.length > 10 * 1024 * 1024)
      throw new BadRequestException(
        'Tệp phải có dung lượng từ 1 byte đến 10 MB.',
      );
    const bytes = file.buffer;
    const type =
      bytes.subarray(0, 5).toString() === '%PDF-'
        ? ['.pdf', 'application/pdf']
        : bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
          ? ['.jpg', 'image/jpeg']
          : bytes
                .subarray(0, 8)
                .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            ? ['.png', 'image/png']
            : null;
    const ext = path.extname(file.originalname).toLowerCase();
    if (!type || !(ext === type[0] || (ext === '.jpeg' && type[0] === '.jpg')))
      throw new BadRequestException(
        'Chỉ nhận tệp PDF, JPG, PNG đúng định dạng.',
      );
    const store = readStore(),
      matches = store.students.filter((row) => studentCode(row) === code);
    if (matches.length !== 1 || !isMasterStudent(matches[0]))
      throw new BadRequestException(
        'Không tìm thấy học viên hoặc mã học viên bị trùng.',
      );
    const formId = text('formId') || kind;
    const latest = latestForms(store).find((form) => form.id === formId);
    if (latest?.active === false)
      throw new BadRequestException('Biểu mẫu đang tạm ngừng sử dụng.');
    const version = text('formVersion') ? Number(text('formVersion')) : 1;
    const form = publishedForm(store, formId, version);
    if (!form || form.kind !== kind)
      throw new BadRequestException('Biểu mẫu hoặc phiên bản không hợp lệ.');
    if (latest?.version !== version)
      throw new ConflictException(
        'Biểu mẫu đã có phiên bản mới. Hãy tải lại form trước khi nộp.',
      );
    let formValues: Record<string, string>;
    try {
      const values = text('values')
        ? JSON.parse(text('values'))
        : { title, serial, issuer, issuedAt };
      formValues = validateFormValues({ ...form, id: form.templateId || form.id }, values);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : 'Dữ liệu biểu mẫu không hợp lệ.',
      );
    }
    if (
      ['title', 'serial', 'issuer', 'issuedAt'].some(
        (key) =>
          (formValues[key] || '') !== { title, serial, issuer, issuedAt }[key],
      )
    )
      throw new BadRequestException(
        'Thông tin hồ sơ không khớp nội dung biểu mẫu.',
      );
    if (form.customFields && formValues.title !== form.name) throw new BadRequestException('Tên biểu mẫu không khớp phiên bản đã chọn.');
    if (formValues.student_code && formValues.student_code !== code)
      throw new ForbiddenException(
        'Mã học viên trong biểu mẫu phải thuộc tài khoản đang đăng nhập.',
      );
    const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
    if (
      store.studentDocuments.some(
        (row) =>
          !row.deletedAt &&
          row.maHocVien === code &&
          (row.formId || row.kind) === form.id &&
          row.checksum === checksum &&
          !['rejected', 'supplement_requested'].includes(row.status),
      )
    )
      throw new ConflictException('Tệp này đã được nộp cho cùng loại hồ sơ.');
    const id = crypto.randomUUID(),
      storedName = id + type[0],
      now = new Date().toISOString();
    const row = {
      id,
      maHocVien: code,
      formId: form.id,
      formVersion: form.version,
      formSnapshot: JSON.parse(JSON.stringify(form)),
      formValues,
      hoTen: String(matches[0].hoTen || matches[0].ho_ten || code),
      kind,
      title,
      serial,
      issuer,
      issuedAt,
      fileName: path.basename(file.originalname).replace(/[\x00-\x1f]/g, ''),
      mimeType: type[1],
      size: bytes.length,
      storedName,
      checksum,
      status: 'submitted',
      revision: 0,
      createdAt: now,
      uploadedBy: actor.name,
      receivedBy: 'training_office',
      lop: matches[0].lop || '',
      tenNganh: matches[0].tenNganh || '',
      khoaHoc: studentCohort(matches[0]),
    };
    fs.mkdirSync(this.directory(), { recursive: true, mode: 0o700 });
    const target = path.join(this.directory(), storedName);
    fs.writeFileSync(target, bytes, { flag: 'wx', mode: 0o600 });
    try {
      store.studentDocuments.push(row);
      store.documentHistory.push({
        documentId: id,
        action: 'submit',
        actor: actor.name,
        at: now,
      });
      saveStore(store);
    } catch (error) {
      fs.unlinkSync(target);
      throw error;
    }
    return { success: true, data: this.publicRecord(row) };
  }
  review(
    req: Request,
    id: string,
    input: { status?: unknown; reason?: unknown; revision?: unknown },
  ) {
    const actor = requireManager(req, this.office),
      store = readStore(),
      row = store.studentDocuments.find(
        (item) => item.id === id && !item.deletedAt,
      );
    if (
      !row ||
      !store.students.some(
        (s) => studentCode(s) === row.maHocVien && isMasterStudent(s),
      )
    )
      throw new NotFoundException('Không tìm thấy hồ sơ thạc sĩ.');
    if (row.revision !== input?.revision)
      throw new ConflictException('Hồ sơ đã thay đổi. Hãy tải lại.');
    if (
      row.status !== 'submitted' ||
      !['approved', 'rejected', 'supplement_requested'].includes(String(input.status))
    )
      throw new BadRequestException('Chỉ xét duyệt hồ sơ đang chờ xử lý.');
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (reason.length > 2000 || (['rejected', 'supplement_requested'].includes(String(input.status)) && !reason))
      throw new BadRequestException('Cần ghi rõ lý do từ chối hoặc yêu cầu bổ sung, tối đa 2000 ký tự.');
    store.documentHistory.push({
      documentId: id,
      action: input.status,
      actor: actor.username,
      at: new Date().toISOString(),
      before: { ...row },
      reason,
    });
    row.status = input.status;
    row.reviewReason = reason;
    row.reviewedAt = new Date().toISOString();
    row.reviewedBy = actor.username;
    row.revision++;
    saveStore(store);
    return { success: true, data: this.publicRecord(row) };
  }
  file(req: Request, id: string) {
    const actor = this.actor(req),
      row = readStore().studentDocuments.find(
        (item) => item.id === id && !item.deletedAt,
      );
    if (!row) throw new NotFoundException('Không tìm thấy hồ sơ.');
    if (!actor.manager && row.maHocVien !== actor.code)
      throw new ForbiddenException('Không có quyền đọc tệp này.');
    if (!/^[a-f0-9-]{36}\.(pdf|jpg|png)$/.test(String(row.storedName)))
      throw new NotFoundException('Tệp không hợp lệ.');
    const target = path.join(this.directory(), row.storedName);
    if (!fs.existsSync(target))
      throw new NotFoundException('Tệp không còn trong kho lưu trữ.');
    return {
      buffer: fs.readFileSync(target),
      mime: String(row.mimeType),
      name: String(row.fileName),
    };
  }
  remove(req: Request, id: string, revision: unknown) {
    const actor = this.actor(req),
      store = readStore(),
      row = store.studentDocuments.find(
        (item) => item.id === id && !item.deletedAt,
      );
    if (!row) throw new NotFoundException('Không tìm thấy hồ sơ.');
    if (!actor.manager && row.maHocVien !== actor.code)
      throw new ForbiddenException('Không có quyền thu hồi hồ sơ.');
    if (row.revision !== revision)
      throw new ConflictException('Hồ sơ đã thay đổi. Hãy tải lại.');
    if (row.status === 'approved')
      throw new ConflictException(
        'Không thu hồi minh chứng đã được công nhận.',
      );
    store.documentHistory.push({
      documentId: id,
      action: 'withdraw',
      actor: actor.name,
      at: new Date().toISOString(),
      before: { ...row },
    });
    row.deletedAt = new Date().toISOString();
    row.revision++;
    saveStore(store);
    return { success: true };
  }
}
