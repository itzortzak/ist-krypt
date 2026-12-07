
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
function cipherGreek(text){ return [...text.toUpperCase()].map(ch => MAP[ch] || ch).join(""); }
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
function populateFilters(){
  const chapterSel = document.getElementById("chapterFilter");
  const sectionSel = document.getElementById("sectionFilter");
  const typeSel = document.getElementById("typeFilter");
  if(!chapterSel) return;
  const chapters = [...new Set(puzzles.map(p=>p.chapter))];
  const sections = [...new Set(puzzles.map(p=>p.section))];
  const types = [...new Set(puzzles.map(p=>p.type))];
  chapterSel.innerHTML = '<option value="">Όλα τα κεφάλαια</option>' + chapters.map(v=>`<option>${v}</option>`).join("");
  sectionSel.innerHTML = '<option value="">Όλες οι υποενότητες</option>' + sections.map(v=>`<option>${v}</option>`).join("");
  typeSel.innerHTML = '<option value="">Όλοι οι τύποι</option>' + types.map(v=>`<option>${v}</option>`).join("");
}
function currentFilters(){
  return {
    chapter: document.getElementById("chapterFilter")?.value || "",
    section: document.getElementById("sectionFilter")?.value || "",
    type: document.getElementById("typeFilter")?.value || "",
    difficulty: document.getElementById("difficultyFilter")?.value || "",
    reviewedOnly: document.getElementById("reviewedOnly")?.checked ?? true
  };
}
function filteredPuzzles(){
  const f = currentFilters();
  return puzzles.filter(p =>
    (!f.chapter || p.chapter===f.chapter) &&
    (!f.section || p.section===f.section) &&
    (!f.type || p.type===f.type) &&
    (!f.difficulty || p.difficulty===f.difficulty)
  );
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
    <span class="badge">${currentPuzzle.chapter}</span>
    <span class="badge">${currentPuzzle.section}</span>
    <span class="badge">${currentPuzzle.type}</span>
    <span class="badge">Δυσκολία: ${currentPuzzle.difficulty}</span>`;
  document.getElementById("answerInput").value = "";
  document.getElementById("feedback").innerHTML = "";
  const qp = document.getElementById("quotePanel"); if(qp){qp.style.display="none"; qp.innerHTML="";}
  const ep = document.getElementById("examPanel"); if(ep){ep.style.display="none"; ep.innerHTML="";}
}
function pickPuzzle(){
  const pool = filteredPuzzles();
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
  const correct = normalizeText(currentPuzzle.answer);
  if(user === correct){
    puzzleSolved = true;
    for(const id of ["checkBtn","hint1Btn","hint2Btn","revealBtn","answerInput"]) { const el=document.getElementById(id); if(el) el.disabled=true; }
    stats.solved += 1; stats.correct += 1;
    stats.chapterSolved[currentPuzzle.chapter] = (stats.chapterSolved[currentPuzzle.chapter] || 0) + 1;
    saveStats(stats); updateStatsUI();
    document.getElementById("feedback").innerHTML = `<div class="feedback ok"><strong>Σωστά.</strong> Η λύση είναι: <b>${currentPuzzle.answer}</b>.<br><br>${currentPuzzle.explanation}</div>`;
    const qp = document.getElementById("quotePanel");
    if(qp){
      qp.style.display = "block";
      qp.className = "feedback study";
      qp.innerHTML = `<strong>Σύντομη διατύπωση από τη σχολική ύλη:</strong><br>${currentPuzzle.quote || "—"}<br><br><span class="small">${currentPuzzle.source || ""}</span>`;
    }
    const ep = document.getElementById("examPanel");
    if(ep){
      ep.style.display = "block";
      ep.className = "feedback exam";
      ep.innerHTML = `<strong>Σύνδεση με τύπο Πανελλαδικών:</strong> ${currentPuzzle.examType || "Σύντομη απάντηση"}<br><br><strong>Ερώτηση:</strong> ${currentPuzzle.examQuestion || ""}`;
    }
  } else {
    stats.wrong += 1; saveStats(stats); updateStatsUI();
    document.getElementById("feedback").innerHTML = `<div class="feedback err"><strong>Όχι ακόμη.</strong> Δοκίμασε ξανά ή πάτησε μία υπόδειξη.</div>`;
  }
}
function showHint(level){
  if(!currentPuzzle || puzzleSolved) return;
  const text = level===1 ? currentPuzzle.hint1 : currentPuzzle.hint2;
  document.getElementById("feedback").innerHTML = `<div class="feedback"><strong>Υπόδειξη ${level}:</strong> ${text}</div>`;
}
function revealLetter(){
  if(!currentPuzzle || puzzleSolved) return;
  const answer = currentPuzzle.answer;
  const input = document.getElementById("answerInput");
  const cur = input.value || "";
  let i=0;
  while(i<answer.length && normalizeText(cur.slice(0,i+1))===normalizeText(answer.slice(0,i+1))) i++;
  if(i>=answer.length) return;
  input.value = answer.slice(0, Math.min(i+1, answer.length));
  const stats = loadStats(); stats.reveals += 1; saveStats(stats);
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
  pickPuzzle();
  document.getElementById("game")?.scrollIntoView({behavior:"smooth", block:"start"});
}
function dailyPuzzle(){
  if(!puzzles.length) return;
  const now = new Date();
  const start = new Date(now.getFullYear(),0,0);
  const day = Math.floor((now-start)/(1000*60*60*24));
  currentPuzzle = puzzles[day % puzzles.length];
  renderPuzzle();
  document.getElementById("game")?.scrollIntoView({behavior:"smooth", block:"start"});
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
  ["chapterFilter","sectionFilter","typeFilter","difficultyFilter"].forEach(id => document.getElementById(id)?.addEventListener("change", pickPuzzle));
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
