import {Patient} from './components/Patient';
import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  GraduationCap,
  Mic,
  Download,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Stethoscope,
} from './components/Icons';
import { PainWorkspace } from './components/PainWorkspace';
import { SymptomPanel } from './components/SymptomPanel';
import { InterviewPanel } from './components/InterviewPanel';
import { SimulationPanel } from './components/SimulationPanel';
import { SummarySidebar } from './components/SummarySidebar';
import { LiveDialoguePanel } from './components/LiveDialoguePanel';
import { EncounterPanel } from './components/EncounterPanel';
import { useConsultation } from './hooks/useConsultation';
import { ConsultConsent } from './components/ConsultConsent';
import { ReportPanel } from './components/ReportPanel';
import { emptyReportForm, type ReportForm } from './utils/medicalRecordReport';
import { DashboardStrip, ProgressRing, sessionProgress } from './components/DashboardStrip';
import type { RaycastHitPayload } from './components/Anatomy3DViewer';
import { REGION_MAP } from './data/anatomy';
import { SYMPTOMS } from './data/painOptions';
import {
  getVoiceAvailability,
  playSoftActivationTone,
  SpeakerRole,
  speakSequence,
  speakText,
  SpeechQueueItem,
  stopSpeaking,
  subscribeVoices,
  VoiceAvailability,
} from './services/speechAdapter';
import type {
  AnswerCode,
  BidirectionalUtterance,
  BodySex,
  ClinicalSession,
  InformantRole,
  Language,
  SeverityState,
  SimulationAttemptLog,
  SimulationCase,
  SymptomStatus,
} from './types/clinical';
import {
  buildPatientRegionSpeech,
  buildPatientSeveritySpeech,
  buildPatientSymptomSpeech,


  DialogueTurn,
  PatientHonorific,
  PatientQuickExpression,
  PatientSpokenReply,
  PredictedQuestion,
} from './utils/doctorPredictor';
import { buildBilingualSummary } from './utils/summaryBuilder';

type TabId = 'pain' | 'symptom' | 'phrases' | 'simulation' | 'encounter' | 'report';

function createEmptySession(sex: BodySex = 'male', simulationCaseId: string | null = null): ClinicalSession {
  return {
    sessionId: `demo_${Date.now().toString(36)}`,
    startedAt: new Date().toISOString(),
    sex,
    markers: [],
    radiationPaths: [],
    pain: {
      severity: { status: 'unknown' },
      quality: '',
      onset: '',
      duration: '',
      progression: '',
      aggravating: [],
      relieving: [],
      radiationText: '',
      informant: 'patient',
    },
    symptoms: [],
    symptomStatus: 'unknown',
    answers: {},
    utterances: [],
    summaryConfirmed: false,
    summaryConfirmedAt: null,
    simulationCaseId,
  };
}

export function App() {
  const [recordBody,setRecordBody]=useState(false);
  const [lang, setLang] = useState<Language>('vi');
  const [activeTab, setActiveTab] = useState<TabId>('pain');
  const [encounterOpened, setEncounterOpened] = useState(false);
  useEffect(() => {
    if (activeTab === 'encounter') setEncounterOpened(true);
  }, [activeTab]);
  const [session, setSession] = useState<ClinicalSession>(() => createEmptySession());
  const [attempts, setAttempts] = useState<SimulationAttemptLog[]>([]);
  useEffect(()=>{document.documentElement.lang=lang},[lang]);
  const [feedback, setFeedback] = useState<string>('');

  // Two-Way Lifelike Doctor ↔ Patient Dialogue & Voice Engine state
  const [speakerEnabled, setSpeakerEnabled] = useState<boolean>(true);
  const [autoRunOnClick, setAutoRunOnClick] = useState<boolean>(true);
  const [englishBridgeEnabled, setEnglishBridgeEnabled] = useState<boolean>(false);
  const [speechRate, setSpeechRate] = useState<number>(0.95);
  const [honorific, setHonorific] = useState<PatientHonorific>('bác');
  const [speakingRole, setSpeakingRole] = useState<SpeakerRole | null>(null);
  const [dialogueLog, setDialogueLog] = useState<DialogueTurn[]>([]);
  const [voiceAvail, setVoiceAvail] = useState<VoiceAvailability>(() => getVoiceAvailability());

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    return subscribeVoices(setVoiceAvail);
  }, []);

  const appendDialogueTurns = useCallback((...turns: Array<Omit<DialogueTurn, 'id' | 'timestamp'>>) => {
    const now = new Date().toISOString();
    setDialogueLog((prev) => [
      ...prev.slice(-20),
      ...turns.map((t, i) => ({
        ...t,
        id: `turn_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now,
      })),
    ]);
  }, []);

  // Clear confirmation whenever clinical state mutates so user always re-confirms edits
  const mutateSession = useCallback(
    (updater: (prev: ClinicalSession) => ClinicalSession) => {
      setSession((prev) => {
        const next = updater(prev);
        return {
          ...next,
          summaryConfirmed: false,
          summaryConfirmedAt: null,
        };
      });
    },
    []
  );

  const handleSpeak = useCallback(
    (text: string, targetLang: Language, forceEnable = false, role: SpeakerRole = 'doctor') => {
      if (forceEnable && !speakerEnabled) {
        setSpeakerEnabled(true);
      }
      if (!speakerEnabled && !forceEnable) {
        setFeedback(
          lang === 'vi'
            ? 'Loa đang tắt — bấm "Loa: BẬT" để nghe giọng nói.'
            : 'Voice speaker is muted — turn Voice ON to listen.'
        );
        return;
      }
      const res = speakText(text, targetLang, {
        rate: speechRate,
        role,
        onStart: () => setSpeakingRole(role),
        onEnd: () => setSpeakingRole(null),
        onError: () => setSpeakingRole(null),
      });
      setFeedback(lang === 'vi' ? res.messageVi : res.messageEn);
    },
    [lang, speakerEnabled, speechRate]
  );

  /**
   * Plays a lifelike two-way conversation exchange:
   * 1. Patient speaks in natural Vietnamese (warm patient pitch/cadence)
   * 2. Optional English audio bridge for Indian medical student
   * 3. Doctor warmly acknowledges and asks the next clinical follow-up
   */
  const playTwoWayExchange = useCallback(
    (
      patientTurn: { vi: string; en: string; tag?: string },
      doctorTurn?: { vi: string; en: string; tag?: string },
      rateOverride?: number
    ) => {
      playSoftActivationTone('patient');
      if (doctorTurn) {
        appendDialogueTurns(
          { speaker: 'patient', vi: patientTurn.vi, en: patientTurn.en, tag: patientTurn.tag },
          { speaker: 'doctor', vi: doctorTurn.vi, en: doctorTurn.en, tag: doctorTurn.tag }
        );
      } else {
        appendDialogueTurns({
          speaker: 'patient',
          vi: patientTurn.vi,
          en: patientTurn.en,
          tag: patientTurn.tag,
        });
      }

      if (!speakerEnabled) return;

      const sev = session.pain.severity.status === 'value' ? session.pain.severity.value : 0;
      const queue: SpeechQueueItem[] = [
        {
          text: patientTurn.vi,
          lang: 'vi',
          role: 'patient',
          sex: session.sex,
          emotion: sev >= 8 ? 'severe' : sev >= 5 ? 'pain' : 'neutral',
          onStart: () => setSpeakingRole('patient'),
        },
      ];
      if (englishBridgeEnabled && patientTurn.en) {
        queue.push({
          text: patientTurn.en,
          lang: 'en',
          role: 'student_en',
          onStart: () => setSpeakingRole('student_en'),
        });
      }
      if (doctorTurn && autoRunOnClick) {
        queue.push({
          text: doctorTurn.vi,
          lang: 'vi',
          role: 'doctor',
          onStart: () => setSpeakingRole('doctor'),
        });
      }

      const res = speakSequence(queue, rateOverride ?? speechRate, () => setSpeakingRole(null));
      setFeedback(lang === 'vi' ? res.messageVi : res.messageEn);
    },
    [appendDialogueTurns, speakerEnabled, englishBridgeEnabled, autoRunOnClick, speechRate, lang, session.sex, session.pain.severity]
  );

  const handleDoctorSpeak = useCallback(
    (vi: string, en: string, tag?: string, spokenLang: Language = 'vi') => {
      if (!speakerEnabled) setSpeakerEnabled(true);
      playSoftActivationTone('doctor');
      appendDialogueTurns({ speaker: 'doctor', vi, en, tag });
      const res = speakText(spokenLang === 'vi' ? vi : en, spokenLang, {
        rate: speechRate,
        role: 'doctor',
        onStart: () => setSpeakingRole('doctor'),
        onEnd: () => setSpeakingRole(null),
        onError: () => setSpeakingRole(null),
      });
      setFeedback(lang === 'vi' ? res.messageVi : res.messageEn);
    },
    [speakerEnabled, appendDialogueTurns, speechRate, lang]
  );

  const handleStopSpeech = useCallback(() => {
    stopSpeaking();
    setSpeakingRole(null);
  }, []);

  const handleAddOrToggleMarker = useCallback(
    (
      hit: RaycastHitPayload,
      source: '3d_raycast' | '2d_fallback' | 'list_select',
      forceAdd = false
    ) => {
      const reg = REGION_MAP[hit.regionId];
      if(lang==='en' && !recordBody && reg){
        handleDoctorSpeak(`Bác có đau ở vùng ${reg.vi.toLowerCase()} không ạ?`,`Do you have pain in your ${reg.en.toLowerCase()}?`,reg.en,'vi');
        return;
      }
      const addedRegion = forceAdd || !session.markers.some(m=>m.regionId===hit.regionId);
      mutateSession((prev) => {
        const existingIdx = prev.markers.findIndex((m) => m.regionId === hit.regionId);
        if (existingIdx >= 0 && !forceAdd) {
          const updated = prev.markers.filter((m) => m.regionId !== hit.regionId);
          return { ...prev, markers: updated };
        }

        const marker = {
          id: `mk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          meshId: hit.meshId,
          regionId: hit.regionId,
          laterality: hit.laterality,
          point: hit.point,
          normal: hit.normal,
          timestamp: new Date().toISOString(),
          source,
        };
        return { ...prev, markers: [...prev.markers, marker] };
      });

      if(addedRegion && reg && lang==='vi'){
        const line=buildPatientRegionSpeech(reg,honorific);
        appendDialogueTurns({speaker:'patient',...line,tag:reg.vi});
        if(speakerEnabled) handleSpeak(line.en,'en',false,'student_en');
      }
    },
    [lang,recordBody,session.markers,handleDoctorSpeak,mutateSession,honorific,appendDialogueTurns,speakerEnabled,handleSpeak]
  );

  const handleRemoveMarker = useCallback(
    (markerId: string) => {
      mutateSession((prev) => ({
        ...prev,
        markers: prev.markers.filter((m) => m.id !== markerId),
      }));
    },
    [mutateSession]
  );

  const handleUpdateMarkerNote = useCallback(
    (markerId: string, note: string) => {
      mutateSession((prev) => ({
        ...prev,
        markers: prev.markers.map((m) => (m.id === markerId ? { ...m, note } : m)),
      }));
    },
    [mutateSession]
  );

  const handleAddRadiation = useCallback(
    (
      fromRegionId: string,
      toRegionId: string,
      fromPoint?: [number, number, number],
      toPoint?: [number, number, number]
    ) => {
      mutateSession((prev) => ({
        ...prev,
        radiationPaths: [
          ...prev.radiationPaths,
          {
            id: `rad_${Date.now()}`,
            fromRegionId,
            toRegionId,
            fromPoint,
            toPoint,
            timestamp: new Date().toISOString(),
          },
        ],
      }));
    },
    [mutateSession]
  );

  const handleRemoveRadiation = useCallback(
    (id: string) => {
      mutateSession((prev) => ({
        ...prev,
        radiationPaths: prev.radiationPaths.filter((r) => r.id !== id),
      }));
    },
    [mutateSession]
  );

  /** Pain sites the patient said (or pointed to) in the voice encounter → main 3D body. Adds only, never removes. */
  const handleEncounterSync = useCallback(
    (regions: string[], radiation: Array<{ from: string; to: string }>, note = 'Từ buổi khám bằng giọng nói') => {
      mutateSession((prev) => {
        const have = new Set(prev.markers.map((m) => m.regionId));
        const now = new Date().toISOString();
        const added = regions
          .filter((rid) => !have.has(rid) && REGION_MAP[rid])
          .map((rid, i) => ({
            id: `enc_${rid}_${Date.now()}_${i}`,
            meshId: `region__${rid}`,
            regionId: rid,
            laterality: REGION_MAP[rid].laterality,
            point: [0, 1, 0.12] as [number, number, number],
            normal: [0, 0, 1] as [number, number, number],
            timestamp: now,
            note,
            source: 'list_select' as const,
          }));
        const newRad = radiation
          .filter((r) => !prev.radiationPaths.some((p) => p.fromRegionId === r.from && p.toRegionId === r.to))
          .map((r, i) => ({ id: `rad_enc_${Date.now()}_${i}`, fromRegionId: r.from, toRegionId: r.to, timestamp: now }));
        if (!added.length && !newRad.length) return prev;
        return { ...prev, markers: [...prev.markers, ...added], radiationPaths: [...prev.radiationPaths, ...newRad] };
      });
    },
    [mutateSession]
  );

  /** One voice consultation shared by the 3D body tab and the AI exam tab. */
  const consult = useConsultation(session, lang, handleEncounterSync);
  const [reportForm, setReportForm] = useState<ReportForm>(() => emptyReportForm());
  // spoken pain score → main session severity
  useEffect(() => {
    const value = consult.st.nrs;
    if (value === null || consult.phase === 'idle') return;
    mutateSession((prev) =>
      prev.pain.severity.status === 'value' && prev.pain.severity.value === value ? prev : { ...prev, pain: { ...prev.pain, severity: { status: 'value', value } } }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consult.st.nrs]);

  const handleUpdateSeverity = useCallback(
    (severity: SeverityState) => {
      mutateSession((prev) => ({
        ...prev,
        pain: { ...prev.pain, severity },
      }));
      if (severity.status === 'value' && autoRunOnClick) {
        const sp = buildPatientSeveritySpeech(severity.value, honorific);
        playTwoWayExchange(
          { vi: sp.patientVi, en: sp.patientEn, tag: `NRS ${severity.value}/10` },
          { vi: sp.doctorAckVi, en: sp.doctorAckEn, tag: `NRS ${severity.value}/10` }
        );
      }
    },
    [mutateSession, autoRunOnClick, honorific, playTwoWayExchange]
  );

  const handleUpdatePainField = useCallback(
    (field: 'quality' | 'onset' | 'duration' | 'progression' | 'radiationText', value: string) => {
      mutateSession((prev) => ({
        ...prev,
        pain: { ...prev.pain, [field]: value },
      }));
    },
    [mutateSession]
  );

  const handleTogglePainFactor = useCallback(
    (field: 'aggravating' | 'relieving', factorId: string) => {
      mutateSession((prev) => {
        const list = prev.pain[field];
        const next = list.includes(factorId)
          ? list.filter((x) => x !== factorId)
          : [...list, factorId];
        return { ...prev, pain: { ...prev.pain, [field]: next } };
      });
    },
    [mutateSession]
  );

  const handleToggleSymptom = useCallback(
    (id: string) => {
      const added = !session.symptoms.includes(id);
      mutateSession((prev) => {
        const exists = prev.symptoms.includes(id);

        const next = exists ? prev.symptoms.filter((s) => s !== id) : [...prev.symptoms, id];
        return {
          ...prev,
          symptoms: next,
          symptomStatus: next.length > 0 ? 'selected' : 'unknown',
        };
      });

      const sx=SYMPTOMS.find(s=>s.id===id);
      if(added && sx && lang==='vi'){
        const line=buildPatientSymptomSpeech(sx.vi,sx.en,honorific);
        appendDialogueTurns({speaker:'patient',...line,tag:sx.vi});
        if(speakerEnabled) handleSpeak(line.en,'en',false,'student_en');
      }
    },
    [session.symptoms,lang,mutateSession,honorific,appendDialogueTurns,speakerEnabled,handleSpeak]
  );

  const handleSetSymptomStatus = useCallback(
    (status: SymptomStatus) => {
      mutateSession((prev) => ({
        ...prev,
        symptoms: [],
        symptomStatus: status,
      }));
    },
    [mutateSession]
  );

  const handleRecordAnswer = useCallback(
    (phraseId: string, answer: AnswerCode, verbatimNote?: string, informant: InformantRole = 'patient') => {
      mutateSession((prev) => ({
        ...prev,
        answers: {
          ...prev.answers,
          [phraseId]: {
            phraseId,
            answer,
            verbatimNote,
            informant,
            confirmed: true,
            timestamp: new Date().toISOString(),
          },
        },
      }));
    },
    [mutateSession]
  );

  const handlePatientAnswerQuestion = useCallback(
    (q: PredictedQuestion, reply: PatientSpokenReply, nextQuestion?: PredictedQuestion) => {
      handleRecordAnswer(q.phraseId, reply.code, undefined, 'patient');
      // Patient speaks natural Vietnamese answer -> Doctor smoothly asks the next predicted question!
      playTwoWayExchange(
        { vi: reply.spokenVi, en: reply.spokenEn, tag: q.reasonVi },
        nextQuestion
          ? {
              vi: `Dạ con đã ghi nhận ạ. ${nextQuestion.vi}`,
              en: `Noted. ${nextQuestion.en}`,
              tag: nextQuestion.reasonVi,
            }
          : undefined
      );
    },
    [handleRecordAnswer, playTwoWayExchange]
  );

  const handlePatientSpeakExpression = useCallback(
    (expr: PatientQuickExpression) => {
      let nextRate = speechRate;
      if (expr.id === 'pt_speak_slow') {
        nextRate = 0.82;
        setSpeechRate(0.82);
      }
      playTwoWayExchange(
        { vi: expr.spokenVi, en: expr.spokenEn, tag: 'Người bệnh chủ động nói' },
        { vi: expr.doctorAckVi, en: expr.doctorAckEn, tag: 'Bác sĩ đáp lại' },
        nextRate
      );
    },
    [speechRate, playTwoWayExchange]
  );

  const handlePatientCustomSpeak = useCallback(
    (textVi: string) => {
      playTwoWayExchange(
        {
          vi: textVi,
          en: `[Patient verbatim VI] ${textVi}`,
          tag: 'Người bệnh nhập',
        },
        {
          vi: `Dạ con đã nghe rõ ý của ${honorific} ạ. ${honorific} có thể chỉ thêm trên mô hình 3D hoặc trả lời câu kế tiếp nhé.`,
          en: 'I heard you clearly. You may point on the 3D body or continue with the next question.',
          tag: 'Bác sĩ ghi nhận',
        }
      );
    },
    [playTwoWayExchange, honorific]
  );

  const handleAddUtterance = useCallback(
    (u: BidirectionalUtterance) => {
      mutateSession((prev) => ({
        ...prev,
        utterances: [u, ...prev.utterances],
      }));
    },
    [mutateSession]
  );

  const handleToggleConfirmUtterance = useCallback(
    (id: string) => {
      mutateSession((prev) => ({
        ...prev,
        utterances: prev.utterances.map((u) =>
          u.id === id ? { ...u, confirmed: !u.confirmed } : u
        ),
      }));
    },
    [mutateSession]
  );

  const handleToggleConfirmSummary = () => {
    setSession((prev) => ({
      ...prev,
      summaryConfirmed: !prev.summaryConfirmed,
      summaryConfirmedAt: !prev.summaryConfirmed ? new Date().toLocaleTimeString() : null,
    }));
  };

  const handleCopySummary = async () => {
    if (!session.summaryConfirmed) return;
    const text = `${buildBilingualSummary(session, 'vi')}\n\n${buildBilingualSummary(session, 'en')}`;
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(
        lang === 'vi' ? 'Đã sao chép bản tóm tắt đã xác nhận.' : 'Confirmed bilingual summary copied.'
      );
    } catch {
      setFeedback(
        lang === 'vi'
          ? 'Trình duyệt chặn clipboard. Hãy bôi đen và sao chép trực tiếp.'
          : 'Clipboard unavailable. Select and copy the text manually.'
      );
    }
  };

  const handleExportJson = () => {
    if (!session.summaryConfirmed) return;
    const payload = {
      disclaimer: 'TRAINING / SIMULATION EXPORT ONLY — NO REAL PATIENT IDENTIFIERS — NOT A DIAGNOSIS',
      exportedAt: new Date().toISOString(),
      session,
      summaryVi: buildBilingualSummary(session, 'vi'),
      summaryEn: buildBilingualSummary(session, 'en'),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medibridge-demo-${session.sessionId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback(lang === 'vi' ? 'Đã tải xuống tệp JSON mô phỏng.' : 'Downloaded demo JSON file.');
  };

  const handleResetSession = () => {
    if (
      window.confirm(
        'Xóa toàn bộ lựa chọn của phiên này? / Clear all selections in this session?'
      )
    ) {
      stopSpeaking();
      setSpeakingRole(null);
      setDialogueLog([]);
      setSession(createEmptySession(session.sex, null));
      consult.reset();
      setReportForm(emptyReportForm());
      setFeedback(lang === 'vi' ? 'Đã xóa phiên.' : 'Session cleared.');
    }
  };

  const handleStartSimulation = (simCase: SimulationCase) => {
    stopSpeaking();
    setSpeakingRole(null);
    setDialogueLog([]);
    setSession(createEmptySession(simCase.sex, simCase.id));
    setActiveTab('pain');
    setFeedback(
      lang === 'vi'
        ? `Đã bắt đầu tình huống mô phỏng: ${simCase.titleVi}`
        : `Started simulation: ${simCase.titleEn}`
    );
  };

  const handleSubmitAttempt = (simCase: SimulationCase, score: number, maxScore: number) => {
    setAttempts((prev) => [
      {
        id: `att_${Date.now()}`,
        caseId: simCase.id,
        caseTitleEn: simCase.titleEn,
        completedAt: new Date().toISOString(),
        score,
        maxScore,
        regionsSelected: session.markers.length,
        phrasesAnswered: Object.keys(session.answers).length,
        confirmedSummary: session.summaryConfirmed,
      },
      ...prev,
    ]);
    setFeedback(
      lang === 'vi'
        ? `Đã lưu kết quả mô phỏng (${score}/${maxScore}) vào bảng thống kê cục bộ.`
        : `Recorded synthetic simulation attempt (${score}/${maxScore}).`
    );
  };

  const progress = sessionProgress(session);
  const tabs: Array<{ id: TabId; icon: JSX.Element; vi: string; en: string; shortVi: string; shortEn: string; count: number }> = [
    { id: 'pain', icon: <Activity size={18} />, vi: 'Cơ thể 3D', en: '3D Body Map', shortVi: 'Cơ thể', shortEn: 'Body', count: session.markers.length },
    { id: 'symptom', icon: <Stethoscope size={18} />, vi: 'Triệu chứng', en: 'Symptoms', shortVi: 'Triệu chứng', shortEn: 'Symptoms', count: session.symptoms.length },
    { id: 'phrases', icon: <MessageSquare size={18} />, vi: 'Thư viện 108 câu', en: '108-Phrase Library', shortVi: 'Hỏi bệnh', shortEn: 'Phrases', count: Object.keys(session.answers).length },
    { id: 'simulation', icon: <GraduationCap size={18} />, vi: 'Mô phỏng bệnh nhân', en: 'Patient Simulation', shortVi: 'Mô phỏng', shortEn: 'Simulate', count: attempts.length },
    { id: 'encounter', icon: <Mic size={18} />, vi: 'Khám bằng giọng nói (AI)', en: 'Voice Exam (AI)', shortVi: 'Khám AI', shortEn: 'AI Exam', count: 0 },
    { id: 'report', icon: <Download size={18} />, vi: 'Báo cáo – Bệnh án', en: 'Report – Medical record', shortVi: 'Báo cáo', shortEn: 'Report', count: 0 },
  ];
  const activeTabInfo = tabs.find((t) => t.id === activeTab)!;

  return (
    <div className="app-shell app-v2">
      <aside className="side-nav" aria-label={lang === 'vi' ? 'Điều hướng' : 'Navigation'}>
        <a className="side-brand" href="#main">
          <img src="/assets/ctump-logo.png" alt="Trường Đại học Y Dược Cần Thơ" width={52} height={52} />
          <span>
            <strong>MediBridge 3D</strong>
            <small>{lang === 'vi' ? 'Trường ĐH Y Dược Cần Thơ' : 'Can Tho Univ. of Medicine & Pharmacy'}</small>
          </span>
        </a>

        <p className="side-label">{lang === 'vi' ? 'Không gian làm việc' : 'Workspace'}</p>
        <nav className="main-tabs" aria-label="Clinical workspace tabs">
          {tabs.map((t, i) => (
            <button
              key={t.id}
              type="button"
              data-tab={t.id}
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
            >
              <span className="tab-icon">{t.icon}</span>
              <span className="tab-label">
                <span className="tab-num">{i + 1}.</span> {lang === 'vi' ? t.vi : t.en}
              </span>
              <span className="tab-short">{lang === 'vi' ? t.shortVi : t.shortEn}</span>
              {t.count > 0 && <span className="tab-count">{t.count}</span>}
            </button>
          ))}
        </nav>

        <div className="side-progress">
          <ProgressRing pct={progress.pct} size={56} />
          <div>
            <strong>{lang === 'vi' ? 'Tiến độ phiên' : 'Session progress'}</strong>
            <small>
              {progress.done}/{progress.steps.length} {lang === 'vi' ? 'bước hoàn thành' : 'steps done'}
            </small>
          </div>
        </div>

        <p className="side-foot">
          <ShieldAlert size={14} />
          {lang === 'vi' ? 'Phiên chỉ lưu trong bộ nhớ · không lưu dữ liệu cá nhân' : 'In-memory only · zero PII stored'}
        </p>
      </aside>

      <div className="app-body">
      <header className="topbar">
        <a className="brand" href="#main">
          <img className="brand-logo" src="/assets/ctump-logo.png" alt="" width={40} height={40} />
          <span className="brand-text">
            <strong>MediBridge 3D</strong>
            <small>
              {lang === 'vi'
                ? 'Giao tiếp lâm sàng Việt–Anh · Đào tạo CTUMP'
                : 'Bilingual Clinical Communication · CTUMP Training'}
            </small>
          </span>
        </a>
        <div className="topbar-crumb">
          <small>{lang === 'vi' ? 'Bảng điều khiển' : 'Dashboard'}</small>
          <strong>{lang === 'vi' ? activeTabInfo.vi : activeTabInfo.en}</strong>
        </div>

        <div className="topbar-controls">
          <div className="mode-switch" role="group" aria-label="Interface Mode">
            <button
              id="patientMode"
              type="button"
              aria-pressed={lang === 'vi'}
              onClick={() => {handleStopSpeech();setFeedback('');setLang('vi');setRecordBody(false)}}
            >
              <span className="ms-short">VI</span>
              <span className="ms-long">Tiếng Việt · Bệnh nhân</span>
            </button>
            <button
              id="studentMode"
              type="button"
              aria-pressed={lang === 'en'}
              onClick={() => {handleStopSpeech();setFeedback('');setLang('en');setRecordBody(false)}}
            >
              <span className="ms-short">EN</span>
              <span className="ms-long">English · Clinician</span>
            </button>
          </div>
          <button
            id="newSession"
            type="button"
            className="secondary-btn"
            onClick={handleResetSession}
          >
            <RotateCcw size={15} /> <span className="btn-text">{lang === 'vi' ? 'Phiên mới' : 'New session'}</span>
          </button>
        </div>
      </header>

      <main id="main" className="main-container">
        <div className="compact-hero-row">
          <div>
            <p className="hero-eyebrow">
              {lang === 'vi' ? 'Phòng khám mô phỏng song ngữ' : 'Bilingual simulated clinic'}
            </p>
            <h1 id="introTitle">
              {lang === 'vi' ? 'Bạn đang cảm thấy thế nào?' : 'How are you feeling today?'}
            </h1>
          </div>
          <div className="safety-notice compact-notice" role="note">
            <ShieldAlert size={15} />
            <span>
              {lang === 'vi'
                ? 'Bản mẫu đào tạo · Không nhập tên/CCCD · Không thay thế chẩn đoán.'
                : 'Training prototype · Do not enter PII · Not for clinical diagnosis.'}
            </span>
          </div>
        </div>

        <DashboardStrip session={session} lang={lang} attempts={attempts} />

        {/* Clean, Uncluttered Two-Way Live Dialogue Hub (Doctor ↔ Patient) */}
        <LiveDialoguePanel
          session={session}
          lang={lang}
          speakerEnabled={speakerEnabled}
          autoRunOnClick={autoRunOnClick}
          englishBridgeEnabled={englishBridgeEnabled}
          speechRate={speechRate}
          honorific={honorific}
          speakingRole={speakingRole}
          voiceAvail={voiceAvail}
          dialogueLog={dialogueLog}
          onToggleSpeaker={() => {
            if (speakerEnabled) {
              stopSpeaking();
              setSpeakingRole(null);
            }
            setSpeakerEnabled((s) => !s);
          }}
          onToggleAutoRun={() => setAutoRunOnClick((a) => !a)}
          onToggleEnglishBridge={() => setEnglishBridgeEnabled((b) => !b)}
          onChangeSpeechRate={setSpeechRate}
          onChangeHonorific={setHonorific}
          onDoctorSpeak={handleDoctorSpeak}
          onPatientAnswerQuestion={handlePatientAnswerQuestion}
          onPatientSpeakExpression={handlePatientSpeakExpression}
          onPatientCustomSpeak={handlePatientCustomSpeak}
          onStopSpeech={handleStopSpeech}
        />


        <div className="workspace-layout" data-full={activeTab === 'encounter' || activeTab === 'report'}>
          <div className="workspace-main">
            {session.simulationCaseId && activeTab !== 'encounter' && activeTab !== 'report' && <Patient key={session.simulationCaseId} id={session.simulationCaseId} vi={lang==="vi"}/>}
            {activeTab==='pain' && <div className="bridge-mode">
              {lang==='vi' ? 'Chạm vị trí đau · Phát tiếng Anh' : <>
                <button aria-pressed={!recordBody} onClick={()=>setRecordBody(false)}>Ask in Vietnamese</button>
                <button aria-pressed={recordBody} onClick={()=>setRecordBody(true)}>Mark confirmed pain</button>
              </>}
            </div>}
            {activeTab === 'pain' && (
              <PainWorkspace
                session={session}
                lang={lang}
                onChangeSex={(sex) => mutateSession((prev) => ({ ...prev, sex }))}
                onAddOrToggleMarker={handleAddOrToggleMarker}
                onRemoveMarker={handleRemoveMarker}
                onUpdateMarkerNote={handleUpdateMarkerNote}
                onAddRadiation={handleAddRadiation}
                onRemoveRadiation={handleRemoveRadiation}
                onUpdateSeverity={handleUpdateSeverity}
                onUpdatePainField={handleUpdatePainField}
                onTogglePainFactor={handleTogglePainFactor}
                onChangeInformant={(informant) =>
                  mutateSession((prev) => ({ ...prev, pain: { ...prev.pain, informant } }))
                }
                onSpeakPrompt={(t, l) => handleSpeak(t, l, true, 'doctor')}
                consult={consult}
                onOpenEncounter={() => setActiveTab('encounter')}
                onOpenReport={() => setActiveTab('report')}
              />
            )}

            {activeTab === 'symptom' && (
              <SymptomPanel
                lang={lang}
                selectedSymptoms={session.symptoms}
                symptomStatus={session.symptomStatus}
                onToggleSymptom={handleToggleSymptom}
                onSetSymptomStatus={handleSetSymptomStatus}
                onSpeak={(t, l) => handleSpeak(t, l, true, l==='en'?'student_en':'doctor')}
              />
            )}

            {activeTab === 'phrases' && (
              <InterviewPanel
                lang={lang}
                answers={session.answers}
                utterances={session.utterances}
                onRecordAnswer={handleRecordAnswer}
                onAddUtterance={handleAddUtterance}
                onToggleConfirmUtterance={handleToggleConfirmUtterance}
                onSpeak={(t, l) => handleSpeak(t, l, true, 'doctor')}
              />
            )}

            {activeTab === 'simulation' && (
              <SimulationPanel
                lang={lang}
                session={session}
                attempts={attempts}
                onStartCase={handleStartSimulation}
                onExitCase={() =>
                  mutateSession((prev) => ({ ...prev, simulationCaseId: null }))
                }
                onSubmitAttempt={handleSubmitAttempt}
                onSpeak={(t, l) => handleSpeak(t, l, true, 'patient')}
              />
            )}

            {/* Kept mounted once opened so an encounter keeps recording while browsing other tabs */}
            {(activeTab === 'encounter' || encounterOpened) && (
              <div hidden={activeTab !== 'encounter'}>
                <EncounterPanel
                  c={consult}
                  session={session}
                  lang={lang}
                  visible={activeTab === 'encounter'}
                  onOpenReport={() => setActiveTab('report')}
                />
              </div>
            )}

            {activeTab === 'report' && (
              <ReportPanel
                session={session}
                lang={lang}
                encounter={consult.snapshot}
                clips={[]}
                form={reportForm}
                onFormChange={setReportForm}
                onGoTo={(t) => setActiveTab(t)}
              />
            )}
            <ConsultConsent c={consult} lang={lang} />
          </div>

          {activeTab !== 'encounter' && activeTab !== 'report' && <SummarySidebar
            session={session}
            lang={lang}
            feedback={feedback}
            onToggleConfirmSummary={handleToggleConfirmSummary}
            onCopySummary={handleCopySummary}
            onExportJson={handleExportJson}
            onSpeak={(t, l) => handleSpeak(t, l, true, 'doctor')}
          />}
        </div>
      </main>

      <footer className="app-footer">
        <p>
          MediBridge 3D · Educational Prototype · In-memory session only (zero PII stored) · Not for
          clinical diagnosis or treatment.
        </p>
        <p className="footer-credits">
          3D Surface: MakeHuman / MPFB2 (CC0 1.0) · Internal Anatomy Layers: BodyParts3D, Copyright
          © 2008 Life Science Integrated Database Center (DBCLS), CC BY-SA 2.1 Japan · Local 2D
          illustrations: assets/body-map.png & assets/symptoms.png. · Logo © Trường Đại học Y Dược Cần Thơ.
        </p>
      </footer>
      </div>
    </div>
  );
}

export default App;


