import { savedScores, coursePolicy } from '../../../shared/course-grading.cjs';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import { TeacherAuthService } from './teacher-auth.service';
import {
  TrainingOfficeService,
  type TeachingAssignment,
} from '../training-office/training-office.service';
import {
  calculateTeacherGrade,
  type GradePolicy,
} from './teacher-grade-policy';
import { readStore, saveStore, studentCode } from '../common/data-store';
import { assignmentRoster, type Enrollment } from '../common/enrollment-roster';

type Score = {
  maHocVien: string;
  processScore: number | null;
  examScore: number | null;
  totalScore: number | null;
  letterGrade: string | null;
  legacyScore?: number | null;
};
type Book = {
  assignmentId: string;
  revision: number;
  status: string;
  roster: Enrollment[];
  scores: Score[];
  publishedScores?: Score[];
  gradingPolicy?: GradePolicy;
  publishedPolicy?: GradePolicy;
  updatedAt: string;
  lockedAt?: string;
};
export type Adjustment = {
  id: string;
  assignmentId: string;
  teacherId: string;
  maHocVien: string;
  hoTen: string;
  before: {
    processScore: number | null;
    examScore: number | null;
    totalScore: number | null;
  };
  processScore: number | null;
  examScore: number | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  note?: string;
};
const isLocked = (book?: { status?: string }) => book?.status === 'locked';
const adjustments = (store: ReturnType<typeof readStore>) =>
  store.gradeAdjustments as unknown as Adjustment[];
function missingScore(score: Score | undefined, policy: GradePolicy | null) {
  if (!score) return true;
  const needProcess = !policy || policy.processWeight > 0;
  const needExam = !policy || policy.examWeight > 0;
  return (
    (needProcess && score.processScore === null) ||
    (needExam && score.examScore === null)
  );
}
function component(value: unknown): number | null {
  if (value === null) return null;
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 10 ||
    Math.abs(value * 100 - Math.round(value * 100)) > 1e-7
  ) {
    throw new BadRequestException(
      'Điểm phải từ 0–10, tối đa hai chữ số thập phân',
    );
  }
  return value;
}

@Injectable()
export class TeacherGradesService {
  constructor(
    private readonly teacherAuth: TeacherAuthService,
    private readonly trainingOffice: TrainingOfficeService,
  ) {}

  private assignment(id: string) {
    const row = this.trainingOffice
      .allSavedAssignments()
      .find((item) => item.id === id);
    if (!row) throw new NotFoundException('Không tìm thấy phân công');
    return row;
  }

  private ensureBook(row: TeachingAssignment) {
    const store = readStore();
    let book = store.gradebooks.find((item) => item.assignmentId === row.id) as
      Book | undefined;
    if (!book) {
      const roster = assignmentRoster(row, store.students);
      const scores: Score[] = [];
      for (const grade of store.teacherGrades.filter(
        (item) => item.assignmentId === row.id,
      )) {
        const code = String(grade.maHocVien).trim().toUpperCase();
        // Khôi phục liên kết lịch sử từ điểm cũ nếu học viên đã chuyển lớp.
        if (!roster.some((item) => item.maHocVien === code)) {
          const student = store.students.find(
            (item) => studentCode(item) === code,
          );
          roster.push({
            maHocVien: code,
            hoTen: String(student?.hoTen || code),
            lop: row.classCode,
          });
        }
        const processScore = grade.processScore ?? null;
        const examScore = grade.examScore ?? null;
        scores.push({
          maHocVien: code,
          processScore,
          examScore,
          totalScore: grade.totalScore ?? grade.score ?? null,
          letterGrade: grade.letterGrade ?? null,
          legacyScore: grade.score ?? null,
        });
      }
      book = {
        assignmentId: row.id,
        roster,
        scores,
        revision: 0,
        status: 'saved',
        updatedAt: new Date().toISOString(),
      };
      store.gradebooks.push(book);
      saveStore(store);
    }
    return book;
  }

  private own(req: Request, id: string) {
    const identity = this.teacherAuth.fromRequest(req);
    const row = this.assignment(id);
    if (row.teacherId !== identity.teacherId)
      throw new NotFoundException(
        'Phân công không thuộc giảng viên đang đăng nhập',
      );
    return { row, identity };
  }

  private policy(row: TeachingAssignment, book: Book): GradePolicy | null {
    // Bảng đã khóa giữ nguyên quy tắc tính điểm tại thời điểm khóa.
    if (isLocked(book)) return book.gradingPolicy || null;
    return (
      coursePolicy(readStore(), row.courseCode) ||
      book.gradingPolicy ||
      null
    );
  }
  private view(row: TeachingAssignment, book: Book) {
    return {
      success: true,
      assignment: row,
      revision: book.revision,
      status: isLocked(book) ? 'locked' : 'saved',
      lockedAt: isLocked(book) ? book.lockedAt : null,
      adjustments: adjustments(readStore()).filter(
        (item) => item.assignmentId === row.id,
      ),
      history: readStore()
        .gradeHistory.filter((item) => item.assignmentId === row.id)
        .map((item) => ({
          action: item.action,
          actor: item.actor,
          reason: item.reason,
          at: item.at,
          revision: item.revision,
        })),
      updatedAt: book.updatedAt,
      courseConfigured: !!this.policy(row, book),
      gradingPolicy: this.policy(row, book),
      requiresRecalculation:
        !isLocked(book) &&
        !!coursePolicy(readStore(), row.courseCode) &&
        book.gradingPolicy?.id !== this.policy(row, book)?.id &&
        savedScores(book).length > 0,
      students: book.roster.map((student) => ({
        ...student,
        processScore: null,
        examScore: null,
        totalScore: null,
        letterGrade: null,
        ...savedScores(book).find(
          (score) => score.maHocVien === student.maHocVien,
        ),
      })),
    };
  }

  getGradebook(req: Request, id: string) {
    const { row } = this.own(req, id);
    return this.view(row, this.ensureBook(row));
  }

  saveGradebook(req: Request, id: string, input: unknown) {
    const { row, identity } = this.own(req, id);
    this.ensureBook(row);
    const store = readStore();
    const book = store.gradebooks.find(
      (item) => item.assignmentId === id,
    ) as Book;
    if (isLocked(book))
      throw new ConflictException(
        'Bảng điểm đã khóa. Hãy gửi đề nghị sửa điểm.',
      );
    const body = input as { scores?: unknown; revision?: unknown } | null;
    if (!body || body.revision !== book.revision)
      throw new ConflictException(
        'Bảng điểm đã thay đổi. Hãy tải lại trước khi lưu.',
      );
    const policy = (coursePolicy(store, row.courseCode) || book.gradingPolicy || null) as GradePolicy | null;
    if (
      !Array.isArray(body.scores) ||
      body.scores.length !== book.roster.length
    )
      throw new BadRequestException('Danh sách học viên không khớp');
    const seen = new Set<string>();
    const scores: Score[] = [];
    for (const item of body.scores) {
      const code = String(item?.maHocVien || '')
        .trim()
        .toUpperCase();
      if (
        !book.roster.some((student) => student.maHocVien === code) ||
        seen.has(code)
      )
        throw new BadRequestException('Mã học viên không hợp lệ hoặc bị trùng');
      seen.add(code);
      const processScore = component(item.processScore);
      const examScore = component(item.examScore);
      const previous = savedScores(book).find((score) => score.maHocVien === code);
      const unchanged = previous?.processScore === processScore && previous?.examScore === examScore;
      scores.push({
        maHocVien: code,
        processScore,
        examScore,
        ...(policy ? calculateTeacherGrade(processScore, examScore, policy) : {totalScore: unchanged ? previous?.totalScore ?? null : null, letterGrade: unchanged ? previous?.letterGrade ?? null : null}),
        legacyScore:
          processScore === null && examScore === null
            ? book.scores.find((score) => score.maHocVien === code)?.legacyScore
            : null,
      });
    }
    store.gradeHistory.push({
      assignmentId: id,
      action: 'save',
      actor: identity.teacherId,
      at: new Date().toISOString(),
      revision: book.revision,
      before: JSON.parse(JSON.stringify(book)),
    });
    if (policy) book.gradingPolicy = policy;
    book.status = 'saved';
    book.scores = scores;
    book.revision++;
    book.updatedAt = new Date().toISOString();
    saveStore(store);
    return {
      success: true,
      updatedAt: book.updatedAt,
      revision: book.revision,
      status: book.status,
    };
  }

  syncForTeacher(req: Request, id: string, revision: unknown) {
    const { identity } = this.own(req, id);
    return this.syncRoster(id, revision, identity.teacherId);
  }

  private syncRoster(id: string, revision: unknown, actor: string) {
    const assignment = this.assignment(id);
    this.ensureBook(assignment);
    const store = readStore();
    const book = store.gradebooks.find(
      (item) => item.assignmentId === id,
    ) as Book;
    if (revision !== book.revision)
      throw new ConflictException('Bảng điểm đã thay đổi. Hãy tải lại.');
    if (isLocked(book))
      throw new ConflictException(
        'Bảng điểm đã khóa, không đổi được danh sách.',
      );
    const enrolled = new Set(book.roster.map((row) => row.maHocVien));
    const additions = assignmentRoster(assignment, store.students).filter(
      (row) => !enrolled.has(row.maHocVien),
    );
    if (!additions.length)
      return {
        success: true,
        status: book.status,
        revision: book.revision,
        added: 0,
      };
    store.gradeHistory.push({
      assignmentId: id,
      action: 'sync_roster',
      actor,
      at: new Date().toISOString(),
      revision: book.revision,
      before: JSON.parse(JSON.stringify(book)),
      added: additions.map((row) => row.maHocVien),
    });
    book.roster.push(...additions);
    book.roster.sort((a, b) => a.maHocVien.localeCompare(b.maHocVien, 'vi'));
    book.revision++;
    book.updatedAt = new Date().toISOString();
    saveStore(store);
    return {
      success: true,
      status: book.status,
      revision: book.revision,
      added: additions.length,
    };
  }

  lockGradebook(req: Request, id: string, revision: unknown) {
    const { row, identity } = this.own(req, id);
    this.ensureBook(row);
    const store = readStore();
    const book = store.gradebooks.find(
      (item) => item.assignmentId === id,
    ) as Book;
    if (isLocked(book)) throw new ConflictException('Bảng điểm đã khóa.');
    if (revision !== book.revision)
      throw new ConflictException('Bảng điểm đã thay đổi. Hãy tải lại.');
    const policy = this.policy(row, book);
    const scores = savedScores(book) as Score[];
    if (
      coursePolicy(store, row.courseCode) &&
      scores.length > 0 &&
      book.gradingPolicy?.id !== policy?.id
    )
      throw new ConflictException(
        'Quy tắc tính điểm đã đổi. Hãy lưu lại bảng điểm trước khi khóa.',
      );
    if (!book.roster.length)
      throw new BadRequestException('Lớp chưa có học viên, chưa thể khóa.');
    const missing = book.roster.filter((student) =>
      missingScore(
        scores.find((score) => score.maHocVien === student.maHocVien),
        policy,
      ),
    ).length;
    if (missing)
      throw new BadRequestException(
        `Còn ${missing} học viên chưa đủ điểm, chưa thể khóa.`,
      );
    const at = new Date().toISOString();
    store.gradeHistory.push({
      assignmentId: id,
      action: 'lock',
      actor: identity.teacherId,
      at,
      revision: book.revision,
    });
    book.scores = scores;
    book.status = 'locked';
    book.lockedAt = at;
    book.updatedAt = at;
    book.revision++;
    saveStore(store);
    return { success: true, status: book.status, revision: book.revision };
  }

  requestAdjustment(req: Request, id: string, input: unknown) {
    const { identity } = this.own(req, id);
    const store = readStore();
    const book = store.gradebooks.find((item) => item.assignmentId === id) as
      Book | undefined;
    if (!book || !isLocked(book))
      throw new ConflictException(
        'Chỉ gửi đề nghị sửa khi bảng điểm đã khóa.',
      );
    const body = (input || {}) as Record<string, unknown>;
    const code = String(body.maHocVien || '')
      .trim()
      .toUpperCase();
    const student = book.roster.find((item) => item.maHocVien === code);
    const score = book.scores.find((item) => item.maHocVien === code);
    if (!student || !score)
      throw new BadRequestException('Học viên không có trong bảng điểm.');
    const reason = String(body.reason || '').trim();
    if (!reason || reason.length > 500)
      throw new BadRequestException('Nhập lý do sửa điểm (tối đa 500 ký tự).');
    const processScore = component(body.processScore);
    const examScore = component(body.examScore);
    const proposed = { ...score, processScore, examScore };
    if (missingScore(proposed, book.gradingPolicy || null))
      throw new BadRequestException('Nhập đủ điểm mới.');
    if (processScore === score.processScore && examScore === score.examScore)
      throw new BadRequestException('Điểm mới chưa khác điểm hiện tại.');
    if (
      adjustments(store).some(
        (item) =>
          item.assignmentId === id &&
          item.maHocVien === code &&
          item.status === 'pending',
      )
    )
      throw new ConflictException('Học viên này đang có đề nghị chờ duyệt.');
    const request: Adjustment = {
      id: randomUUID(),
      assignmentId: id,
      teacherId: identity.teacherId,
      maHocVien: code,
      hoTen: student.hoTen,
      before: {
        processScore: score.processScore,
        examScore: score.examScore,
        totalScore: score.totalScore,
      },
      processScore,
      examScore,
      reason,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    adjustments(store).push(request);
    saveStore(store);
    return { success: true, data: request };
  }

  /** Mọi lớp học phần kèm điểm cho Phòng đào tạo; controller kiểm tra quyền. */
  officeGradebooks() {
    const store = readStore();
    const books = store.gradebooks as Book[];
    const majors = new Map<string, string>();
    for (const student of store.students) {
      const code = String(student.maNganh || '').trim();
      if (code) majors.set(code, String(student.tenNganh || code));
    }
    const data = this.trainingOffice.allSavedAssignments().map((row) => {
      const book = books.find((item) => item.assignmentId === row.id);
      const roster = book?.roster ?? assignmentRoster(row, store.students);
      const scores = (book ? savedScores(book) : []) as Score[];
      const rosterCodes = new Set(roster.map((item) => item.maHocVien));
      const majorCodes = row.majorCode
        ? [row.majorCode]
        : [
            ...new Set(
              store.students
                .filter((item) => rosterCodes.has(studentCode(item)))
                .map((item) => String(item.maNganh || '').trim())
                .filter(Boolean),
            ),
          ];
      const policy = book ? this.policy(row, book) : null;
      const students = roster.map((student) => {
        const score = scores.find(
          (item) => item.maHocVien === student.maHocVien,
        );
        return {
          maHocVien: student.maHocVien,
          hoTen: student.hoTen,
          processScore: score?.processScore ?? null,
          examScore: score?.examScore ?? null,
          totalScore: score?.totalScore ?? null,
          letterGrade: score?.letterGrade ?? null,
        };
      });
      return {
        assignment: row,
        majorCodes,
        status: isLocked(book) ? 'locked' : scores.length ? 'saved' : 'empty',
        lockedAt: isLocked(book) ? book?.lockedAt : null,
        total: roster.length,
        graded: students.filter(
          (student) => !missingScore(student as Score, policy),
        ).length,
        students,
      };
    });
    return {
      success: true,
      majors: [...majors]
        .map(([code, name]) => ({ code, name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
      data,
      adjustments: adjustments(store),
    };
  }

  decideAdjustment(actor: string, requestId: string, input: unknown) {
    const body = (input || {}) as { approve?: unknown; note?: unknown };
    if (typeof body.approve !== 'boolean')
      throw new BadRequestException('Chọn duyệt hoặc từ chối.');
    const store = readStore();
    const request = adjustments(store).find((item) => item.id === requestId);
    if (!request) throw new NotFoundException('Không tìm thấy đề nghị.');
    if (request.status !== 'pending')
      throw new ConflictException('Đề nghị này đã được xử lý.');
    const at = new Date().toISOString();
    if (body.approve) {
      const book = store.gradebooks.find(
        (item) => item.assignmentId === request.assignmentId,
      ) as Book | undefined;
      const score = book?.scores.find(
        (item) => item.maHocVien === request.maHocVien,
      );
      if (!book || !score || !isLocked(book))
        throw new ConflictException('Bảng điểm không còn phù hợp với đề nghị.');
      store.gradeHistory.push({
        assignmentId: book.assignmentId,
        action: 'adjustment',
        actor,
        at,
        revision: book.revision,
        reason: request.reason,
        before: JSON.parse(JSON.stringify(book)),
      });
      Object.assign(score, {
        processScore: request.processScore,
        examScore: request.examScore,
        legacyScore: null,
        ...(book.gradingPolicy
          ? calculateTeacherGrade(
              request.processScore,
              request.examScore,
              book.gradingPolicy,
            )
          : { totalScore: null, letterGrade: null }),
      });
      book.revision++;
      book.updatedAt = at;
    }
    Object.assign(request, {
      status: body.approve ? 'approved' : 'rejected',
      decidedAt: at,
      decidedBy: actor,
      note: String(body.note || '')
        .trim()
        .slice(0, 500),
    });
    saveStore(store);
    return { success: true, data: request };
  }

  transcriptForStudent(code: string) {
    const normalized = code.trim().toUpperCase();
    const store = readStore();
    const books = store.gradebooks as Book[];
    return this.trainingOffice
      .allSavedAssignments()
      .flatMap((row) => {
        const book = books.find((item) => item.assignmentId === row.id);
        if (!book?.roster.some((student) => student.maHocVien === normalized))
          return [];
        const saved = savedScores(book).find(
          (item) => item.maHocVien === normalized,
        );
        // Học viên chỉ thấy điểm sau khi bảng điểm đã khóa.
        const score = isLocked(book) ? saved : undefined;
        return [
          {
            assignmentId: row.id,
            courseCode: row.courseCode,
            courseName: row.courseName,
            classCode: row.classCode,
            schoolYear: row.schoolYear,
            semester: row.semester,
            teacherName: row.teacherName,
            processScore: score?.processScore ?? null,
            examScore: score?.examScore ?? null,
            totalScore: score?.totalScore ?? null,
            letterGrade: score?.letterGrade ?? null,
            status:
              score?.totalScore != null
                ? 'da_co_diem'
                : saved
                  ? 'dang_nhap_diem'
                  : 'chua_co_diem',
            updatedAt: score ? book.updatedAt : null,
          },
        ];
      })
      .sort(
        (a, b) =>
          b.schoolYear.localeCompare(a.schoolYear) ||
          a.courseCode.localeCompare(b.courseCode, 'vi'),
      );
  }
}
