/* =====================================================================
   One voice consultation shared by the 3D body tab and the AI exam tab.
   Flow:  greeting → name / age / sex → patient tells the complaint →
          patient points on the 3D body → adaptive follow-up questions →
          closing.  The doctor speaks, and the patient answers, in
          Vietnamese or English (patientLang). Audio is recorded on device.
   ===================================================================== */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ClinicalSession, Language } from '../types/clinical';
import { REGION_MAP } from '../data/anatomy';
import {
  createListeningSession,
  isMobileBrowser,
  isSpeechRecognitionSupported,
  speakText,
  stopSpeaking,
  unlockAudio,
  type ListeningSession,
} from '../services/speechAdapter';
import { isRecordingSupported, listMicrophones, startRecorder, type EncounterRecorder, type MicDevice } from '../services/recorder';
import {
  applyAnswer,
  emptyEncounter,
  fill,
  findingsFromSession,
  nextQuestion,
  rankDiseases,
  toggleRegion,
  type Demographics,
  type EncounterState,
  type QuestionSpec,
} from '../utils/clinicalReasoner';
import { extractBodyRegions } from '../utils/speechRegions';

export type Phase = 'idle' | 'greeting' | 'asking' | 'listening' | 'thinking' | 'awaiting' | 'paused' | 'done';
export type FocusKind = 'patient' | 'question' | 'live';
export type ConsultStep = 'greeting' | 'info' | 'complaint' | 'point' | 'followup' | 'done';

export interface LogLine {
  id: number;
  who: 'doctor' | 'patient' | 'system';
  text: string;
  t: number;
  note?: string;
}

export interface EncounterSnapshot {
  st: EncounterState;
  startedAt: string | null;
  durationSec: number;
  examiner: string;
  note: string;
  encounterId: string;
  audio: { blob: Blob; mime: string } | null;
  done: boolean;
}

const LONG_ANSWER = new Set(['chief', 'location', 'onset']);
/** Only basic personal-info questions auto-open the mic; clinical & 3D steps let the user tap or press 🎙 when needed. */
const AUTO_LISTEN_KINDS = new Set<QuestionSpec['kind']>(['name', 'age', 'sex']);

const TXT = {
  greeting: {
    vi: 'Xin chào, tôi là bác sĩ phụ trách khám cho mình hôm nay. Trước tiên tôi xin hỏi vài thông tin cơ bản, sau đó mình chỉ cần chạm vào hình 3D để chỉ chỗ đau, hoặc bấm micro nếu muốn nói thêm ạ.',
    en: "Hello, I'm the doctor looking after you today. First I'll ask a few basic details, then you can simply tap the 3D body to show where it hurts, or press the mic anytime you want to speak.",
  },
  acks: {
    vi: ['Dạ, {t} hiểu rồi ạ.', 'Vâng ạ.', 'Dạ, {t} cảm ơn {x}.', '{T} ghi nhận rồi ạ.', 'Dạ.'],
    en: ['I see.', 'Thank you.', 'Okay, got it.', 'Alright.', 'Thanks for telling me.'],
  },
  afterInfo: {
    vi: 'Dạ, {t} cảm ơn {x}. Bây giờ {x} có thể chạm vào chỗ đau trên hình 3D, hoặc bấm micro để kể triệu chứng nhé.',
    en: "Thank you. Now you can tap where it hurts on the 3D body, or press the mic to tell me your symptoms.",
  },
  retry: {
    vi: 'Xin lỗi {x}, {t} chưa nghe rõ, {x} nói to hơn một chút giúp {t} nhé.',
    en: "Sorry, I didn't catch that. Could you say it a little louder, please?",
  },
  closing: {
    vi: '{T} cảm ơn {x} đã chia sẻ. {T} đã ghi nhận đầy đủ, bác sĩ sẽ thăm khám thêm cho {x} ngay ạ.',
    en: "Thank you for sharing. I've noted everything, and the doctor will examine you shortly.",
  },
};

function stepOf(q: QuestionSpec | null, phase: Phase): ConsultStep {
  if (phase === 'done') return 'done';
  if (phase === 'greeting' || !q) return 'greeting';
  if (q.kind === 'name' || q.kind === 'age' || q.kind === 'sex') return 'info';
  if (q.kind === 'chief') return 'complaint';
  if (q.kind === 'location') return 'point';
  return 'followup';
}

export function useConsultation(
  session: ClinicalSession,
  uiLang: Language,
  onSyncBody?: (regions: string[], radiation: Array<{ from: string; to: string }>) => void
) {
  const [st, setSt] = useState<EncounterState>(() => emptyEncounter());
  const [phase, setPhase] = useState<Phase>('idle');
  const [q, setQ] = useState<QuestionSpec | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [partial, setPartial] = useState('');
  const [heard, setHeard] = useState(false);
  const [notice, setNotice] = useState('');
  const [audio, setAudio] = useState<{ blob: Blob; url: string; mime: string } | null>(null);
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [examiner, setExaminer] = useState('');
  const [note, setNote] = useState('');
  const [focus, setFocus] = useState<{ ids: string[]; kind: FocusKind; nonce: number } | null>(null);
  const [liveRegions, setLiveRegions] = useState<string[]>([]);
  const [durationSec, setDurationSec] = useState(0);
  // settings (on mobile phones, keep MediaRecorder off by default so OS mic isn't locked away from SpeechRecognition)
  const [patientLang, setPatientLang] = useState<Language>('vi');
  const [handsFree, setHandsFree] = useState(true);
  const [rate, setRate] = useState(0.95);
  const [recordAudio, setRecordAudio] = useState(() => !isMobileBrowser());
  const [endSilence, setEndSilence] = useState(3000);
  const [micGain, setMicGain] = useState(2.2);
  const [noiseSup, setNoiseSup] = useState(false);
  const [mics, setMics] = useState<MicDevice[]>([]);
  const [micId, setMicId] = useState('');
  const [consentOpen, setConsentOpen] = useState(false);

  const stRef = useRef(st);
  const qRef = useRef<QuestionSpec | null>(null);
  const phaseRef = useRef<Phase>('idle');
  const langRef = useRef<Language>(patientLang);
  const handsFreeRef = useRef(handsFree);
  const endSilenceRef = useRef(endSilence);
  const rateRef = useRef(rate);
  const recRef = useRef<(EncounterRecorder & { setGain: (g: number) => void }) | null>(null);
  const listenRef = useRef<ListeningSession | null>(null);
  const startedRef = useRef<Date | null>(null);
  const lastFocusKey = useRef('');
  const retryRef = useRef(0);
  const lineId = useRef(1);
  /** bumped on every start/reset: callbacks of an older consultation are ignored */
  const genRef = useRef(0);
  const encounterId = useRef(`EN-${Date.now().toString(36).toUpperCase().slice(-6)}`);

  stRef.current = st;
  langRef.current = patientLang;
  handsFreeRef.current = handsFree;
  endSilenceRef.current = endSilence;
  rateRef.current = rate;

  const sttOk = isSpeechRecognitionSupported();
  const recOk = isRecordingSupported();
  const running = phase !== 'idle' && phase !== 'done';
  const step = stepOf(q, phase);

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const elapsedNow = () => recRef.current?.elapsed() ?? (startedRef.current ? (Date.now() - startedRef.current.getTime()) / 1000 : 0);
  const level = () => recRef.current?.level() ?? 0;
  const say = (key: 'afterInfo' | 'retry' | 'closing') => (langRef.current === 'en' ? TXT[key].en : fill(TXT[key].vi, stRef.current.demo));

  useEffect(() => {
    recRef.current?.setGain(micGain);
  }, [micGain]);
  // list microphones only once the consent dialog is opened (no device access on page load)
  useEffect(() => {
    if (consentOpen) listMicrophones().then(setMics).catch(() => {});
  }, [consentOpen]);
  useEffect(
    () => () => {
      listenRef.current?.cancel();
      stopSpeaking();
      recRef.current?.stop();
    },
    []
  );

  // spoken / pointed sites → main 3D body + summary
  const syncKey = `${st.regions.join(',')}|${st.radiation.map((r) => `${r.from}>${r.to}`).join(',')}`;
  useEffect(() => {
    if (st.regions.length || st.radiation.length) onSyncBody?.(st.regions, st.radiation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey]);

  function push(who: LogLine['who'], text: string, noteText?: string) {
    setLog((l) => [...l, { id: lineId.current++, who, text, t: elapsedNow(), note: noteText }]);
  }

  function cancelListening() {
    listenRef.current?.cancel();
    listenRef.current = null;
    setLiveRegions([]);
  }

  /** Ask every 3D view to turn toward these regions. */
  function pointTo(ids: string[], kind: FocusKind) {
    if (!ids.length) return;
    const key = `${kind}:${ids.join(',')}`;
    if (key === lastFocusKey.current) return;
    lastFocusKey.current = key;
    setFocus((f) => ({ ids, kind, nonce: (f?.nonce ?? 0) + 1 }));
  }

  function speakDoctor(text: string, onDone: () => void) {
    const lang = langRef.current;
    // run onDone exactly once — also when the voice is cut off or never reports its end
    let fired = false;
    const gen = genRef.current;
    const once = () => {
      if (fired) return;
      fired = true;
      window.clearTimeout(watchdog);
      if (gen !== genRef.current) return;
      onDone();
    };
    const watchdog = window.setTimeout(once, Math.min(40000, 3500 + (text.length * 85) / Math.max(0.5, rateRef.current)));
    const res = speakText(text, lang, { role: 'doctor', sex: 'female', emotion: 'warm', rate: rateRef.current, onEnd: once, onError: once });
    if (!res.ok) {
      setNotice(uiLang === 'vi' ? res.messageVi : res.messageEn ?? res.messageVi);
      once();
    }
  }

  function listen() {
    const ph = phaseRef.current;
    if (ph === 'paused' || ph === 'done' || ph === 'idle' || ph === 'greeting' || !qRef.current) return;
    if (!sttOk) {
      setPhaseBoth('awaiting');
      return;
    }
    const current = qRef.current;
    const long = current ? LONG_ANSWER.has(current.kind) : false;
    stopSpeaking();
    unlockAudio();
    listenRef.current?.cancel();
    setPartial('');
    setHeard(false);
    setPhaseBoth('listening');
    const handle = createListeningSession(
      langRef.current,
      {
        onSpeechStart: () => setHeard(true),
        onText: (t) => {
          setPartial(t);
          const live = extractBodyRegions(t);
          const ids = [...live.pain, ...live.radiation];
          if (ids.length) {
            setLiveRegions(ids);
            pointTo(ids, 'live');
          }
        },
        onError: (code) => {
          if (code === 'audio-capture' && recRef.current) {
            // Release MediaRecorder hardware lock so SpeechRecognition can hear the patient cleanly
            const r = recRef.current;
            recRef.current = null;
            r.stop()
              .then((blob) => {
                if (blob) setAudio({ blob, url: URL.createObjectURL(blob), mime: r.mimeType });
              })
              .catch(() => {});
            setRecordAudio(false);
            setNotice(
              uiLang === 'vi'
                ? 'Đã tự động tắt ghi file âm thanh để nhường micro cho nhận dạng giọng nói nhạy hơn.'
                : 'Paused background audio file recording so speech recognition has full microphone access.'
            );
            window.setTimeout(() => {
              if (phaseRef.current === 'listening' || phaseRef.current === 'awaiting') listen();
            }, 350);
            return;
          }
          if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
            setNotice(
              uiLang === 'vi'
                ? 'Trình duyệt chặn hoặc không tìm thấy micro. Hãy cho phép micro (biểu tượng ổ khóa trên thanh địa chỉ) hoặc gõ câu trả lời.'
                : 'Microphone blocked or missing — allow it, or type the answer.'
            );
          } else if (code === 'network') {
            setNotice(
              uiLang === 'vi'
                ? 'Mạng yếu khi nhận dạng giọng nói — hãy nói rõ gần micro hoặc gõ câu trả lời.'
                : 'Weak network during speech recognition — speak clearly or type the answer.'
            );
          } else if (code === 'start_failed') {
            setNotice(
              uiLang === 'vi'
                ? 'Chưa mở được micro tự động — bấm nút 🎙 màu đỏ/xanh để bắt đầu nói.'
                : 'Tap the 🎙 button to start speaking.'
            );
          }
        },
        onDone: (text) => {
          if (listenRef.current !== handle) return;
          listenRef.current = null;
          setLiveRegions([]);
          if (phaseRef.current !== 'listening') return;
          setPartial('');
          if (text.trim()) {
            retryRef.current = 0;
            submit(text.trim());
          } else {
            // Never nag the user to speak — simply return to ready state so they can tap 3D, tap quick options, type, or press 🎙 when needed.
            retryRef.current = 0;
            setPhaseBoth('awaiting');
          }
        },
      },
      {
        initialTimeoutMs: long ? 20000 : 15000,
        endSilenceMs: long ? endSilenceRef.current + 1000 : endSilenceRef.current,
        maxMs: long ? 120000 : 60000,
      }
    );
    listenRef.current = handle;
  }

  function ask(next: QuestionSpec, prefix = '') {
    cancelListening();
    qRef.current = next;
    setQ(next);
    setPhaseBoth('asking');
    const en = langRef.current === 'en';
    const main = en ? next.en : next.vi;
    push('doctor', main, en ? next.vi : next.en);
    if (next.kind === 'yesno') {
      const r = extractBodyRegions(next.vi);
      pointTo([...r.pain, ...r.radiation], 'question');
    }
    if (next.kind === 'location' && stRef.current.regions.length) pointTo(stRef.current.regions, 'patient');
    speakDoctor(prefix ? `${prefix} ${main}` : main, () => {
      if (phaseRef.current !== 'asking') return;
      // Only auto-open the mic for basic personal-info questions (name/age/sex).
      // For clinical symptoms, 3D pointing, pain score & follow-ups, wait quietly so the user
      // can tap the 3D body / quick answers without being forced to speak, and tap 🎙 only when needed.
      if (handsFreeRef.current && AUTO_LISTEN_KINDS.has(next.kind)) {
        window.setTimeout(listen, 480);
      } else {
        setPhaseBoth('awaiting');
      }
    });
  }

  function proceed(state: EncounterState, prefixOverride?: string) {
    const nq = nextQuestion(state, rankDiseases(state, 'vi'));
    if (!nq) {
      finish(true);
      return;
    }
    let prefix = prefixOverride;
    if (prefix === undefined) {
      const prev = qRef.current;
      if (prev && ['name', 'age', 'sex'].includes(prev.kind) && nq.kind === 'chief') prefix = say('afterInfo');
      else if (state.qa.length > 1 && Math.random() < 0.45) {
        const list = langRef.current === 'en' ? TXT.acks.en : TXT.acks.vi;
        prefix = fill(list[Math.floor(Math.random() * list.length)], state.demo);
      } else prefix = '';
    }
    const gen = genRef.current;
    window.setTimeout(() => {
      if (gen === genRef.current && phaseRef.current !== 'paused' && phaseRef.current !== 'done') ask(nq, prefix);
    }, 380);
  }

  function siteAck(ids: string[]) {
    if (langRef.current === 'en') {
      return `Got it — you have pain or discomfort in your ${ids.slice(0, 2).map((r) => REGION_MAP[r]?.en.toLowerCase()).join(' and ')}.`;
    }
    return `Dạ, tôi đã hiểu mình đang đau, không khỏe ở vùng ${ids.slice(0, 2).map((r) => REGION_MAP[r]?.vi.toLocaleLowerCase('vi')).join(' và ')} ạ.`;
  }

  function submit(answer: string) {
    const current = qRef.current;
    if (!current || phaseRef.current === 'idle' || phaseRef.current === 'done') return;
    cancelListening();
    setPhaseBoth('thinking');
    const prev = stRef.current;
    const { state, understood } = applyAnswer(prev, current, answer.slice(0, 1200), elapsedNow());
    stRef.current = state;
    setSt(state);
    push('patient', answer || (uiLang === 'vi' ? '(bỏ qua)' : '(skipped)'), understood.length ? understood.join(' · ') : undefined);
    const added = state.regions.filter((r) => !prev.regions.includes(r));
    let prefix: string | undefined;
    if (added.length) {
      pointTo(added, 'patient');
      prefix = siteAck(added);
    } else if (state.radiation.length > prev.radiation.length) {
      pointTo([state.radiation[state.radiation.length - 1].to], 'patient');
    }
    proceed(state, prefix);
  }

  /** The patient points at a region (3D body, 2D map or region name).
   *  Automatically understood as pain/discomfort at that site — no speaking required! */
  function pointOnBody(regionId: string) {
    const reg = REGION_MAP[regionId];
    if (!reg) return;
    let next = toggleRegion(stRef.current, reg.id, elapsedNow(), reg.vi);
    const removed = !next.regions.includes(reg.id);
    const cur = qRef.current;
    const ph = phaseRef.current;
    const answeringComplaintOrLocation =
      !removed &&
      cur &&
      (cur.kind === 'location' || cur.kind === 'chief') &&
      (ph === 'listening' || ph === 'awaiting' || ph === 'asking');

    if (!removed) {
      // Automatically record this 3D tap as pain/discomfort so the system understands without speech
      if (!next.chiefText) {
        next = {
          ...next,
          chiefText:
            langRef.current === 'en'
              ? `Pain / discomfort in ${reg.en.toLowerCase()}`
              : `Đau / không khỏe ở vùng ${reg.vi.toLocaleLowerCase('vi')}`,
        };
      }
      if (answeringComplaintOrLocation && cur) {
        const askedSet = new Set(next.asked);
        askedSet.add(cur.key);
        // If user tapped the 3D body directly during complaint ("chief"), also satisfy "location"
        // so the doctor does NOT ask them to confirm the location again!
        if (cur.kind === 'chief') askedSet.add('location');
        next = { ...next, asked: Array.from(askedSet) };
      }
    }

    stRef.current = next;
    setSt(next);
    if (ph !== 'idle') {
      const en = uiLang === 'en';
      push(
        'patient',
        removed
          ? `👆 ${en ? 'Unselected' : 'Bỏ chọn'}: ${en ? reg.en : reg.vi}`
          : `👆 ${en ? 'Pain / discomfort at' : 'Đau / không khỏe ở'}: ${en ? reg.en : reg.vi}`,
        removed
          ? undefined
          : en
            ? 'Understood from 3D body tap (no speech needed)'
            : 'Tự hiểu từ chạm 3D (không cần nói)'
      );
    }
    if (!removed) pointTo([reg.id], 'patient');
    if (answeringComplaintOrLocation) {
      cancelListening();
      stopSpeaking();
      setPhaseBoth('thinking');
      proceed(next, siteAck([reg.id]));
    }
  }

  async function begin() {
    genRef.current += 1;
    cancelListening();
    stopSpeaking();
    unlockAudio();
    qRef.current = null;
    setQ(null);
    setConsentOpen(false);
    setNotice('');
    setLog([]);
    // seed from what the body map / symptom tabs already hold
    const fromSession = findingsFromSession(session);
    const base = stRef.current.qa.length ? stRef.current : emptyEncounter();
    const seeded: EncounterState = {
      ...base,
      demo: { ...base.demo, sex: base.demo.sex, source: base.demo.source },
      findings: { ...fromSession.findings, ...base.findings },
      nrs: base.nrs ?? fromSession.nrs,
      regions: Array.from(new Set([...base.regions, ...session.markers.map((m) => m.regionId)])),
    };
    stRef.current = seeded;
    setSt(seeded);
    const now = new Date();
    startedRef.current = now;
    setStartedAt(now);
    encounterId.current = `EN-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    if (recordAudio && recOk) {
      try {
        recRef.current = await startRecorder({ deviceId: micId || undefined, gain: micGain, noiseSuppression: noiseSup });
        listMicrophones().then(setMics).catch(() => {});
      } catch {
        setNotice(uiLang === 'vi' ? 'Không mở được micro để ghi âm — vẫn tiếp tục buổi khám (có thể gõ câu trả lời).' : 'Could not start recording — continuing without audio.');
      }
    }
    push(
      'system',
      uiLang === 'vi'
        ? `Bắt đầu buổi khám ${encounterId.current}${recRef.current ? ' · đang ghi âm' : ''} · người bệnh nói ${langRef.current === 'en' ? 'tiếng Anh' : 'tiếng Việt'}`
        : `Encounter ${encounterId.current} started · patient speaks ${langRef.current === 'en' ? 'English' : 'Vietnamese'}`
    );
    // 1) greeting
    setPhaseBoth('greeting');
    const en = langRef.current === 'en';
    push('doctor', en ? TXT.greeting.en : TXT.greeting.vi, en ? TXT.greeting.vi : TXT.greeting.en);
    speakDoctor(en ? TXT.greeting.en : TXT.greeting.vi, () => {
      if (phaseRef.current !== 'greeting') return;
      // 2) information questions → 3) complaint → 4) point on the body → 5) follow-up
      proceed(stRef.current, '');
    });
  }

  function pause() {
    cancelListening();
    stopSpeaking();
    recRef.current?.pause();
    setPhaseBoth('paused');
  }

  function resume() {
    recRef.current?.resume();
    if (qRef.current) ask(qRef.current);
    else proceed(stRef.current, '');
  }

  async function finish(natural = false) {
    cancelListening();
    setPhaseBoth('done');
    setQ(null);
    qRef.current = null;
    const closing = say('closing');
    push('doctor', closing);
    speakText(closing, langRef.current, { role: 'doctor', emotion: 'warm', rate: rateRef.current });
    push('system', natural ? (uiLang === 'vi' ? 'AI đã đủ dữ kiện — kết thúc hỏi bệnh.' : 'Enough information gathered.') : uiLang === 'vi' ? 'Kết thúc theo yêu cầu.' : 'Ended by user.');
    setDurationSec(elapsedNow());
    const rec = recRef.current;
    recRef.current = null;
    if (rec) {
      const blob = await rec.stop();
      if (blob) setAudio({ blob, url: URL.createObjectURL(blob), mime: rec.mimeType });
    }
  }

  function reset() {
    genRef.current += 1;
    if (audio) URL.revokeObjectURL(audio.url);
    cancelListening();
    stopSpeaking();
    recRef.current?.stop();
    recRef.current = null;
    const fresh = emptyEncounter();
    stRef.current = fresh;
    setSt(fresh);
    setAudio(null);
    setLog([]);
    setQ(null);
    qRef.current = null;
    setFocus(null);
    lastFocusKey.current = '';
    startedRef.current = null;
    setStartedAt(null);
    setDurationSec(0);
    setPhaseBoth('idle');
  }

  function editDemo(patch: Partial<Demographics>, field: keyof Demographics['source']) {
    const next = { ...stRef.current, demo: { ...stRef.current.demo, ...patch, source: { ...stRef.current.demo.source, [field]: 'manual' as const } } };
    stRef.current = next;
    setSt(next);
  }

  const snapshot = useMemo<EncounterSnapshot | null>(
    () =>
      phase === 'idle' && !st.qa.length
        ? null
        : {
            st,
            startedAt: startedAt ? startedAt.toISOString() : null,
            durationSec: phase === 'done' ? durationSec : elapsedNow(),
            examiner,
            note,
            encounterId: encounterId.current,
            audio: audio ? { blob: audio.blob, mime: audio.mime } : null,
            done: phase === 'done',
          },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [st, phase === 'done', phase === 'idle', audio, examiner, note, startedAt, durationSec]
  );

  return {
    // state
    st, phase, q, log, partial, heard, notice, audio, startedAt, examiner, note, focus, liveRegions,
    running, step, sttOk, recOk, snapshot, durationSec,
    encounterId: encounterId.current,
    // settings
    patientLang, setPatientLang, handsFree, setHandsFree, rate, setRate, recordAudio, setRecordAudio,
    endSilence, setEndSilence, micGain, setMicGain, noiseSup, setNoiseSup, mics, micId, setMicId,
    consentOpen, setConsentOpen, setExaminer, setNote, setNotice,
    // actions
    begin, ask, submit, listen, finishTurn: () => listenRef.current?.finish(), pause, resume, finish, reset,
    pointOnBody, pointTo, editDemo, elapsedNow, level,
  };
}

export type Consultation = ReturnType<typeof useConsultation>;
