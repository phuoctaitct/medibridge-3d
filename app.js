/* MediBridge 3D educational fallback: works locally without API keys. */
'use strict';
const D=window.MediData;
const $=id=>document.getElementById(id);
const state={lang:'vi',view:'front',sex:'male',regions:new Set(),symptoms:new Set(),symptomStatus:'unknown',severity:null,quality:'',duration:'',answers:new Map()};
const frontCoords={
 head:[50,10],neck:[50,17.5],r_shoulder:[26,22],l_shoulder:[74,22],
 chest:[50,27],r_chest:[35,29],l_chest:[65,29],epigastrium:[50,34],
 r_upper_abd:[34,36],l_upper_abd:[66,36],umbilical:[50,39],r_lower_abd:[34,42.5],l_lower_abd:[66,42.5],lower_abd:[50,44],
 r_arm:[20,29.5],l_arm:[80,29.5],r_elbow:[15,36.5],l_elbow:[85,36.5],r_forearm:[12,44],l_forearm:[88,44],r_hand:[9,53],l_hand:[91,53],
 r_hip:[27,48],l_hip:[73,48],r_thigh:[36,61],l_thigh:[64,61],r_knee:[34,69],l_knee:[66,69],r_leg:[31,80],l_leg:[69,80],r_foot:[26,93.5],l_foot:[74,93.5]
};
const backCoords={
 head:[50,9],neck:[50,17],r_shoulder:[74,23],l_shoulder:[26,23],
 upper_back:[50,29],r_flank:[66,39],l_flank:[34,39],lower_back:[50,42],
 r_arm:[80,29.5],l_arm:[20,29.5],r_elbow:[84,36.5],l_elbow:[16,36.5],r_forearm:[87,44],l_forearm:[13,44],r_hand:[91,53],l_hand:[9,53],
 r_hip:[73,48],l_hip:[27,48],r_thigh:[64,61],l_thigh:[36,61],r_knee:[65,70],l_knee:[35,70],r_leg:[67,80],l_leg:[33,80],r_foot:[73,93.5],l_foot:[27,93.5]
};
const uiTexts={
 introTitle:['Bạn đang cảm thấy thế nào?','How are you feeling?'],
 introText:['Chạm vào vị trí đau hoặc chọn triệu chứng. Sinh viên sẽ xem nội dung bằng tiếng Anh.','Select pain areas or symptoms together with the patient. Review the bilingual summary.'],
 painHeading:['Bạn đau ở đâu?','Where does it hurt?'],
 painHelp:['Chạm vào vùng cơ thể hoặc chọn từ danh sách. Phải/trái tính theo cơ thể bệnh nhân.','Tap a body region or select it from the list. Right/left are from the patient’s perspective.'],
 modelNote:['Minh họa 2D kết xuất 3D — chưa phải mô hình xoay 360°.','2D illustration in a 3D-rendered style — not a rotatable 3D model.'],
 chosenTitle:['Vùng được chọn','Selected regions'],regionLabel:['Hoặc chọn từ danh sách','Or select from the list'],
 severityLabel:['Mức độ đau (0–10)','Pain severity (0–10)'],qualityLabel:['Tính chất đau','Quality of pain'],durationLabel:['Thời điểm khởi phát','Onset'],
 symptomHeading:['Bạn còn triệu chứng nào?','Any other symptoms?'],symptomHelp:['Chọn hình phù hợp hoặc xác nhận không có.','Select the relevant pictures or confirm no additional symptoms.'],
 phraseHeading:['Trao đổi song ngữ','Bilingual interview'],phraseHelp:['Chọn câu tiếng Anh để phát câu tiếng Việt tương ứng.','Select an English phrase to show and play its Vietnamese equivalent.'],
 summaryTitle:['Tóm tắt song ngữ','Bilingual summary']
};
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function btn(text,fn,cls){const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b}
function localized(item){return item[state.lang]}
function options(node,rows,value,emptyLabel){node.replaceChildren(); if(emptyLabel){const o=el('option',emptyLabel);o.value='';node.append(o)}rows.forEach(row=>{const o=el('option',state.lang==='vi'?row[1]+' / '+row[2]:row[2]+' / '+row[1]);o.value=row[0];node.append(o)});node.value=value}
function setLang(lang){state.lang=lang;document.documentElement.lang=lang;$('patientMode').setAttribute('aria-pressed',lang==='vi');$('studentMode').setAttribute('aria-pressed',lang==='en');Object.entries(uiTexts).forEach(([id,txt])=>$(id).textContent=txt[lang==='vi'?0:1]);renderAll()}
function selectRegion(id,forceAdd=false){if(!D.regions.some(r=>r.id===id))return;if(forceAdd||!state.regions.has(id))state.regions.add(id);else state.regions.delete(id);renderMap();renderSummary()}
function renderMap(){
 const col=(state.sex==='female'?2:0)+(state.view==='back'?1:0);document.querySelector('.body-image').style.backgroundPosition=(col*100/3)+'% 0';
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===state.view));
 document.querySelectorAll('[data-sex]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sex===state.sex));
 $('leftLabel').textContent=state.view==='front'?'P / R':'T / L';$('rightLabel').textContent=state.view==='front'?'T / L':'P / R';
 $('hotspots').replaceChildren();const coords=state.view==='front'?frontCoords:backCoords;
 D.regions.filter(r=>coords[r.id]).forEach(r=>{let [x,y]=coords[r.id];if(state.sex==='female'&&['head','neck','r_shoulder','l_shoulder','chest','r_chest','l_chest','epigastrium','r_upper_abd','l_upper_abd','umbilical','r_lower_abd','l_lower_abd','lower_abd'].includes(r.id))y+=r.id==='head'?2.4:2.1;
  const b=btn(state.regions.has(r.id)?'✓':'',()=>selectRegion(r.id),'hotspot');b.style.left=x+'%';b.style.top=y+'%';b.dataset.region=r.id;b.dataset.short=localized(r);b.title=r.vi+' / '+r.en;b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',state.regions.has(r.id));$('hotspots').append(b)});
 $('chosen').replaceChildren();if(!state.regions.size)$('chosen').append(el('small',state.lang==='vi'?'Chưa chọn':'None selected','small'));
 D.regions.filter(r=>state.regions.has(r.id)).forEach(r=>$('chosen').append(btn(localized(r)+' ×',()=>selectRegion(r.id),'chip')));
 const prev=$('regionList').value;options($('regionList'),D.regions.map(r=>[r.id,r.vi,r.en]),prev,state.lang==='vi'?'Chọn vùng':'Select region');
 $('severityValue').textContent=state.severity===null?'—':state.severity;$('severity').value=state.severity??0;options($('quality'),D.qualities,state.quality);options($('duration'),D.durations,state.duration);
}
function renderSymptoms(){
 const grid=$('symptomGrid');grid.replaceChildren();
 D.symptoms.forEach(s=>{
  const b=btn('',()=>{if(state.symptoms.has(s.id))state.symptoms.delete(s.id);else state.symptoms.add(s.id);state.symptomStatus=state.symptoms.size?'selected':'unknown';renderSymptoms();renderSummary()},'symptom-card');
  b.setAttribute('aria-pressed',state.symptoms.has(s.id));const img=el('span',undefined,'symptom-photo');img.style.backgroundPosition=(s.i%4*100/3)+'% '+(Math.floor(s.i/4)*50)+'%';img.setAttribute('aria-hidden','true');
  b.append(img,el('strong',localized(s)),el('small',state.lang==='vi'?s.en:s.vi));grid.append(b);
 });
 $('noSymptoms').setAttribute('aria-pressed',state.symptomStatus==='none');
 $('unknownSymptoms').setAttribute('aria-pressed',state.symptomStatus==='unknown');
}
function renderPhrases(){
 const list=$('phraseList'),q=$('phraseSearch').value.trim().toLocaleLowerCase();list.replaceChildren();
 D.phrases.filter(p=>p.en.toLowerCase().includes(q)||p.vi.toLocaleLowerCase().includes(q)).forEach(p=>{
  const card=el('article',undefined,'phrase');card.append(el('strong',p.en),el('p',p.vi));
  const actions=el('div',undefined,'question-actions');actions.append(btn('🔊 Tiếng Việt',()=>speak(p.vi,'vi-VN')),btn('🔊 English',()=>speak(p.en,'en')));
  if(p.answerable){D.answers.forEach(a=>{const b=btn(a[1]+' / '+a[2],()=>{state.answers.set(p.id,a[0]);renderPhrases();renderSummary()});b.setAttribute('aria-pressed',state.answers.get(p.id)===a[0]);actions.append(b)})}
  card.append(actions);list.append(card);
 });if(!list.childElementCount)list.append(el('p','Không có câu phù hợp / No matching phrases.'));
}
function summary(lang){
 const vi=lang==='vi';const unknown=vi?'Chưa xác định':'Unknown';
 const loc=D.regions.filter(r=>state.regions.has(r.id)).map(r=>r[lang]);
 const sx=D.symptoms.filter(r=>state.symptoms.has(r.id)).map(r=>r[lang]);
 const lookup=(rows,id)=>rows.find(r=>r[0]===id)?.[vi?1:2]||unknown;
 return [
 (vi?'Vị trí đau: ':'Pain location: ')+(loc.join(', ')||unknown),
 (vi?'Mức độ đau: ':'Pain severity: ')+(state.severity===null?unknown:state.severity+'/10'),
 (vi?'Tính chất đau: ':'Pain quality: ')+lookup(D.qualities,state.quality),
 (vi?'Khởi phát: ':'Onset: ')+lookup(D.durations,state.duration),
 (vi?'Triệu chứng khác: ':'Other symptoms: ')+(sx.length?sx.join(', '):state.symptomStatus==='none'?(vi?'Bệnh nhân chọn không có':'Patient selected none'):unknown),
 ...D.phrases.filter(p=>state.answers.has(p.id)).map(p=>p[lang]+' — '+lookup(D.answers,state.answers.get(p.id)))
 ].join('\n');
}
function renderSummary(){$('summaryVi').textContent=summary('vi');$('summaryEn').textContent=summary('en');$('recorded').textContent=state.answers.size?(state.lang==='vi'?'Số câu trả lời đã chọn: ':'Recorded answers: ')+state.answers.size:''}
function renderAll(){renderMap();renderSymptoms();renderPhrases();renderSummary()}
function status(t){$('feedback').textContent=t}
function speak(t,lang){
 if(!('speechSynthesis' in window)){status('Thiết bị không hỗ trợ đọc âm thanh / Speech unavailable.');return}
 const voices=speechSynthesis.getVoices();const voice=voices.find(v=>v.localService===true&&v.lang.toLowerCase().startsWith(lang.toLowerCase()))||voices.find(v=>v.localService===true&&v.lang.toLowerCase().startsWith(lang.split('-')[0]));
 if(!voice){status('Chưa có giọng đọc ngoại tuyến cho ngôn ngữ này / No local speech voice.');return}
 const u=new SpeechSynthesisUtterance(t);u.lang=voice.lang;u.voice=voice;u.rate=.9;u.onerror=()=>status('Không thể phát âm / Playback failed.');speechSynthesis.cancel();speechSynthesis.speak(u);
}
function reset(){state.regions.clear();state.symptoms.clear();state.answers.clear();state.severity=null;state.duration='';state.quality='';state.symptomStatus='unknown';$('phraseSearch').value='';if('speechSynthesis' in window)speechSynthesis.cancel();renderAll();status('Đã xóa phiên / Session cleared.')}
$('patientMode').onclick=()=>setLang('vi');$('studentMode').onclick=()=>setLang('en');
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(t=>{t.setAttribute('aria-selected',t===b);$(t.dataset.tab).hidden=t!==b})});
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{state.view=b.dataset.view;renderMap()});
document.querySelectorAll('[data-sex]').forEach(b=>b.onclick=()=>{state.sex=b.dataset.sex;renderMap()});
$('addRegion').onclick=()=>selectRegion($('regionList').value,true);
$('severity').oninput=e=>{state.severity=Number(e.target.value);$('severityValue').textContent=state.severity;renderSummary()};
$('zeroSeverity').onclick=()=>{state.severity=0;renderMap();renderSummary()};
$('clearSeverity').onclick=()=>{state.severity=null;renderMap();renderSummary()};
$('quality').onchange=e=>{state.quality=e.target.value;renderSummary()};
$('duration').onchange=e=>{state.duration=e.target.value;renderSummary()};
$('noSymptoms').onclick=()=>{state.symptoms.clear();state.symptomStatus='none';renderSymptoms();renderSummary()};
$('unknownSymptoms').onclick=()=>{state.symptoms.clear();state.symptomStatus='unknown';renderSymptoms();renderSummary()};
$('phraseSearch').oninput=renderPhrases;
$('readVi').onclick=()=>speak(summary('vi'),'vi-VN');$('readEn').onclick=()=>speak(summary('en'),'en');
$('painAudio').onclick=()=>speak(uiTexts.painHeading[state.lang==='vi'?0:1],state.lang==='vi'?'vi-VN':'en');
$('symptomAudio').onclick=()=>speak(uiTexts.symptomHeading[state.lang==='vi'?0:1],state.lang==='vi'?'vi-VN':'en');
$('copySummary').onclick=async()=>{const content='PHIÊN MÔ PHỎNG / TRAINING SESSION\n\n'+summary('vi')+'\n\n'+summary('en');try{await navigator.clipboard.writeText(content);status('Đã sao chép / Copied.')}catch{status('Không có quyền sao chép. Hãy chọn và sao chép văn bản trực tiếp / Select and copy the text manually.')}};
$('newSession').onclick=()=>{if(confirm('Xóa các lựa chọn của phiên này? / Clear this session?'))reset()};
renderAll();
