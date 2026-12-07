const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),crypto=require('node:crypto');
const {NextRequest}=require('next/server');
const root=path.resolve(__dirname,'..');
function route(env={},fetch=async()=>{throw new Error('Unexpected upstream request');}){
 const cache=new Map(),context=vm.createContext({process:{env:{NODE_ENV:'test',AGU_SESSION_SECRET:'isolated-login-session-secret-longer-than-32',NEST_API_URL:'http://backend.test:3001',...env}},fetch,Buffer,AbortSignal});
 function load(file){if(file.endsWith('.cjs'))return require(file);if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInContext(`(function(require,module,exports){${source}\n})`,context)(name=>name.startsWith('.')?load(path.resolve(path.dirname(file),name+(name.endsWith('.cjs')?'':'.ts'))):require(name),module,module.exports);return module.exports;}
 return load(path.join(root,'app/api/auth/login/route.ts'));
}
const request=(username,password,origin='http://localhost:3000')=>new NextRequest('http://localhost:3000/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/json',cookie:'agu_training_office_session=old; agu_student_grades_session=old; agu_session=old'},body:JSON.stringify({username,password})});
test('Configured Admin username and both scrypt formats authenticate without guessing on the client',async()=>{
 const salt=Buffer.alloc(16,7),digest=crypto.scryptSync('AdminFixture123',salt,64).toString('hex');
 for(const separator of [':','$']){
  const auth=route({NODE_ENV:'production',AGU_ADMIN_USERNAME:'root.it@agu.edu.vn',AGU_ADMIN_PASSWORD_HASH:['scrypt',salt.toString('hex'),digest].join(separator)});
  const response=await auth.POST(request(' ROOT.IT@AGU.EDU.VN ','AdminFixture123'));assert.equal(response.status,200);
  const body=await response.json();assert.equal(body.user.role,'admin');assert.equal(body.user.hoTen,'Quản trị hệ thống');
  const cookies=response.headers.getSetCookie();assert.ok(cookies.some(c=>c.startsWith('agu_session=')&&c.includes('HttpOnly')&&!c.includes('Max-Age=0')));assert.ok(cookies.some(c=>c.startsWith('agu_training_office_session=')&&c.includes('Max-Age=0')));
 }
});
test('School accounts resolve their role on the server even without production Admin configuration',async()=>{
 for(const [role,cookie] of [['training_office','agu_training_office_session'],['teacher','agu_teacher_session'],['student','agu_student_grades_session']]){
  let calls=0;const auth=route({NODE_ENV:'production'},async(url,options)=>{calls++;assert.equal(url,'http://backend.test:3001/api/account-management/login');assert.equal(JSON.parse(options.body).username,'account@agu.edu.vn');assert.equal(JSON.parse(options.body).password,'  KeepCase123  ');return Response.json({success:true,user:{role}},{headers:{'set-cookie':`${cookie}=fixture; Path=/; HttpOnly; SameSite=Lax`}});});
  const response=await auth.POST(request(' Account@agu.edu.vn ','  KeepCase123  '));assert.equal(response.status,200);assert.equal((await response.json()).user.role,role);assert.equal(calls,1);assert.equal(response.headers.get('cache-control'),'private, no-store');
  const cookies=response.headers.getSetCookie();assert.ok(cookies.some(c=>c.startsWith(cookie+'=fixture')));assert.ok(cookies.some(c=>c.startsWith('agu_session=')&&c.includes('Max-Age=0')));
 }
});
test('Wrong passwords preserve the current session and never fall back to another role',async()=>{
 let calls=0;const auth=route({},async()=>{calls++;return Response.json({message:'Tài khoản đã khóa hoặc mật khẩu không đúng.'},{status:401});});
 const admin=await auth.POST(request('admin','wrong'));assert.equal(admin.status,401);assert.equal(calls,0);assert.equal(admin.headers.getSetCookie().length,0);
 const school=await auth.POST(request('school@agu.edu.vn','wrong'));assert.equal(school.status,401);assert.equal(calls,1);assert.equal(school.headers.getSetCookie().length,0);
});
test('Cross-origin, incomplete login and invalid upstream sessions do not create a session',async()=>{
 const auth=route();assert.equal((await auth.POST(request('admin','admin','https://outside.test'))).status,403);assert.equal((await auth.POST(request(' ','password'))).status,400);
 for(const upstream of [Response.json({user:{role:'admin'}}),Response.json({user:{role:'student'}})]){
  const response=await route({},async()=>upstream).POST(request('school','password'));assert.equal(response.status,502);assert.equal(response.headers.getSetCookie().length,0);
 }
});
test('Production Admin authentication never falls back to a demo password',async()=>{
 assert.equal((await route({NODE_ENV:'production'}).POST(request('admin','admin'))).status,503);
 assert.equal((await route({AGU_ADMIN_PASSWORD_HASH:'invalid'}).POST(request('admin','admin'))).status,503);
});
test('Management navigation keeps Admin and training office menus and landing pages separate',()=>{
 const source=ts.transpileModule(fs.readFileSync(path.join(root,'lib/management-navigation.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;const module={exports:{}};vm.runInNewContext(`(function(module,exports){${source}\n})`)(module,module.exports);
 const {managementNavigation,loginDestination,officeWorkspaces,officeWorkspace}=module.exports;const admin=managementNavigation.admin.groups.flatMap(g=>g.items.map(i=>i.href)),office=managementNavigation.training_office.groups.flatMap(g=>g.items.map(i=>i.href));
 assert.ok(admin.every(url=>url==='/'||url==='/admin'||url==='/admin/tai-khoan'||url==='/admin/nhat-ky'));assert.ok(office.every(url=>!url.startsWith('/admin')));
 assert.equal(office.filter(url=>url!=='/').length,14);
 assert.equal(new Set(office).size,office.length,'Sidebar links must not be duplicated');
 const tabs=officeWorkspaces.flatMap(group=>group.tabs.map(tab=>tab.href));
 assert.equal(new Set(tabs).size,tabs.length,'Each operation belongs to exactly one workspace');
 for(const url of ['/students','/teachers','/assignment','/schedule','/thesis','/phong-dao-tao/danh-muc','/phong-dao-tao/tai-khoan/hoc-vien','/phong-dao-tao/tai-khoan/giang-vien','/phong-dao-tao/tot-nghiep','/phong-dao-tao/ngoai-ngu','/kiem-tra-van-bang']){
  assert.ok(office.includes(url),url);assert.ok(tabs.includes(url),url);assert.ok(office.includes(officeWorkspace(url).href),url);
 }
 assert.equal(officeWorkspace('/courses'),undefined);
 assert.equal(officeWorkspace('/phong-dao-tao/tot-nghiep').href,'/phong-dao-tao/tot-nghiep');
 assert.equal(officeWorkspace('/phong-dao-tao/tai-khoan/giang-vien').href,'/phong-dao-tao/tai-khoan/hoc-vien');
 for(const retired of ['/phong-dao-tao/thong-ke-diem','/phong-dao-tao/tuyen-sinh','/phong-dao-tao/thong-ke-doi-ngu','/phong-dao-tao/tt74'])assert.equal(officeWorkspace(retired),undefined);
 assert.equal(officeWorkspace('/admin'),undefined);
 assert.equal(loginDestination('admin'),'/admin');assert.equal(loginDestination('training_office'),'/phong-dao-tao');assert.equal(loginDestination('student'),'/');assert.equal(loginDestination('teacher'),'/');
});
