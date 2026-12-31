const { chromium, firefox, webkit } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const bank = JSON.parse(fs.readFileSync(path.join(root,'data/puzzles.json'),'utf8'));
const server = http.createServer((req,res)=>{
  const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/+/, '')||'index.html';
  const file=path.resolve(root,rel);
  if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
  const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
  fs.readFile(file,(err,buf)=>{if(err){res.writeHead(404);return res.end();}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(buf);});
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/';
 const name=process.argv[2]||'chromium';
 const engine={chromium,firefox,webkit}[name];
 assert.ok(engine,'Unknown browser');
 const browser=await engine.launch();
 try {
  for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
   const context=await browser.newContext({viewport});
   await context.addInitScript(()=>{Math.random=()=>0});
   const page=await context.newPage(), errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   await page.goto(url);
   await page.waitForFunction(()=>document.getElementById('cipherText').textContent.trim()!=='—' && document.getElementById('cipherText').textContent.trim()!=='');
   await page.locator('#checkBtn').click();
   assert.equal(await page.locator('#stat-wrong').textContent(),'0');
   await page.locator('#answerInput').fill('WRONG');
   await page.locator('#checkBtn').click();
   assert.equal(await page.locator('#stat-wrong').textContent(),'1');
   await page.locator('#answerInput').fill(bank[0].answer);
   await page.locator('#checkBtn').click();
   assert.equal(await page.locator('#stat-correct').textContent(),'1');
   assert.equal(await page.locator('#checkBtn').isDisabled(),true);
   await page.reload();
   await page.waitForFunction(()=>document.getElementById('stat-correct').textContent==='1');
   await page.locator('#newPuzzleBtn').click();
   assert.equal(await page.locator('#answerInput').isEnabled(),true);
   page.once('dialog',d=>d.accept());
   await page.locator('#resetBtn').click();
   assert.equal(await page.locator('#stat-correct').textContent(),'0');
   // The new introductory section must be reachable and solvable in both viewport sizes.
   const added=bank.find(p=>p.id===157);
   await page.locator('#chapterFilter').selectOption({label:added.chapter});
   await page.locator('#sectionFilter').selectOption({label:added.section});
   assert.match(await page.locator('#poolCount').textContent(),/^1 διαθέσιμα/);
   await page.locator('#answerInput').fill(added.answer);
   await page.locator('#checkBtn').click();
   assert.equal(await page.locator('#stat-correct').textContent(),'1');
   assert.match(await page.locator('#quotePanel').innerHTML(),/137/);
   assert.deepEqual(errors,[]);
   console.log(name,viewport.width,'PASS');
   await context.close();
  }
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.close());
