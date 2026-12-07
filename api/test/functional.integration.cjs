// Functional integration: real Next route handlers + real Nest HTTP server + isolated files.
// Does not start a browser and does not use production accounts, MySQL or ports 3000/3001.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { createRequire } = require('node:module');
const workspace = path.resolve(__dirname, '../..'),
  fromUI = createRequire(path.join(workspace, 'UI/package.json'));

test(
  'Luồng chức năng liên thông trên dữ liệu tạm',
  { timeout: 120000 },
  async (t) => {
    const temporary = fs.mkdtempSync(
      path.join(os.tmpdir(), 'qldt-functional-'),
    );
    const previousEnv = { ...process.env },
      previousLoader = require.extensions['.ts'];
    let app;
    t.after(async () => {
      try {
        if (app) await app.close();
      } finally {
        require.extensions['.ts'] = previousLoader;
        for (const key of Object.keys(process.env))
          if (!(key in previousEnv)) delete process.env[key];
        Object.assign(process.env, previousEnv);
        const resolved = path.resolve(temporary),
          relative = path.relative(path.resolve(os.tmpdir()), resolved);
        if (
          relative.startsWith('..') ||
          path.isAbsolute(relative) ||
          !path.basename(resolved).startsWith('qldt-functional-')
        )
          throw new Error('Refuse unsafe cleanup');
        fs.rmSync(resolved, { recursive: true, force: true });
      }
    });
    Object.assign(process.env, {
      NODE_ENV: 'test',
      QLDT_DATA_ROOT: temporary,
      AGU_ADMIN_USERNAME: 'test.admin',
      AGU_SESSION_SECRET: 'functional-admin-secret-at-least-32-characters',
      TRAINING_OFFICE_AUTH_SECRET:
        'functional-office-secret-at-least-32-characters',
      TEACHER_AUTH_SECRET: 'functional-teacher-secret-at-least-32-characters',
      STUDENT_DEMO_AUTH_SECRET:
        'functional-student-secret-at-least-32-characters',
    });
    delete process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING;
    delete process.env.QLDT_UPLOAD_DIR;
    const salt = crypto.randomBytes(16);
    process.env.AGU_ADMIN_PASSWORD_HASH =
      'scrypt$' +
      salt.toString('hex') +
      '$' +
      crypto.scryptSync('TestAdmin123', salt, 64).toString('hex');
    fs.mkdirSync(path.join(temporary, 'UI/data'), { recursive: true });
    fs.mkdirSync(path.join(temporary, 'api'));
    fs.writeFileSync(
      path.join(temporary, 'UI/data/agu_masters_curriculum.json'),
      '[]',
    );
    const baseStudent = {
      maHocVien: 'CHBASE',
      hoTen: 'Học viên ban đầu',
      email: 'base@example.edu.vn',
      lop: 'CHTEST',
      maNganh: '8480201',
      tenNganh: 'Công nghệ thông tin',
      loaiChuongTrinh: 'Chương trình thạc sĩ định hướng ứng dụng',
      trinhDo: 'Thạc sĩ',
      ngayNhapHoc: '2026-09-01',
      namTuyenSinh: '2026',
      gioiTinh: 'Nam',
      trangThai: 'Đang học',
    };
    fs.writeFileSync(
      path.join(temporary, 'UI/db.json'),
      JSON.stringify({
        students: [baseStudent],
        teachers: [],
        classifications: [],
        academicPolicies: [
          {
            id: 'TEST_POLICY',
            passScore: 5,
            thresholds: [
              { min: 8, letter: 'B', gpa: 3 },
              { min: 5, letter: 'C', gpa: 2 },
              { min: 0, letter: 'F', gpa: 0 },
            ],
          },
        ],
        courses: [
          {
            code: 'TEST101',
            name: 'Học phần kiểm thử',
            majorCode: '8480201',
            majorName: 'Công nghệ thông tin',
            track: 'ung_dung',
            semesters: [1],
            credits: 3,
            processWeight: 0.3,
            examWeight: 0.7,
            policyId: 'TEST_POLICY',
          },
        ],
      }),
    );
    const ts = fromUI('typescript');
    require.extensions['.ts'] = (mod, file) =>
      mod._compile(
        ts.transpileModule(fs.readFileSync(file, 'utf8'), {
          compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2022,
            esModuleInterop: true,
          },
        }).outputText,
        file,
      );
    const { NestFactory } = require('@nestjs/core');
    const { AppModule } = require('../dist/app.module.js');
    app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    const base = await app.getUrl();
    process.env.NEST_API_URL = base;
    const { NextRequest } = fromUI('next/server'),
      XLSX = fromUI('xlsx');
    const routes = Object.fromEntries(
      Object.entries({
        auth: 'auth/login',
        students: '[entity]',
        teachers: 'teachers/manage',
        training: 'training-management',
        export: 'export',
        thesis: 'students/thesis',
        workflow: 'students/thesis/workflow',
        terms: 'schedule/terms',
        schedule: 'schedule/import',
        upload: 'upload',
      }).map(([key, file]) => [
        key,
        require(path.join(workspace, 'UI/app/api', file, 'route.ts')),
      ]),
    );
    const jars = {
      admin: new Map(),
      office: new Map(),
      teacher: new Map(),
      student: new Map(),
    };
    function cookie(role) {
      return role
        ? [...jars[role]].map(([k, v]) => k + '=' + v).join('; ')
        : '';
    }
    function absorb(role, r) {
      for (const value of r.headers.getSetCookie()) {
        const pair = value.split(';')[0],
          at = pair.indexOf('='),
          key = pair.slice(0, at),
          val = pair.slice(at + 1);
        if (/max-age=0(?:;|$)/i.test(value) || !val) jars[role].delete(key);
        else jars[role].set(key, val);
      }
    }
    const ctx = { params: Promise.resolve({ entity: 'students' }) };
    async function invoke(route, method, url, role, body, extra = {}) {
      const headers = { cookie: cookie(role), ...extra };
      if (body && !(body instanceof FormData))
        headers['content-type'] = 'application/json';
      return routes[route][method](
        new NextRequest('http://localhost:17777' + url, {
          method,
          headers,
          ...(body
            ? { body: body instanceof FormData ? body : JSON.stringify(body) }
            : {}),
        }),
        route === 'students'
          ? {
              params: Promise.resolve({
                entity: new URL('http://localhost' + url).pathname.split(
                  '/',
                )[2],
              }),
            }
          : ctx,
      );
    }
    async function http(method, url, role, body) {
      return fetch(base + url, {
        method,
        headers: {
          cookie: cookie(role),
          ...(body && !(body instanceof FormData)
            ? { 'content-type': 'application/json' }
            : {}),
        },
        ...(body
          ? { body: body instanceof FormData ? body : JSON.stringify(body) }
          : {}),
        signal: AbortSignal.timeout(10000),
      });
    }
    async function expectStatus(r, status) {
      const b = await r.json();
      assert.equal(r.status, status, JSON.stringify(b));
      return b;
    }
    async function login(role, username, password) {
      const r = await invoke('auth', 'POST', '/api/auth/login', undefined, {
        username,
        password,
      });
      const b = await expectStatus(r, 200);
      assert.equal(b.user.role, role === 'office' ? 'training_office' : role);
      absorb(role, r);
      assert.ok(cookie(role));
      if (b.user.mustChangePassword) {
        const endpoint = {office:'training-office',teacher:'teacher-auth',student:'student-records',admin:'account-management'}[role];
        const changed = await http('POST', '/api/' + endpoint + '/change-password', role, {currentPassword:password,newPassword:'ChangedFixture123!'});
        const result = await expectStatus(changed,201);
        assert.equal(result.user.mustChangePassword,false);
        absorb(role,changed);
      }
    }
    const complete = new Set();
    async function step(name, requires, fn) {
      await t.test(
        name,
        {
          skip: requires.some((r) => !complete.has(r))
            ? 'Prerequisite failed'
            : false,
        },
        async () => {
          await fn();
          complete.add(name);
        },
      );
    }
    const names = {
      auth: 'Đăng nhập chung và Admin cấp tài khoản Phòng đào tạo',
      teacher: 'Thêm giảng viên tự cấp email và mật khẩu họ tên',
      student: 'Thêm học viên tự cấp email và mật khẩu họ tên',
    };
    await step(names.auth, [], async () => {
      await expectStatus(
        await invoke('auth', 'POST', '/api/auth/login', null, {
          username: 'test.admin',
          password: 'wrong',
        }),
        401,
      );
      await login('admin', 'test.admin', 'TestAdmin123');
      await expectStatus(
        await http('POST', '/api/account-management', 'admin', {
          role: 'training_office',
          username: 'office@example.edu.vn',
          displayName: 'Cán bộ kiểm thử',
          password: 'OfficePass123',
        }),
        201,
      );
      await login('office', 'office@example.edu.vn', 'canbokiemthu');
    });
    await step(names.teacher, [names.auth], async () => {
      const p = {
        shcc: 'GVTEST',
        hoten: 'Nguyễn Văn Đạt',
        email: 'teacher@example.edu.vn',
        t_dvi: 'Khoa kiểm thử',
        t_tdcmon: 'Tiến sĩ',
        t_hham: 'Phó giáo sư',
        gioitinh: 'Nam',
      };
      const r = await expectStatus(
        await invoke('teachers', 'POST', '/api/teachers/manage', 'office', p),
        200,
      );
      assert.equal(r.account.username, p.email);
      assert.ok(!JSON.stringify(r).includes('passwordHash'));
      await expectStatus(
        await invoke('teachers', 'POST', '/api/teachers/manage', 'office', p),
        409,
      );
      await login('teacher', p.email, 'nguyenvandat');
    });
    await step(names.student, [names.auth], async () => {
      const p = {
        ...baseStudent,
        maHocVien: 'CHTEST001',
        hoTen: 'Học viên kiểm thử',
        email: 'student@example.edu.vn',
      };
      const r = await expectStatus(
        await invoke('students', 'POST', '/api/students', 'office', p),
        200,
      );
      assert.equal(r.account.username, p.email);
      await expectStatus(
        await invoke('students', 'POST', '/api/students', 'office', p),
        409,
      );
      await login('student', p.email, 'hocvienkiemthu');
    });
    await step(
      'Phân quyền bốn vai trò và chống giả mạo nguồn',
      [names.auth, names.teacher, names.student],
      async () => {
        for (const role of [null, 'admin', 'teacher', 'student'])
          await expectStatus(
            await invoke('students', 'GET', '/api/students', role),
            403,
          );
        for (const type of ['classification', 'admissions', 'workforce'])
          for (const role of [null, 'admin', 'teacher', 'student'])
            await expectStatus(
              await invoke(
                'training',
                'GET',
                '/api/training-management?type=' + type,
                role,
              ),
              403,
            );
        await expectStatus(
          await invoke(
            'students',
            'POST',
            '/api/students',
            'office',
            {
              ...baseStudent,
              maHocVien: 'FORGED',
              email: 'forged@example.edu.vn',
            },
            { origin: 'https://other.example' },
          ),
          403,
        );
        await expectStatus(
          await http('PATCH', '/api/student-records/profile', 'student', {
            trangThaiCDRTA: 'Đã công nhận',
          }),
          400,
        );
        await expectStatus(
          await http('GET', '/api/student-documents?student=CHBASE', 'student'),
          403,
        );
      },
    );
    await step(
      'Gỡ nghiệp vụ tuyển sinh, nhân sự và chỉnh sửa TT74 ngoài phạm vi',
      [],
      async () => {
        for(const type of ['classification','admissions','workforce']){
          for(const method of ['POST','PUT','DELETE'])
            await expectStatus(await invoke('training',method,'/api/training-management','office',{type}),410);
        }
        for(const type of ['admissions','workforce'])
          await expectStatus(await invoke('training','GET','/api/training-management?type='+type,'office'),410);
        await expectStatus(await invoke('training','GET','/api/training-management?type=classification','office'),200);
      },
    );
    let assignmentId;
    await step(
      'Phòng đào tạo phân công học phần đã được xác minh',
      [names.teacher, names.student],
      async () => {
        const body = {
          confirmedOpen: true,
          assignments: [
            {
              teacherId: 'GVTEST',
              classCode: 'CHTEST',
              courseCode: 'TEST101',
              schoolYear: '2026-2027',
              semester: '1',
              trainingTrack: 'ung_dung',
            },
          ],
        };
        const b = await expectStatus(
          await http(
            'POST',
            '/api/training-office/assignments/publish',
            'office',
            body,
          ),
          201,
        );
        assignmentId = b.data[0].id;
        await expectStatus(
          await http(
            'POST',
            '/api/training-office/assignments/publish',
            'office',
            body,
          ),
          409,
        );
      },
    );
    await step(
      'Nhập Excel lịch: xem trước, lưu, bỏ trùng và lịch cá nhân',
      ['Phòng đào tạo phân công học phần đã được xác minh'],
      async () => {
        await expectStatus(
          await invoke('terms', 'POST', '/api/schedule/terms', 'office', {
            schoolYear: '2026-2027',
            semester: '1',
            startDate: '2026-09-01',
            endDate: '2027-01-31',
          }),
          200,
        );
        function excel(commit, date = '2026-12-01') {
          const book = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(
            book,
            XLSX.utils.json_to_sheet([
              {
                'Mã phân công': assignmentId,
                'Ngày học': date,
                'Tiết bắt đầu': 1,
                'Tiết kết thúc': 3,
                Phòng: 'P.TEST',
              },
            ]),
            'TKB',
          );
          const f = new FormData();
          f.set(
            'file',
            new File(
              [XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })],
              'test.xlsx',
            ),
          );
          f.set('commit', String(commit));
          return f;
        }
        const preview = await expectStatus(
          await invoke(
            'schedule',
            'POST',
            '/api/schedule/import',
            'office',
            excel(false),
          ),
          200,
        );
        assert.equal(preview.added, 1);
        assert.equal(
          JSON.parse(
            fs.readFileSync(path.join(temporary, 'UI/db.json'), 'utf8'),
          ).schedule.length,
          0,
        );
        await expectStatus(
          await invoke(
            'schedule',
            'POST',
            '/api/schedule/import',
            'office',
            excel(true),
          ),
          200,
        );
        const dup = await expectStatus(
          await invoke(
            'schedule',
            'POST',
            '/api/schedule/import',
            'office',
            excel(true),
          ),
          200,
        );
        assert.equal(dup.duplicates, 1);
        await expectStatus(
          await invoke(
            'schedule',
            'POST',
            '/api/schedule/import',
            'office',
            excel(true, '2027-08-01'),
          ),
          400,
        );
        const s = await expectStatus(
          await http('GET', '/api/student-records/schedule', 'student'),
          200,
        );
        assert.equal(s.data.length, 1);
        const gv = await expectStatus(
          await http('GET', '/api/teacher-auth/schedule', 'teacher'),
          200,
        );
        assert.equal(gv.data[0].room, 'P.TEST');
      },
    );
    await step(
      'Giảng viên lưu điểm; học viên xem ngay; chặn điểm sai và phiên bản cũ',
      ['Phòng đào tạo phân công học phần đã được xác minh'],
      async () => {
        const book = await expectStatus(
          await http(
            'GET',
            '/api/teacher-auth/gradebook/' + assignmentId,
            'teacher',
          ),
          200,
        );
        const scores = book.students.map((s) => ({
          maHocVien: s.maHocVien,
          processScore: 8,
          examScore: 9,
        }));
        await expectStatus(
          await http(
            'PUT',
            '/api/teacher-auth/gradebook/' + assignmentId,
            'teacher',
            {
              revision: book.revision,
              scores: scores.map((s) => ({ ...s, processScore: 11 })),
            },
          ),
          400,
        );
        await expectStatus(
          await http(
            'PUT',
            '/api/teacher-auth/gradebook/' + assignmentId,
            'teacher',
            { revision: book.revision, scores },
          ),
          200,
        );
        await expectStatus(
          await http(
            'PUT',
            '/api/teacher-auth/gradebook/' + assignmentId,
            'teacher',
            { revision: book.revision, scores },
          ),
          409,
        );
        const transcript = await expectStatus(
          await http('GET', '/api/student-records/grades', 'student'),
          200,
        );
        assert.equal(transcript.data[0].totalScore, 8.7);
        await expectStatus(
          await http(
            'PUT',
            '/api/teacher-auth/gradebook/' + assignmentId,
            'student',
            { revision: 1, scores },
          ),
          401,
        );
      },
    );
    await step(
      'Hồ sơ minh chứng: nộp, xem đúng quyền và xét duyệt',
      [names.student],
      async () => {
        const f = new FormData();
        f.set('kind', 'language');
        f.set('title', 'Chứng chỉ kiểm thử');
        f.set(
          'file',
          new File([Buffer.from('%PDF-1.7 fixture')], 'language.pdf', {
            type: 'application/pdf',
          }),
        );
        const b = await expectStatus(
          await http('POST', '/api/student-documents', 'student', f),
          201,
        );
        const id = b.data.id;
        const {documentDate}=require('../../shared/student-documents.cjs');
        const day=documentDate(b.data.createdAt),query=`from=${day}&to=${day}&kind=language&status=submitted`;
        const inbox=await expectStatus(await http('GET','/api/student-documents?'+query,'office'),200);
        assert.equal(inbox.data.length,1);assert.equal(inbox.data[0].id,id);
        assert.equal(inbox.data[0].receivedBy,'training_office');
        const excel=await invoke('export','GET','/api/export?entity=studentDocuments&'+query,'office');
        assert.equal(excel.status,200);
        const exportedBook=XLSX.read(Buffer.from(await excel.arrayBuffer()),{type:'buffer'});
        const documents=XLSX.utils.sheet_to_json(exportedBook.Sheets[exportedBook.SheetNames[0]]);
        assert.equal(documents.length,1);assert.equal(documents[0]['Mã tiếp nhận'],id);
        await expectStatus(await invoke('export','GET','/api/export?entity=studentDocuments&'+query,'student'),403);
        const file = await http(
          'GET',
          '/api/student-documents/' + id + '/file',
          'student',
        );
        assert.equal(file.status, 200);
        assert.equal(await file.text(), '%PDF-1.7 fixture');
        await expectStatus(
          await http('PATCH', '/api/student-documents/' + id, 'student', {
            revision: 0,
            status: 'approved',
          }),
          401,
        );
        await expectStatus(
          await http('PATCH', '/api/student-documents/' + id, 'office', {
            revision: 0,
            status: 'approved',
          }),
          200,
        );
        const p = await expectStatus(
          await http('GET', '/api/student-records/profile', 'student'),
          200,
        );
        assert.notEqual(p.data[0].trangThaiCDRTA, 'Đã công nhận');
      },
    );
    await step(
      'Luận văn, ngoại ngữ, tốt nghiệp và Excel theo bộ lọc',
      [names.student],
      async () => {
        const { thesisValues } = require('../../shared/thesis-progress.cjs');
        const p = await expectStatus(
          await http('GET', '/api/student-records/profile', 'student'),
          200,
        );
        await expectStatus(
          await invoke('thesis', 'PATCH', '/api/students/thesis', 'office', {
            maHocVien: 'CHTEST001',
            previous: thesisValues(p.data[0]),
            changes: {
              loaiDeTai: 'Đề án',
              tenLuanVan: 'Đề án kiểm thử',
              soQDGiaoDeTai: '01/TEST',
              ngayQD: '2026-11-01',
            },
          }),
          200,
        );
        const update = {
          maHocVien: 'CHTEST001',
          trangThaiCDRTA: 'Đã công nhận',
          chuanDauRaTA: 'Bậc 3/6',
          ngayCongNhanCDRTA: '2026-11-01',
          ngayTotNghiep: '2026-12-01',
          soQDTN: '02/TEST',
          ngayQDTN: '2026-12-01',
          trangThai: 'Đã tốt nghiệp',
          ngayChuyenTrangThai: '2026-12-01',
        };
        await expectStatus(
          await invoke('students', 'PUT', '/api/students', 'office', update),
          200,
        );
        const exported = await invoke(
          'export',
          'GET',
          '/api/export?entity=students&recognition=recognized&graduation=recorded',
          'office',
        );
        assert.equal(exported.status, 200);
        const b = XLSX.read(Buffer.from(await exported.arrayBuffer()), {
            type: 'buffer',
          }),
          rows = XLSX.utils.sheet_to_json(b.Sheets[b.SheetNames[0]]);
        assert.equal(rows.length, 1);
        assert.equal(rows[0]['Mã học viên'], 'CHTEST001');
        assert.equal(rows[0]['Số quyết định tốt nghiệp'], '02/TEST');
        await expectStatus(
          await invoke('upload', 'POST', '/api/upload', 'office', {}),
          410,
        );
      },
    );
    await step(
      'Tốt nghiệp tự khóa tài khoản, thu hồi phiên và chặn mở khóa',
      [names.student],
      async () => {
        const listed = await expectStatus(await http('GET', '/api/account-management?role=student', 'office'), 200);
        const account = listed.data.find(a => a.key === 'CHTEST001');
        assert.equal(account.active, false);
        assert.equal(account.statusBlocked, true);
        await expectStatus(
          await http('PATCH', '/api/account-management', 'office', {
            role: 'student', key: 'CHTEST001', action: 'status', active: true, revision: account.revision,
          }), 400,
        );
        await expectStatus(
          await http('GET', '/api/student-records/me', 'student'),
          401,
        );
        await expectStatus(
          await invoke('auth', 'POST', '/api/auth/login', null, {
            username: 'student@example.edu.vn',
            password: 'CHTEST001',
          }),
          401,
        );
        const store = JSON.parse(
          fs.readFileSync(path.join(temporary, 'UI/db.json'), 'utf8'),
        );
        assert.equal(
          store.students.find((s) => s.maHocVien === 'CHBASE').hoTen,
          'Học viên ban đầu',
        );
        assert.equal(store.students.length, 2);
        assert.ok(store.studentHistory.length > 0);
      },
    );
    await step(
      'Phiên Admin dùng chung khóa giữa Next và Nest',
      [],
      async () => {
        const oldMode = process.env.NODE_ENV,
          oldSecret = process.env.AGU_SESSION_SECRET;
        const envFile = path.join(temporary, 'UI/.env.local');
        try {
          process.env.NODE_ENV = 'development';
          process.env.AGU_SESSION_SECRET =
            'stale-development-process-secret-longer-than-32';
          fs.writeFileSync(
            envFile,
            'AGU_SESSION_SECRET=current-development-project-secret-longer-than-32\n',
          );
          await login('admin', 'test.admin', 'TestAdmin123');
          await expectStatus(
            await http('GET', '/api/system-management/overview', 'admin'),
            200,
          );
          fs.unlinkSync(envFile);
          delete process.env.AGU_SESSION_SECRET;
          await login('admin', 'test.admin', 'TestAdmin123');
          await expectStatus(
            await http('GET', '/api/system-management/overview', 'admin'),
            200,
          );
          await expectStatus(
            await http('GET', '/api/system-management/history', 'admin'),
            200,
          );
        } finally {
          process.env.NODE_ENV = oldMode;
          process.env.AGU_SESSION_SECRET = oldSecret;
          if (fs.existsSync(envFile)) fs.unlinkSync(envFile);
        }
      },
    );
  },
);
