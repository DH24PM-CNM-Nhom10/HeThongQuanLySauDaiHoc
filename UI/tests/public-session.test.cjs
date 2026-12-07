const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../components/public/PublicHome.tsx'),'utf8');
function render(session,page) {
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const module={exports:{}};
 const categoryModule={exports:{}};
 const categoryCode=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/notice-categories.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(categoryCode,{exports:categoryModule.exports});
 const mocks={'../../lib/use-list-page-scroll':{useListPageScroll:()=>({current:null})},react:{useEffect(){},useState:v=>[v,()=>{}],useMemo:fn=>fn()},'next/navigation':{useRouter:()=>({})},'../auth/SessionContext':{useSession:()=>session}};
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>name==='../../lib/notice-categories'?categoryModule.exports:mocks[name]||(name.startsWith('.')?{default:()=>null}:require(name)),module,module.exports);
 return module.exports.default({page});
}
function containsLogin(node) {
 if (!node || typeof node!=='object') return false;
 if (Array.isArray(node)) return node.some(containsLogin);
 return node.props?.autoComplete==='username'||containsLogin(node.props?.children);
}
test('Remounted public pages render verified identity rather than a login form',()=>{
 for(const role of ['student','teacher','training_office','admin']) for(const page of ['home','notices','programs','about']) {
  assert.equal(containsLogin(render({user:{role,hoTen:'Người dùng'},loading:false,error:''},page)),false,role+':'+page);
 }
});
test('Initial verification and server errors do not briefly render guest login',()=>{
 assert.equal(containsLogin(render({user:null,loading:true,error:''},'home')),false);
 assert.equal(containsLogin(render({user:null,loading:false,error:'Network unavailable'},'home')),false);
 assert.equal(containsLogin(render({user:null,loading:false,error:''},'home')),true);
});
