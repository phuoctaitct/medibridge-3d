import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageSquare,
  Sparkles,
  Stethoscope,
  StopCircle,
  Volume2,
  VolumeX,
  Zap,
} from './Icons';
import type { SpeakerRole, VoiceAvailability } from '../services/speechAdapter';
import type { AnswerCode, ClinicalSession, Language } from '../types/clinical';
import {
  buildPatientReplyOptions,
  DialogueTurn,
  getDoctorGreetingScripts,
  getPatientQuickExpressions,
  PatientHonorific,
  PatientQuickExpression,
  PatientSpokenReply,
  PredictedQuestion,
  predictNextDoctorQuestions,
} from '../utils/doctorPredictor';

interface LiveDialoguePanelProps {
  session: ClinicalSession;
  lang: Language;
  speakerEnabled: boolean;
  autoRunOnClick: boolean;
  englishBridgeEnabled: boolean;
  speechRate: number;
  honorific: PatientHonorific;
  speakingRole: SpeakerRole | null;
  voiceAvail: VoiceAvailability;
  dialogueLog: DialogueTurn[];
  onToggleSpeaker: () => void;
  onToggleAutoRun: () => void;
  onToggleEnglishBridge: () => void;
  onChangeSpeechRate: (rate: number) => void;
  onChangeHonorific: (h: PatientHonorific) => void;
  onDoctorSpeak: (vi: string, en: string, tag?: string, spokenLang?: Language) => void;
  onPatientAnswerQuestion: (
    q: PredictedQuestion,
    reply: PatientSpokenReply,
    nextQuestion?: PredictedQuestion
  ) => void;
  onPatientSpeakExpression: (expr: PatientQuickExpression) => void;
  onPatientCustomSpeak: (textVi: string) => void;
  onStopSpeech: () => void;
}

const HONORIFICS: Array<{ id: PatientHonorific; label: string }> = [
  { id: 'bác', label: 'Dạ thưa bác' },
  { id: 'cô', label: 'Dạ thưa cô' },
  { id: 'chú', label: 'Dạ thưa chú' },
  { id: 'anh/chị', label: 'Dạ anh/chị' },
];

export const LiveDialoguePanel: React.FC<LiveDialoguePanelProps> = ({
  session,
  lang,
  speakerEnabled,
  autoRunOnClick,
  englishBridgeEnabled,
  speechRate,
  honorific,
  speakingRole,
  voiceAvail,
  dialogueLog,
  onToggleSpeaker,
  onToggleAutoRun,
  onToggleEnglishBridge,
  onChangeSpeechRate,
  onChangeHonorific,
  onDoctorSpeak,
  onPatientAnswerQuestion,
  onPatientSpeakExpression,
  onPatientCustomSpeak,
  onStopSpeech,
}) => {
  // Progressive disclosure: hide secondary drawers by default so UI is calm & uncluttered!
  const [showHiddenPrompts, setShowHiddenPrompts] = useState(false);
  const [showPatientExtras, setShowPatientExtras] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [pinnedQuestionId, setPinnedQuestionId] = useState<string | null>(null);
  const [patientInput, setPatientInput] = useState('');

  const greetingScripts = useMemo(() => getDoctorGreetingScripts(honorific), [honorific]);
  const patientExpressions = useMemo(() => getPatientQuickExpressions(honorific), [honorific]);
  const prediction = useMemo(
    () => predictNextDoctorQuestions(session, honorific),
    [session, honorific]
  );

  // Pick ONLY ONE active focus question to display cleanly (others stay neatly hidden in drawer)
  const focusedQuestion: PredictedQuestion | null = useMemo(() => {
    if (pinnedQuestionId) {
      const found = prediction.questions.find((q) => q.id === pinnedQuestionId);
      if (found) return found;
    }
    return prediction.questions.find((q) => !q.answered) ?? prediction.questions[0] ?? null;
  }, [prediction.questions, pinnedQuestionId]);

  const replyOptions = useMemo(
    () => (focusedQuestion ? buildPatientReplyOptions(focusedQuestion, honorific) : []),
    [focusedQuestion, honorific]
  );

  const visibleTurns = dialogueLog.slice(-3);

  const handleStartGreeting = () => {
    const first = greetingScripts[0];
    onDoctorSpeak(first.vi, first.en, lang === 'vi' ? 'Bác sĩ mở đầu' : 'Doctor opening', 'vi');
  };

  const handlePickHiddenQuestion = (q: PredictedQuestion) => {
    setPinnedQuestionId(q.id);
    onDoctorSpeak(q.vi, q.en, lang === 'vi' ? q.reasonVi : q.reasonEn, 'vi');
  };

  const handlePatientTapReply = (reply: PatientSpokenReply) => {
    if (!focusedQuestion) return;
    const nextUnanswered = prediction.questions.find(
      (cand) => cand.id !== focusedQuestion.id && !cand.answered
    );
    setPinnedQuestionId(nextUnanswered?.id ?? null);
    onPatientAnswerQuestion(focusedQuestion, reply, nextUnanswered);
  };

  const handleCustomPatientSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = patientInput.trim();
    if (!clean) return;
    onPatientCustomSpeak(clean);
    setPatientInput('');
  };

  const currentAns: AnswerCode | undefined = focusedQuestion
    ? session.answers[focusedQuestion.phraseId]?.answer
    : undefined;

  return (
    <section
      className="dialogue-hub"
      aria-labelledby="dialogueHubTitle"
      data-testid="doctor-assistant"
    >
      {/* Compact, Serene Top Action Row */}
      <div className="dialogue-hub-bar">
        <div className="hub-left">
          <button
            type="button"
            className="da-thua-btn"
            data-testid="da-thua-launch"
            onClick={handleStartGreeting}
          >
            <Stethoscope size={17} />
            <span>
              {lang === 'vi'
                ? `Dạ thưa ${honorific} · Bắt đầu hỏi thăm`
                : `Start Greeting ("Dạ thưa ${honorific}")`}
            </span>
          </button>

          <div className="hub-status-meta">
            <strong id="dialogueHubTitle">
              {lang === 'vi'
                ? 'Hội thoại Bác sĩ ↔ Người bệnh'
                : 'Live Doctor ↔ Patient Dialogue'}
            </strong>
            <small>
              {lang === 'vi' ? prediction.stageLabelVi : prediction.stageLabelEn} ·{' '}
              {prediction.completionPct}%
            </small>
          </div>
        </div>

        <div className="hub-controls">
          <button
            type="button"
            className={`voice-pill ${speakerEnabled ? 'on' : 'off'}`}
            data-testid="toggle-speaker"
            aria-pressed={speakerEnabled}
            onClick={onToggleSpeaker}
          >
            {speakerEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>
              {lang === 'vi'
                ? speakerEnabled
                  ? 'Loa: BẬT'
                  : 'Loa: TẮT'
                : speakerEnabled
                  ? 'Voice: ON'
                  : 'Voice: OFF'}
            </span>
          </button>

          <button
            type="button"
            className={`voice-pill ${showHiddenPrompts ? 'on' : ''}`}
            data-testid="toggle-hidden-prompts"
            aria-expanded={showHiddenPrompts}
            onClick={() => setShowHiddenPrompts((s) => !s)}
          >
            <Sparkles size={14} />
            <span>
              {lang === 'vi'
                ? `Câu gợi ý (${prediction.questions.length}) ${showHiddenPrompts ? '▲' : '▾'}`
                : `More Prompts (${prediction.questions.length}) ${showHiddenPrompts ? '▲' : '▾'}`}
            </span>
          </button>

          <button
            type="button"
            className={`voice-pill ${showVoiceSettings ? 'on' : ''}`}
            aria-expanded={showVoiceSettings}
            onClick={() => setShowVoiceSettings((s) => !s)}
          >
            ⚙ {lang === 'vi' ? 'Giọng nói' : 'Audio'}
          </button>

          {speakingRole && (
            <button
              type="button"
              className="speak-pill danger"
              onClick={onStopSpeech}
              aria-label="Stop speaking"
            >
              <StopCircle size={14} /> {lang === 'vi' ? 'Dừng' : 'Stop'}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Voice Settings Drawer (Hidden by default to prevent visual clutter) */}
      {showVoiceSettings && (
        <div className="subtle-drawer" data-testid="voice-settings-drawer">
          <div className="drawer-row">
            <label>
              <span>{lang === 'vi' ? 'Xưng hô:' : 'Address:'}</span>
              <select
                className="compact-select"
                value={honorific}
                onChange={(e) => onChangeHonorific(e.target.value as PatientHonorific)}
              >
                {HONORIFICS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>{lang === 'vi' ? 'Tốc độ:' : 'Speed:'}</span>
              <select
                className="compact-select"
                value={String(speechRate)}
                onChange={(e) => onChangeSpeechRate(Number(e.target.value))}
              >
                <option value="0.82">{lang === 'vi' ? 'Chậm (Người lớn tuổi)' : 'Slow (0.82x)'}</option>
                <option value="0.95">{lang === 'vi' ? 'Chuẩn (0.95x)' : 'Normal (0.95x)'}</option>
                <option value="1.08">{lang === 'vi' ? 'Nhanh (1.08x)' : 'Brisk (1.08x)'}</option>
              </select>
            </label>

            <button
              type="button"
              className={`voice-pill ${autoRunOnClick ? 'on' : ''}`}
              data-testid="toggle-autorun"
              aria-pressed={autoRunOnClick}
              onClick={onToggleAutoRun}
            >
              <Zap size={14} />{' '}
              {lang === 'vi'
                ? autoRunOnClick
                  ? 'Tự hỏi tiếp: BẬT'
                  : 'Tự hỏi tiếp: TẮT'
                : autoRunOnClick
                  ? 'Auto-continue: ON'
                  : 'Auto-continue: OFF'}
            </button>

            <button
              type="button"
              className={`voice-pill ${englishBridgeEnabled ? 'on' : ''}`}
              aria-pressed={englishBridgeEnabled}
              onClick={onToggleEnglishBridge}
              title="Read patient's reply aloud in English for the Indian medical student"
            >
              🔊 {lang === 'vi' ? 'Đọc dịch EN cho SV Ấn Độ' : 'Speak EN to Student'}:{' '}
              {englishBridgeEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          {voiceAvail.cloudTtsAvailable && !voiceAvail.viNatural && (
            <small className="voice-tip">
              {lang === 'vi'
                ? '🔊 Giọng đọc trực tuyến MediBridge (VI/EN-IN) đang sẵn sàng trên mọi trình duyệt & điện thoại.'
                : '🔊 MediBridge Cloud Audio (VI / EN-IN) is active across all browsers & mobile devices.'}
            </small>
          )}
          {voiceAvail.supported && !voiceAvail.viNatural && !voiceAvail.cloudTtsAvailable && (
            <small className="voice-tip">
              {lang === 'vi'
                ? 'Đang ngoại tuyến · Kết nối mạng hoặc dùng Microsoft Edge để có giọng tiếng Việt tự nhiên.'
                : 'Offline mode · Connect to the internet or use Microsoft Edge for natural Vietnamese voices.'}
            </small>
          )}
          {voiceAvail.viVoice && (
            <small className="muted-sm">
              {lang === 'vi' ? 'Giọng thiết bị dự phòng: ' : 'Device fallback voice: '}
              {voiceAvail.viVoice}
              {voiceAvail.enVoice ? ` · EN: ${voiceAvail.enVoice}` : ''}
            </small>
          )}
        </div>
      )}

      {/* Main Two-Way Human Dialogue Stage (Clean, Focused, Uncluttered) */}
      <div className="dialogue-stage-grid">
        {/* Left: Live Back-and-Forth Transcript (Last 3 turns so it feels like a real conversation) */}
        <div className="dialogue-transcript" data-testid="doctor-live-bubble">
          {visibleTurns.length === 0 ? (
            <div className="empty-dialogue">
              <MessageSquare size={20} />
              <div>
                <strong>
                  {lang === 'vi'
                    ? 'Sẵn sàng trò chuyện hai chiều (Bác sĩ ↔ Người bệnh)'
                    : 'Ready for Two-Way Conversation (Doctor ↔ Patient)'}
                </strong>
                <p>
                  {lang === 'vi'
                    ? 'Bấm "Dạ thưa bác" để bác sĩ chào hỏi, hoặc chạm trực tiếp lên mô hình 3D để người bệnh tự nói vị trí đau.'
                    : 'Tap "Dạ thưa" for the doctor to greet, or tap the 3D body so the patient speaks where it hurts.'}
                </p>
              </div>
            </div>
          ) : (
            visibleTurns.map((turn, idx) => {
              const isLatest = idx === visibleTurns.length - 1;
              const isTurnSpeaking =
                isLatest &&
                ((turn.speaker === 'doctor' && speakingRole === 'doctor') ||
                  (turn.speaker === 'patient' && speakingRole === 'patient'));
              return (
                <div
                  key={turn.id}
                  className={`chat-turn ${turn.speaker} ${isTurnSpeaking ? 'speaking' : ''}`}
                  data-speaker={turn.speaker}
                >
                  <div className="turn-header">
                    <span className="turn-role">
                      {turn.speaker === 'doctor'
                        ? lang === 'vi'
                          ? '🩺 Bác sĩ / Sinh viên'
                          : '🩺 Doctor / Student'
                        : lang === 'vi'
                          ? '🧑 Người bệnh nói'
                          : '🧑 Patient speaks'}
                    </span>
                    {isTurnSpeaking && (
                      <span className="eq-bars" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                    <button
                      type="button"
                      className="replay-mini"
                      aria-label="Replay voice"
                      onClick={() =>
                        onDoctorSpeak(turn.vi, turn.en, turn.tag, lang === 'en' ? 'en' : 'vi')
                      }
                    >
                      <Volume2 size={13} />
                    </button>
                  </div>
                  <p className="turn-vi">“{lang==="vi"?turn.vi:turn.en}”</p>
                  
                </div>
              );
            })
          )}
        </div>

        {/* Right: Focused Current Question + Warm Spoken Patient Reply Controls */}
        {focusedQuestion && (
          <div className="patient-response-stage" data-testid="patient-reply-stage">
            <div className="focused-q-box">
              <div className="focused-q-meta">
                <span className={`prio-tag ${focusedQuestion.priority}`}>
                  {lang === 'vi' ? focusedQuestion.reasonVi : focusedQuestion.reasonEn}
                </span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() =>
                    onDoctorSpeak(
                      focusedQuestion.vi,
                      focusedQuestion.en,
                      focusedQuestion.reasonVi,
                      'vi'
                    )
                  }
                >
                  <Volume2 size={14} /> {lang === 'vi' ? 'Bác sĩ đọc câu này' : 'Speak question'}
                </button>
              </div>
              <strong className="focused-q-text">
                {lang === 'en' ? focusedQuestion.en : focusedQuestion.vi}
              </strong>
              
            </div>

            {focusedQuestion.answerable && (
              <div className="patient-voice-replies">
                <span className="reply-prompt-label">
                  {lang === 'vi'
                    ? '🧑 Vai trò Người bệnh — Chạm để người bệnh nói lại (tự phát loa):'
                    : '🧑 Patient Turn — Tap so the patient speaks aloud:'}
                </span>
                <div className="patient-reply-buttons">
                  {replyOptions.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      className={`patient-speak-btn ${opt.code}`}
                      data-patient-reply={opt.code}
                      aria-pressed={currentAns === opt.code}
                      title={opt.spokenVi}
                      onClick={() => handlePatientTapReply(opt)}
                    >
                      <Volume2 size={14} />
                      <span>{lang === 'vi' ? opt.shortVi : opt.shortEn}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Toggleable Patient Proactive Voice ("Người bệnh muốn nói thêm") */}
            <div className="patient-extra-bar">
              <button
                type="button"
                className="link-btn"
                data-testid="toggle-patient-speak"
                aria-expanded={showPatientExtras}
                onClick={() => setShowPatientExtras((v) => !v)}
              >
                🧑{' '}
                {lang === 'vi'
                  ? `Người bệnh chủ động nói thêm ${showPatientExtras ? '▲' : '▾'}`
                  : `Patient wants to say more ${showPatientExtras ? '▲' : '▾'}`}
              </button>

              {showPatientExtras && (
                <div className="patient-extra-drawer" data-testid="patient-extra-drawer">
                  <div className="patient-quick-chips">
                    {patientExpressions.map((expr) => (
                      <button
                        key={expr.id}
                        type="button"
                        className="patient-expr-chip"
                        data-patient-expr={expr.id}
                        onClick={() => onPatientSpeakExpression(expr)}
                      >
                        <Volume2 size={13} /> {lang === 'vi' ? expr.labelVi : expr.labelEn}
                      </button>
                    ))}
                  </div>
                  <form className="patient-free-form" onSubmit={handleCustomPatientSubmit}>
                    <input
                      type="text"
                      maxLength={200}
                      value={patientInput}
                      onChange={(e) => setPatientInput(e.target.value)}
                      placeholder={
                        lang === 'vi'
                          ? 'Người bệnh nhập câu muốn nói (VD: Tôi đau từ tối qua)...'
                          : 'Patient types a short phrase to speak aloud (no PII)...'
                      }
                    />
                    <button type="submit" className="secondary-btn compact-btn" disabled={!patientInput.trim()}>
                      🔊 {lang === 'vi' ? 'Nói' : 'Speak'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Hidden-by-Default Drawer: All 6 Predicted Questions + 5 Doctor Scripts */}
      {showHiddenPrompts && (
        <div className="hidden-prompts-drawer" data-testid="predicted-questions">
          <div className="drawer-section-label">
            {lang === 'vi'
              ? 'Kịch bản chào hỏi bác sĩ (bấm là phát loa):'
              : 'Bedside Doctor Scripts (click to speak):'}
          </div>
          <div className="doctor-quick-scripts">
            {greetingScripts.map((script) => (
              <button
                key={script.id}
                type="button"
                className="script-chip"
                data-script={script.id}
                onClick={() =>
                  onDoctorSpeak(script.vi, script.en, script.labelVi, 'vi')
                }
              >
                <Volume2 size={13} />
                <span>{lang === 'vi' ? script.labelVi : script.labelEn}</span>
              </button>
            ))}
          </div>

          <div className="drawer-section-label" style={{ marginTop: 12 }}>
            {lang === 'vi'
              ? 'Tất cả câu hỏi dự đoán theo vùng 3D & triệu chứng (DRAFT · Không phải chẩn đoán):'
              : 'All Context-Predicted Follow-Up Questions (DRAFT · Non-diagnostic):'}
          </div>
          <div className="predicted-grid">
            {prediction.questions.map((q) => (
              <button
                key={q.id}
                type="button"
                className={`predicted-card predicted-card-trigger ${q.priority} ${
                  q.answered ? 'answered' : ''
                } ${focusedQuestion?.id === q.id ? 'active' : ''}`}
                data-predicted-id={q.id}
                onClick={() => handlePickHiddenQuestion(q)}
              >
                <div className="predicted-meta">
                  <span className={`prio-tag ${q.priority}`}>
                    {lang === 'vi' ? q.reasonVi : q.reasonEn}
                  </span>
                  <span className="run-now-pill">
                    {q.answered ? (
                      <>
                        <CheckCircle2 size={13} /> {lang === 'vi' ? 'Đã ghi' : 'Recorded'}
                      </>
                    ) : (
                      <>
                        <Volume2 size={13} /> {lang === 'vi' ? 'Hỏi ngay' : 'Ask now'}
                      </>
                    )}
                  </span>
                </div>
                <strong className="predicted-vi">{lang === 'en' ? q.en : q.vi}</strong>
                
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
