import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Sparkles,
  Stethoscope,
  StopCircle,
  Volume2,
  VolumeX,
  Zap,
} from './Icons';
import { ANSWER_OPTIONS } from '../data/painOptions';
import type { VoiceAvailability } from '../services/speechAdapter';
import type { AnswerCode, ClinicalSession, Language } from '../types/clinical';
import {
  getDoctorGreetingScripts,
  PatientHonorific,
  PredictedQuestion,
  predictNextDoctorQuestions,
} from '../utils/doctorPredictor';

export interface ActiveDoctorPrompt {
  vi: string;
  en: string;
  reason?: string;
}

interface DoctorAssistantBarProps {
  session: ClinicalSession;
  lang: Language;
  speakerEnabled: boolean;
  autoRunOnClick: boolean;
  speechRate: number;
  honorific: PatientHonorific;
  isSpeaking: boolean;
  voiceAvail: VoiceAvailability;
  activePrompt: ActiveDoctorPrompt | null;
  onToggleSpeaker: () => void;
  onToggleAutoRun: () => void;
  onChangeSpeechRate: (rate: number) => void;
  onChangeHonorific: (h: PatientHonorific) => void;
  onRunPrompt: (vi: string, en: string, reason?: string, forceEnableSpeaker?: boolean, spokenLang?: Language) => void;
  onStopSpeech: () => void;
  onAnswerPredicted: (q: PredictedQuestion, answer: AnswerCode, nextQuestion?: PredictedQuestion) => void;
}

const HONORIFICS: Array<{ id: PatientHonorific; label: string }> = [
  { id: 'bác', label: 'Dạ thưa bác' },
  { id: 'cô', label: 'Dạ thưa cô' },
  { id: 'chú', label: 'Dạ thưa chú' },
  { id: 'anh/chị', label: 'Dạ anh/chị' },
];

export const DoctorAssistantBar: React.FC<DoctorAssistantBarProps> = ({
  session,
  lang,
  speakerEnabled,
  autoRunOnClick,
  speechRate,
  honorific,
  isSpeaking,
  voiceAvail,
  activePrompt,
  onToggleSpeaker,
  onToggleAutoRun,
  onChangeSpeechRate,
  onChangeHonorific,
  onRunPrompt,
  onStopSpeech,
  onAnswerPredicted,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);

  const greetingScripts = useMemo(() => getDoctorGreetingScripts(honorific), [honorific]);
  const prediction = useMemo(
    () => predictNextDoctorQuestions(session, honorific),
    [session, honorific]
  );

  const handleGreetingLaunch = () => {
    const first = greetingScripts[0];
    setExpanded(true);
    onRunPrompt(first.vi, first.en, first.labelVi, true, 'vi');
  };

  const handleClickPredicted = (q: PredictedQuestion) => {
    setSelectedQuestionId(q.id);
    onRunPrompt(q.vi, q.en, lang === 'vi' ? q.reasonVi : q.reasonEn, true, 'vi');
  };

  const handleSelectAnswer = (q: PredictedQuestion, code: AnswerCode) => {
    const nextUnanswered = prediction.questions.find(
      (cand) => cand.id !== q.id && !cand.answered
    );
    onAnswerPredicted(q, code, nextUnanswered);
    if (nextUnanswered) {
      setSelectedQuestionId(nextUnanswered.id);
    }
  };

  return (
    <section
      className="doctor-assistant-card"
      aria-labelledby="doctorAssistHeading"
      data-testid="doctor-assistant"
    >
      <div className="doctor-assist-top">
        <div className="doctor-assist-title">
          <button
            type="button"
            className="da-thua-btn"
            data-testid="da-thua-launch"
            onClick={handleGreetingLaunch}
          >
            <Stethoscope size={18} />
            <span>
              {lang === 'vi'
                ? `Dạ thưa ${honorific} · Hỏi thăm như bác sĩ`
                : `Polite Doctor Greeting ("Dạ thưa ${honorific}")`}
            </span>
          </button>

          <div className="doctor-meta">
            <strong id="doctorAssistHeading">
              <Sparkles size={15} />{' '}
              {lang === 'vi'
                ? 'Trợ lý đặt & dự đoán câu hỏi y khoa (Click vào là chạy)'
                : 'Doctor Bedside Prompts & Smart Next-Question Predictor'}
            </strong>
            <small>
              {lang === 'vi' ? prediction.stageLabelVi : prediction.stageLabelEn} ·{' '}
              {prediction.completionPct}%{' '}
              {lang === 'vi' ? 'tiến độ hỏi bệnh' : 'history progress'}
              {voiceAvail.viVoice ? ` · 🔊 ${voiceAvail.viVoice}` : ''}
            </small>
          </div>
        </div>

        <div className="doctor-voice-controls">
          <button
            type="button"
            className={`voice-pill ${speakerEnabled ? 'on' : 'off'}`}
            data-testid="toggle-speaker"
            aria-pressed={speakerEnabled}
            onClick={onToggleSpeaker}
          >
            {speakerEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>
              {lang === 'vi'
                ? speakerEnabled
                  ? 'Loa giọng nói: BẬT'
                  : 'Loa giọng nói: TẮT'
                : speakerEnabled
                  ? 'Voice Speaker: ON'
                  : 'Voice Speaker: OFF'}
            </span>
          </button>

          <button
            type="button"
            className={`voice-pill ${autoRunOnClick ? 'on' : ''}`}
            data-testid="toggle-autorun"
            aria-pressed={autoRunOnClick}
            onClick={onToggleAutoRun}
            title={
              lang === 'vi'
                ? 'Khi bật, chạm vùng 3D hoặc triệu chứng sẽ tự đọc câu hỏi thăm ngay'
                : 'When ON, tapping 3D regions or symptoms automatically speaks the doctor prompt'
            }
          >
            <Zap size={15} />
            <span>
              {lang === 'vi'
                ? autoRunOnClick
                  ? 'Click là chạy: BẬT'
                  : 'Click là chạy: TẮT'
                : autoRunOnClick
                  ? 'Auto-Run: ON'
                  : 'Auto-Run: OFF'}
            </span>
          </button>

          <select
            className="compact-select"
            aria-label="Cách xưng hô với người bệnh"
            value={honorific}
            onChange={(e) => onChangeHonorific(e.target.value as PatientHonorific)}
          >
            {HONORIFICS.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>

          <select
            className="compact-select"
            aria-label="Tốc độ giọng đọc"
            value={String(speechRate)}
            onChange={(e) => onChangeSpeechRate(Number(e.target.value))}
          >
            <option value="0.82">{lang === 'vi' ? 'Chậm (Người lớn tuổi)' : 'Slow (0.82x)'}</option>
            <option value="0.95">{lang === 'vi' ? 'Chuẩn (0.95x)' : 'Normal (0.95x)'}</option>
            <option value="1.08">{lang === 'vi' ? 'Nhanh (1.08x)' : 'Brisk (1.08x)'}</option>
          </select>

          <button
            type="button"
            className="link-btn"
            onClick={() => setExpanded((e) => !e)}
          >
            {expanded
              ? lang === 'vi'
                ? 'Thu gọn ▲'
                : 'Collapse ▲'
              : lang === 'vi'
                ? 'Mở gợi ý ▼'
                : 'Show prompts ▼'}
          </button>
        </div>
      </div>

      {/* Live Spoken Doctor Speech Bubble */}
      {activePrompt && (
        <div
          className={`doctor-live-bubble ${isSpeaking ? 'speaking' : ''}`}
          role="status"
          data-testid="doctor-live-bubble"
        >
          <div className="bubble-body">
            <div className="bubble-head">
              <span className="speaking-badge">
                {isSpeaking ? (
                  <>
                    <span className="eq-bars" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    {lang === 'vi' ? 'ĐANG PHÁT GIỌNG NÓI' : 'SPEAKING NOW'}
                  </>
                ) : (
                  lang === 'vi' ? 'CÂU BÁC SĨ VỪA HỎI' : 'ACTIVE DOCTOR PROMPT'
                )}
              </span>
              {activePrompt.reason && <span className="bubble-reason">{activePrompt.reason}</span>}
            </div>
            <p className="bubble-vi">“{activePrompt.vi}”</p>
            <p className="bubble-en">{activePrompt.en}</p>
          </div>
          <div className="bubble-actions">
            <button
              type="button"
              className="speak-pill"
              onClick={() => onRunPrompt(activePrompt.vi, activePrompt.en, activePrompt.reason, true, 'vi')}
            >
              <Volume2 size={14} /> {lang === 'vi' ? 'Đọc VI' : 'Speak VI'}
            </button>
            <button
              type="button"
              className="speak-pill"
              onClick={() => onRunPrompt(activePrompt.vi, activePrompt.en, activePrompt.reason, true, 'en')}
            >
              <Volume2 size={14} /> EN
            </button>
            {isSpeaking && (
              <button type="button" className="speak-pill danger" onClick={onStopSpeech}>
                <StopCircle size={14} /> {lang === 'vi' ? 'Dừng' : 'Stop'}
              </button>
            )}
          </div>
        </div>
      )}

      {expanded && (
        <>
          {/* Quick 1-click Bedside Doctor Scripts */}
          <div className="doctor-quick-scripts" role="group" aria-label="Quick bedside doctor prompts">
            {greetingScripts.map((script) => (
              <button
                key={script.id}
                type="button"
                className="script-chip"
                data-script={script.id}
                onClick={() =>
                  onRunPrompt(
                    script.vi,
                    script.en,
                    lang === 'vi' ? script.labelVi : script.labelEn,
                    true,
                    'vi'
                  )
                }
              >
                <Volume2 size={13} />
                <span>{lang === 'vi' ? script.labelVi : script.labelEn}</span>
              </button>
            ))}
          </div>

          {/* Smart Predicted Follow-Up Questions */}
          <div className="predicted-section">
            <div className="predicted-header">
              <span>
                <strong>
                  {lang === 'vi'
                    ? 'Câu hỏi bác sĩ dự đoán tiếp theo (chạm vào là phát loa ngay):'
                    : 'Predicted next clinical questions (click any card to run & speak):'}
                </strong>
              </span>
              <span className="predicted-disclaimer">
                {lang === 'vi'
                  ? 'Gợi ý khung hỏi bệnh OPQRST/an toàn · DRAFT · Không phải chẩn đoán'
                  : 'OPQRST & safety history prompts · DRAFT · Non-diagnostic'}
              </span>
            </div>

            <div className="predicted-grid" data-testid="predicted-questions">
              {prediction.questions.map((q) => {
                const currentAns = session.answers[q.phraseId]?.answer;
                const isActive = selectedQuestionId === q.id;
                return (
                  <div
                    key={q.id}
                    className={`predicted-card ${q.priority} ${q.answered ? 'answered' : ''} ${
                      isActive ? 'active' : ''
                    }`}
                    data-predicted-id={q.id}
                  >
                    <button
                      type="button"
                      className="predicted-card-trigger"
                      onClick={() => handleClickPredicted(q)}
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
                              <Volume2 size={13} /> {lang === 'vi' ? 'Chạy & Đọc' : 'Run & Speak'}
                            </>
                          )}
                        </span>
                      </div>
                      <strong className="predicted-vi">{lang === 'en' ? q.en : q.vi}</strong>
                      <span className="predicted-sub">{lang === 'en' ? q.vi : q.en}</span>
                    </button>

                    {q.answerable && (
                      <div className="predicted-quick-answers">
                        {ANSWER_OPTIONS.map((opt) => (
                          <button
                            key={opt.code}
                            type="button"
                            className="mini-ans-btn"
                            aria-pressed={currentAns === opt.code}
                            onClick={() => handleSelectAnswer(q, opt.code)}
                          >
                            {lang === 'vi' ? opt.vi : opt.en}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
};
