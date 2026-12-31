const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const bank = JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','puzzles.json'),'utf8'));
function harness(blocked=false){
  const elements = new Map(), data = new Map();
  const element = id => { if(!elements.has(id)) elements.set(id,{value:'',textContent:'',innerHTML:'',style:{},hidden:true,disabled:false,scrollIntoView(){},addEventListener(){}}); return elements.get(id); };
  const ctx=vm.createContext({document:{getElementById:element,addEventListener(){}},window:{confirm:()=>true},localStorage:{
    getItem:k=>{if(blocked) throw Error('blocked');return data.get(k)||null},
    setItem:(k,v)=>{if(blocked) throw Error('blocked');data.set(k,v)}
  }});
  vm.runInContext(src,ctx);
  const run = script=>vm.runInContext(script,ctx);
  ctx.sample=bank[0];ctx.bank=bank; run('puzzles=bank;currentPuzzle=sample;renderPuzzle()');
  return {run,element,data};
}
test('bank retains all original IDs and has 157 usable reviewed entries',()=>{
 assert.equal(bank.length,157);
 assert.equal(new Set(bank.map(p=>p.id)).size,157);
 for(let id=1;id<=157;id++) assert.ok(bank.some(p=>p.id===id));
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

test('school references, scope flags and original prompts exist on all records',()=>{
  assert.equal(bank.filter(p=>p.exam2027).length,145);
  assert.equal(bank.filter(p=>!p.exam2027).length,12);
  for(const p of bank){
    assert.match(p.sourceUrl,/^https:\/\/ebooks\.edu\.gr\/.*\.pdf#page=\d+$/);
    assert.match(p.sourcePages,/^\d+(–\d+)?$/);
    assert.ok(p.sectionCode && p.examQuestion && p.examType && p.hint2);
    assert.equal(typeof p.exam2027,'boolean');
    assert.equal('quote' in p,false);
    assert.ok(Array.isArray(p.aliases));
    assert.ok(['easy','medium','hard'].includes(p.difficulty));
  }
});
test('scope and dependent chapter filters include only matching puzzles',()=>{
  const h=harness();
  h.element('scopeFilter').value='exam2027';
  assert.equal(h.run('filteredPuzzles().length'),145);
  assert.ok(h.run('filteredPuzzles().every(p=>p.exam2027)'));
  h.element('scopeFilter').value='all';
  assert.equal(h.run('filteredPuzzles().length'),157);
  h.element('chapterFilter').value='Κρητικό ζήτημα';
  h.run('populateFilters()');
  assert.equal(h.run('filteredPuzzles().length'),26);
  assert.ok(!h.element('sectionFilter').innerHTML.includes('αγροτικό ζήτημα'));
  h.element('sectionFilter').value=bank.find(p=>p.id===46).section;
  assert.equal(h.run('filteredPuzzles().length'),1);
  h.element('scopeFilter').value='exam2027';
  h.run('populateFilters()');
  assert.equal(h.element('sectionFilter').value,'');
  assert.ok(h.run('filteredPuzzles().every(p=>p.exam2027 && p.chapter==="Κρητικό ζήτημα")'));
});
test('daily puzzle respects selected curriculum scope and chapter',()=>{
  const h=harness();h.element('scopeFilter').value='exam2027';h.element('chapterFilter').value='Κρητικό ζήτημα';
  h.run('dailyPuzzle()');
  assert.ok(h.run('currentPuzzle.exam2027 && currentPuzzle.chapter==="Κρητικό ζήτημα"'));
  h.element('sectionFilter').value='missing';h.run('dailyPuzzle()');
  assert.equal(h.run('currentPuzzle'),null);
});
test('cipher encodes accent variants consistently and never exposes accented originals',()=>{
  const h=harness();assert.equal(h.run('cipherGreek("Θέρισο")'),h.run('cipherGreek("ΘΕΡΙΣΟ")'));
  assert.equal(h.run('cipherGreek("ά")'),h.run('MAP["Α"]'));
  assert.ok(h.run('new Set(Object.values(MAP)).size===24'));
});
test('school spelling and listed variants are valid; unrelated answers rejected',()=>{
  const h=harness();
  assert.equal(bank.find(p=>p.id===4).answer,'κολίγοι');
  assert.ok(bank.find(p=>p.id===4).aliases.includes('κολλίγοι'));
  h.run('currentPuzzle=bank.find(p=>p.id===4);renderPuzzle()');
  h.element('answerInput').value='κολίγοι';
  h.run('checkAnswer()');
  assert.equal(h.run('loadStats().correct'),1);
  h.run('currentPuzzle=bank.find(p=>p.id===35);renderPuzzle()');
  h.element('answerInput').value='ΔΟΕ';h.run('checkAnswer()');
  assert.equal(h.run('loadStats().wrong'),1);
  h.element('answerInput').value='ΕΑΠ';h.run('checkAnswer()');
  assert.equal(h.run('loadStats().correct'),2);
  assert.match(h.element('quotePanel').innerHTML,/Σχολική αναφορά/);
  assert.match(h.element('quotePanel').innerHTML,/ebooks\.edu\.gr/);
  assert.match(h.element('examPanel').innerHTML,/όχι επίσημο εξεταστικό θέμα/);
});
test('reveal advances one letter, ignoring spaces and diacritics',()=>{
  const h=harness();h.run('currentPuzzle=bank.find(p=>p.id===52);renderPuzzle()');
  h.element('answerInput').value='επανάσταση';
  h.run('revealLetter()');
  assert.equal(h.element('answerInput').value,'ΕΠΑΝΑΣΤΑΣΗ Τ');
});
test('all canonical solutions can be submitted and school references are rendered',()=>{
  const h=harness();
  for(let id=1;id<=157;id++){
    h.run('currentPuzzle=bank.find(p=>p.id==='+id+');renderPuzzle()');
    h.element('answerInput').value=bank.find(p=>p.id===id).answer;
    h.run('checkAnswer()');
    assert.equal(h.run('puzzleSolved'),true);
    assert.match(h.element('quotePanel').innerHTML,/σ\. /);
  }
  assert.equal(h.run('loadStats().correct'),157);
  assert.equal(h.run('loadStats().wrong'),0);
});

// The curriculum codes below are enumerated from decision 90176/Δ2, pp. 9–10.
test('all 69 numbered exam sections and both refugee introductions are represented',()=>{
 const codes=(prefix,letter,n)=>Array.from({length:n},(_,i)=>prefix+'-'+letter+(i+1));
 const required=[...codes('O','A',2),...codes('O','B',10),...codes('O','C',9),...codes('P','A',4),...codes('P','B',4),...codes('P','C',3),...codes('P','D',5),...codes('P','E',2),'R-19I',...codes('R','A',4),...codes('R','C',2),...codes('R','D',2),'R-20I',...codes('R','20B',3),...codes('R','20C',3),...codes('R','20D',2),...codes('R','20E',2),...codes('K','E',9),...codes('T','D',3)];
 assert.equal(required.length,71);
 assert.deepEqual([...new Set(bank.filter(p=>p.exam2027).map(p=>p.sectionCode))].sort(),required.sort());
 assert.equal(new Set(bank.map(p=>p.sectionCode)).size,80);
});
test('corrected school names and lexical distinctions are recognised',()=>{
 const h=harness();
 assert.equal(bank.find(p=>p.id===65).answer,'Νιέζιν');
 assert.ok(h.run('acceptsAnswer(bank.find(p=>p.id===65),normalizeText("Νίζιν"))'));
 assert.ok(h.run('acceptsAnswer(bank.find(p=>p.id===59),normalizeText("φουντουκιά"))'));
 assert.equal(h.run('acceptsAnswer(bank.find(p=>p.id===59),normalizeText("φουντούκι"))'),false);
});
