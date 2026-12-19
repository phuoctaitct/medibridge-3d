import React from 'react';
import {
  AlertOctagon,
  CheckSquare,
  Copy,
  Download,
  Square,
  Volume2,
} from './Icons';
import type { ClinicalSession, Language } from '../types/clinical';
import { evaluateEscalationNotice } from '../utils/clinicalSafety';
import { buildBilingualSummary } from '../utils/summaryBuilder';

interface SummarySidebarProps {
  session: ClinicalSession;
  lang: Language;
  feedback: string;
  onToggleConfirmSummary: () => void;
  onCopySummary: () => void;
  onExportJson: () => void;
  onSpeak: (text: string, targetLang: Language) => void;
}

export const SummarySidebar: React.FC<SummarySidebarProps> = ({
  session,
  lang,
  feedback,
  onToggleConfirmSummary,
  onCopySummary,
  onExportJson,
  onSpeak,
}) => {
  const summaryVi = buildBilingualSummary(session, 'vi');
  const summaryEn = buildBilingualSummary(session, 'en');
  const escalation = evaluateEscalationNotice(session);

  return (
    <aside className="panel summary-panel" aria-labelledby="summaryTitle">
      <div className="section-head compact-head">
        <div>
          <p className="eyebrow">LIVE IN-MEMORY SESSION</p>
          <h2 id="summaryTitle">
            {lang === 'vi' ? 'Tóm tắt song ngữ' : 'Bilingual Summary'}
          </h2>
        </div>
        <span
          className={`live-dot ${session.summaryConfirmed ? 'confirmed' : ''}`}
          title={session.summaryConfirmed ? 'Confirmed' : 'Unconfirmed draft'}
        />
      </div>

      {/* Non-diagnostic Escalation Safety Guardrail */}
      {escalation.triggered && (
        <div className="escalation-banner" role="alert" data-testid="escalation-banner">
          <AlertOctagon size={20} />
          <div>
            <strong>
              {lang === 'vi'
                ? 'LƯU Ý AN TOÀN: Thông báo ngay cho bác sĩ / nhân viên y tế phụ trách'
                : 'SAFETY REMINDER: Notify supervising clinician / medical staff immediately'}
            </strong>
            <ul>
              {(lang === 'vi' ? escalation.reasonsVi : escalation.reasonsEn).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            <small>
              {lang === 'vi'
                ? 'Cảnh báo hỗ trợ giao tiếp; KHÔNG thay thế phân loại cấp cứu (triage) và KHÔNG loại trừ tình trạng cấp cứu.'
                : 'Communication guardrail only; does NOT replace clinical triage and does NOT rule out emergencies.'}
            </small>
          </div>
        </div>
      )}

      <div className="translation-box vi">
        <div className="label-row">
          <span>🇻🇳 TIẾNG VIỆT</span>
          <button
            type="button"
            className="audio-btn sm"
            aria-label="Đọc tóm tắt tiếng Việt"
            onClick={() => onSpeak(summaryVi, 'vi')}
          >
            <Volume2 size={16} />
          </button>
        </div>
        <pre id="summaryVi" data-testid="summary-vi">
          {summaryVi}
        </pre>
      </div>

      <div className="translation-box en">
        <div className="label-row">
          <span>ENGLISH (STUDENT VIEW)</span>
          <button
            type="button"
            className="audio-btn sm"
            aria-label="Read English summary"
            onClick={() => onSpeak(summaryEn, 'en')}
          >
            <Volume2 size={16} />
          </button>
        </div>
        <pre id="summaryEn" data-testid="summary-en">
          {summaryEn}
        </pre>
      </div>

      {/* Mandatory Confirmation Step before Export */}
      <button
        type="button"
        className={`confirm-toggle ${session.summaryConfirmed ? 'checked' : ''}`}
        data-testid="confirm-summary-btn"
        aria-pressed={session.summaryConfirmed}
        onClick={onToggleConfirmSummary}
      >
        {session.summaryConfirmed ? <CheckSquare size={18} /> : <Square size={18} />}
        <span>
          {lang === 'vi'
            ? 'Đã đọc lại và xác nhận thông tin với người bệnh'
            : 'Reviewed and confirmed with patient'}
        </span>
      </button>

      <div className="summary-actions">
        <button
          type="button"
          className="primary-btn"
          data-testid="copy-summary-btn"
          disabled={!session.summaryConfirmed}
          title={
            session.summaryConfirmed
              ? 'Copy confirmed bilingual summary'
              : 'Confirm summary with patient before exporting'
          }
          onClick={onCopySummary}
        >
          <Copy size={16} />{' '}
          {lang === 'vi' ? 'Sao chép tóm tắt đã xác nhận' : 'Copy confirmed summary'}
        </button>
        <button
          type="button"
          className="secondary-btn"
          disabled={!session.summaryConfirmed}
          onClick={onExportJson}
        >
          <Download size={16} /> {lang === 'vi' ? 'Xuất JSON mô phỏng' : 'Export demo JSON'}
        </button>
      </div>

      {feedback && (
        <p className="feedback-status" role="status" data-testid="feedback-status">
          {feedback}
        </p>
      )}

      <p className="clinical-footnote">
        {lang === 'vi'
          ? 'Chỉ ghi nhận dữ liệu đã xác nhận; không thay thế phiên dịch viên y khoa, bác sĩ, phác đồ hay đồng thuận điều trị.'
          : 'Records confirmed selections only. Does not replace certified medical interpreters, physicians, treatment protocols, or informed consent.'}
      </p>
    </aside>
  );
};
