/* =====================================================================
   Standard training medical record ("BỆNH ÁN") — one printable A4 HTML file.
   Structure follows the bệnh án taught in Vietnamese medical schools
   (Hành chính → Lý do → Bệnh sử → Tiền sử → Lược qua các cơ quan → Khám →
   Tóm tắt → Chẩn đoán → Cận lâm sàng → Hướng xử trí), and the page layout
   follows Nghị định 30/2020/NĐ-CP for administrative documents (A4,
   Times New Roman 13 pt, margins top/bottom 20 mm, left 30 mm, right 15 mm).
   Everything is HTML-escaped; audio can be embedded for offline playback.
   ===================================================================== */
import { BODY_REGIONS, REGION_MAP } from '../data/anatomy';
import { BILINGUAL_PHRASES } from '../data/phrases';
import {
  AGGRAVATING_FACTORS,
  ANSWER_OPTIONS,
  INFORMANT_OPTIONS,
  PAIN_DURATIONS,
  PAIN_ONSETS,
  PAIN_PROGRESSIONS,
  PAIN_QUALITIES,
  RELIEVING_FACTORS,
  SYMPTOMS,
} from '../data/painOptions';
import { formatClock } from '../services/recorder';
import type { ClinicalSession } from '../types/clinical';
import {
  emptyEncounter,
  FEATURE_IDS,
  FEATURES,
  findingsFromSession,
  rankDiseases,
  rankQuestions,
  type EncounterState,
  type FeatureId,
  type Ranking,
} from './clinicalReasoner';

/* ------------------------------ inputs ------------------------------ */

export interface ReportForm {
  department: string; // Khoa / Bộ môn
  place: string; // địa danh ghi ngày tháng
  examiner: string; // người làm bệnh án
  studentId: string; // MSSV / lớp
  supervisor: string; // giảng viên hướng dẫn
  occupation: string;
  ethnicity: string;
  area: string; // chỉ ghi tỉnh/thành để giảm thông tin định danh
  personalHistory: string;
  familyHistory: string;
  allergies: string;
  medications: string;
  pulse: string;
  temp: string;
  bp: string;
  rr: string;
  spo2: string;
  weight: string;
  height: string;
  examGeneral: string;
  examSystems: string;
  diagnosisOverride: string;
  plan: string;
  prognosis: string;
  teacherComment: string;
}

export function emptyReportForm(): ReportForm {
  return {
    department: '',
    place: 'Cần Thơ',
    examiner: '',
    studentId: '',
    supervisor: '',
    occupation: '',
    ethnicity: 'Kinh',
    area: '',
    personalHistory: '',
    familyHistory: '',
    allergies: '',
    medications: '',
    pulse: '',
    temp: '',
    bp: '',
    rr: '',
    spo2: '',
    weight: '',
    height: '',
    examGeneral: '',
    examSystems: '',
    diagnosisOverride: '',
    plan: '',
    prognosis: '',
    teacherComment: '',
  };
}

export interface ReportAudio {
  label: string;
  dataUrl?: string; // embedded (HTML export)
  mime?: string;
  durationSec?: number;
  transcript?: string;
}

export interface ReportEncounter {
  st: EncounterState;
  startedAt: string | null;
  durationSec: number;
  encounterId: string;
  note: string;
}

export interface MedicalReportInput {
  session: ClinicalSession;
  encounter: ReportEncounter | null;
  form: ReportForm;
  audios: ReportAudio[];
  voiceNotes: Array<{ at: string; text: string }>;
  logoDataUrl?: string;
  generatedAt?: Date;
}

/* ------------------------------ helpers ----------------------------- */

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const multiline = (s: string) => esc(s).replace(/\n/g, '<br>');
const lower = (s: string) => s.toLocaleLowerCase('vi');
const optLabel = (list: Array<{ id: string; vi: string }>, id: string) => (id ? list.find((o) => o.id === id)?.vi ?? '' : '');
/** value, or a dotted blank line to fill in by hand */
const fillIn = (v: string | number | null | undefined, w = 'md') =>
  v !== null && v !== undefined && String(v).trim() ? `<b class="v">${esc(String(v))}</b>` : `<span class="blank ${w}"></span>`;

/** Merge the voice encounter (if any) with everything captured in the session. */
export function mergedState(session: ClinicalSession, enc: ReportEncounter | null): EncounterState {
  const fromSession = findingsFromSession(session);
  const base = enc ? enc.st : emptyEncounter();
  const regions = Array.from(new Set([...base.regions, ...session.markers.map((m) => m.regionId)]));
  const radiation = [...base.radiation];
  session.radiationPaths.forEach((r) => {
    if (!radiation.some((x) => x.from === r.fromRegionId && x.to === r.toRegionId)) radiation.push({ from: r.fromRegionId, to: r.toRegionId });
  });
  const sevNrs = session.pain.severity.status === 'value' ? session.pain.severity.value : null;
  return {
    ...base,
    demo: { ...base.demo, sex: base.demo.sex ?? session.sex },
    findings: { ...fromSession.findings, ...base.findings },
    nrs: base.nrs ?? sevNrs ?? fromSession.nrs,
    regions,
    radiation,
  };
}

/* --------------------------- pain diagram --------------------------- */

const SIL_RIGHT = 'M50 19.5 C42 19.5 37 20 31 21 L24 23 C20 26 18 33 16 40 L10 51 L13 52.5 L19.5 42 L24.5 31 L28 33 L29 45 L31 56 L35.5 72 L35 90 L33 95 L41 95 L44 90 L45 72 L48 57 L50 57 Z';

function silhouette(): string {
  // right half drawn once, left half mirrored around x = 50
  return `<g class="sil" transform="scale(0.375 1)"><ellipse cx="50" cy="9.6" rx="8.5" ry="5"/><rect x="45.5" y="13.8" width="9" height="6.5" rx="2"/>
<path d="${SIL_RIGHT}"/><path d="${SIL_RIGHT}" transform="translate(100 0) scale(-1 1)"/></g>`;
}

function diagram(view: 'front' | 'back', regions: string[], radiation: Array<{ from: string; to: string }>, numberOf: Map<string, number>): string {
  const X = (x: number) => +(x * 0.375).toFixed(2);
  const pt = (id: string) => (view === 'front' ? REGION_MAP[id]?.front : REGION_MAP[id]?.back) ?? null;
  const dots = regions
    .map((id) => {
      const p = pt(id);
      if (!p) return '';
      return `<g class="dot"><circle cx="${X(p[0])}" cy="${p[1]}" r="1.75"/><text x="${X(p[0])}" y="${p[1] + 0.8}">${numberOf.get(id) ?? ''}</text></g>`;
    })
    .join('');
  const arrows = radiation
    .map((r) => {
      const a = pt(r.from);
      const b = pt(r.to);
      if (!a || !b) return '';
      return `<line class="rad" x1="${X(a[0])}" y1="${a[1]}" x2="${X(b[0])}" y2="${b[1]}" marker-end="url(#arr-${view})"/>`;
    })
    .join('');
  const [l, r] = view === 'front' ? ['P', 'T'] : ['T', 'P'];
  return `<figure class="dg"><svg viewBox="0 0 37.5 100" role="img" aria-label="Sơ đồ ${view === 'front' ? 'mặt trước' : 'mặt sau'}">
<defs><marker id="arr-${view}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#1b3f8f"/></marker></defs>
${silhouette()}${arrows}${dots}<text class="side" x="1" y="4">${l}</text><text class="side" x="36.5" y="4" text-anchor="end">${r}</text></svg>
<figcaption>${view === 'front' ? 'Mặt trước' : 'Mặt sau'}</figcaption></figure>`;
}

/* ---------------------------- the record ---------------------------- */

export function buildMedicalRecordHtml(input: MedicalReportInput): string {
  const { session, encounter, form } = input;
  const st = mergedState(session, encounter);
  const ranking: Ranking = rankDiseases(st, 'vi');
  const suggestions = rankQuestions(st, ranking, 5);
  const d = st.demo;
  const now = input.generatedAt ?? new Date();
  const started = encounter?.startedAt ? new Date(encounter.startedAt) : new Date(session.startedAt);
  const recordNo = encounter?.encounterId ?? `MB-${session.sessionId.slice(-6).toUpperCase()}`;
  const sexVi = d.sex === 'female' ? 'Nữ' : d.sex === 'male' ? 'Nam' : '';
  const birthYear = d.age !== null ? String(now.getFullYear() - d.age) : '';

  const pos = FEATURE_IDS.filter((id) => st.findings[id] === true);
  const neg = FEATURE_IDS.filter((id) => st.findings[id] === false);
  const L = (id: FeatureId) => lower(FEATURES[id].vi);
  // pain characteristics go in the pain table, risk factors in Tiền sử — the rest are associated symptoms
  const PAIN_FEAT = /^(onset_|chronic|char_|migrate_|radiate_|after_|relief_|worse_|exertional|rest_relief|heavy_lifting|trauma)/;
  const RISK: string[] = ['htn', 'diabetes', 'smoking', 'alcohol'];
  const symptomsPos = pos.filter((id) => !FEATURES[id].loc && !PAIN_FEAT.test(id) && !RISK.includes(id));
  const has = (ids: FeatureId[]) => ids.filter((id) => st.findings[id] === true).map((id) => FEATURES[id].vi);
  const riskPos = (['htn', 'diabetes', 'smoking', 'alcohol'] as FeatureId[]).filter((id) => st.findings[id] === true);
  const riskNeg = (['htn', 'diabetes', 'smoking', 'alcohol'] as FeatureId[]).filter((id) => st.findings[id] === false);

  // pain sites, numbered for the diagram
  const numberOf = new Map<string, number>();
  st.regions.forEach((id, i) => numberOf.set(id, i + 1));
  const siteList = st.regions.map((id) => `${numberOf.get(id)}. ${REGION_MAP[id]?.vi ?? id}`);
  const spreadList = st.radiation.map((r) => `${REGION_MAP[r.from]?.vi ?? r.from} → ${lower(REGION_MAP[r.to]?.vi ?? r.to)}`);

  const p = session.pain;
  const quality = optLabel(PAIN_QUALITIES, p.quality);
  const onset = st.onsetText || optLabel(PAIN_ONSETS, p.onset);
  const duration = optLabel(PAIN_DURATIONS, p.duration);
  const progression = optLabel(PAIN_PROGRESSIONS, p.progression);
  const agg = p.aggravating.map((id) => optLabel(AGGRAVATING_FACTORS, id)).filter(Boolean);
  const rel = p.relieving.map((id) => optLabel(RELIEVING_FACTORS, id)).filter(Boolean);
  const informant = optLabel(INFORMANT_OPTIONS, p.informant) || 'Người bệnh trực tiếp';
  const sessionSymptoms = session.symptoms.map((id) => SYMPTOMS.find((s) => s.id === id)?.vi).filter(Boolean) as string[];

  // answers from the bilingual question bank, grouped for Tiền sử
  const answered = Object.values(session.answers)
    .map((a) => ({ a, ph: BILINGUAL_PHRASES.find((x) => x.id === a.phraseId) }))
    .filter((x) => x.ph);
  const bank = (cats: string[]) =>
    answered
      .filter((x) => cats.includes(x.ph!.category))
      .map((x) => `${esc(x.ph!.vi)} — <i>${esc(ANSWER_OPTIONS.find((o) => o.code === x.a.answer)?.vi ?? x.a.answer)}</i>${x.a.verbatimNote ? `: “${esc(x.a.verbatimNote)}”` : ''}`);

  // short, clinical reason for the visit; the patient's own words stay in Bệnh sử
  const cleanedChief = st.chiefText.replace(/^(dạ|vâng|thưa|tôi|em|con|cháu|bác|chú|cô|bị|thì|là|,|\s)+/giu, '').trim();
  const chief = st.regions.length
    ? `Đau ${st.regions.slice(0, 2).map((id) => lower(REGION_MAP[id]?.vi ?? id)).join(', ')}${st.nrs !== null && st.nrs >= 7 ? ' dữ dội' : ''}`
    : cleanedChief || sessionSymptoms[0] || '';

  // Tóm tắt bệnh án
  const who = `Người bệnh ${sexVi ? lower(sexVi) : '(chưa rõ giới)'}${d.age !== null ? ` ${d.age} tuổi` : ''}`;
  const summary = [
    `${who}, vào khám vì ${chief ? lower(chief.replace(/[.。]+$/, '')) : 'lý do chưa xác định'}.`,
    onset ? `Bệnh khởi phát: ${lower(onset)}.` : '',
    st.regions.length
      ? `Qua hỏi bệnh ghi nhận: đau vùng ${st.regions.map((id) => lower(REGION_MAP[id]?.vi ?? id)).join(', ')}${quality ? `, tính chất ${lower(quality)}` : ''}${st.nrs !== null ? `, mức độ NRS ${st.nrs}/10` : ''}${spreadList.length ? `, lan tới ${spreadList.map((s) => lower(s.split('→')[1].trim())).join(', ')}` : ''}.`
      : st.nrs !== null
        ? `Mức độ đau NRS ${st.nrs}/10.`
        : '',
    symptomsPos.length ? `Triệu chứng kèm theo: ${symptomsPos.map(L).join(', ')}.` : '',
    neg.length ? `Không ghi nhận: ${neg.map(L).join(', ')}.` : '',
    riskPos.length ? `Yếu tố nguy cơ: ${riskPos.map(L).join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const top = ranking.list.slice(0, 4);
  const lead = top[0];
  const redFlags = top.filter((x) => x.redFlag && x.p >= 0.05);
  const conf = { low: 'thấp — cần khai thác thêm', moderate: 'trung bình', high: 'khá cao' }[ranking.confidence];
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  const showFront = st.regions.some((id) => REGION_MAP[id]?.front) || !st.regions.length;
  const showBack = st.regions.some((id) => REGION_MAP[id]?.back && !REGION_MAP[id]?.front) || st.regions.some((id) => ['upper_back', 'lower_back', 'r_flank', 'l_flank'].includes(id));

  const qaRows = (encounter?.st.qa ?? [])
    .map((q, i) => `<tr><td class="c">${i + 1}</td><td class="c">${formatClock(q.t)}</td><td>${esc(q.q)}</td><td>${esc(q.a || '(không trả lời)')}</td></tr>`)
    .join('');

  const audioRows = input.audios
    .map(
      (a, i) => `<div class="aud"><p><b>${i + 1}. ${esc(a.label)}</b>${a.durationSec ? ` · thời lượng ${formatClock(a.durationSec)}` : ''}${a.mime ? ` · ${esc(a.mime.split(';')[0])}` : ''}</p>
${a.transcript ? `<p class="tr">Lời nói (nhận dạng tự động): “${esc(a.transcript)}”</p>` : ''}
${a.dataUrl ? `<audio controls preload="metadata" src="${a.dataUrl}"></audio>` : '<p class="muted">(Tệp ghi âm lưu riêng trên thiết bị.)</p>'}</div>`
    )
    .join('');

  const dd = (n: number) => String(n).padStart(2, '0');
  const dateLine = `${esc(form.place || '……………')}, ngày ${dd(now.getDate())} tháng ${dd(now.getMonth() + 1)} năm ${now.getFullYear()}`;

  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bệnh án ${esc(d.name || recordNo)}</title>
<style>
@page{size:A4 portrait;margin:20mm 15mm 20mm 30mm}
*{box-sizing:border-box}
html{background:#e9eef2}
body{margin:0;font-family:'Times New Roman',Times,serif;font-size:13pt;line-height:1.45;color:#000}
.sheet{width:210mm;min-height:297mm;margin:16px auto;background:#fff;padding:20mm 15mm 20mm 30mm;box-shadow:0 8px 30px rgba(0,0,0,.18)}
.hdr{display:grid;grid-template-columns:44% 56%;text-align:center;font-size:12pt}
.hdr .org{display:flex;gap:8px;align-items:center;justify-content:center}
.hdr .org img{width:44px;height:44px}
.hdr b{display:block}
.hdr .rule{width:38%;margin:2px auto 0;border-top:1px solid #000}
.hdr .rule.wide{width:60%}
.hdr .no{margin-top:6px}
h1{font-size:16pt;text-align:center;margin:18px 0 2px;letter-spacing:.5px}
.sub{text-align:center;font-style:italic;margin:0 0 6px}
.note{border:1px solid #000;padding:4px 8px;font-size:11pt;font-style:italic;margin:8px 0 4px}
h2{font-size:13pt;margin:14px 0 4px;text-transform:uppercase}
h3{font-size:13pt;margin:10px 0 2px}
p{margin:3px 0;text-align:justify}
.row{display:flex;flex-wrap:wrap;column-gap:18px}
.row > span{white-space:nowrap}
.v{font-weight:700}
.blank{display:inline-block;border-bottom:1px dotted #000;vertical-align:bottom;height:1.1em}
.blank.sm{width:22mm}.blank.md{width:45mm}.blank.lg{width:95mm}.blank.full{width:100%}
.lines{border-bottom:1px dotted #000;height:1.45em}
table{width:100%;border-collapse:collapse;margin:4px 0}
th,td{border:1px solid #000;padding:3px 5px;vertical-align:top;font-size:12pt}
th{background:#f0f0f0;font-weight:700;text-align:center}
td.c{text-align:center;white-space:nowrap}
.flag{font-weight:700;color:#b00000}
.ai{font-size:11pt;font-style:italic}
.dgs{display:flex;gap:18px;align-items:flex-start;margin:6px 0}
.dg{margin:0;text-align:center}
.dg svg{width:30mm;height:80mm}
.dg figcaption{font-size:11pt;font-style:italic}
.sil ellipse,.sil rect,.sil path{fill:#f4f4f4;stroke:#555;stroke-width:.5;vector-effect:non-scaling-stroke}
.dot circle{fill:#c00000;stroke:#fff;stroke-width:.35}
.dot text{font:bold 2.3px Arial,sans-serif;fill:#fff;text-anchor:middle}
.dg text.side{font:bold 3px Arial,sans-serif;fill:#333}
.rad{stroke:#1b3f8f;stroke-width:.45;stroke-dasharray:1.2 .8}
.legend{flex:1;font-size:12pt}
.legend ol{margin:2px 0 6px 18px;padding:0}
.sign{display:grid;grid-template-columns:1fr 1fr;text-align:center;margin-top:14px;break-inside:avoid}
.sign .when{grid-column:2;font-style:italic;margin-bottom:2px}
.sign .who{min-height:30mm}
.box{border:1px solid #000;min-height:22mm;padding:4px 8px;margin-top:4px}
.aud{margin:6px 0}
.aud audio{width:100%}
.tr{font-style:italic}
.muted{color:#444;font-size:11pt}
.pb{break-before:page}
.foot{margin-top:10px;border-top:1px solid #999;padding-top:4px;font-size:10pt;color:#333;text-align:center}
@media screen and (max-width:600px){.sheet{width:auto;min-height:0;margin:0;padding:14px}}
@media print{html{background:#fff}.sheet{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}audio{display:none}tr,.aud,.dgs{break-inside:avoid}h2,h3{break-after:avoid}}
</style></head><body><div class="sheet">

<div class="hdr">
  <div><div class="org">${input.logoDataUrl ? `<img src="${input.logoDataUrl}" alt="">` : ''}<div><span>TRƯỜNG ĐẠI HỌC Y DƯỢC CẦN THƠ</span><b>${esc(form.department || 'KHOA Y')}</b></div></div><div class="rule"></div>
  <div class="no">Số: ${esc(recordNo)}</div></div>
  <div><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><b>Độc lập - Tự do - Hạnh phúc</b><div class="rule wide"></div></div>
</div>

<h1>BỆNH ÁN HỎI BỆNH – TIẾP XÚC NGƯỜI BỆNH</h1>
<p class="sub">(Dùng trong đào tạo kỹ năng giao tiếp và hỏi bệnh – MediBridge 3D)</p>
<p class="note">Bệnh án học tập/mô phỏng. Phần gợi ý chẩn đoán do hệ thống luật lâm sàng tạo tự động từ lời kể, không thay thế thăm khám, cận lâm sàng và quyết định của bác sĩ. Tài liệu có thông tin cá nhân — lưu trữ, chia sẻ theo quy định bảo mật của nhà trường và cơ sở y tế.</p>

<h2>A. Phần hành chính</h2>
<div class="row"><span>1. Họ và tên (in hoa): ${fillIn(d.name ? d.name.toLocaleUpperCase('vi') : '', 'lg')}</span></div>
<div class="row"><span>2. Tuổi: ${fillIn(d.age, 'sm')}</span><span>Năm sinh: ${fillIn(birthYear, 'sm')}</span><span>3. Giới: ${fillIn(sexVi, 'sm')}</span></div>
<div class="row"><span>4. Nghề nghiệp: ${fillIn(form.occupation)}</span><span>5. Dân tộc: ${fillIn(form.ethnicity, 'sm')}</span></div>
<div class="row"><span>6. Nơi cư trú (tỉnh/thành): ${fillIn(form.area, 'lg')}</span></div>
<div class="row"><span>7. Ngày giờ khám: <b class="v">${esc(started.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }))}</b></span>${encounter ? `<span>Thời lượng hỏi bệnh: <b class="v">${formatClock(encounter.durationSec)}</b></span>` : ''}</div>
<div class="row"><span>8. Người cung cấp thông tin: <b class="v">${esc(informant)}</b></span></div>
<div class="row"><span>9. Người làm bệnh án: ${fillIn(form.examiner)}</span><span>MSSV/Lớp: ${fillIn(form.studentId, 'sm')}</span></div>

<h2>B. Phần chuyên môn</h2>
<h3>I. Lý do đến khám</h3>
<p>${chief ? esc(chief.charAt(0).toUpperCase() + chief.slice(1)) : '<span class="blank lg"></span>'}</p>

<h3>II. Bệnh sử</h3>
<p>${st.chiefText ? `Theo lời kể của người bệnh: “${esc(st.chiefText)}”. ` : ''}${onset ? `Bệnh khởi phát ${esc(lower(onset))}. ` : ''}${encounter?.st.qa.length ? 'Chi tiết hỏi bệnh xem Phụ lục 1.' : ''}</p>
<table><thead><tr><th style="width:34%">Đặc điểm triệu chứng đau</th><th>Ghi nhận</th></tr></thead><tbody>
<tr><td>Vị trí đau (xem sơ đồ)</td><td>${siteList.length ? esc(siteList.join('; ')) : '—'}</td></tr>
<tr><td>Hướng lan</td><td>${esc([...spreadList, ...has(['radiate_groin', 'radiate_arm_jaw', 'radiate_back', 'radiate_r_shoulder', 'migrate_rlq']).filter(() => !spreadList.length), p.radiationText].filter(Boolean).join('; ') || '—')}</td></tr>
<tr><td>Hoàn cảnh / thời gian khởi phát</td><td>${esc([onset, st.findings.onset_sudden === true && !/đột ngột/i.test(onset) ? 'khởi phát đột ngột' : '', st.findings.onset_sudden === false && !/từ từ/i.test(onset) ? 'khởi phát từ từ' : '', st.findings.chronic ? 'kéo dài nhiều tuần' : '', ...has(['heavy_lifting', 'trauma'])].filter(Boolean).join('; ') || '—')}</td></tr>
<tr><td>Tính chất</td><td>${esc([quality, ...has(['char_colicky', 'char_pressure', 'char_burning', 'char_sharp', 'char_throbbing'])].filter(Boolean).join(', ') || '—')}</td></tr>
<tr><td>Mức độ (thang NRS 0–10)</td><td>${st.nrs !== null ? `<b>${st.nrs}/10</b>` : '—'}</td></tr>
<tr><td>Thời gian mỗi cơn / diễn tiến</td><td>${esc([duration, progression].filter(Boolean).join('; ') || '—')}</td></tr>
<tr><td>Yếu tố tăng đau</td><td>${esc([...agg, ...has(['worse_lying', 'worse_movement', 'worse_breath', 'after_meal', 'after_fatty_meal', 'exertional'])].join(', ') || '—')}</td></tr>
<tr><td>Yếu tố giảm đau</td><td>${esc([...rel, ...has(['relief_food', 'rest_relief'])].join(', ') || '—')}</td></tr>
<tr><td>Triệu chứng kèm theo</td><td>${esc([...symptomsPos.map((id) => FEATURES[id].vi), ...sessionSymptoms].filter((v, i, a) => a.indexOf(v) === i).join(', ') || '—')}</td></tr>
</tbody></table>

<div class="dgs">
  ${showFront ? diagram('front', st.regions, st.radiation, numberOf) : ''}
  ${showBack ? diagram('back', st.regions, st.radiation, numberOf) : ''}
  <div class="legend"><b>Sơ đồ vị trí đau</b> <span class="muted">(P/T: phải/trái theo người bệnh)</span>
  ${siteList.length ? `<ol>${st.regions.map((id) => `<li>${esc(REGION_MAP[id]?.vi ?? id)}</li>`).join('')}</ol>` : '<p class="muted">Chưa đánh dấu vị trí.</p>'}
  ${spreadList.length ? `<p>- - → Hướng lan: ${esc(spreadList.join('; '))}</p>` : ''}
  ${input.voiceNotes.length ? `<p class="muted">Vị trí do người bệnh tự mô tả bằng lời nói tại bản đồ cơ thể (${input.voiceNotes.length} lượt, xem Phụ lục 2).</p>` : ''}</div>
</div>

<h3>III. Tiền sử</h3>
<p><b>1. Bản thân:</b> ${riskPos.length ? esc(riskPos.map((id) => FEATURES[id].vi).join(', ')) + '. ' : ''}${riskNeg.length ? `Không: ${esc(riskNeg.map((id) => lower(FEATURES[id].vi)).join(', '))}. ` : ''}${form.personalHistory ? multiline(form.personalHistory) : riskPos.length || riskNeg.length ? '' : '<span class="blank lg"></span>'}</p>
${bank(['pmh', 'surgery']).length ? `<p class="muted">Khai thác qua bộ câu hỏi: ${bank(['pmh', 'surgery']).join('; ')}</p>` : ''}
<p><b>Thuốc đang dùng:</b> ${form.medications ? multiline(form.medications) : '<span class="blank lg"></span>'}${bank(['medications']).length ? ` <span class="muted">(${bank(['medications']).join('; ')})</span>` : ''}</p>
<p><b>Dị ứng:</b> ${form.allergies ? multiline(form.allergies) : '<span class="blank lg"></span>'}${bank(['allergies']).length ? ` <span class="muted">(${bank(['allergies']).join('; ')})</span>` : ''}</p>
<p><b>2. Gia đình:</b> ${form.familyHistory ? multiline(form.familyHistory) : '<span class="blank lg"></span>'}${bank(['family_social']).length ? ` <span class="muted">(${bank(['family_social']).join('; ')})</span>` : ''}</p>

<h3>IV. Lược qua các cơ quan</h3>
<p><b>Có:</b> ${esc(pos.map((id) => FEATURES[id].vi).join(', ') || '—')}</p>
<p><b>Không:</b> ${esc(neg.map((id) => FEATURES[id].vi).join(', ') || '—')}</p>

<h3>V. Khám lâm sàng</h3>
<p><b>1. Sinh hiệu:</b></p>
<div class="row"><span>Mạch: ${fillIn(form.pulse, 'sm')} lần/phút</span><span>Nhiệt độ: ${fillIn(form.temp, 'sm')} °C</span><span>Huyết áp: ${fillIn(form.bp, 'sm')} mmHg</span></div>
<div class="row"><span>Nhịp thở: ${fillIn(form.rr, 'sm')} lần/phút</span><span>SpO₂: ${fillIn(form.spo2, 'sm')} %</span><span>Cân nặng: ${fillIn(form.weight, 'sm')} kg</span><span>Chiều cao: ${fillIn(form.height, 'sm')} cm</span></div>
<p><b>2. Khám toàn thân:</b> ${form.examGeneral ? multiline(form.examGeneral) : ''}</p>${form.examGeneral ? '' : '<div class="lines"></div><div class="lines"></div>'}
<p><b>3. Khám các cơ quan:</b> ${form.examSystems ? multiline(form.examSystems) : ''}</p>${form.examSystems ? '' : '<div class="lines"></div><div class="lines"></div><div class="lines"></div>'}

<h3>VI. Tóm tắt bệnh án</h3>
<p>${esc(summary)}</p>

<h3>VII. Chẩn đoán</h3>
<p><b>Chẩn đoán sơ bộ:</b> ${form.diagnosisOverride ? `<b class="v">${esc(form.diagnosisOverride)}</b>` : lead ? `${esc(lead.vi)} <span class="muted">(ICD-10 ${esc(lead.icd)} – gợi ý của hệ thống)</span>` : '<span class="blank lg"></span>'}</p>
<p><b>Chẩn đoán phân biệt</b> <span class="ai">(hệ thống gợi ý, độ tin cậy ${conf}; ${pct(ranking.otherP)} dành cho nguyên nhân khác/chưa đủ dữ kiện)</span>:</p>
<table><thead><tr><th style="width:6%">TT</th><th>Bệnh lý (ICD-10)</th><th style="width:11%">Phù hợp</th><th style="width:30%">Dữ kiện ủng hộ</th><th style="width:22%">Dữ kiện chống lại</th></tr></thead><tbody>
${top
  .map(
    (x, i) => `<tr><td class="c">${i + 1}</td><td>${esc(x.vi)} (${esc(x.icd)})${x.redFlag && x.p >= 0.05 ? ' <span class="flag">[cần loại trừ]</span>' : ''}</td><td class="c">${pct(x.p)}</td><td>${esc(x.support.slice(0, 4).map((e) => e.label).join('; ') || '—')}</td><td>${esc(x.against.slice(0, 3).map((e) => e.label).join('; ') || '—')}</td></tr>`
  )
  .join('')}
</tbody></table>
${redFlags.length ? `<p class="flag">Lưu ý: ${esc(redFlags.map((x) => x.vi).join('; '))} là bệnh lý nguy hiểm cần loại trừ — báo bác sĩ/giảng viên ngay.</p>` : ''}

<h3>VIII. Đề nghị cận lâm sàng</h3>
<ol>${top.slice(0, 3).map((x) => `<li><i>${esc(x.vi)}:</i> ${esc(x.workupVi)}</li>`).join('')}</ol>

<h3>IX. Hướng xử trí ban đầu – Tiên lượng</h3>
<p><b>Hướng xử trí:</b> ${form.plan ? multiline(form.plan) : ''}</p>${form.plan ? '' : '<div class="lines"></div><div class="lines"></div>'}
<p><b>Tiên lượng:</b> ${form.prognosis ? multiline(form.prognosis) : '<span class="blank lg"></span>'}</p>

<h3>X. Nội dung cần khai thác thêm</h3>
${suggestions.length ? `<ol>${suggestions.map((q) => `<li>${esc(q.vi)}${q.whyVi ? ` <span class="muted">– ${esc(q.whyVi)}</span>` : ''}</li>`).join('')}</ol>` : '<p>Đã khai thác đủ các nội dung chính.</p>'}
${encounter?.note ? `<p><b>Ghi chú của người khám:</b> ${multiline(encounter.note)}</p>` : ''}

<div class="sign">
  <div class="when"></div><div class="when">${dateLine}</div>
  <div class="who"><b>GIẢNG VIÊN HƯỚNG DẪN</b><br><i>(Ký, ghi rõ họ tên)</i><br><br><br><br>${esc(form.supervisor)}</div>
  <div class="who"><b>NGƯỜI LÀM BỆNH ÁN</b><br><i>(Ký, ghi rõ họ tên)</i><br><br><br><br>${esc(form.examiner)}</div>
</div>
<p><b>Nhận xét của giảng viên:</b></p>
<div class="box">${form.teacherComment ? multiline(form.teacherComment) : ''}</div>

${qaRows ? `<div class="pb"></div><h2>Phụ lục 1. Biên bản hỏi bệnh (theo mốc thời gian ghi âm)</h2>
<table><thead><tr><th style="width:6%">TT</th><th style="width:10%">Thời điểm</th><th>Câu hỏi của người khám</th><th>Trả lời của người bệnh</th></tr></thead><tbody>${qaRows}</tbody></table>` : ''}
${audioRows || input.voiceNotes.length ? `<h2>Phụ lục ${qaRows ? 2 : 1}. Ghi âm và lời mô tả của người bệnh</h2>${audioRows}` : ''}

<p class="foot">MediBridge 3D · Trường Đại học Y Dược Cần Thơ · Lập lúc ${esc(now.toLocaleString('vi-VN'))} · Xử lý trên thiết bị; nhận dạng giọng nói qua dịch vụ của trình duyệt khi có sự đồng ý.</p>
</div></body></html>`;
}

export function recordFileStem(name: string, id: string): string {
  const base = (name || id)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `BenhAn_${base || id}_${new Date().toISOString().slice(0, 10)}`;
}

export const REGION_COUNT = BODY_REGIONS.length;
