import { useEffect, useMemo, useRef, useState } from 'react';
import { SIMULATION_CASES } from '../data/simulations';
import {
  getVoiceAvailability,
  isSpeechRecognitionSupported,
  speakSequence,
  SpeechQueueItem,
  startListening,
  stopSpeaking,
  unlockAudio,
} from '../services/speechAdapter';
import {
  coverage,
  currentVitals,
  getPersona,
  initPatientState,
  Line,
  Mood,
  moodOf,
  PatientState,
  respond,
  suggestNext,
} from '../utils/patientBrain';
import './patient.css';

interface ChatTurn {
  id: number;
  who: 'student' | 'patient';
  text: string;
  vi?: string;
  en?: string;
}

const MOOD_LABEL: Record<Mood, Line> = {
  calm: { vi: 'Bình tĩnh', en: 'Calm' },
  uneasy: { vi: 'Khó chịu', en: 'Uneasy' },
  anxious: { vi: 'Lo lắng', en: 'Anxious' },
  distressed: { vi: 'Rất đau / hoảng', en: 'Distressed' },
};

function EcgLine({ hr, alarm }: { hr: number; alarm: boolean }) {
  // Animated ECG sweep; speed follows heart rate
  const dur = Math.max(0.35, 60 / Math.max(40, hr));
  return (
    <svg className={`ecg ${alarm ? 'alarm' : ''}`} viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true">
      <g style={{ animationDuration: `${dur * 2}s` }}>
        <polyline points="0,18 14,18 18,16 22,18 28,18 31,4 34,27 37,18 46,18 52,14 58,18 60,18 74,18 78,16 82,18 88,18 91,4 94,27 97,18 106,18 112,14 118,18 120,18" />
        <polyline transform="translate(120 0)" points="0,18 14,18 18,16 22,18 28,18 31,4 34,27 37,18 46,18 52,14 58,18 60,18 74,18 78,16 82,18 88,18 91,4 94,27 97,18 106,18 112,14 118,18 120,18" />
      </g>
    </svg>
  );
}

export function Patient({ id, vi }: { id: string; vi: boolean }) {
  const persona = getPersona(id);
  const simCase = SIMULATION_CASES.find((c) => c.id === id);
  const [state, setState] = useState<PatientState | null>(() => (persona ? initPatientState(persona) : null));
  const [chat, setChat] = useState<ChatTurn[]>(() =>
    persona ? [{ id: 0, who: 'patient', text: persona.opening[0].vi, vi: persona.opening[0].vi, en: persona.opening[0].en }] : []
  );
  const [draft, setDraft] = useState('');
  const [rate, setRate] = useState(0.95);
  const [autoVoice, setAutoVoice] = useState(true);
  const [enBridge, setEnBridge] = useState(!vi);
  const [showSubs, setShowSubs] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [notice, setNotice] = useState('');
  const [feedback, setFeedback] = useState<Line | null>(null);
  const [listening, setListening] = useState(false);
  const [micConsent, setMicConsent] = useState(false);
  const [askMicConsent, setAskMicConsent] = useState(false);
  const [clock, setClock] = useState(0);
  const stopMic = useRef<(() => void) | null>(null);
  const chatEnd = useRef<HTMLDivElement>(null);
  const turnId = useRef(1);
  const greeted = useRef(false);

  useEffect(() => () => {
    stopSpeaking();
    stopMic.current?.();
  }, []);

  // Vitals monitor tick
  useEffect(() => {
    const t = setInterval(() => setClock((c) => c + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [chat, thinking]);

  const vitals = useMemo(() => (persona && state ? currentVitals(persona, state, clock) : null), [persona, state, clock]);
  const suggestions = useMemo(() => (persona && state ? suggestNext(persona, state) : []), [persona, state]);
  const cov = useMemo(() => (persona && state ? coverage(persona, state) : null), [persona, state]);

  if (!persona || !simCase || !state || !vitals || !cov) return null;

  const mood = moodOf(state);
  const voiceAvail = getVoiceAvailability();

  function speakPatient(line: Line, emotion: SpeechQueueItem['emotion']) {
    if (!persona) return;
    setNotice('');
    const queue: SpeechQueueItem[] = [
      {
        text: line.vi,
        lang: 'vi',
        role: 'patient',
        sex: persona.sex,
        emotion,
        onStart: () => setSpeaking(true),
      },
    ];
    if (enBridge) queue.push({ text: line.en, lang: 'en', role: 'student_en', emotion: 'neutral' });
    const res = speakSequence(queue, rate, () => setSpeaking(false), () => {
      setSpeaking(false);
      setNotice(vi ? 'Không phát được âm thanh lúc này. Vui lòng kiểm tra kết nối mạng hoặc loa thiết bị.' : 'Audio playback unavailable right now. Please check your network connection or device volume.');
    });
    if (!res.ok) {
      setSpeaking(false);
      setNotice(vi ? res.messageVi : res.messageEn);
    }
  }

  function ask(input: string) {
    const text = input.trim().slice(0, 300);
    if (!text || !persona || !state) return;
    stopSpeaking();
    unlockAudio();
    setSpeaking(false);
    const { state: next, reply } = respond(persona, state, text);
    setChat((c) => [...c, { id: turnId.current++, who: 'student', text }]);
    setDraft('');
    setFeedback(reply.feedback ?? null);
    setState(next);
    // A real person takes a moment to think — longer when in pain or the answer is long.
    setThinking(true);
    const delay = 450 + Math.min(900, reply.vi.length * 6) + (next.pain >= 7 ? 350 : 0);
    window.setTimeout(() => {
      setThinking(false);
      setChat((c) => [...c, { id: turnId.current++, who: 'patient', text: reply.vi, vi: reply.vi, en: reply.en }]);
      if (autoVoice) speakPatient(reply, reply.emotion);
    }, delay);
  }

  function toggleMic() {
    if (listening) {
      stopMic.current?.();
      return;
    }
    if (!micConsent) {
      setAskMicConsent(true);
      return;
    }
    beginListening();
  }

  function beginListening() {
    setAskMicConsent(false);
    setMicConsent(true);
    setListening(true);
    setNotice('');
    stopMic.current = startListening(vi ? 'vi' : 'en', {
      onPartial: (t) => setDraft(t),
      onFinal: (t) => ask(t),
      onError: (code) =>
        setNotice(
          code === 'not-allowed'
            ? vi ? 'Trình duyệt chưa cho phép micro.' : 'Microphone permission denied.'
            : vi ? `Không nhận được giọng nói (${code}).` : `Speech recognition error (${code}).`
        ),
      onEnd: () => setListening(false),
    });
  }

  const lastPatient = [...chat].reverse().find((t) => t.who === 'patient');
  const spriteX = persona.imageIndex % 2 ? '100%' : '0%';
  const spriteY = persona.imageIndex >= 2 ? '100%' : '0%';
  const ring = 2 * Math.PI * 26;

  const v = vitals;
  const hrAlarm = v.hr > 100 || v.hr < 55;
  const spo2Alarm = v.spo2 < 95;
  const bpAlarm = v.sbp >= 140;
  const rrAlarm = v.rr > 20;
  const tAlarm = v.temp >= 37.8;

  return (
    <section className={`vp-room mood-${mood} ${persona.redFlag && !state.escalated ? 'redflag' : ''}`} aria-label="Virtual patient">
      {/* ---------- Left: patient & monitor ---------- */}
      <aside className="vp-side">
        <div className={`vp-avatar ${speaking ? 'speaking' : ''} ${thinking ? 'thinking' : ''}`}>
          <div className="vp-photo" style={{ backgroundPosition: `${spriteX} ${spriteY}` }} />
          <div className="vp-glass" />
          <span className="vp-live">
            <i /> {vi ? 'TRỰC TIẾP' : 'LIVE'}
          </span>
          <span className={`vp-mood ${mood}`}>{vi ? MOOD_LABEL[mood].vi : MOOD_LABEL[mood].en}</span>
          <div className="vp-voicebar" aria-hidden="true">
            {Array.from({ length: 9 }).map((_, i) => (
              <b key={i} style={{ animationDelay: `${(i * 97) % 500}ms` }} />
            ))}
          </div>
        </div>
        <div className="vp-id">
          <strong>{vi ? persona.ageLabel.vi : persona.ageLabel.en}</strong>
          <span>{vi ? persona.roleLabel.vi : persona.roleLabel.en}</span>
          <small>{vi ? 'Bệnh nhân mô phỏng · không phải người thật' : 'Simulated patient · not a real person'}</small>
        </div>

        <div className="vp-monitor" aria-label={vi ? 'Sinh hiệu mô phỏng' : 'Simulated vitals'}>
          <div className={`vm hr ${hrAlarm ? 'alarm' : ''}`}>
            <label>HR</label>
            <EcgLine hr={v.hr} alarm={hrAlarm} />
            <b>{v.hr}</b>
            <small>bpm</small>
          </div>
          <div className={`vm ${spo2Alarm ? 'alarm' : ''}`}>
            <label>SpO₂</label>
            <b>{v.spo2}</b>
            <small>%</small>
          </div>
          <div className={`vm ${bpAlarm ? 'alarm' : ''}`}>
            <label>NIBP</label>
            <b>
              {v.sbp}/{v.dbp}
            </b>
            <small>mmHg</small>
          </div>
          <div className={`vm ${rrAlarm ? 'alarm' : ''}`}>
            <label>RR</label>
            <b>{v.rr}</b>
            <small>/min</small>
          </div>
          <div className={`vm ${tAlarm ? 'alarm' : ''}`}>
            <label>Temp</label>
            <b>{v.temp.toFixed(1)}</b>
            <small>°C</small>
          </div>
        </div>
      </aside>

      {/* ---------- Center: conversation ---------- */}
      <div className="vp-main">
        <header className="vp-head">
          <div>
            <span className="vp-kicker">{vi ? 'PHÒNG KHÁM ẢO' : 'VIRTUAL CONSULT ROOM'} · 0{persona.imageIndex + 1}</span>
            <h3>{vi ? simCase.titleVi : simCase.titleEn}</h3>
          </div>
          <div className="vp-tools">
            <button type="button" onClick={() => lastPatient?.vi && speakPatient({ vi: lastPatient.vi, en: lastPatient.en ?? '' }, 'neutral')}>
              ▶ {vi ? 'Nghe lại' : 'Replay'}
            </button>
            <button type="button" aria-pressed={autoVoice} onClick={() => { stopSpeaking(); setSpeaking(false); setAutoVoice(!autoVoice); }}>
              {autoVoice ? '🔊' : '🔈'} {vi ? 'Tự đọc' : 'Auto voice'}
            </button>
            <button type="button" aria-pressed={enBridge} onClick={() => setEnBridge(!enBridge)} title="Read the English translation aloud after the patient">
              EN {vi ? 'dịch nói' : 'bridge'}
            </button>
            <button type="button" aria-pressed={showSubs} onClick={() => setShowSubs(!showSubs)}>
              {vi ? 'Phụ đề EN' : 'Subtitles'}
            </button>
            <select aria-label="Speed" value={rate} onChange={(e) => setRate(Number(e.target.value))}>
              <option value={0.82}>{vi ? 'Chậm' : 'Slow'}</option>
              <option value={0.95}>{vi ? 'Vừa' : 'Normal'}</option>
              <option value={1.08}>{vi ? 'Nhanh' : 'Fast'}</option>
            </select>
          </div>
        </header>

        {!voiceAvail.viNatural && !voiceAvail.cloudTtsAvailable && voiceAvail.supported && (
          <div className="vp-voice-tip" role="note">
            {vi
              ? `${voiceAvail.viVoice ? `Giọng hiện tại: ${voiceAvail.viVoice} (ngoại tuyến).` : 'Đang ngoại tuyến và trình duyệt chưa có giọng tiếng Việt.'} Hãy kết nối mạng để dùng giọng đọc trực tuyến MediBridge.`
              : `${voiceAvail.viVoice ? `Current voice: ${voiceAvail.viVoice} (offline).` : 'Offline with no Vietnamese voice in this browser.'} Connect to the internet for MediBridge online speech.`}
          </div>
        )}

        <div className="vp-chat" aria-live="polite">
          {chat.map((t) => (
            <div key={t.id} className={`vp-msg ${t.who}`}>
              <span className="vp-who">{t.who === 'patient' ? (vi ? 'Bệnh nhân' : 'Patient') : vi ? 'Bạn (SV)' : 'You'}</span>
              <p>{t.text}</p>
              {t.who === 'patient' && showSubs && t.en && <em>{t.en}</em>}
            </div>
          ))}
          {thinking && (
            <div className="vp-msg patient typing" aria-label="typing">
              <span className="dots">
                <i />
                <i />
                <i />
              </span>
            </div>
          )}
          <div ref={chatEnd} />
        </div>

        {feedback && (
          <div className="vp-feedback" role="status">
            💡 {vi ? feedback.vi : feedback.en}
          </div>
        )}

        <div className="vp-suggest">
          <span>{vi ? 'Gợi ý câu hỏi tiếp theo:' : 'Suggested next questions:'}</span>
          {suggestions.map((s) => (
            <button key={s.intent} type="button" className={s.urgent ? 'urgent' : ''} onClick={() => ask(vi ? s.text.vi : s.text.en)}>
              {s.urgent && '⚠ '}
              {vi ? s.text.vi : s.text.en}
            </button>
          ))}
        </div>

        {askMicConsent && (
          <div className="vp-consent" role="dialog" aria-label="Microphone consent">
            <p>
              {vi
                ? 'Nhận dạng giọng nói của trình duyệt (Chrome/Edge) gửi âm thanh tới dịch vụ đám mây của hãng trình duyệt. Chỉ nói nội dung mô phỏng, không nói tên hay thông tin cá nhân thật.'
                : "The browser's speech recognition (Chrome/Edge) sends audio to the browser vendor's cloud service. Speak only simulated content—no real names or personal data."}
            </p>
            <div>
              <button type="button" className="primary" onClick={beginListening}>
                {vi ? 'Đồng ý, bật micro' : 'Agree, start mic'}
              </button>
              <button type="button" onClick={() => setAskMicConsent(false)}>
                {vi ? 'Hủy' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        <form
          className="vp-input"
          onSubmit={(e) => {
            e.preventDefault();
            ask(draft);
          }}
        >
          {isSpeechRecognitionSupported() && (
            <button type="button" className={`mic ${listening ? 'on' : ''}`} onClick={toggleMic} aria-pressed={listening} aria-label={vi ? 'Nói bằng micro' : 'Speak with microphone'}>
              🎙
            </button>
          )}
          <input
            value={draft}
            maxLength={300}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={() => {
              if (!greeted.current) greeted.current = true;
            }}
            placeholder={listening ? (vi ? 'Đang nghe…' : 'Listening…') : vi ? 'Hỏi bệnh như với người thật (tiếng Việt hoặc tiếng Anh)…' : 'Talk to the patient (English or Vietnamese)…'}
          />
          <button type="submit" className="send" disabled={!draft.trim()}>
            {vi ? 'Hỏi' : 'Ask'}
          </button>
        </form>
        {notice && <small className="vp-notice">{notice}</small>}
      </div>

      {/* ---------- Right: coaching ---------- */}
      <aside className="vp-coach">
        <div className="vp-scores">
          <div className="ring">
            <svg viewBox="0 0 60 60">
              <circle cx="30" cy="30" r="26" />
              <circle cx="30" cy="30" r="26" className="val" style={{ strokeDasharray: ring, strokeDashoffset: ring * (1 - cov.pct / 100) }} />
            </svg>
            <b>{cov.pct}%</b>
            <small>{vi ? 'Khai thác' : 'History'}</small>
          </div>
          <div className="ring comm">
            <svg viewBox="0 0 60 60">
              <circle cx="30" cy="30" r="26" />
              <circle cx="30" cy="30" r="26" className="val" style={{ strokeDasharray: ring, strokeDashoffset: ring * (1 - cov.commScore / 100) }} />
            </svg>
            <b>{cov.commScore}</b>
            <small>{vi ? 'Giao tiếp' : 'Rapport'}</small>
          </div>
        </div>
        <ul className="vp-check">
          {cov.items.map((it) => (
            <li key={it.intent} className={it.done ? 'done' : ''}>
              <i>{it.done ? '✓' : ''}</i>
              {vi ? it.label.vi : it.label.en}
            </li>
          ))}
        </ul>
        <div className="vp-stats">
          <span>💬 {state.turn} {vi ? 'lượt hỏi' : 'turns'}</span>
          <span>🤝 {state.empathyCount} {vi ? 'lần đồng cảm' : 'empathy'}</span>
          {state.jargonCount > 0 && <span className="warn">⚠ {state.jargonCount} {vi ? 'thuật ngữ khó' : 'jargon'}</span>}
        </div>
      </aside>
    </section>
  );
}
