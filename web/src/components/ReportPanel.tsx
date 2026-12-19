/* Separate "Báo cáo" tab: fill in the parts the system cannot know
   (administrative details, vital signs, examination, plan), preview the
   standard A4 bệnh án live, then download (HTML with audio) or print / PDF. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ClinicalSession, Language } from '../types/clinical';
import { blobToDataUrl, formatClock } from '../services/recorder';
import { downloadBlob } from '../utils/encounterReport';
import {
  buildMedicalRecordHtml,
  mergedState,
  recordFileStem,
  type ReportAudio,
  type ReportForm,
} from '../utils/medicalRecordReport';
import { rankDiseases } from '../utils/clinicalReasoner';
import type { EncounterSnapshot } from './EncounterPanel';
import type { BodyVoiceClip } from './BodyVoicePanel';
import './report.css';

interface Props {
  session: ClinicalSession;
  lang: Language;
  encounter: EncounterSnapshot | null;
  clips: BodyVoiceClip[];
  form: ReportForm;
  onFormChange: (f: ReportForm) => void;
  onGoTo: (tab: 'pain' | 'encounter') => void;
}

type Field = { key: keyof ReportForm; vi: string; en: string; area?: boolean; ph?: string; short?: boolean };

const SECTIONS: Array<{ vi: string; en: string; fields: Field[] }> = [
  {
    vi: 'Người làm bệnh án',
    en: 'Author',
    fields: [
      { key: 'examiner', vi: 'Họ tên người làm bệnh án', en: 'Author name' },
      { key: 'studentId', vi: 'MSSV / Lớp', en: 'Student ID / class', short: true },
      { key: 'supervisor', vi: 'Giảng viên hướng dẫn', en: 'Supervisor' },
      { key: 'department', vi: 'Khoa / Bộ môn', en: 'Department', ph: 'VD: Bộ môn Nội' },
      { key: 'place', vi: 'Địa danh (ghi ngày tháng)', en: 'Place', short: true },
    ],
  },
  {
    vi: 'A. Hành chính (bổ sung)',
    en: 'A. Administrative',
    fields: [
      { key: 'occupation', vi: 'Nghề nghiệp', en: 'Occupation' },
      { key: 'ethnicity', vi: 'Dân tộc', en: 'Ethnicity', short: true },
      { key: 'area', vi: 'Nơi cư trú (chỉ ghi tỉnh/thành)', en: 'Province / city only' },
    ],
  },
  {
    vi: 'III. Tiền sử',
    en: 'III. History',
    fields: [
      { key: 'personalHistory', vi: 'Bản thân (bệnh đã mắc, phẫu thuật…)', en: 'Personal history', area: true },
      { key: 'medications', vi: 'Thuốc đang dùng', en: 'Current medicines', area: true },
      { key: 'allergies', vi: 'Dị ứng', en: 'Allergies' },
      { key: 'familyHistory', vi: 'Gia đình', en: 'Family history', area: true },
    ],
  },
  {
    vi: 'V. Khám lâm sàng',
    en: 'V. Examination',
    fields: [
      { key: 'pulse', vi: 'Mạch (l/ph)', en: 'Pulse', short: true },
      { key: 'temp', vi: 'Nhiệt độ (°C)', en: 'Temp', short: true },
      { key: 'bp', vi: 'Huyết áp (mmHg)', en: 'BP', short: true, ph: '120/80' },
      { key: 'rr', vi: 'Nhịp thở (l/ph)', en: 'RR', short: true },
      { key: 'spo2', vi: 'SpO₂ (%)', en: 'SpO₂', short: true },
      { key: 'weight', vi: 'Cân nặng (kg)', en: 'Weight', short: true },
      { key: 'height', vi: 'Chiều cao (cm)', en: 'Height', short: true },
      { key: 'examGeneral', vi: 'Khám toàn thân', en: 'General examination', area: true },
      { key: 'examSystems', vi: 'Khám các cơ quan', en: 'Systems examination', area: true },
    ],
  },
  {
    vi: 'VII–IX. Chẩn đoán & xử trí',
    en: 'Diagnosis & plan',
    fields: [
      { key: 'diagnosisOverride', vi: 'Chẩn đoán sơ bộ của sinh viên (để trống = dùng gợi ý AI)', en: 'Working diagnosis (blank = AI suggestion)' },
      { key: 'plan', vi: 'Hướng xử trí ban đầu', en: 'Initial plan', area: true },
      { key: 'prognosis', vi: 'Tiên lượng', en: 'Prognosis' },
      { key: 'teacherComment', vi: 'Nhận xét của giảng viên', en: 'Supervisor comment', area: true },
    ],
  },
];

export function ReportPanel({ session, lang, encounter, clips, form, onFormChange, onGoTo }: Props) {
  const vi = lang === 'vi';
  const [logo, setLogo] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let alive = true;
    fetch('/assets/ctump-logo.png')
      .then((r) => r.blob())
      .then(blobToDataUrl)
      .then((u) => alive && setLogo(u))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // prefill the author from the encounter
  useEffect(() => {
    if (encounter?.examiner && !form.examiner) onFormChange({ ...form, examiner: encounter.examiner });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounter?.examiner]);

  const reportEncounter = encounter
    ? { st: encounter.st, startedAt: encounter.startedAt, durationSec: encounter.durationSec, encounterId: encounter.encounterId, note: encounter.note }
    : null;
  const merged = useMemo(() => mergedState(session, reportEncounter), [session, encounter]); // eslint-disable-line react-hooks/exhaustive-deps
  const lead = useMemo(() => rankDiseases(merged, 'vi').list[0], [merged]);

  const audioMeta = (): ReportAudio[] => [
    ...(encounter?.audio ? [{ label: 'Ghi âm buổi hỏi bệnh (Khám AI)', mime: encounter.audio.mime, durationSec: encounter.durationSec }] : []),
    ...clips
      .filter((c) => c.blob || c.text)
      .map((c, i) => ({ label: `Người bệnh mô tả tại bản đồ cơ thể – lượt ${i + 1}`, mime: c.mime, durationSec: c.durationSec, transcript: c.text })),
  ];

  const build = (audios: ReportAudio[]) =>
    buildMedicalRecordHtml({
      session,
      encounter: reportEncounter,
      form,
      audios,
      voiceNotes: clips.map((c) => ({ at: c.at, text: c.text })),
      logoDataUrl: logo,
    });

  // live preview (debounced, without embedded audio)
  useEffect(() => {
    const t = window.setTimeout(() => setPreview(build(audioMeta())), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, encounter, clips, form, logo]);

  async function downloadHtml() {
    setBusy(true);
    try {
      const audios = audioMeta();
      let k = 0;
      if (encounter?.audio && encounter.audio.blob.size < 25e6) audios[k].dataUrl = await blobToDataUrl(encounter.audio.blob);
      if (encounter?.audio) k++;
      for (const c of clips.filter((x) => x.blob || x.text)) {
        if (c.blob && c.blob.size < 10e6) audios[k].dataUrl = await blobToDataUrl(c.blob);
        k++;
      }
      const html = build(audios);
      downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${recordFileStem(merged.demo.name, encounter?.encounterId ?? 'MB')}.html`);
    } finally {
      setBusy(false);
    }
  }

  // shrink the A4 sheet to the preview width (the printed page is unaffected)
  function fitPreview() {
    const f = frameRef.current;
    const doc = f?.contentDocument;
    if (!f || !doc?.documentElement) return;
    const scale = Math.min(1, (f.clientWidth - 8) / 830);
    (doc.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = String(scale);
  }
  useEffect(() => {
    window.addEventListener('resize', fitPreview);
    return () => window.removeEventListener('resize', fitPreview);
  }, []);

  function printPdf() {
    const w = frameRef.current?.contentWindow;
    const doc = frameRef.current?.contentDocument;
    if (w && doc) {
      (doc.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = '1';
      w.focus();
      w.print(); // blocks until the print dialog closes
      fitPreview();
    }
  }

  const set = (key: keyof ReportForm, v: string) => onFormChange({ ...form, [key]: v });
  const d = merged.demo;
  const filled = [d.name, d.age !== null, d.sex, merged.regions.length, form.examiner, form.pulse || form.bp, form.examSystems, form.plan].filter(Boolean).length;

  return (
    <section className="rp" aria-labelledby="rpTitle">
      <div className="rp-head">
        <div>
          <p className="hero-eyebrow">{vi ? 'Báo cáo riêng · mẫu bệnh án chuẩn' : 'Standalone report · standard medical record'}</p>
          <h2 id="rpTitle">{vi ? 'Bệnh án hỏi bệnh – tiếp xúc người bệnh' : 'History-taking medical record'}</h2>
          <p className="rp-sub">
            {vi
              ? 'Tự tổng hợp từ Cơ thể 3D, Triệu chứng, Hỏi bệnh và Khám AI. Bổ sung phần hệ thống không biết (sinh hiệu, khám, xử trí) rồi tải về hoặc in PDF. Trình bày khổ A4, Times New Roman 13, lề theo Nghị định 30/2020/NĐ-CP.'
              : 'Compiled from the body map, symptoms, phrases and the AI exam. Add vital signs, examination and plan, then download or print.'}
          </p>
        </div>
        <div className="rp-actions">
          <button type="button" className="primary-btn" onClick={downloadHtml} disabled={busy}>
            ⬇ {busy ? (vi ? 'Đang đóng gói…' : 'Packing…') : vi ? 'Tải bệnh án (kèm ghi âm)' : 'Download (with audio)'}
          </button>
          <button type="button" className="secondary-btn" onClick={printPdf}>🖨 {vi ? 'In / Lưu PDF' : 'Print / PDF'}</button>
        </div>
      </div>

      <div className="rp-sources">
        <span data-ok={Boolean(encounter)}>
          {encounter ? '✓' : '○'} {vi ? 'Khám AI' : 'AI exam'}
          {encounter ? ` · ${encounter.st.qa.length} ${vi ? 'lượt hỏi' : 'turns'} · ${formatClock(encounter.durationSec)}` : ''}
          {!encounter && (
            <button type="button" className="link-btn" onClick={() => onGoTo('encounter')}>{vi ? 'bắt đầu' : 'start'}</button>
          )}
        </span>
        <span data-ok={merged.regions.length > 0}>
          {merged.regions.length ? '✓' : '○'} {vi ? `Vị trí đau: ${merged.regions.length}` : `Pain sites: ${merged.regions.length}`}
          {!merged.regions.length && (
            <button type="button" className="link-btn" onClick={() => onGoTo('pain')}>{vi ? 'đánh dấu' : 'mark'}</button>
          )}
        </span>
        <span data-ok={clips.length > 0}>{clips.length ? '✓' : '○'} {vi ? `Ghi âm tại bản đồ: ${clips.length}` : `Body-map recordings: ${clips.length}`}</span>
        <span data-ok={merged.nrs !== null}>{merged.nrs !== null ? '✓' : '○'} NRS {merged.nrs ?? '—'}</span>
        <span data-ok={Boolean(lead)}>🧠 {lead ? `${vi ? lead.vi : lead.en} (${Math.round(lead.p * 100)}%)` : '—'}</span>
        <span className="rp-progress">{vi ? 'Hoàn thiện' : 'Complete'} {Math.round((filled / 8) * 100)}%</span>
      </div>

      <div className="rp-grid">
        <form className="rp-form" onSubmit={(e) => e.preventDefault()} aria-label={vi ? 'Thông tin bổ sung cho bệnh án' : 'Report details'}>
          <div className="rp-auto">
            <b>{vi ? 'Tự động từ hệ thống' : 'From the system'}</b>
            <span>{vi ? 'Họ tên' : 'Name'}: <i>{d.name || '—'}</i></span>
            <span>{vi ? 'Tuổi' : 'Age'}: <i>{d.age ?? '—'}</i></span>
            <span>{vi ? 'Giới' : 'Sex'}: <i>{d.sex === 'female' ? 'Nữ' : d.sex === 'male' ? 'Nam' : '—'}</i></span>
            <small>{vi ? 'Sửa họ tên/tuổi/giới trong tab Khám AI.' : 'Edit name/age/sex in the AI exam tab.'}</small>
          </div>
          {SECTIONS.map((s, si) => (
            <details key={s.vi} open={si < 2 || si === 3}>
              <summary>{vi ? s.vi : s.en}</summary>
              <div className="rp-fields">
                {s.fields.map((f) => (
                  <label key={f.key} className={f.area ? 'wide' : f.short ? 'short' : ''}>
                    <span>{vi ? f.vi : f.en}</span>
                    {f.area ? (
                      <textarea rows={3} maxLength={1500} value={form[f.key]} placeholder={f.ph} onChange={(e) => set(f.key, e.target.value)} />
                    ) : (
                      <input value={form[f.key]} maxLength={160} placeholder={f.ph} onChange={(e) => set(f.key, e.target.value)} />
                    )}
                  </label>
                ))}
              </div>
            </details>
          ))}
          <p className="rp-privacy">
            🔒 {vi ? 'Không nhập CCCD, số điện thoại, địa chỉ chi tiết. Dữ liệu chỉ nằm trong trình duyệt và mất khi tải lại trang.' : 'No ID numbers, phone numbers or street addresses. Data stays in this browser tab.'}
          </p>
        </form>

        <div className="rp-preview">
          <div className="rp-preview-bar">
            <span>{vi ? 'Xem trước (A4)' : 'Preview (A4)'}</span>
            <small>{vi ? 'Ghi âm được nhúng khi tải về' : 'Audio is embedded on download'}</small>
          </div>
          <iframe ref={frameRef} title={vi ? 'Xem trước bệnh án' : 'Report preview'} srcDoc={preview} sandbox="allow-same-origin allow-modals" onLoad={fitPreview} />
        </div>
      </div>
    </section>
  );
}
