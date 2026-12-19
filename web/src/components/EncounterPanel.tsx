import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { AnatomyLayer, BodyView, ClinicalSession, Language, PainMarker3D, RadiationPath } from '../types/clinical';
import { REGION_MAP } from '../data/anatomy';
import { formatClock } from '../services/recorder';
import { Anatomy3DViewer, type FocusZone, type RaycastHitPayload } from './Anatomy3DViewer';
import { focusZoneOf, isBackRegion } from '../utils/speechRegions';
import { FEATURE_IDS, FEATURES, findingsFromSession, presentingNarrative, rankDiseases, rankQuestions, type Demographics } from '../utils/clinicalReasoner';
import { downloadBlob, safeFileStem } from '../utils/encounterReport';
import type { Consultation, ConsultStep, Phase } from '../hooks/useConsultation';
import { PatientLangPicker, SILENCE_OPTIONS } from './ConsultConsent';
import { QuickConsultChips } from './QuickConsultChips';
import './encounter.css';

export type { EncounterSnapshot } from '../hooks/useConsultation';

const PHASE_LABEL: Record<Phase, [string, string]> = {
  idle: ['Sẵn sàng', 'Ready'],
  greeting: ['Bác sĩ đang chào hỏi…', 'Doctor greeting…'],
  asking: ['Bác sĩ đang hỏi…', 'Asking…'],
  listening: ['Đang ghi âm…', 'Listening…'],
  thinking: ['AI đang phân tích…', 'Analysing…'],
  awaiting: ['Chạm 3D / chọn nhanh', 'Tap 3D or speak'],
  paused: ['Tạm dừng', 'Paused'],
  done: ['Đã kết thúc', 'Finished'],
};

export const STEPS: Array<{ id: ConsultStep; vi: string; en: string }> = [
  { id: 'greeting', vi: 'Chào hỏi', en: 'Greeting' },
  { id: 'info', vi: 'Thông tin', en: 'Details' },
  { id: 'complaint', vi: 'Triệu chứng', en: 'Complaint' },
  { id: 'point', vi: 'Chỉ trên hình 3D', en: 'Point on 3D' },
  { id: 'followup', vi: 'Hỏi tiếp', en: 'Follow-up' },
  { id: 'done', vi: 'Kết thúc', en: 'Close' },
];

export function StepBar({ step, lang }: { step: ConsultStep; lang: Language }) {
  const idx = STEPS.findIndex((s) => s.id === step);
  return (
    <ol className="cons-stepbar" aria-label={lang === 'vi' ? 'Tiến trình buổi khám' : 'Consultation progress'}>
      {STEPS.map((s, i) => (
        <li key={s.id} data-state={i < idx ? 'done' : i === idx ? 'now' : 'next'} aria-current={i === idx ? 'step' : undefined}>
          <span>{i + 1}</span>
          {lang === 'vi' ? s.vi : s.en}
        </li>
      ))}
    </ol>
  );
}

function sourceBadge(src: Demographics['source'][keyof Demographics['source']], vi: boolean) {
  if (!src) return null;
  const map = {
    speech: ['🎙 từ lời nói', '🎙 from speech'],
    manual: ['✍ nhập tay', '✍ manual'],
    inferred: ['🔎 suy luận từ tên', '🔎 inferred from name'],
    model: ['🧍 theo mô hình 3D', '🧍 from 3D model'],
  } as const;
  return <span className="enc-src">{map[src][vi ? 0 : 1]}</span>;
}

const LAYERS_SKIN: Record<AnatomyLayer, boolean> = { skin: true, muscles: false, skeleton: false, organs: false };

interface EncounterPanelProps {
  c: Consultation;
  session: ClinicalSession;
  lang: Language;
  /** render the (GPU-heavy) 3D view only while the tab is on screen */
  visible?: boolean;
  onOpenReport?: () => void;
}

export function EncounterPanel({ c, session, lang, visible = true, onOpenReport }: EncounterPanelProps) {
  const vi = lang === 'vi';
  const { st, phase, q } = c;
  const [draft, setDraft] = useState('');
  const [openDx, setOpenDx] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [zone, setZone] = useState<FocusZone>('full');
  const [focusNonce, setFocusNonce] = useState(0);
  const [preset, setPreset] = useState<BodyView | 'reset'>('front');
  const [presetNonce, setPresetNonce] = useState(0);
  const [modelState, setModelState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const meterRef = useRef<HTMLDivElement>(null);
  const logEnd = useRef<HTMLDivElement>(null);

  const seeded = useMemo(() => Object.keys(findingsFromSession(session).findings).length, [session]);
  const ranking = useMemo(() => rankDiseases(st, lang), [st, lang]);
  const suggestions = useMemo(() => rankQuestions(st, ranking, 4), [st, ranking]);
  const running = c.running;

  // clock + level meter (meter writes straight to the DOM)
  useEffect(() => {
    if (!running) {
      setElapsed(c.durationSec);
      return;
    }
    const t = window.setInterval(() => setElapsed(c.elapsedNow()), 500);
    let raf = 0;
    const loop = () => {
      meterRef.current?.style.setProperty('--lvl', String(c.level()));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      clearInterval(t);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, c.durationSec]);

  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [c.log, c.partial]);

  // turn the 3D body toward what is being talked about
  useEffect(() => {
    const f = c.focus;
    if (!f?.ids.length) return;
    const z = focusZoneOf(f.ids[0]);
    if (z === 'full') {
      setPreset(isBackRegion(f.ids[0]) ? 'back' : 'front');
      setPresetNonce((n) => n + 1);
    } else {
      setZone(z);
      setFocusNonce((n) => n + 1);
    }
  }, [c.focus?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const markers3d = useMemo<PainMarker3D[]>(() => {
    const ids = [...st.regions, ...c.liveRegions.filter((r) => !st.regions.includes(r))];
    return ids.map((rid) => ({
      id: `enc_${rid}`,
      meshId: `region__${rid}`,
      regionId: rid,
      laterality: REGION_MAP[rid]?.laterality ?? 'midline',
      point: [0, 1, 0.12],
      normal: [0, 0, 1],
      timestamp: '',
      source: 'list_select',
    }));
  }, [st.regions, c.liveRegions]);

  const radiation3d = useMemo<RadiationPath[]>(
    () => st.radiation.map((r) => ({ id: `encr_${r.from}_${r.to}`, fromRegionId: r.from, toRegionId: r.to, timestamp: '' })),
    [st.radiation]
  );

  function exportAudio() {
    if (!c.audio) return;
    const ext = c.audio.mime.includes('mp4') ? 'm4a' : c.audio.mime.includes('ogg') ? 'ogg' : 'webm';
    downloadBlob(c.audio.blob, `${safeFileStem(st.demo.name, c.encounterId)}.${ext}`);
  }

  function exportJson() {
    const payload = {
      notice: 'TRAINING SIMULATION — NOT A DIAGNOSIS',
      encounterId: c.encounterId,
      startedAt: c.startedAt?.toISOString(),
      durationSec: Math.round(elapsed),
      patientLanguage: c.patientLang,
      examiner: c.examiner,
      patient: st.demo,
      nrs: st.nrs,
      regions: st.regions,
      radiation: st.radiation,
      findings: st.findings,
      narrative: presentingNarrative(st, 'vi'),
      differential: ranking.list.slice(0, 5).map((d) => ({ id: d.id, vi: d.vi, en: d.en, icd: d.icd, probability: Number(d.p.toFixed(3)) })),
      transcript: st.qa,
      note: c.note,
    };
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${safeFileStem(st.demo.name, c.encounterId)}.json`);
  }

  const top = ranking.list.slice(0, 5);
  const redFlag = top.find((d) => d.redFlag && d.p >= 0.15);
  const pos = FEATURE_IDS.filter((id) => st.findings[id] === true);
  const neg = FEATURE_IDS.filter((id) => st.findings[id] === false);
  const d = st.demo;
  const en = c.patientLang === 'en';
  const focus = c.focus;

  return (
    <section className="enc" aria-label={vi ? 'Khám bằng giọng nói' : 'Voice encounter'}>
      <div className="enc-head">
        <div>
          <p className="hero-eyebrow">{vi ? 'Khám bằng giọng nói · AI hỗ trợ chẩn đoán' : 'Voice encounter · AI-assisted differential'}</p>
          <h2>{vi ? 'Phòng hỏi bệnh thông minh' : 'Smart history-taking room'}</h2>
          <p className="enc-sub">
            {vi
              ? 'Bác sĩ chào hỏi → hỏi thông tin cá nhân → người bệnh kể triệu chứng → chỉ chỗ đau trên hình 3D → bác sĩ hỏi tiếp. Người bệnh trả lời bằng tiếng Việt hoặc tiếng Anh. Cùng một buổi khám với tab Cơ thể 3D.'
              : 'Greeting → personal details → complaint → point on the 3D body → follow-up. Vietnamese or English answers. Same consultation as the 3D body tab.'}
          </p>
        </div>
        <div className="enc-status" data-phase={phase}>
          <span className="enc-dot" />
          <strong>{PHASE_LABEL[phase][vi ? 0 : 1]}</strong>
          {(running || phase === 'done') && (
            <span className="enc-clock">
              {phase === 'listening' ? '● MIC ' : ''}{formatClock(elapsed)}
            </span>
          )}
          {phase === 'listening' && (
            <div className="enc-meter" ref={meterRef} aria-hidden="true">
              {Array.from({ length: 12 }, (_, i) => (
                <i key={i} style={{ ['--i' as string]: i } as unknown as CSSProperties} />
              ))}
            </div>
          )}
        </div>
      </div>

      {phase !== 'idle' && <StepBar step={c.step} lang={lang} />}

      {c.notice && (
        <p className="enc-notice" role="status">
          {c.notice}
        </p>
      )}

      <div className="enc-grid">
        {/* ---------------- Conversation ---------------- */}
        <div className="enc-card enc-convo">
          {phase === 'idle' ? (
            <div className="enc-start">
              <div className="enc-start-icon" aria-hidden="true">🎙</div>
              <h3>{vi ? 'Bắt đầu buổi khám' : 'Start the encounter'}</h3>
              <ol>
                <li>{vi ? 'Bác sĩ chào hỏi, giới thiệu buổi khám.' : 'The doctor greets the patient.'}</li>
                <li>{vi ? 'Hỏi họ tên, tuổi, giới tính → tự nhập vào hồ sơ.' : 'Name, age, sex → filled in automatically.'}</li>
                <li>{vi ? 'Người bệnh kể triệu chứng, rồi chạm hình 3D để chỉ chỗ đau.' : 'The patient describes the problem, then taps the 3D body.'}</li>
                <li>{vi ? 'AI chọn câu hỏi tiếp theo giúp phân biệt bệnh, ưu tiên dấu hiệu nguy hiểm.' : 'The AI picks the most useful follow-up questions, red flags first.'}</li>
              </ol>
              <PatientLangPicker c={c} lang={lang} />
              {seeded > 0 && (
                <p className="enc-seeded">
                  ✓ {vi ? `Đã có ${seeded} dữ kiện từ Cơ thể 3D / Triệu chứng.` : `${seeded} findings from the 3D body / symptoms.`}
                </p>
              )}
              {!c.sttOk && (
                <p className="enc-warn">
                  {vi ? 'Trình duyệt này không nhận dạng giọng nói — hãy dùng Microsoft Edge hoặc Chrome (vẫn có thể gõ câu trả lời).' : 'No speech recognition here — use Edge or Chrome (typing still works).'}
                </p>
              )}
              <button type="button" className="primary-btn enc-big" onClick={() => c.setConsentOpen(true)}>
                🎙 {vi ? 'Bắt đầu khám (ghi âm)' : 'Start (recording)'}
              </button>
            </div>
          ) : (
            <>
              <div className="enc-log" aria-live="polite">
                {c.log.map((l) => (
                  <div key={l.id} className={`enc-line ${l.who}`}>
                    {l.who !== 'system' && <span className="enc-avatar">{l.who === 'doctor' ? '🩺' : '🧑'}</span>}
                    <div className="enc-bubble">
                      <span className="enc-time">{formatClock(l.t)}</span>
                      <p>{l.text}</p>
                      {l.note && <small className="enc-understood">{l.who === 'patient' ? '🧠 ' : '🌐 '}{l.note}</small>}
                    </div>
                  </div>
                ))}
                {c.partial && (
                  <div className="enc-line patient live">
                    <span className="enc-avatar">🧑</span>
                    <div className="enc-bubble">
                      <p>{c.partial}…</p>
                    </div>
                  </div>
                )}
                {phase === 'thinking' && <div className="enc-thinking"><i /><i /><i /></div>}
                <div ref={logEnd} />
              </div>

              {q && running && (
                <div className="enc-current" data-step={c.step}>
                  <div className="enc-q">
                    <span className="enc-q-label">{vi ? 'Câu hỏi hiện tại' : 'Current question'}{en ? ' · EN' : ''}</span>
                    <p>{en ? q.en : q.vi}</p>
                    <p className="enc-q-en">{en ? q.vi : q.en}</p>
                    {(c.step === 'point' || c.step === 'complaint') && (
                      <small className="enc-point-hint">
                        👆{' '}
                        {vi
                          ? 'Chỉ cần chạm vào chỗ đau trên hình cơ thể 3D — hệ thống tự hiểu, không cần phải nói.'
                          : 'Simply tap where it hurts on the 3D body — no speaking needed unless you want to.'}
                      </small>
                    )}
                    {q.whyVi && <small>💡 {vi ? q.whyVi : q.whyEn}</small>}
                  </div>
                  <div className="enc-q-actions">
                    <button type="button" onClick={() => c.ask(q)} title={vi ? 'Đọc lại câu hỏi' : 'Repeat'}>🔊</button>
                    <button type="button" onClick={() => c.submit('')} title={vi ? 'Bỏ qua câu này' : 'Skip'}>⏭</button>
                  </div>
                </div>
              )}

              {phase === 'listening' && (
                <div className="enc-listening" data-heard={c.heard}>
                  <span className="enc-listen-dot" />
                  <span>
                    {c.heard
                      ? vi ? 'Đang ghi lời người bệnh — cứ nói hết ý, ngừng vài giây hệ thống sẽ tự nhận.' : 'Capturing — keep talking; a short pause ends the turn.'
                      : vi ? `Mời người bệnh trả lời (${en ? 'tiếng Anh' : 'tiếng Việt'})… nói gần micro, rõ ràng` : `Waiting for the patient (${en ? 'English' : 'Vietnamese'})…`}
                  </span>
                  <button type="button" className="primary-btn enc-done-btn" onClick={c.finishTurn}>
                    {vi ? 'Nói xong ✓' : 'Done ✓'}
                  </button>
                </div>
              )}

              {running && phase !== 'greeting' && (
                <div className="enc-answer">
                  {q && (
                    <QuickConsultChips
                      q={q}
                      lang={lang}
                      patientLang={c.patientLang}
                      hasRegions={st.regions.length > 0}
                      onAnswer={(ans) => c.submit(ans)}
                    />
                  )}
                  {phase === 'awaiting' && c.sttOk && (
                    <button type="button" className="bvp-retry-mic" onClick={c.listen}>
                      🎙 {vi ? 'Bấm ghi âm khi cần nói thêm' : 'Tap to speak (optional)'}
                    </button>
                  )}
                  <form
                    className="enc-input"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (draft.trim()) {
                        c.submit(draft.trim());
                        setDraft('');
                      }
                    }}
                  >
                    <button
                      type="button"
                      className={`enc-mic ${phase === 'listening' ? 'on' : ''}`}
                      disabled={!c.sttOk || phase === 'paused'}
                      onClick={() => (phase === 'listening' ? c.finishTurn() : c.listen())}
                      aria-label={phase === 'listening' ? (vi ? 'Dừng nghe' : 'Stop listening') : vi ? 'Nói câu trả lời' : 'Speak answer'}
                    >
                      🎙
                    </button>
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      maxLength={600}
                      placeholder={vi ? 'Hoặc gõ câu trả lời (Việt/Anh)…' : "Or type the patient's answer…"}
                      aria-label={vi ? 'Câu trả lời' : 'Answer'}
                    />
                    <button type="submit" className="primary-btn" disabled={!draft.trim()}>
                      {vi ? 'Gửi' : 'Send'}
                    </button>
                  </form>
                </div>
              )}

              <div className="enc-controls">
                {running && (
                  <>
                    <div className="enc-controls-main">
                      {phase === 'paused' ? (
                        <button type="button" className="secondary-btn" onClick={c.resume}>▶ {vi ? 'Tiếp tục' : 'Resume'}</button>
                      ) : (
                        <button type="button" className="secondary-btn" onClick={c.pause}>⏸ {vi ? 'Tạm dừng' : 'Pause'}</button>
                      )}
                      <button type="button" className="enc-finish" onClick={() => c.finish(false)}>■ {vi ? 'Kết thúc & lập báo cáo' : 'Finish & report'}</button>
                    </div>
                    <details className="enc-settings-fold">
                      <summary>⚙ {vi ? 'Tùy chỉnh micro & tốc độ đọc' : 'Voice & mic settings'}</summary>
                      <div className="enc-settings-grid">
                        <label className="enc-toggle">
                          <input type="checkbox" checked={c.handsFree} onChange={(e) => c.setHandsFree(e.target.checked)} />
                          <span>{vi ? 'Tự bật micro khi hỏi thông tin cơ bản (tên, tuổi, giới)' : 'Auto-mic for basic details (name/age/sex)'}</span>
                        </label>
                        <label className="enc-toggle">
                          <span>{vi ? 'Tốc độ đọc' : 'Rate'}</span>
                          <input type="range" min={0.75} max={1.2} step={0.05} value={c.rate} onChange={(e) => c.setRate(Number(e.target.value))} />
                        </label>
                        <label className="enc-toggle">
                          <span>{vi ? 'Chờ khi ngừng nói' : 'End-of-turn pause'}</span>
                          <select value={c.endSilence} onChange={(e) => c.setEndSilence(Number(e.target.value))}>
                            {SILENCE_OPTIONS.map((o) => (
                              <option key={o.ms} value={o.ms}>{vi ? o.vi : o.en}</option>
                            ))}
                          </select>
                        </label>
                        {c.recordAudio && (
                          <label className="enc-toggle">
                            <span>{vi ? 'Độ nhạy ghi âm' : 'Gain'} <b>×{c.micGain.toFixed(1)}</b></span>
                            <input type="range" min={0.8} max={4} step={0.2} value={c.micGain} onChange={(e) => c.setMicGain(Number(e.target.value))} />
                          </label>
                        )}
                      </div>
                    </details>
                  </>
                )}
                {phase === 'done' && (
                  <button type="button" className="secondary-btn" onClick={c.reset}>↺ {vi ? 'Buổi khám mới' : 'New encounter'}</button>
                )}
              </div>
            </>
          )}
        </div>

        {/* ---------------- 3D body that points at what is said ---------------- */}
        <div className="enc-card enc-body3d" data-kind={focus?.kind ?? 'none'} data-step={c.step}>
          <div className="enc-body3d-head">
            <h3>{vi ? 'Cơ thể 3D — chỉ theo lời nói' : '3D body — follows speech'}</h3>
            <span className="enc-src">{vi ? '👆 chạm để chỉ chỗ đau' : '👆 tap to point'}</span>
          </div>
          {focus && focus.ids.length > 0 && (
            <p className="enc-callout" role="status">
              <span>{focus.kind === 'question' ? '❓' : focus.kind === 'live' ? '🎙' : '📍'}</span>
              {focus.kind === 'question' ? (vi ? 'Câu hỏi về: ' : 'Asking about: ') : focus.kind === 'live' ? (vi ? 'Đang nghe thấy: ' : 'Hearing: ') : vi ? 'Người bệnh chỉ: ' : 'Patient points to: '}
              <strong>{focus.ids.map((id) => (vi ? REGION_MAP[id]?.vi : REGION_MAP[id]?.en) ?? id).join(', ')}</strong>
            </p>
          )}
          <div className="enc-body3d-canvas">
            {visible ? (
              <Anatomy3DViewer
                sex={st.demo.sex ?? session.sex}
                surfaceStyle="skin"
                lang={lang}
                activeLayers={LAYERS_SKIN}
                skinOpacity={1}
                showBilingualPins={true}
                markers={markers3d}
                radiationPaths={radiation3d}
                radiationMode={false}
                radiationStartRegion={null}
                cameraPreset={preset}
                focusZone={zone}
                presetNonce={presetNonce}
                focusNonce={focusNonce}
                zoomStep={0}
                autoRotate={false}
                painLevel={st.nrs}
                onSelectHit={(hit: RaycastHitPayload) => c.pointOnBody(hit.regionId)}
                onLoadStatusChange={setModelState}
              />
            ) : null}
            {modelState === 'loading' && <span className="enc-body3d-loading">{vi ? 'Đang tải mô hình 3D…' : 'Loading 3D model…'}</span>}
          </div>
          {st.regions.length > 0 && (
            <ul className="enc-regions">
              {st.regions.map((r) => (
                <li key={r}>
                  <button type="button" onClick={() => c.pointTo([r], 'patient')} title={vi ? 'Xoay tới vị trí' : 'Focus'}>
                    📍 {vi ? REGION_MAP[r]?.vi : REGION_MAP[r]?.en}
                  </button>
                </li>
              ))}
              {st.radiation.map((x) => (
                <li key={`${x.from}>${x.to}`} className="rad">
                  <button type="button" onClick={() => c.pointTo([x.to], 'patient')}>
                    ↘ {vi ? 'lan tới' : 'to'} {vi ? REGION_MAP[x.to]?.vi : REGION_MAP[x.to]?.en}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* ---------------- AI analysis ---------------- */}
        <div className="enc-side">
          <div className="enc-card enc-patient">
            <h3>{vi ? 'Thông tin người bệnh' : 'Patient details'}</h3>
            <label>
              <span>{vi ? 'Họ và tên' : 'Full name'} {sourceBadge(d.source.name, vi)}</span>
              <input value={d.name} maxLength={60} onChange={(e) => c.editDemo({ name: e.target.value }, 'name')} placeholder={vi ? 'Hệ thống tự điền khi người bệnh nói' : 'Filled from speech'} />
            </label>
            <div className="enc-row">
              <label>
                <span>{vi ? 'Tuổi' : 'Age'} {sourceBadge(d.source.age, vi)}</span>
                <input type="number" min={0} max={114} value={d.age ?? ''} onChange={(e) => c.editDemo({ age: e.target.value === '' ? null : Math.max(0, Math.min(114, Number(e.target.value))) }, 'age')} />
              </label>
              <label>
                <span>{vi ? 'Giới' : 'Sex'} {sourceBadge(d.source.sex, vi)}</span>
                <select value={d.sex ?? ''} onChange={(e) => c.editDemo({ sex: (e.target.value || null) as Demographics['sex'] }, 'sex')}>
                  <option value="">—</option>
                  <option value="male">{vi ? 'Nam' : 'Male'}</option>
                  <option value="female">{vi ? 'Nữ' : 'Female'}</option>
                </select>
              </label>
              <label>
                <span>NRS</span>
                <input value={st.nrs !== null ? `${st.nrs}/10` : '—'} readOnly />
              </label>
            </div>
            <label>
              <span>{vi ? 'Người khám (sinh viên / bác sĩ)' : 'Examiner'}</span>
              <input value={c.examiner} maxLength={60} onChange={(e) => c.setExaminer(e.target.value)} />
            </label>
            <p className="enc-privacy">🔒 {vi ? 'Chỉ lưu trong bộ nhớ trình duyệt; mất khi tải lại trang.' : 'Kept in browser memory only.'}</p>
          </div>

          <div className="enc-card enc-dx">
            <div className="enc-dx-head">
              <h3>{vi ? 'Gợi ý chẩn đoán phân biệt' : 'Differential diagnosis'}</h3>
              <span className="enc-conf" data-c={ranking.confidence}>
                {vi ? { low: 'Độ tin cậy thấp', moderate: 'Trung bình', high: 'Khá cao' }[ranking.confidence] : ranking.confidence}
              </span>
            </div>
            {redFlag && <p className="enc-redflag">🚩 {vi ? `Cần loại trừ khẩn: ${redFlag.vi}. Báo bác sĩ/cấp cứu.` : `Must exclude urgently: ${redFlag.en}.`}</p>}
            {ranking.known === 0 ? (
              <p className="enc-empty">{vi ? 'Chưa có dữ kiện — bắt đầu hỏi bệnh để AI phân tích.' : 'No data yet — start the interview.'}</p>
            ) : (
              <ol className="enc-dx-list">
                {top.map((x) => (
                  <li key={x.id} data-red={x.redFlag} data-live={x.p >= 0.05}>
                    <button type="button" className="enc-dx-row" onClick={() => setOpenDx(openDx === x.id ? null : x.id)} aria-expanded={openDx === x.id}>
                      <span className="enc-dx-name">
                        {vi ? x.vi : x.en}
                        <small>ICD-10 {x.icd}</small>
                      </span>
                      <span className="enc-dx-p">{Math.round(x.p * 100)}%</span>
                      <span className="enc-dx-bar"><i style={{ width: `${Math.round(x.p * 100)}%` }} /></span>
                    </button>
                    {openDx === x.id && (
                      <div className="enc-dx-ev">
                        {x.support.slice(0, 5).map((e) => <span key={e.label} className="pos">+ {e.label}</span>)}
                        {x.against.slice(0, 4).map((e) => <span key={e.label} className="neg">− {e.label}</span>)}
                        <p>🧪 {vi ? x.workupVi : x.workupEn}</p>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <p className="enc-disclaimer">{vi ? 'Mô hình luật lâm sàng minh bạch, chạy offline — chỉ phục vụ đào tạo, không thay thế chẩn đoán.' : 'Transparent offline rule model — training only, not a diagnosis.'}</p>
          </div>

          <div className="enc-card">
            <h3>{vi ? 'Câu hỏi phù hợp nhất tiếp theo' : 'Best next questions'}</h3>
            {suggestions.length ? (
              <ul className="enc-sugg">
                {suggestions.map((s) => (
                  <li key={s.key}>
                    <button type="button" disabled={!running || phase === 'paused' || phase === 'greeting'} onClick={() => c.ask(s)}>
                      <span>{vi ? s.vi : s.en}</span>
                      <small>{vi ? s.whyVi : s.whyEn}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="enc-empty">{vi ? 'Đã khai thác đủ câu hỏi chính.' : 'Key questions covered.'}</p>
            )}
          </div>

          {(pos.length > 0 || neg.length > 0) && (
            <div className="enc-card">
              <h3>{vi ? 'Dữ kiện đã ghi nhận' : 'Captured findings'}</h3>
              <div className="enc-findings">
                {pos.map((id) => <span key={id} className="pos">{vi ? FEATURES[id].vi : FEATURES[id].en}</span>)}
                {neg.map((id) => <span key={id} className="neg">{vi ? 'Không ' : 'No '}{(vi ? FEATURES[id].vi : FEATURES[id].en).toLocaleLowerCase()}</span>)}
              </div>
            </div>
          )}
        </div>
      </div>

      {phase === 'done' && (
        <div className="enc-card enc-report">
          <div>
            <h3>{vi ? 'Kết quả buổi khám' : 'Encounter result'}</h3>
            <p className="enc-narr">{presentingNarrative(st, lang)}</p>
            {c.audio && <audio controls src={c.audio.url} className="enc-audio" />}
            <label className="enc-note">
              <span>{vi ? 'Ghi chú / nhận định của người khám (đưa vào bệnh án)' : 'Examiner note (included in the record)'}</span>
              <textarea rows={3} maxLength={2000} value={c.note} onChange={(e) => c.setNote(e.target.value)} />
            </label>
          </div>
          <div className="enc-export">
            <button type="button" className="primary-btn" onClick={() => onOpenReport?.()}>📄 {vi ? 'Mở Bệnh án chuẩn (tab Báo cáo)' : 'Open the standard record'}</button>
            <button type="button" className="secondary-btn" onClick={exportAudio} disabled={!c.audio}>🎧 {vi ? 'Tải file ghi âm' : 'Download audio'}</button>
            <button type="button" className="secondary-btn" onClick={exportJson}>{'{ }'} JSON</button>
          </div>
        </div>
      )}
    </section>
  );
}
