const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const base=path.join(__dirname,'..');
class Element{
 constructor(tag='div'){this.tagName=tag;this.children=[];this.attributes={};this.dataset={};this.style={};this.value='';this.textContent='';this.hidden=false;this.listeners={}}
 append(...children){this.children.push(...children)} replaceChildren(...children){this.children=[...children]}
 setAttribute(k,v){this.attributes[k]=String(v)} addEventListener(event,fn){this.listeners[event]=fn}
 get childElementCount(){return this.children.length}
}
const html=fs.readFileSync(path.join(base,'index.html'),'utf8');
const els=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
const doc={getElementById:id=>els[id],createElement:t=>new Element(t),documentElement:new Element(),querySelector:s=>s==='.body-image'?new Element():null,querySelectorAll:s=>[]};
const ctx=vm.createContext({window:{},document:doc,console,Set,Map,confirm:()=>true,navigator:{},SpeechSynthesisUtterance:class{}});
const run=c=>vm.runInContext(c,ctx);
run(fs.readFileSync(path.join(base,'data.js'),'utf8'));run(fs.readFileSync(path.join(base,'app.js'),'utf8'));
assert.equal(run('D.regions.length'),36);assert.equal(run('new Set(D.regions.map(r=>r.id)).size'),36);
assert.equal(run('D.symptoms.length'),12);assert.equal(run('D.phrases.length'),16);
assert.match(els.summaryEn.textContent,/Pain severity: Unknown/);assert.match(els.summaryEn.textContent,/Other symptoms: Unknown/);
run("selectRegion('r_lower_abd');selectRegion('r_flank');state.severity=7;state.quality='sharp';state.duration='yesterday';renderSummary()");
assert.match(els.summaryEn.textContent,/Right lower abdomen, Right flank/);assert.match(els.summaryVi.textContent,/Bụng dưới phải, Hông lưng phải/);
assert.match(els.summaryEn.textContent,/7\/10/);assert.match(els.summaryEn.textContent,/Sharp pain/);
els.zeroSeverity.onclick();assert.match(els.summaryEn.textContent,/0\/10/);
els.clearSeverity.onclick();assert.match(els.summaryEn.textContent,/Pain severity: Unknown/);
run("state.symptoms.add('fever');state.symptomStatus='selected';renderSummary()");assert.match(els.summaryEn.textContent,/Other symptoms: Fever/);
els.noSymptoms.onclick();assert.match(els.summaryEn.textContent,/Patient selected none/);
els.unknownSymptoms.onclick();assert.match(els.summaryEn.textContent,/Other symptoms: Unknown/);
run("state.answers.set('allergy','no');renderSummary()");assert.match(els.summaryEn.textContent,/allergic to any medicines\? — No/);
run("state.view='back';renderMap()");assert.equal(els.leftLabel.textContent,'T / L');
assert.ok(run('frontCoords.r_lower_abd[0]<50 && backCoords.r_flank[0]>50'));
run("setLang('en')");assert.equal(els.introTitle.textContent,'How are you feeling?');
run("reset()");assert.match(els.summaryEn.textContent,/Pain location: Unknown/);assert.doesNotMatch(els.summaryEn.textContent,/allergic to any medicines/);
assert.ok(fs.statSync(path.join(base,'assets/body-map.png')).size>100000);assert.ok(fs.statSync(path.join(base,'assets/symptoms.png')).size>100000);
console.log('PASS: data integrity, initial unknowns, bilingual laterality, severity 0 vs unknown, symptom state, negative answer, view labels, language, reset and local assets (mock DOM).');
