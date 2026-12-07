const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { NextRequest } = require('next/server');

process.env.AGU_SESSION_SECRET = 'bulk-delete-tests-secret-at-least-32-characters';
const root = path.resolve(__dirname, '..');
const cache = new Map();
let store;
let writes = 0;
let reads = 0;
function load(file) {
  if (file.endsWith('.cjs')) return require(file);
  file = path.resolve(file);
  if (file === path.join(root, 'lib/store.ts')) return {
    getStore: () => { reads++; return store; }, saveStoreToFile: () => { writes++; },
  };
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(
    name => name.startsWith('.') ? load(path.resolve(path.dirname(file), name + (name.endsWith('.cjs') ? '' : '.ts'))) : require(name), module, module.exports,
  );
  return module.exports;
}
const clear = load(path.join(root, 'app/api/clear/route.ts')).POST;
const reset = load(path.join(root, 'app/api/reset/route.ts')).POST;
const auth = load(path.join(root, 'lib/agu-auth.ts'));
function request(body, role = 'admin', raw = false) {
  return new NextRequest('http://localhost:3000/api/clear', {
    method: 'POST', headers: {
      'content-type': 'application/json',
      ...(role ? { cookie: `${auth.AGU_SESSION_COOKIE}=${auth.createAguSession({ role })}` } : {}),
    }, body: raw ? body : JSON.stringify(body),
  });
}
function fixture(extra = {}) {
  store = { students: [{ maHocVien: 'S001' }], teachers: [{ id: 'T001' }], thesis: [], schedule: [], grades: [],
    assignments: [], teachingAssignments: [], teacherGrades: [], gradebooks: [], gradeHistory: [], studentHistory: [], ...extra };
  writes = 0; reads = 0;
}

test('Retired bulk wipe endpoints never read or modify training records',async()=>{
 for(const payload of [{all:true},{entityKey:'students'},{entityKey:'teachers'},{},{entityKey:'unknown'},null]){
  for(const handler of [clear,reset])assert.equal((await handler(request(payload))).status,410);
 }
 assert.equal(reads,0);assert.equal(writes,0);
});
test('Non-admin sessions cannot invoke retired system wipe endpoints',async()=>{
 for(const role of ['student','teacher','training_office'])for(const handler of [clear,reset])assert.equal((await handler(request({all:true},role))).status,403);
 assert.equal(reads,0);assert.equal(writes,0);
});
