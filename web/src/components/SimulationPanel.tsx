import React from 'react';
import { Award, BarChart3, CheckCircle2, Circle, Play, Volume2 } from './Icons';
import { SIMULATION_CASES } from '../data/simulations';
import type {
  ClinicalSession,
  Language,
  SimulationAttemptLog,
  SimulationCase,
} from '../types/clinical';

interface SimulationPanelProps {
  lang: Language;
  session: ClinicalSession;
  attempts: SimulationAttemptLog[];
  onStartCase: (simCase: SimulationCase) => void;
  onExitCase: () => void;
  onSubmitAttempt: (simCase: SimulationCase, score: number, maxScore: number) => void;
  onSpeak: (text: string, targetLang: Language) => void;
}

export const SimulationPanel: React.FC<SimulationPanelProps> = ({
  lang,
  session,
  attempts,
  onStartCase,
  onExitCase,
  onSubmitAttempt,
  onSpeak,
}) => {
  const activeCase = SIMULATION_CASES.find((c) => c.id === session.simulationCaseId) ?? null;

  const avgScorePct = attempts.length
    ? Math.round(
        (attempts.reduce((acc, a) => acc + a.score / Math.max(a.maxScore, 1), 0) / attempts.length) *
          100
      )
    : 0;

  return (
    <section className="panel" aria-labelledby="simHeading">
      <div className="section-head">
        <div>
          <p className="eyebrow">SYNTHETIC TRAINING SANDBOX · NO REAL PATIENT DATA</p>
          <h2 id="simHeading">
            {lang === 'vi'
              ? 'Chế độ Mô phỏng Đào tạo & Thống kê Giả lập'
              : 'Training Simulation Mode & Synthetic Analytics'}
          </h2>
          <p>
            {lang === 'vi'
              ? 'Tình huống bệnh nhân ảo 100% giả lập giúp sinh viên thực hành định vị 3D, hỏi bệnh song ngữ và xác nhận an toàn.'
              : '100% synthetic virtual patient scenarios for practicing 3D localization, bilingual interviewing, and safety confirmation.'}
          </p>
        </div>
      </div>

      {/* Active Simulation Rubric */}
      {activeCase && (
        <div className="active-sim-card" data-testid="active-simulation">
          <div className="sim-card-header">
            <div>
              <span className="sim-badge">ACTIVE SIMULATION · {activeCase.difficulty}</span>
              <h3>{lang === 'vi' ? activeCase.titleVi : activeCase.titleEn}</h3>
            </div>
            <button type="button" className="secondary-btn" onClick={onExitCase}>
              {lang === 'vi' ? 'Thoát tình huống' : 'Exit simulation'}
            </button>
          </div>

          <p className="sim-scenario">
            {lang === 'vi' ? activeCase.scenarioVi : activeCase.scenarioEn}
          </p>

          <div className="sim-script">
            <strong>
              {lang === 'vi'
                ? 'Lời thoại bệnh nhân ảo (bấm loa để nghe tiếng Việt):'
                : 'Virtual patient cues (tap audio to hear Vietnamese):'}
            </strong>
            <ul>
              {activeCase.patientScriptVi.map((line, idx) => (
                <li key={idx}>
                  <span>“{line}”</span>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => onSpeak(line, 'vi')}
                    aria-label="Speak virtual patient line"
                  >
                    <Volume2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="sim-rubric">
            <strong>
              <Award size={16} />{' '}
              {lang === 'vi' ? 'Bảng kiểm đánh giá giáo dục (Rubric):' : 'Educational Rubric Checklist:'}
            </strong>
            <ul>
              {activeCase.rubric.map((step) => {
                const done = step.check(session);
                return (
                  <li key={step.id} className={done ? 'done' : ''}>
                    {done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                    <span>{lang === 'vi' ? step.labelVi : step.labelEn}</span>
                  </li>
                );
              })}
            </ul>
            {(() => {
              const score = activeCase.rubric.filter((s) => s.check(session)).length;
              const maxScore = activeCase.rubric.length;
              return (
                <div className="rubric-footer">
                  <span>
                    {lang === 'vi' ? 'Điểm hiện tại: ' : 'Current score: '}
                    <strong>
                      {score}/{maxScore}
                    </strong>
                  </span>
                  <button
                    type="button"
                    className="primary-btn inline-btn"
                    data-testid="submit-sim-attempt"
                    onClick={() => onSubmitAttempt(activeCase, score, maxScore)}
                  >
                    {lang === 'vi'
                      ? 'Ghi nhận kết quả mô phỏng (cục bộ)'
                      : 'Record simulated attempt (in-memory)'}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Case Selector Grid */}
      <div className="sim-grid">
        {SIMULATION_CASES.map((sc) => (
          <article key={sc.id} className="sim-case-card">
            <span className="sim-badge">
              {sc.difficulty} · {sc.sex === 'male' ? 'Male' : 'Female'}
            </span>
            <h3>{lang === 'vi' ? sc.titleVi : sc.titleEn}</h3>
            <p>{lang === 'vi' ? sc.scenarioVi : sc.scenarioEn}</p>
            <button
              type="button"
              className="secondary-btn"
              data-sim-start={sc.id}
              onClick={() => onStartCase(sc)}
            >
              <Play size={15} /> {lang === 'vi' ? 'Bắt đầu tình huống' : 'Start scenario'}
            </button>
          </article>
        ))}
      </div>

      {/* Synthetic Analytics Dashboard */}
      <div className="analytics-card" data-testid="synthetic-analytics">
        <div className="analytics-head">
          <h3>
            <BarChart3 size={18} />{' '}
            {lang === 'vi'
              ? 'Bảng thống kê đào tạo (DỮ LIỆU GIẢ LẬP — KHÔNG CÓ BỆNH NHÂN THẬT)'
              : 'Training Analytics Dashboard (SYNTHETIC SIMULATION DATA ONLY)'}
          </h3>
          <span className="draft-pill">IN-MEMORY · DEMO ONLY</span>
        </div>

        <div className="kpi-row">
          <div className="kpi-box">
            <span>{lang === 'vi' ? 'Lượt mô phỏng đã nộp' : 'Simulated attempts'}</span>
            <strong>{attempts.length}</strong>
          </div>
          <div className="kpi-box">
            <span>{lang === 'vi' ? 'Điểm rubric trung bình' : 'Average rubric score'}</span>
            <strong>{attempts.length ? `${avgScorePct}%` : '—'}</strong>
          </div>
          <div className="kpi-box">
            <span>{lang === 'vi' ? 'Xác nhận tóm tắt' : 'Summaries confirmed'}</span>
            <strong>{attempts.filter((a) => a.confirmedSummary).length}</strong>
          </div>
        </div>

        {attempts.length === 0 ? (
          <p className="muted-sm">
            {lang === 'vi'
              ? 'Chưa có lượt mô phỏng nào trong phiên trình duyệt này. Hoàn thành một tình huống ảo phía trên để xem thống kê.'
              : 'No simulated attempts recorded in this browser session yet. Complete a virtual case above to see synthetic metrics.'}
          </p>
        ) : (
          <table className="analytics-table">
            <thead>
              <tr>
                <th>{lang === 'vi' ? 'Tình huống ảo' : 'Virtual Case'}</th>
                <th>{lang === 'vi' ? 'Điểm' : 'Score'}</th>
                <th>{lang === 'vi' ? 'Vùng' : 'Regions'}</th>
                <th>{lang === 'vi' ? 'Câu trả lời' : 'Answers'}</th>
                <th>{lang === 'vi' ? 'Xác nhận' : 'Confirmed'}</th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((a) => (
                <tr key={a.id}>
                  <td>{a.caseTitleEn}</td>
                  <td>
                    {a.score}/{a.maxScore}
                  </td>
                  <td>{a.regionsSelected}</td>
                  <td>{a.phrasesAnswered}</td>
                  <td>{a.confirmedSummary ? '✓' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
