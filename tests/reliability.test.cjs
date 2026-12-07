const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const bank = JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','puzzles.json'),'utf8'));
function harness(blocked=false){
  const elements = new Map(), data = new Map();
  const element = id => { if(!elements.has(id)) elements.set(id,{value:'',textContent:'',innerHTML:'',style:{},hidden:true,disabled:false}); return elements.get(id); };
  const ctx=vm.createContext({document:{getElementById:element,addEventListener(){}},window:{confirm:()=>true},localStorage:{
    getItem:k=>{if(blocked) throw Error('blocked');return data.get(k)||null},
    setItem:(k,v)=>{if(blocked) throw Error('blocked');data.set(k,v)}
  }});
  vm.runInContext(src,ctx);
  const run = script=>vm.runInContext(script,ctx);
  ctx.sample=bank[0]; run('currentPuzzle=sample;renderPuzzle()');
  return {run,element,data};
}
test('bank retains 108 distinct IDs and usable answers',()=>{
 assert.equal(bank.length,108);
 assert.equal(new Set(bank.map(p=>p.id)).size,108);
 for(const p of bank) assert.ok(p.answer && p.chapter && p.hint1 && p.explanation);
});
test('blank answer is not counted; repeated correct submission counts once',()=>{
 const h=harness();h.run('checkAnswer()');assert.equal(h.run('loadStats().wrong'),0);
 h.element('answerInput').value=bank[0].answer;
 h.run('checkAnswer();checkAnswer()');assert.equal(h.run('loadStats().correct'),1);
 assert.equal(h.run('loadStats().solved'),1);assert.equal(h.element('checkBtn').disabled,true);
 h.run('renderPuzzle()');assert.equal(h.element('checkBtn').disabled,false);
});
test('blocked storage retains session progress and reset works',()=>{
 const h=harness(true);h.element('answerInput').value=bank[0].answer;
 h.run('checkAnswer()');assert.equal(h.run('loadStats().solved'),1);
 assert.equal(h.element('storageNotice').hidden,false);
 h.run('resetProgress()');assert.equal(h.run('loadStats().solved'),0);
});
test('empty filter state disables controls and clears previous explanation',()=>{
 const h=harness();h.run('currentPuzzle=null;renderEmpty()');
 assert.equal(h.element('checkBtn').disabled,true);
 assert.equal(h.element('quotePanel').style.display,'none');
});
test('progress persists when storage is available',()=>{
 const h=harness();h.element('answerInput').value=bank[0].answer;h.run('checkAnswer()');
 assert.equal(JSON.parse(h.data.get('ik_stats')).correct,1);
});
