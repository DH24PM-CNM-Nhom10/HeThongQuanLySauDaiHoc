const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Exercise the component's verification effect without a browser or real accounts.
async function destinations(pathname, session) {
  const effects = [];
  const redirects = [];
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/auth/AuthGuard.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const module = { exports: {} };
  const mocks = {
    react: { useEffect: fn => effects.push(fn), useState: initial => [initial, () => {}] },
    'next/navigation': { usePathname: () => pathname, useRouter: () => ({ replace: url => redirects.push(url) }) },
    './SessionContext': { SessionContext: {Provider:'session-provider'} },
    '../../lib/session-client': { verifySession: async () => session },
  };
  const context = vm.createContext({ window: { addEventListener() {}, removeEventListener() {} } });
  const execute = vm.runInContext(`(function(require,module,exports){${code}\n})`, context);
  execute(name => mocks[name] || (name.startsWith('.') ? { default: () => null } : require(name)), module, module.exports);
  module.exports.default({ children: null });
  const cleanup = effects[0]();
  await new Promise(resolve => setImmediate(resolve));
  cleanup();
  return redirects;
}

test('Guests stay on public pages when opening a direct link', async () => {
  for (const route of ['/', '/home', '/login', '/thong-bao', '/thong-bao/12', '/thong-bao/tep/aabbccdd-1234-1234-1234-aabbccddeeff', '/gioi-thieu', '/lien-he', '/chuong-trinh-dao-tao']) {
    assert.deepEqual(await destinations(route, null), [], route);
  }
});

test('Guest access to protected pages still redirects to home', async () => {
  for (const route of ['/students', '/grades', '/assignment', '/doi-mat-khau', '/admin/diem']) {
    assert.deepEqual(await destinations(route, null), ['/'], route);
  }
  assert.deepEqual(await destinations('/admin', null), ['/']);
});

test('First login is forced to change its password while role restrictions still apply', async () => {
  assert.deepEqual(await destinations('/thong-bao', { role: 'student', mustChangePassword: true }), ['/doi-mat-khau']);
  assert.deepEqual(await destinations('/doi-mat-khau', { role: 'student', mustChangePassword: true }), []);
  for (const role of ['admin', 'training_office', 'teacher', 'student']) {
    assert.deepEqual(
      await destinations('/admin', { role, mustChangePassword: true }),
      ['/doi-mat-khau'],
    );
    assert.deepEqual(
      await destinations('/doi-mat-khau', { role, mustChangePassword: true }),
      [],
    );
  }
  assert.deepEqual(await destinations('/students', { role: 'student' }), ['/home']);
  assert.deepEqual(await destinations('/admin', { role: 'training_office' }), ['/phong-dao-tao']);
  assert.deepEqual(await destinations('/login', { role: 'admin' }), ['/admin']);
  assert.deepEqual(await destinations('/lien-he', { role: 'student' }), []);
});

test('Schedules belong to training office and the student personal view', async () => {
  assert.deepEqual(await destinations('/schedule', { role: 'admin' }), ['/admin']);
  assert.deepEqual(await destinations('/schedule', { role: 'student' }), []);
  assert.deepEqual(await destinations('/schedule', { role: 'training_office' }), []);
  assert.deepEqual(await destinations('/schedule', { role: 'teacher' }), ['/giang-vien/tra-cuu-diem']);
  assert.deepEqual(await destinations('/grades', { role: 'admin' }), ['/admin']);
});
test('Training office can manage student profiles and evidence', async () => {
  for (const route of ['/students', '/teachers', '/schedule', '/thesis', '/phong-dao-tao/thong-bao', '/kiem-tra-van-bang', '/phong-dao-tao/tt74','/phong-dao-tao/tuyen-sinh','/phong-dao-tao/thong-ke-doi-ngu','/phong-dao-tao/tot-nghiep','/phong-dao-tao/ngoai-ngu']) assert.deepEqual(await destinations(route, { role: 'training_office' }), []);
  assert.deepEqual(await destinations('/kiem-tra-van-bang', { role: 'student' }), ['/home']);
  assert.deepEqual(await destinations('/admin/thong-ke-diem', { role: 'student' }), ['/home']);
});

function navigationHarness() {
  const state = [], pending = [], listeners = new Map(), redirects = [];
  let cursor = 0, pathname = '/admin', effect, cleanup;
  const router = { replace: url => redirects.push(url) };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/auth/AuthGuard.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const module = { exports: {} };
  const mocks = {
    react: {
      useState(initial) { const index = cursor++; if (!(index in state)) state[index] = initial; return [state[index], value => { state[index] = value; }]; },
      useEffect(fn) { effect = fn; },
    },
    'next/navigation': { usePathname: () => pathname, useRouter: () => router },
    './SessionContext': { SessionContext: {Provider:'session-provider'} },
    '../../lib/session-client': { verifySession: () => new Promise((resolve,reject) => pending.push(Object.assign(resolve,{reject}))) },
  };
  const context = vm.createContext({ window: { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) } });
  vm.runInContext(`(function(require,module,exports){${code}\n})`, context)(name => mocks[name] || (name.startsWith('.') ? { default: () => null } : require(name)), module, module.exports);
  const renderProvided = () => { cursor = 0; return module.exports.default({ children: 'page content' }); };
  const render = () => renderProvided().props.children;
  return {
    pending, redirects, session: () => renderProvided().props.value,
    render,
    navigate(path) { pathname = path; cleanup?.(); render(); cleanup = effect(); return render(); },
    authChanged() { listeners.get('agu-auth-changed')(); return render(); },
    close() { cleanup?.(); },
  };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
const managementShell = tree => tree.props.className === 'app-layout management-layout';

test('Management shell stays mounted during navigation and background session verification', async () => {
  const h = navigationHarness();
  try {
    assert.equal(managementShell(h.navigate('/admin')), false);
    h.pending.shift()({ role: 'admin' }); await tick();
    assert.equal(managementShell(h.render()), true);
    assert.equal(managementShell(h.navigate('/admin/tai-khoan')), true, 'Sidebar must remain visible while verification is pending');
    assert.equal(managementShell(h.navigate('/admin/nhat-ky')), true);
    h.pending.shift()(null); await tick();
    assert.equal(managementShell(h.render()), true, 'Obsolete navigation response cannot unmount the current shell');
    h.pending.shift()({ role: 'admin' }); await tick();
    assert.equal(managementShell(h.render()), true);
    assert.deepEqual(h.redirects, []);
  } finally { h.close(); }
});

test('Logout and expired sessions still remove protected content and redirect home', async () => {
  const h = navigationHarness();
  try {
    h.navigate('/admin/tai-khoan'); h.pending.shift()({ role: 'admin' }); await tick();
    assert.equal(managementShell(h.render()), true);
    assert.equal(managementShell(h.authChanged()), false, 'Account changes immediately hide protected content');
    h.pending.shift()(null); await tick();
    assert.equal(managementShell(h.render()), false);
    assert.deepEqual(h.redirects, ['/']);
  } finally { h.close(); }
});

test('Account management pages follow the Admin and training office hierarchy',async()=>{
 assert.deepEqual(await destinations('/admin/tai-khoan',{role:'admin'}),[]);
 assert.deepEqual(await destinations('/admin/tai-khoan',{role:'training_office'}),['/phong-dao-tao']);
 assert.deepEqual(await destinations('/phong-dao-tao/tai-khoan',{role:'training_office'}),[]);
 assert.deepEqual(await destinations('/phong-dao-tao/tai-khoan',{role:'admin'}),['/admin']);
 assert.deepEqual(await destinations('/phong-dao-tao/tai-khoan',{role:'student'}),['/home']);
});

test('Admin cannot open training operations while office retains all business pages',async()=>{
 for(const path of ['/students','/teachers','/assignment','/schedule','/thesis','/kiem-tra-van-bang','/phong-dao-tao/danh-muc']){
  assert.deepEqual(await destinations(path,{role:'admin'}),['/admin']);assert.deepEqual(await destinations(path,{role:'training_office'}),[]);
 }
 for(const path of ['/courses','/academic'])assert.deepEqual(await destinations(path,{role:'training_office'}),['/phong-dao-tao']);
 for(const path of ['/admin','/admin/tai-khoan','/admin/nhat-ky'])assert.deepEqual(await destinations(path,{role:'training_office'}),['/phong-dao-tao']);
});


test('Public pages reuse the verified session while navigating and never reset to guest', async () => {
  const h=navigationHarness();
  try {
    h.navigate('/'); assert.equal(h.session().loading,true);
    h.pending.shift()({role:'teacher',hoTen:'Giảng viên'}); await tick();
    for(const path of ['/thong-bao','/giang-vien/thoi-khoa-bieu','/giang-vien/tra-cuu-diem']) {
      h.navigate(path);
      assert.equal(h.session().user.role,'teacher');
      assert.equal(h.session().loading,false);
      h.pending.shift()({role:'teacher',hoTen:'Giảng viên'}); await tick();
    }
  } finally {h.close();}
});

test('Transient network errors preserve verified identity; expired sessions clear it', async () => {
  const h=navigationHarness();
  try {
    h.navigate('/admin');h.pending.shift()({role:'admin'});await tick();
    h.navigate('/admin/tai-khoan');h.pending.shift().reject(new Error('Network unavailable'));await tick();
    assert.equal(h.session().user.role,'admin');assert.equal(managementShell(h.render()),true);
    assert.deepEqual(h.redirects,[]);
    h.navigate('/admin/nhat-ky');h.pending.shift()(null);await tick();
    assert.equal(h.session().user,null);assert.equal(managementShell(h.render()),false);
    assert.deepEqual(h.redirects,['/']);
  } finally {h.close();}
});


test('Office can manage student and teacher account pages, other roles cannot',async()=>{
 for(const path of ['/phong-dao-tao/tai-khoan/hoc-vien','/phong-dao-tao/tai-khoan/giang-vien']){
  assert.deepEqual(await destinations(path,{role:'training_office'}),[]);
  assert.deepEqual(await destinations(path,{role:'admin'}),['/admin']);
  assert.deepEqual(await destinations(path,{role:'student'}),['/home']);
  assert.deepEqual(await destinations(path,null),['/']);
 }
});


test('Student submission form pages stay in the portal and form administration belongs to training office',async()=>{
 for(const page of ['/ho-so','/ho-so/da-nop','/ho-so/bachelor','/ho-so/language']){
  assert.deepEqual(await destinations(page,{role:'student'}),[]);
  assert.deepEqual(await destinations(page,null),['/']);
  assert.deepEqual(await destinations(page,{role:'training_office'}),['/phong-dao-tao']);
 }
 assert.deepEqual(await destinations('/phong-dao-tao/bieu-mau',{role:'student'}),['/home']);
 assert.deepEqual(await destinations('/phong-dao-tao/bieu-mau',{role:'training_office'}),[]);
});


test('Dedicated password page allows students and teachers while other roles keep their own area',async()=>{
 assert.deepEqual(await destinations('/doi-mat-khau',{role:'student',mustChangePassword:true}),[]);
 assert.deepEqual(await destinations('/doi-mat-khau',{role:'teacher',mustChangePassword:true}),[]);
 assert.deepEqual(await destinations('/doi-mat-khau',{role:'student'}),['/profile']);
 assert.deepEqual(await destinations('/doi-mat-khau',{role:'teacher'}),['/giang-vien/thong-tin']);
 assert.deepEqual(await destinations('/doi-mat-khau',null),['/']);
 assert.deepEqual(await destinations('/doi-mat-khau',{role:'admin'}),['/admin']);
 assert.deepEqual(await destinations('/doi-mat-khau',{role:'training_office'}),['/phong-dao-tao']);
});
