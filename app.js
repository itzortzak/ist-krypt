
const MAP = {"Α":"Μ","Β":"Π","Γ":"Τ","Δ":"Ρ","Ε":"Σ","Ζ":"Λ","Η":"Κ","Θ":"Δ","Ι":"Φ","Κ":"Χ","Λ":"Ξ","Μ":"Α","Ν":"Β","Ξ":"Ζ","Ο":"Η","Π":"Ι","Ρ":"Ο","Σ":"Ν","Τ":"Γ","Υ":"Ω","Φ":"Ε","Χ":"Θ","Ψ":"Υ","Ω":"Ψ"};
let puzzles = [];
let currentPuzzle = null;
let usedIds = new Set();
let puzzleSolved = false;
const STATS_KEY = 'ik_stats';
const emptyStats = () => ({solved:0,correct:0,wrong:0,reveals:0,chapterSolved:{}});
let sessionStats = emptyStats();
let storageReady = false;
let storageAvailable = true;
function storageNotice(){
  const notice = document.getElementById('storageNotice');
  if(notice) notice.hidden = storageAvailable;
}
function cleanStats(value){
  const out = emptyStats();
  if(!value || typeof value !== 'object') return out;
  for(const key of ['solved','correct','wrong','reveals']) {
    if(Number.isSafeInteger(value[key]) && value[key] >= 0) out[key] = value[key];
  }
  if(value.chapterSolved && typeof value.chapterSolved === 'object') {
    for(const [key,n] of Object.entries(value.chapterSolved)) {
      if(!['__proto__','constructor','prototype'].includes(key) && Number.isSafeInteger(n) && n >= 0) out.chapterSolved[key] = n;
    }
  }
  return out;
}



function normalizeText(s){
  return (s||"").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[ς]/g,"Σ").replace(/[^A-ZΑ-Ω0-9 ]/g," ").replace(/\s+/g," ").trim();
}
function cipherGreek(text){ return [...normalizeText(text)].map(ch => MAP[ch] || ch).join(""); }
const difficultyLabels = {easy:"Εύκολο",medium:"Μέτριο",hard:"Δύσκολο"};
function escapeHTML(value){ return String(value ?? "").replace(/[&<>"\x27]/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","\x27":"&#39;"}[ch])); }
function acceptsAnswer(puzzle,user){ return [puzzle.answer,...(puzzle.aliases || [])].some(v=>normalizeText(v)===user); }
function chapterIcon(chapter){
  return {
    "Αγροτική οικονομία και αστικοποίηση":"🌾",
    "Πολιτικά κόμματα":"🏛️",
    "Προσφυγικό ζήτημα":"🧳",
    "Κρητικό ζήτημα":"🛡️",
    "Παρευξείνιος Ελληνισμός":"🌊"
  }[chapter] || "📘";
}
function loadStats(){
  if(!storageReady){
    storageReady = true;
    try{
      const raw = localStorage.getItem(STATS_KEY);
      if(raw) sessionStats = cleanStats(JSON.parse(raw));
    }catch(e){ storageAvailable = false; }
  }
  storageNotice();
  return cleanStats(sessionStats);
}
function saveStats(stats){
  sessionStats = cleanStats(stats);
  storageReady = true;
  try{
    localStorage.setItem(STATS_KEY, JSON.stringify(sessionStats));
    storageAvailable = true;
  }catch(e){ storageAvailable = false; }
  storageNotice();
}
function updateStatsUI(){
  const stats = loadStats();
  if(!document.getElementById("stat-solved")) return;
  document.getElementById("stat-solved").textContent = stats.solved;
  document.getElementById("stat-correct").textContent = stats.correct;
  document.getElementById("stat-wrong").textContent = stats.wrong;
  const total = stats.correct + stats.wrong;
  document.getElementById("stat-acc").textContent = total ? Math.round(stats.correct*100/total)+"%" : "—";
}
function optionsFor(id, values, placeholder){
  const el=document.getElementById(id);
  if(!el) return;
  const previous=el.value;
  el.innerHTML='<option value="">'+escapeHTML(placeholder)+'</option>'+values.map(v=>'<option value="'+escapeHTML(v)+'">'+escapeHTML(v)+'</option>').join("");
  el.value=values.includes(previous)?previous:"";
}
function currentFilters(){
  return {
    scope: document.getElementById("scopeFilter")?.value || "exam2027",
    chapter: document.getElementById("chapterFilter")?.value || "",
    section: document.getElementById("sectionFilter")?.value || "",
    type: document.getElementById("typeFilter")?.value || "",
    difficulty: document.getElementById("difficultyFilter")?.value || ""
  };
}
function scopePool(scope){ return puzzles.filter(p=>scope==="all" || p.exam2027===true); }
function populateFilters(){
  const f=currentFilters();
  const pool=scopePool(f.scope);
  optionsFor("chapterFilter",[...new Set(pool.map(p=>p.chapter))],"Όλα τα κεφάλαια");
  const chapterPool=pool.filter(p=>!currentFilters().chapter || p.chapter===currentFilters().chapter);
  optionsFor("sectionFilter",[...new Set(chapterPool.map(p=>p.section))],"Όλες οι υποενότητες");
  const sectionPool=chapterPool.filter(p=>!currentFilters().section || p.section===currentFilters().section);
  optionsFor("typeFilter",[...new Set(sectionPool.map(p=>p.type))],"Όλοι οι τύποι");
}
function filteredPuzzles(){
  const f=currentFilters();
  return scopePool(f.scope).filter(p=>
    (!f.chapter || p.chapter===f.chapter) &&
    (!f.section || p.section===f.section) &&
    (!f.type || p.type===f.type) &&
    (!f.difficulty || p.difficulty===f.difficulty)
  );
}
function updatePoolCount(pool){
  const el=document.getElementById("poolCount");
  if(el) el.textContent=pool.length+" διαθέσιμα κρυπτογραφήματα";
}
function renderEmpty(){
  puzzleSolved = false;
  for(const id of ["checkBtn","hint1Btn","hint2Btn","revealBtn","answerInput"]) { const el=document.getElementById(id); if(el) el.disabled=true; }
  for(const id of ["quotePanel","examPanel"]) { const el=document.getElementById(id); if(el){el.style.display="none";el.innerHTML="";} }
  document.getElementById("cipherText").textContent = "—";
  document.getElementById("meta").innerHTML = "";
  document.getElementById("answerInput").value = "";
  document.getElementById("feedback").innerHTML = '<div class="feedback">Δεν υπάρχουν κρυπτογραφήματα με αυτά τα φίλτρα. Δοκίμασε ευρύτερη επιλογή.</div>';
}
function renderPuzzle(){
  if(!currentPuzzle) return;
  puzzleSolved = false;
  for(const id of ["checkBtn","hint1Btn","hint2Btn","revealBtn","answerInput"]) { const el=document.getElementById(id); if(el) el.disabled=false; }
  const ci = document.getElementById("chapterIcon"); if(ci) ci.textContent = chapterIcon(currentPuzzle.chapter);
  document.getElementById("cipherText").textContent = cipherGreek(currentPuzzle.answer);
  document.getElementById("meta").innerHTML = `
    <span class="badge">${escapeHTML(currentPuzzle.chapter)}</span>
    <span class="badge">${escapeHTML(currentPuzzle.section)}</span>
    <span class="badge">${escapeHTML(currentPuzzle.type)}</span>
    <span class="badge">Δυσκολία: ${difficultyLabels[currentPuzzle.difficulty] || "—"}</span>
    <span class="badge">${currentPuzzle.exam2027 ? "Πανελλαδικές 2027" : "Εμπλουτισμός εκτός εξεταστέας ύλης"}</span>`;
  document.getElementById("answerInput").value = "";
  document.getElementById("feedback").innerHTML = "";
  const qp = document.getElementById("quotePanel"); if(qp){qp.style.display="none"; qp.innerHTML="";}
  const ep = document.getElementById("examPanel"); if(ep){ep.style.display="none"; ep.innerHTML="";}
}
function pickPuzzle(){
  const pool = filteredPuzzles();
  updatePoolCount(pool);
  const notice = document.getElementById("no-results");
  if(notice) notice.style.display = pool.length ? "none" : "block";
  if(!pool.length){ currentPuzzle = null; renderEmpty(); return; }
  let available = pool.filter(p => !usedIds.has(p.id));
  if(!available.length){ usedIds = new Set(); available = pool; }
  currentPuzzle = available[Math.floor(Math.random()*available.length)];
  usedIds.add(currentPuzzle.id);
  renderPuzzle();
}
function checkAnswer(){
  if(!currentPuzzle || puzzleSolved) return;
  const user = normalizeText(document.getElementById("answerInput").value);
  if(!user){
    document.getElementById("feedback").textContent = "Γράψε πρώτα την απάντησή σου.";
    return;
  }
  const stats = loadStats();
  if(acceptsAnswer(currentPuzzle,user)){
    puzzleSolved = true;
    for(const id of ["checkBtn","hint1Btn","hint2Btn","revealBtn","answerInput"]) { const el=document.getElementById(id); if(el) el.disabled=true; }
    stats.solved += 1; stats.correct += 1;
    stats.chapterSolved[currentPuzzle.chapter] = (stats.chapterSolved[currentPuzzle.chapter] || 0) + 1;
    saveStats(stats); updateStatsUI();
    document.getElementById("feedback").innerHTML = `<div class="feedback ok"><strong>Σωστά.</strong> Η λύση είναι: <b>${escapeHTML(currentPuzzle.answer)}</b>.<br><br>${escapeHTML(currentPuzzle.explanation)}</div>`;
    const qp = document.getElementById("quotePanel");
    if(qp){
      qp.style.display = "block";
      qp.className = "feedback study";
      const bookLink = currentPuzzle.sourceUrl && currentPuzzle.sourceUrl.startsWith("https://ebooks.edu.gr/") ? currentPuzzle.sourceUrl : "";
      qp.innerHTML = `<strong>Σχολική αναφορά (όχι αυτούσιο παράθεμα)</strong><br>${escapeHTML(currentPuzzle.section)} · σ. ${escapeHTML(currentPuzzle.sourcePages)}<br><span class="small">${escapeHTML(currentPuzzle.source)}</span>${bookLink ? `<br><a href="${escapeHTML(bookLink)}" target="_blank" rel="noopener noreferrer">Άνοιγμα σχολικού βιβλίου (PDF)</a>` : ""}`;
    }
    const ep = document.getElementById("examPanel");
    if(ep){
      ep.style.display = "block";
      ep.className = "feedback exam";
      ep.innerHTML = `<strong>${currentPuzzle.exam2027 ? "Ερώτηση επανάληψης – εξάσκηση για τις Πανελλαδικές" : "Ερώτηση εμπλουτισμού – εκτός εξεταστέας ύλης 2027"}</strong><br><span class="small">${escapeHTML(currentPuzzle.examType)} · Ενδεικτική, όχι επίσημο εξεταστικό θέμα</span><br><br>${escapeHTML(currentPuzzle.examQuestion)}`;
    }
  } else {
    stats.wrong += 1; saveStats(stats); updateStatsUI();
    document.getElementById("feedback").innerHTML = `<div class="feedback err"><strong>Όχι ακόμη.</strong> Δοκίμασε ξανά ή χρησιμοποίησε μία υπόδειξη.</div>`;
  }
}
function showHint(level){
  if(!currentPuzzle || puzzleSolved) return;
  const text = level===1 ? currentPuzzle.hint1 : currentPuzzle.hint2;
  document.getElementById("feedback").innerHTML = `<div class="feedback"><strong>Υπόδειξη ${level}:</strong> ${escapeHTML(text)}</div>`;
}
function revealLetter(){
  if(!currentPuzzle || puzzleSolved) return;
  const answer=normalizeText(currentPuzzle.answer);
  const input=document.getElementById("answerInput");
  const typed=normalizeText(input.value);
  let i=0;
  while(i<answer.length && i<typed.length && answer[i]===typed[i]) i++;
  if(i>=answer.length) return;
  if(answer[i]===" ") i++;
  input.value=answer.slice(0,Math.min(i+1,answer.length));
  const stats=loadStats(); stats.reveals+=1; saveStats(stats);
}
function resetProgress(){
  if(!window.confirm("Να μηδενιστεί η αποθηκευμένη πρόοδος;")) return;
  saveStats(emptyStats());
  updateStatsUI();
  document.getElementById("feedback").innerHTML = `<div class="feedback">Η πρόοδος μηδενίστηκε.</div>`;
}
function applyQuickFilter(chapter){
  const c = document.getElementById("chapterFilter");
  if(c) c.value = chapter || "";
  const section=document.getElementById("sectionFilter"); if(section) section.value="";
  const type=document.getElementById("typeFilter"); if(type) type.value="";
  const difficulty=document.getElementById("difficultyFilter"); if(difficulty) difficulty.value="";
  populateFilters();
  pickPuzzle();
  document.getElementById("game")?.scrollIntoView({behavior:"smooth", block:"start"});
}
function dailyPuzzle(){
  const pool=filteredPuzzles();
  updatePoolCount(pool);
  const notice=document.getElementById("no-results");
  if(notice) notice.style.display=pool.length?"none":"block";
  if(!pool.length){ currentPuzzle=null; renderEmpty(); return; }
  const now=new Date();
  const day=Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
  currentPuzzle=pool[((day%pool.length)+pool.length)%pool.length];
  usedIds.add(currentPuzzle.id);
  renderPuzzle();
  document.getElementById("game")?.scrollIntoView({behavior:"smooth",block:"start"});
}
async function init(){
  try{
    let res = await fetch("./data/puzzles.json", {cache:"no-store"});
    if(!res.ok) res = await fetch("data/puzzles.json", {cache:"no-store"});
    if(!res.ok) throw new Error("Δεν βρέθηκε το αρχείο data/puzzles.json");
    puzzles = await res.json();
    if(!Array.isArray(puzzles) || !puzzles.length) throw new Error("Το puzzles.json είναι κενό ή μη έγκυρο.");
  }catch(err){
    const feedback = document.getElementById("feedback");
    if(feedback){
      feedback.innerHTML = `<div class="feedback err"><strong>Σφάλμα φόρτωσης.</strong> ${err.message}<br><br>Έλεγξε ότι υπάρχει ο φάκελος <code>data</code> και μέσα του το αρχείο <code>puzzles.json</code>.</div>`;
    }
    return;
  }
  populateFilters();
  updateStatsUI();
  pickPuzzle();
  ["scopeFilter","chapterFilter","sectionFilter"].forEach(id => document.getElementById(id)?.addEventListener("change", ()=>{populateFilters();pickPuzzle();}));
  ["typeFilter","difficultyFilter"].forEach(id => document.getElementById(id)?.addEventListener("change", pickPuzzle));
  document.getElementById("newPuzzleBtn")?.addEventListener("click", pickPuzzle);
  document.getElementById("checkBtn")?.addEventListener("click", checkAnswer);
  document.getElementById("hint1Btn")?.addEventListener("click", ()=>showHint(1));
  document.getElementById("hint2Btn")?.addEventListener("click", ()=>showHint(2));
  document.getElementById("revealBtn")?.addEventListener("click", revealLetter);
  document.getElementById("dailyBtn")?.addEventListener("click", dailyPuzzle);
  document.getElementById("resetBtn")?.addEventListener("click", resetProgress);
  document.getElementById("answerInput")?.addEventListener("keydown", e=>{ if(e.key==="Enter") checkAnswer(); });
  document.querySelectorAll("[data-chapter]").forEach(el => el.addEventListener("click", ()=>applyQuickFilter(el.dataset.chapter)));
}
document.addEventListener("DOMContentLoaded", init);
