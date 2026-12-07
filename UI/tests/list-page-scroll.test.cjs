const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');

function setup(){
  const refs=[];let index=0,effect;
  const react={useRef:value=>refs[index++]??=( {current:value} ),useLayoutEffect:fn=>{effect=fn;}};
  const module={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/use-list-page-scroll.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(()=>react,module,module.exports);
  return (page,ready=true,node)=>{index=0;const ref=module.exports.useListPageScroll(page,ready);if(node)ref.current=node;effect();return ref;};
}
const list=top=>({scrollTop:500,scrollLeft:120,getBoundingClientRect:()=>({top}),scrollIntoView(){this.revealed=true;}});

test('Changing pages resets the list vertically and preserves horizontal position',()=>{
  const render=setup(),node=list(100);render(1,true,node);assert.equal(node.scrollTop,500);
  render(2,true,node);assert.equal(node.scrollTop,0);assert.equal(node.scrollLeft,120);assert.equal(node.revealed,undefined);
  node.scrollTop=350;render(2,true,node);assert.equal(node.scrollTop,350);
  render(1,true,node);assert.equal(node.scrollTop,0);
});

test('A pending page waits for asynchronous data and its scrolling element',()=>{
  const render=setup(),node=list(100);render(1,true,node);render(2,false,node);assert.equal(node.scrollTop,500);
  render(2,true,node);assert.equal(node.scrollTop,0);
});

test('A list above the visible page is brought back into view without resetting another list',()=>{
  const render=setup(),node=list(-400),other=list(100);render(1,true,node);render(2,true,node);
  assert.equal(node.revealed,true);assert.equal(node.scrollTop,0);assert.equal(other.scrollTop,500);
});
