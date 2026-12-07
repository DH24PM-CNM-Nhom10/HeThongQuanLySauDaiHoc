const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { NextRequest, NextResponse } = require('next/server');

const id = 'aabbccdd-1234-1234-1234-aabbccddeeff';
function route(ext, { manager = false, published = true } = {}) {
  const mime = { '.pdf': 'application/pdf', '.png': 'image/png', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  const file = path.resolve(__dirname, '../app/api/thong-bao/files/[id]/route.ts');
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  let reads = 0;
  const dependencies = {
    'next/server': { NextResponse },
    '../../../../../lib/student-manager': { requireStudentManager: async () => manager ? null : new NextResponse(null, { status: 403 }) },
    '../../../../../lib/store': { getStore: () => ({ noticeAttachments: [{ id, ext, mime: mime[ext], name: 'Thông báo' + ext }] }) },
    '../../../../../lib/mysql': { getDb: () => ({ execute: async (sql, values) => {
      assert.match(sql, /trang_thai = 'da_dang'/);
      assert.deepEqual(values, ['/api/thong-bao/files/' + id]);
      return [published ? [{ ma_thong_bao: 1 }] : []];
    } }) },
    '../../../../../lib/notice-files': { noticeFileDirectory: () => '/test-attachments' },
    'node:fs': { readFileSync: () => { reads++; return Buffer.from('file bytes'); } },
    'node:path': path,
  };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(name => {
    if (!(name in dependencies)) throw new Error(name);
    return dependencies[name];
  }, module, module.exports);
  return { get: (query = '') => module.exports.GET(new NextRequest('http://localhost:3000/api/thong-bao/files/' + id + query), { params: Promise.resolve({ id }) }), reads: () => reads };
}

test('PDF and images open inline; only explicit downloads force saving', async () => {
  for (const ext of ['.pdf', '.png']) {
    const handler = route(ext);
    const response = await handler.get();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-disposition'), /^inline;/);
    assert.match(response.headers.get('content-disposition'), /filename\*=UTF-8''/);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const download = await handler.get('?download=1');
    assert.match(download.headers.get('content-disposition'), /^attachment;/);
  }
});

test('Office files open the local browser preview and expose bytes only after authorization', async () => {
  for (const ext of ['.docx', '.xlsx']) {
    const handler = route(ext);
    const response = await handler.get();
    assert.equal(response.status, 307);
    assert.equal(response.headers.get('location'), 'http://localhost:3000/thong-bao/tep/' + id);
    assert.equal(handler.reads(), 0);
    assert.match((await handler.get('?raw=1')).headers.get('content-disposition'), /^inline;/);
    assert.match((await handler.get('?download=1')).headers.get('content-disposition'), /^attachment;/);
  }
});

test('Draft attachments stay private for view, preview bytes and download', async () => {
  for (const query of ['', '?raw=1', '?download=1']) {
    const handler = route('.docx', { published: false });
    assert.equal((await handler.get(query)).status, 404);
    assert.equal(handler.reads(), 0);
  }
  assert.equal((await route('.pdf', { published: false, manager: true }).get()).status, 200);
});
