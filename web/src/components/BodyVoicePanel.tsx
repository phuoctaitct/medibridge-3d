/* Panel next to the 3D body map.
   🎙 "Khám bằng giọng nói": a full guided consultation — the doctor greets,
      asks name/age/sex, the patient tells the complaint, points on the 3D body,
      then the doctor asks the follow-up questions (Vietnamese or English).
   👆 "Chọn bằng chữ": tap region names. While a consultation runs, any tap on
      the 3D body, the 2D map or a region name answers the doctor's question. */
import { useEffect, useRef, useState } from 'react';
import { BODY_REGIONS, REGION_MAP } from '../data/anatomy';
import type { BodyRegion, Language } from '../types/clinical';
import { formatClock } from '../services/recorder';
import type { Consultation } from '../hooks/useConsultation';
import { StepBar } from './EncounterPanel';
import { PatientLangPicker } from './ConsultConsent';
import { QuickConsultChips } from './QuickConsultChips';
import './bodyvoice.css';

/** Free voice note (kept for the report's appendix format). */
export interface BodyVoiceClip {
  id: string;
  at: string;
  text: string;
  regions: string[];
  radiation: Array<{ from: string; to: string }>;
  nrs: number | null;
  durationSec: number;
  url?: string;
  blob?: Blob;
  mime?: string;
}

interface Props {
  lang: Language;
  c: Consultation;
  selectedRegionIds: Set<string>;
  onToggleRegion: (regionId: string) => void;
  onFocus: (regionIds: string[]) => void;
  onOpenEncounter?: () => void;
  onOpenReport?: () => void;
}

const GROUPS: Array<{ sys: BodyRegion['system']; vi: string; en: string }> = [
  { sys: 'head_neck', vi: 'Đầu – cổ', en: 'Head & neck' },
  { sys: 'thorax', vi: 'Ngực', en: 'Chest' },
  { sys: 'abdomen', vi: 'Bụng', en: 'Abdomen' },
  { sys: 'back', vi: 'Lưng', en: 'Back' },
  { sys: 'upper_limb', vi: 'Tay', en: 'Arms' },
  { sys: 'lower_limb', vi: 'Chân', en: 'Legs' },
];

type Mode = 'voice' | 'text';

export function BodyVoicePanel({ lang, c, selectedRegionIds, onToggleRegion, onFocus, onOpenEncounter, onOpenReport }: Props) {
  const vi = lang === 'vi';
  const [mode, setMode] = useState<Mode>('voice');
  const [draft, setDraft] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const meterRef = useRef<HTMLSpanElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const { phase, q, st } = c;
  const en = c.patientLang === 'en';

  useEffect(() => {
    if (!c.running) {
      setElapsed(c.durationSec);
      return;
    }
    const iv = window.setInterval(() => setElapsed(c.elapsedNow()), 400);
    let raf = 0;
    const loop = () => {
      meterRef.current?.style.setProperty('--lvl', String(c.level()));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      clearInterval(iv);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.running, c.durationSec]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [c.log.length, c.partial]);

  const regionName = (id: string) => (vi ? REGION_MAP[id]?.vi : REGION_MAP[id]?.en) ?? id;
  const recent = c.log.slice(-6);
  const d = st.demo;

  return (
    <div className="control-block bvp" data-mode={mode} data-step={c.step}>
      <div className="bvp-head">
        <h3>{vi ? 'Khám & chỉ chỗ đau' : 'Consult & show the pain'}</h3>
        <div className="seg-group compact" role="group" aria-label={vi ? 'Cách nhập' : 'Input method'}>
          <button type="button" data-testid="bvp-voice" aria-pressed={mode === 'voice'} onClick={() => setMode('voice')}>
            🎙 {vi ? 'Khám bằng giọng nói' : 'Voice consult'}
          </button>
          <button type="button" data-testid="bvp-text" aria-pressed={mode === 'text'} onClick={() => setMode('text')}>
            👆 {vi ? 'Chọn bằng chữ' : 'Pick by text'}
          </button>
        </div>
      </div>

      {mode === 'voice' ? (
        <div className="bvp-voice">
          {phase === 'idle' ? (
            <div className="bvp-intro">
              <ol className="bvp-flow">
                <li>🗣 {vi ? 'Nói nhanh thông tin cơ bản (tên, tuổi, giới)' : 'Basic details (name, age, sex)'}</li>
                <li>👆 {vi ? 'Chạm vào ảnh 3D để chỉ chỗ đau — không cần phải nói' : 'Tap the 3D body where it hurts — no speaking needed'}</li>
                <li>🎙 {vi ? 'Chạm trả lời nhanh hoặc bấm ghi âm khi cần nói thêm' : 'Tap quick answers or press mic anytime you want to speak'}</li>
              </ol>
              <PatientLangPicker c={c} lang={lang} />
              {!c.sttOk && (
                <p className="bvp-err">{vi ? 'Trình duyệt này không nhận dạng giọng nói — dùng Edge/Chrome (vẫn có thể gõ câu trả lời).' : 'No speech recognition — use Edge/Chrome (typing works).'}</p>
              )}
              <button type="button" className="bvp-mic" data-testid="bvp-start" onClick={() => c.setConsentOpen(true)}>
                🎙 <span>{vi ? 'Bắt đầu ghi âm & khám' : 'Start recording & consult'}</span>
              </button>
            </div>
          ) : (
            <div className="bvp-consult">
              <StepBar step={c.step} lang={lang} />
              <div className="bvp-status-row">
                <strong className={phase === 'listening' ? 'rec' : c.running ? 'live-calm' : ''}>
                  {phase === 'listening' ? '● ĐANG GHI ÂM' : c.running ? '🩺 ĐANG KHÁM' : '■'} {formatClock(elapsed)}
                </strong>
                {phase === 'listening' && (
                  <span className={`bvp-meter ${!c.recordAudio ? 'pulsing' : ''}`} ref={meterRef} aria-hidden="true" />
                )}
                <span className="bvp-lang">{en ? 'EN' : 'VI'}</span>
                {(d.name || d.age !== null || d.sex) && (
                  <span className="bvp-who">
                    🪪 {[d.name, d.age !== null ? `${d.age}${vi ? 't' : 'y'}` : '', d.sex ? (d.sex === 'male' ? (vi ? 'Nam' : 'M') : vi ? 'Nữ' : 'F') : ''].filter(Boolean).join(' · ')}
                  </span>
                )}
              </div>

              <div className="bvp-log" ref={logRef} aria-live="polite">
                {recent.map((l) => (
                  <p key={l.id} className={`bvp-line ${l.who}`}>
                    <span>{l.who === 'doctor' ? '🩺' : l.who === 'patient' ? '🧑' : 'ℹ'}</span>
                    <span>
                      {l.text}
                      {l.note && <small>{l.note}</small>}
                    </span>
                  </p>
                ))}
                {c.partial && (
                  <p className="bvp-line patient live">
                    <span>🧑</span>
                    <span>{c.partial}…</span>
                  </p>
                )}
              </div>

              {q && c.running && (
                <div className="bvp-q" data-step={c.step}>
                  <p>{en ? q.en : q.vi}</p>
                  <small>{en ? q.vi : q.en}</small>
                  {(c.step === 'point' || c.step === 'complaint') && (
                    <p className="bvp-point">
                      👆{' '}
                      {vi
                        ? 'Chỉ cần CHẠM vào chỗ đau trên hình 3D — hệ thống sẽ tự hiểu, không bắt buộc phải nói.'
                        : 'Simply TAP where it hurts on the 3D body — no need to speak unless you want to.'}
                    </p>
                  )}
                </div>
              )}

              {phase === 'listening' && (
                <div className="bvp-listen" data-heard={c.heard}>
                  <span className="bvp-listen-status">
                    <i className="bvp-listen-dot" aria-hidden="true" />
                    <span>{c.heard ? (vi ? 'Đang nghe rõ… nói hết câu rồi bấm Xong' : 'Hearing you clearly…') : vi ? `Đang ghi âm (${en ? 'EN' : 'VI'}) — nói rõ gần micro…` : `Listening (${en ? 'EN' : 'VI'})…`}</span>
                  </span>
                  <button type="button" className="primary-btn inline-btn bvp-done-btn" data-testid="bvp-stop" onClick={c.finishTurn}>
                    {vi ? 'Nói xong ✓' : 'Done ✓'}
                  </button>
                </div>
              )}
              {phase === 'greeting' && <p className="bvp-hint">👋 {vi ? 'Bác sĩ đang chào hỏi người bệnh…' : 'The doctor is greeting the patient…'}</p>}

              {c.running && phase !== 'greeting' && (
                <>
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
                    <button type="button" className="bvp-retry-mic" data-testid="bvp-speak-ondemand" onClick={c.listen}>
                      🎙 {vi ? 'Bấm ghi âm khi cần nói thêm' : 'Tap to speak (optional)'}
                    </button>
                  )}
                  <form
                    className="enc-input bvp-input"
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
                      aria-label={vi ? 'Nói câu trả lời' : 'Speak answer'}
                    >
                      🎙
                    </button>
                    <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={600} placeholder={vi ? 'Hoặc gõ câu trả lời…' : 'Or type the answer…'} aria-label={vi ? 'Câu trả lời' : 'Answer'} />
                    <button type="submit" className="primary-btn" disabled={!draft.trim()}>{vi ? 'Gửi' : 'Send'}</button>
                  </form>
                </>
              )}

              {st.regions.length > 0 && (
                <div className="bvp-clip-tags">
                  {st.regions.map((r) => (
                    <button key={r} type="button" onClick={() => onFocus([r])}>📍 {regionName(r)}</button>
                  ))}
                  {st.radiation.map((x) => (
                    <button key={x.from + x.to} type="button" className="rad" onClick={() => onFocus([x.to])}>↘ {regionName(x.to)}</button>
                  ))}
                  {st.nrs !== null && <span className="nrs">NRS {st.nrs}/10</span>}
                </div>
              )}

              <div className="bvp-actions">
                {c.running && (phase === 'paused' ? (
                  <button type="button" className="secondary-btn" onClick={c.resume}>▶ {vi ? 'Tiếp tục' : 'Resume'}</button>
                ) : (
                  <button type="button" className="secondary-btn" onClick={c.pause}>⏸ {vi ? 'Tạm dừng' : 'Pause'}</button>
                ))}
                {c.running && <button type="button" className="enc-finish" onClick={() => c.finish(false)}>■ {vi ? 'Kết thúc' : 'Finish'}</button>}
                <button type="button" className="link-btn" onClick={onOpenEncounter}>🧠 {vi ? 'Xem phân tích AI' : 'AI analysis'}</button>
                {phase === 'done' && (
                  <>
                    <button type="button" className="primary-btn" onClick={onOpenReport}>📄 {vi ? 'Mở bệnh án' : 'Open record'}</button>
                    <button type="button" className="secondary-btn" onClick={c.reset}>↺ {vi ? 'Buổi khám mới' : 'New'}</button>
                  </>
                )}
              </div>
              {c.audio && <audio controls preload="none" src={c.audio.url} />}
            </div>
          )}
          {c.notice && <p className="bvp-err" role="status">{c.notice}</p>}
        </div>
      ) : (
        <div className="bvp-text">
          <p className="bvp-hint">
            {c.running
              ? vi ? 'Đang khám: chạm vào tên vùng để trả lời câu hỏi vị trí đau của bác sĩ.' : 'Consultation running: tap a region to answer the doctor.'
              : vi ? 'Chạm vào tên vùng để đánh dấu / bỏ đánh dấu. Mô hình 3D sẽ xoay tới vùng đó.' : 'Tap a region name to mark / unmark it; the 3D body turns to it.'}
          </p>
          {GROUPS.map((g) => (
            <div key={g.sys} className="bvp-group">
              <span className="sub-label">{vi ? g.vi : g.en}</span>
              <div className="chip-cloud">
                {BODY_REGIONS.filter((r) => r.system === g.sys).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="factor-chip"
                    data-region={r.id}
                    aria-pressed={selectedRegionIds.has(r.id)}
                    onClick={() => {
                      onToggleRegion(r.id);
                      onFocus([r.id]);
                    }}
                  >
                    {vi ? r.vi : r.en}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
