// Exercise the actual TypeScript presenter against a retained Canvas pixel grid.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const req = createRequire(path.resolve(__dirname, '../ui/package.json'));
const ts = req('typescript');
const source = fs.readFileSync(path.resolve(__dirname, '../ui/src/pages/index/index.ts'), 'utf8');
const tree = ts.createSourceFile('index.ts', source, ts.ScriptTarget.Latest, true);
const wanted = new Set(['presentNativeFrame','getNativeCanvasContext','guiScaled','guiRound','guiLayout']);
const defs = [], methods = [];
function visit(n) {
  if (n.name && wanted.has(n.name.getText(tree))) {
    if (ts.isMethodDeclaration(n)) methods.push(n.getText(tree));
    if (ts.isFunctionDeclaration(n)) defs.push(n.getText(tree));
  }
  if (ts.isVariableStatement(n) && n.declarationList.declarations.every(d => /^GUI_/.test(d.name.getText(tree)) && d.name.getText(tree) !== 'GUI_LAYOUT')) defs.push(n.getText(tree));
  ts.forEachChild(n, visit);
}
visit(tree);
const js = ts.transpile(defs.join('\n')+'\nconst methods={'+methods.join(',')+'};',{target:ts.ScriptTarget.ES2020});
const m = Function(js+';return methods;')();
const w=19,h=13, bytes = new Uint8Array(w*h*4);
const ctx={calls:[],grid:new Uint32Array(w*h),fillRect(x,y,ww,hh){
  const [r,g,b]=this.fillStyle.match(/\d+/g).map(Number);this.calls.push([x,y,ww,hh]);
  for(let yy=y;yy<y+hh;yy++)for(let xx=x;xx<x+ww;xx++)this.grid[yy*w+xx]=(r<<16)|(g<<8)|b;
}};
const vm={...m,$refs:{gameCanvas:{getContext:()=>ctx}}};
const paint=()=>{ctx.calls=[];assert.equal(vm.presentNativeFrame(ctx,bytes,w,h),true);return ctx.calls.length};
assert.equal(vm.getNativeCanvasContext(),ctx);
assert.equal(paint(),Math.ceil(h/4)); // All black: one merged run per row, including first paint.
assert.equal(paint(),0);
bytes[2]=252;assert.equal(paint(),1);assert.equal(ctx.grid[0],63<<16);
for(let i=0;i<bytes.length;i++)bytes[i]=(i*41+11)&255;
paint();
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const sums=[0,0,0];for(const dy of [0,2])for(const dx of [0,2]){
    const i=4*(Math.min(h-1,(y&~3)+dy)*w+Math.min(w-1,(x&~3)+dx));for(let c=0;c<3;c++)sums[c]+=bytes[i+c];
  }
  assert.equal(ctx.grid[y*w+x],((sums[2]>>2)<<16)|((sums[1]>>2)<<8)|(sums[0]>>2));
}
assert.equal(paint(),0);vm.worldMode=true;assert.ok(paint()>0);assert.equal(paint(),0);
vm.inventoryPanelOpen=true;assert.ok(paint()>0);assert.equal(paint(),0);
vm.$refs.gameCanvas={getContext:()=>ctx};vm.getNativeCanvasContext();assert.ok(paint()>0);
const orig=ctx.fillRect; ctx.fillRect=()=>{throw Error('flush failed')};bytes.fill(0);
assert.equal(vm.presentNativeFrame(ctx,bytes,w,h),false);ctx.fillRect=orig;
assert.ok(paint()>0);assert.ok(ctx.grid.every(v=>v===0));
assert.equal(vm.presentNativeFrame(ctx,new Uint8Array(3),w,h),false);assert.ok(paint()>0);
// A new canvas backing store needs all tiles even if content has not changed.
const ctx2={...ctx,calls:[],grid:new Uint32Array(w*h).fill(42)};
assert.equal(vm.presentNativeFrame(ctx2,bytes.buffer,w,h),true);assert.ok(ctx2.grid.every(v=>v===0));
console.log('PASS: exact preview, merged and dirty tiles, mode/context switches, rejected input and partial flush recovery');
// Differential payload must reproduce a full repaint including clipped tiles.
vm.inventoryPanelOpen=false;vm._mosaicFrame=null;bytes.fill(0);paint();
const snapshot=vm._mosaicFrame;const changed=[0x4d435231,snapshot.colors.length];
for(let k=0;k<bytes.length;k++)bytes[k]=(k*53)&255;
const reference={...m,worldMode:true};const ideal={...ctx,grid:new Uint32Array(w*h),calls:[]};
assert(reference.presentNativeFrame(ideal,bytes,w,h));
for(let i=0;i<snapshot.colors.length;i++)if(snapshot.colors[i]!==reference._mosaicFrame.colors[i])changed.push(i,reference._mosaicFrame.colors[i]);
assert(vm.presentNativeFrame(ctx,Uint32Array.from(changed).buffer,w,h));assert.deepEqual(ctx.grid,ideal.grid);
ctx.calls=[];assert(vm.presentNativeFrame(ctx,Uint32Array.from(changed.slice(0,2)).buffer,w,h));assert.equal(ctx.calls.length,0);
assert.equal(vm.presentNativeFrame(ctx,new Uint32Array([0x4d435231,snapshot.colors.length,0xffffffff,0]).buffer,w,h),false);assert.equal(vm._mosaicFrame,null);
console.log('PASS: native delta playback, unchanged packet, invalid-index recovery');
