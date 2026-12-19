/* Builds a standalone, printable (A4) encounter report as one HTML file.
   The audio recording can be embedded (data URL) so the single file plays
   offline. All user/patient text is HTML-escaped. */
import { formatClock } from '../services/recorder';
import {
  FEATURE_IDS,
  FEATURES,
  presentingNarrative,
  type EncounterState,
  type QuestionSpec,
  type Ranking,
} from './clinicalReasoner';

export interface ReportInput {
  st: EncounterState;
  ranking: Ranking;
  suggestions: QuestionSpec[];
  examiner: string;
  startedAt: Date;
  durationSec: number;
  painSites: string[];
  logoDataUrl?: string;
  audioDataUrl?: string;
  audioMime?: string;
  studentNote?: string;
  encounterId: string;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function pct(p: number) {
  return `${Math.round(p * 100)}%`;
}

export function buildEncounterReportHtml(r: ReportInput): string {
  const { st, ranking } = r;
  const d = st.demo;
  const top = ranking.list.slice(0, 5);
  const pos = FEATURE_IDS.filter((id) => st.findings[id] === true);
  const neg = FEATURE_IDS.filter((id) => st.findings[id] === false);
  const redFlags = top.filter((x) => x.redFlag && x.p >= 0.1);
  const dateStr = r.startedAt.toLocaleString('vi-VN', { dateStyle: 'full', timeStyle: 'short' });
  const sexVi = d.sex === 'female' ? 'Nữ' : d.sex === 'male' ? 'Nam' : '—';
  const conf = { low: 'Thấp — cần hỏi thêm', moderate: 'Trung bình', high: 'Khá cao' }[ranking.confidence];

  const dxRows = top
    .map(
      (x, i) => `<tr${i === 0 ? ' class="lead"' : ''}>
  <td>${i + 1}</td>
  <td><b>${esc(x.vi)}</b><br><span class="en">${esc(x.en)} · ICD-10 ${esc(x.icd)}</span>${x.redFlag && x.p >= 0.05 ? ' <span class="flag">Cần loại trừ</span>' : ''}</td>
  <td class="num"><div class="bar"><i style="width:${Math.round(x.p * 100)}%"></i></div>${pct(x.p)}</td>
  <td>${x.support.slice(0, 4).map((e) => `<span class="ev pos">${esc(e.label)}</span>`).join(' ') || '—'}</td>
  <td>${x.against.slice(0, 3).map((e) => `<span class="ev neg">${esc(e.label)}</span>`).join(' ') || '—'}</td>
</tr>`
    )
    .join('');

  const qaRows = st.qa
    .map(
      (q) => `<tr><td class="t">${formatClock(q.t)}</td><td><div class="q">🩺 ${esc(q.q)}</div><div class="a">🧑 ${esc(q.a || '(không trả lời)')}</div></td></tr>`
    )
    .join('');

  const audio = r.audioDataUrl
    ? `<section class="no-print-hint"><h2>Bản ghi âm buổi khám</h2><audio controls preload="metadata" src="${r.audioDataUrl}"></audio>
<p class="muted">Thời lượng ${formatClock(r.durationSec)} · ${esc(r.audioMime ?? 'audio')} · ghi trên thiết bị, không tải lên máy chủ.</p></section>`
    : '';

  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Báo cáo khám — ${esc(d.name || r.encounterId)}</title>
<style>
@page{size:A4;margin:14mm 13mm}
*{box-sizing:border-box}
body{font-family:'Be Vietnam Pro','Segoe UI',Arial,sans-serif;color:#0b2236;margin:0;background:#eef3f6;font-size:13.5px;line-height:1.5}
.page{max-width:900px;margin:24px auto;background:#fff;padding:30px 36px;border-radius:14px;box-shadow:0 10px 40px -20px #0b223666}
header{display:flex;gap:16px;align-items:center;border-bottom:3px solid #1b3f8f;padding-bottom:12px}
header img{width:70px;height:70px}
header .org{flex:1}
header .org small{display:block;color:#1b3f8f;font-weight:700;letter-spacing:.04em;text-transform:uppercase;font-size:11.5px}
header h1{margin:2px 0 0;font-size:20px;letter-spacing:-.01em}
header .meta{text-align:right;font-size:12px;color:#557083}
.banner{margin:12px 0;padding:8px 12px;border-radius:8px;background:#fff7e6;border:1px solid #ebd3a1;color:#6e4a11;font-size:12px}
h2{font-size:14.5px;margin:20px 0 8px;padding-bottom:4px;border-bottom:1px solid #d9e6ec;color:#1b3f8f;text-transform:uppercase;letter-spacing:.03em}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.cell{border:1px solid #d9e6ec;border-radius:8px;padding:6px 10px}
.cell span{display:block;font-size:11px;color:#557083}
.cell b{font-size:14px}
.cell.wide{grid-column:span 2}
table{width:100%;border-collapse:collapse}
th,td{border-bottom:1px solid #e3edf1;padding:7px 6px;text-align:left;vertical-align:top}
th{font-size:11.5px;color:#557083;text-transform:uppercase;letter-spacing:.04em;background:#f6fafc}
tr.lead td{background:#f1fbf9}
.en{color:#557083;font-size:11.5px}
.num{white-space:nowrap;width:120px}
.bar{height:6px;background:#e7eff3;border-radius:9px;overflow:hidden;margin-bottom:3px}
.bar i{display:block;height:100%;background:linear-gradient(90deg,#12b3a3,#0a5f80)}
.ev{display:inline-block;font-size:11px;border-radius:99px;padding:1px 7px;margin:1px 0}
.ev.pos{background:#ddf6f1;color:#0a6b62}
.ev.neg{background:#fde8ec;color:#9b1c33}
.flag{display:inline-block;font-size:10.5px;font-weight:700;color:#fff;background:#c8102e;border-radius:4px;padding:0 6px}
.chips span{display:inline-block;margin:2px 4px 2px 0;padding:2px 9px;border-radius:99px;font-size:12px}
.chips .p{background:#e6f5f4;color:#065f63}.chips .n{background:#f2f4f6;color:#62788a}
.alert{border:1px solid #f3b4bf;background:#fff1f3;border-radius:8px;padding:8px 12px;color:#8a1328}
.t{width:58px;color:#557083;font-variant-numeric:tabular-nums}
.q{color:#0b2236}.a{color:#065f63;margin-top:2px}
.muted{color:#557083;font-size:12px}
audio{width:100%;margin-top:4px}
.sign{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:28px;text-align:center}
.sign div{min-height:80px}
footer{margin-top:20px;font-size:11px;color:#7a90a0;border-top:1px solid #e3edf1;padding-top:8px}
ol.sq li{margin:3px 0}
@media print{body{background:#fff}.page{box-shadow:none;margin:0;padding:0;max-width:none}.no-print-hint audio{display:none}tr{break-inside:avoid}h2{break-after:avoid}}
</style></head><body><div class="page">
<header>
  ${r.logoDataUrl ? `<img src="${r.logoDataUrl}" alt="CTUMP">` : ''}
  <div class="org"><small>Trường Đại học Y Dược Cần Thơ · MediBridge 3D</small><h1>BÁO CÁO TIẾP XÚC &amp; KHÁM NGƯỜI BỆNH</h1><span class="muted">Clinical encounter report (simulation / training)</span></div>
  <div class="meta">Mã phiên: <b>${esc(r.encounterId)}</b><br>${esc(dateStr)}<br>Thời lượng: ${formatClock(r.durationSec)}</div>
</header>
<div class="banner">⚠ Báo cáo phục vụ <b>đào tạo kỹ năng giao tiếp – hỏi bệnh</b>. Gợi ý chẩn đoán do hệ thống tạo tự động dựa trên lời kể, <b>không thay thế</b> thăm khám, cận lâm sàng và quyết định của bác sĩ. Tệp có thể chứa thông tin cá nhân — bảo quản theo quy định bảo mật của cơ sở.</div>

<h2>I. Hành chính</h2>
<div class="grid">
  <div class="cell wide"><span>Họ và tên người bệnh</span><b>${esc(d.name || '—')}</b></div>
  <div class="cell"><span>Tuổi</span><b>${d.age ?? '—'}</b></div>
  <div class="cell"><span>Giới</span><b>${sexVi}</b></div>
  <div class="cell wide"><span>Người thực hiện</span><b>${esc(r.examiner || '—')}</b></div>
  <div class="cell"><span>Mức đau (NRS)</span><b>${st.nrs !== null ? `${st.nrs}/10` : '—'}</b></div>
  <div class="cell"><span>Độ tin cậy gợi ý</span><b>${conf}</b></div>
</div>

<h2>II. Lý do đến khám &amp; bệnh sử</h2>
${st.chiefText ? `<p><b>Lời kể của người bệnh:</b> “${esc(st.chiefText)}”</p>` : ''}
<p>${esc(presentingNarrative(st, 'vi'))}</p>
${r.painSites.length ? `<p><b>Vị trí đánh dấu trên cơ thể 3D:</b> ${r.painSites.map(esc).join(', ')}</p>` : ''}
<div class="chips"><b>Triệu chứng dương tính:</b> ${pos.map((id) => `<span class="p">${esc(FEATURES[id].vi)}</span>`).join('') || '—'}</div>
<div class="chips"><b>Triệu chứng âm tính:</b> ${neg.map((id) => `<span class="n">${esc(FEATURES[id].vi)}</span>`).join('') || '—'}</div>

<h2>III. Gợi ý chẩn đoán phân biệt (AI hỗ trợ)</h2>
${redFlags.length ? `<p class="alert">🚩 <b>Dấu hiệu cần loại trừ khẩn:</b> ${redFlags.map((x) => esc(x.vi)).join('; ')}. Báo bác sĩ hướng dẫn / cấp cứu theo quy trình.</p>` : ''}
<table><thead><tr><th>#</th><th>Bệnh lý</th><th>Phù hợp</th><th>Ủng hộ</th><th>Chống lại</th></tr></thead><tbody>${dxRows}</tbody></table>
<p class="muted">Tỷ lệ là mức phù hợp tương đối giữa các khả năng (còn ${pct(ranking.otherP)} cho “nguyên nhân khác / chưa đủ dữ kiện”), tính từ ${ranking.known} dữ kiện đã thu thập.</p>

<h2>IV. Đề xuất thăm khám &amp; cận lâm sàng (tham khảo)</h2>
<ol>${top.slice(0, 3).map((x) => `<li><b>${esc(x.vi)}:</b> ${esc(x.workupVi)}</li>`).join('')}</ol>

<h2>V. Câu hỏi nên hỏi thêm</h2>
${r.suggestions.length ? `<ol class="sq">${r.suggestions.map((q) => `<li>${esc(q.vi)} <span class="muted">— ${esc(q.whyVi ?? '')}</span></li>`).join('')}</ol>` : '<p class="muted">Đã khai thác đủ các câu hỏi chính.</p>'}

<h2>VI. Diễn biến hội thoại (có mốc thời gian ghi âm)</h2>
<table><tbody>${qaRows || '<tr><td>—</td></tr>'}</tbody></table>
${audio}
${r.studentNote ? `<h2>VII. Ghi chú của người khám</h2><p>${esc(r.studentNote).replace(/\n/g, '<br>')}</p>` : ''}

<div class="sign"><div><b>Người thực hiện</b><br><span class="muted">(ký, ghi rõ họ tên)</span></div><div><b>Giảng viên hướng dẫn</b><br><span class="muted">(ký, ghi rõ họ tên)</span></div></div>
<footer>MediBridge 3D · Trường Đại học Y Dược Cần Thơ · Tạo lúc ${esc(new Date().toLocaleString('vi-VN'))} · Phiên chỉ xử lý trên thiết bị; giọng nói được nhận dạng bởi dịch vụ của trình duyệt khi người dùng đồng ý.</footer>
</div></body></html>`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function safeFileStem(name: string, id: string): string {
  const base = (name || id)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `BaoCaoKham_${base || id}_${new Date().toISOString().slice(0, 10)}`;
}
