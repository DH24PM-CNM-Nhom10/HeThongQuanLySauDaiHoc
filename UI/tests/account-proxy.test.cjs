const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {NextRequest,NextResponse}=require('next/server');
function route(fetch){const source=fs.readFileSync(path.join(__dirname,'../app/api/account-management/[[...parts]]/route.ts'),'utf8');const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const module={exports:{}};vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{fetch,process:{env:{NEST_API_URL:'http://backend.test:3001'}},Headers,JSON})(()=>({NextRequest,NextResponse}),module,module.exports);return module.exports;}
test('Account proxy forwards verified-cookie context and login session cookies without caching',async()=>{
 let calls=0;const proxy=route(async(url,options)=>{calls++;assert.equal(options.cache,'no-store');assert.equal(options.redirect,'manual');assert.equal(options.headers.get('cookie'),'agu_session=fixture');assert.equal(url,'http://backend.test:3001/api/account-management/login');return Response.json({success:true,user:{role:'training_office'}},{headers:{'set-cookie':'agu_training_office_session=fixture; HttpOnly; Path=/; SameSite=Lax'}});});
 const req=new NextRequest('http://localhost:3000/api/account-management/login',{method:'POST',headers:{origin:'http://localhost:3000',cookie:'agu_session=fixture'},body:JSON.stringify({username:'newoffice@agu.edu.vn',password:'fixture-only'})});
 const response=await proxy.POST(req,{params:Promise.resolve({parts:['login']})});assert.equal(response.status,200);assert.ok(response.headers.get('set-cookie').includes('HttpOnly'));assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(calls,1);
});
test('Account proxy rejects cross-origin writes and unknown paths before reaching API',async()=>{
 let calls=0;const proxy=route(async()=>{calls++;throw new Error('Must not call');});
 const req=new NextRequest('http://localhost:3000/api/account-management',{method:'POST',headers:{origin:'https://outside.test'},body:'{}'});
 assert.equal((await proxy.POST(req,{params:Promise.resolve({parts:[]})})).status,403);
 assert.equal((await proxy.GET(new NextRequest('http://localhost:3000/api/account-management/unknown'),{params:Promise.resolve({parts:['unknown']})})).status,404);assert.equal(calls,0);
});
