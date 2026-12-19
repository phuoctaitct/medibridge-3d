/* Consent + microphone settings, shown before any consultation starts
   (from the 3D body tab or the AI exam tab). */
import type { Language } from '../types/clinical';
import type { Consultation } from '../hooks/useConsultation';
import { isMobileBrowser, unlockAudio } from '../services/speechAdapter';
import { useEffect, useState } from 'react';

export const SILENCE_OPTIONS: Array<{ ms: number; vi: string; en: string }> = [
  { ms: 1800, vi: 'Nhanh (1,8 s)', en: 'Fast (1.8 s)' },
  { ms: 3000, vi: 'Vừa (3 s)', en: 'Normal (3 s)' },
  { ms: 4500, vi: 'Chậm (4,5 s) — người cao tuổi', en: 'Slow (4.5 s) — elderly' },
];

export function PatientLangPicker({ c, lang }: { c: Consultation; lang: Language }) {
  const vi = lang === 'vi';
  return (
    <div className="seg-group compact cons-lang" role="group" aria-label={vi ? 'Ngôn ngữ người bệnh' : 'Patient language'}>
      <button type="button" data-plang="vi" aria-pressed={c.patientLang === 'vi'} disabled={c.running} onClick={() => c.setPatientLang('vi')}>
        🇻🇳 {vi ? 'Bệnh nhân nói tiếng Việt' : 'Patient: Vietnamese'}
      </button>
      <button type="button" data-plang="en" aria-pressed={c.patientLang === 'en'} disabled={c.running} onClick={() => c.setPatientLang('en')}>
        🇬🇧 {vi ? 'Bệnh nhân nói tiếng Anh' : 'Patient: English'}
      </button>
    </div>
  );
}

export function ConsultConsent({ c, lang }: { c: Consultation; lang: Language }) {
  const vi = lang === 'vi';
  const mobile = isMobileBrowser();
  const [ok, setOk] = useState(false);
  // consent is asked again for every new consultation
  useEffect(() => {
    if (c.consentOpen) setOk(false);
  }, [c.consentOpen]);
  if (!c.consentOpen) return null;
  return (
    <div className="enc-modal" role="dialog" aria-modal="true" aria-labelledby="cons-title">
      <div className="enc-modal-box">
        <div className="enc-modal-head">
          <h3 id="cons-title">{vi ? 'Đồng ý nhận dạng giọng nói & ghi âm' : 'Speech & recording consent'}</h3>
          <button type="button" className="enc-modal-close" aria-label={vi ? 'Đóng' : 'Close'} onClick={() => c.setConsentOpen(false)}>
            ✕
          </button>
        </div>

        <div className="enc-modal-body">
          <PatientLangPicker c={c} lang={lang} />

          <ol className="cons-steps">
            <li>{vi ? 'Nói hoặc nhập thông tin cơ bản (họ tên, tuổi, giới tính).' : 'Say or enter basic details (name, age, sex).'}</li>
            <li>{vi ? 'Khi hỏi bệnh, chỉ cần chạm vào hình 3D để chỉ chỗ đau — không bắt buộc phải nói.' : 'Simply tap the 3D body where it hurts — no speaking required.'}</li>
            <li>{vi ? 'Chạm câu trả lời nhanh, hoặc bấm 🎙 ghi âm khi cần mô tả thêm.' : 'Tap quick answers, or press 🎙 whenever you want to speak more.'}</li>
          </ol>

          <ul className="cons-privacy-list">
            <li>{vi ? 'File ghi âm (nếu bật) chỉ lưu trên thiết bị này, không tải lên máy chủ.' : 'Audio recording stays on this device only.'}</li>
            <li>{vi ? 'Trình duyệt dùng dịch vụ nhận dạng giọng nói để chuyển lời nói thành chữ.' : 'Browser speech-to-text transcribes voice locally/via vendor.'}</li>
            <li>{vi ? 'Không nói số CCCD, địa chỉ, số điện thoại trong buổi khám.' : 'Do not say ID numbers, addresses or phone numbers.'}</li>
          </ul>

          <label className="enc-toggle">
            <input type="checkbox" checked={c.recordAudio} onChange={(e) => c.setRecordAudio(e.target.checked)} disabled={!c.recOk} />
            <span>
              {vi ? 'Lưu thêm file ghi âm đính kèm báo cáo' : 'Also save audio recording for the report'}
              {mobile && (
                <small className="cons-mobile-tip">
                  {vi
                    ? ' (Khuyên tắt trên điện thoại để micro nhận giọng nói nhạy nhất)'
                    : ' (Recommended off on phones for best voice recognition)'}
                </small>
              )}
            </span>
          </label>

          <details className="enc-micset-fold">
            <summary>🎚 {vi ? 'Cài đặt micro & thời gian chờ' : 'Microphone & pause settings'}</summary>
            <fieldset className="enc-micset">
              {c.mics.length > 1 && (
                <label>
                  {vi ? 'Micro ghi âm' : 'Recording mic'}
                  <select value={c.micId} onChange={(e) => c.setMicId(e.target.value)} disabled={!c.recordAudio || !c.recOk}>
                    <option value="">{vi ? 'Mặc định của hệ thống' : 'System default'}</option>
                    {c.mics.map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                {vi ? 'Chờ khi người bệnh ngừng nói' : 'End-of-turn pause'}
                <select value={c.endSilence} onChange={(e) => c.setEndSilence(Number(e.target.value))}>
                  {SILENCE_OPTIONS.map((o) => (
                    <option key={o.ms} value={o.ms}>{vi ? o.vi : o.en}</option>
                  ))}
                </select>
              </label>
              <label>
                {vi ? 'Độ nhạy ghi âm' : 'Recording gain'} <b>×{c.micGain.toFixed(1)}</b>
                <input type="range" min={0.8} max={4} step={0.2} value={c.micGain} disabled={!c.recordAudio || !c.recOk} onChange={(e) => c.setMicGain(Number(e.target.value))} />
              </label>
              <label className="enc-toggle">
                <input type="checkbox" checked={c.noiseSup} disabled={!c.recordAudio || !c.recOk} onChange={(e) => c.setNoiseSup(e.target.checked)} />
                <span>{vi ? 'Lọc tiếng ồn mạnh (tắt để nghe rõ giọng nhỏ)' : 'Aggressive noise suppression (off for soft voices)'}</span>
              </label>
            </fieldset>
          </details>
        </div>

        <div className="enc-modal-foot">
          <label className="enc-toggle cons-agree">
            <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
            <span>{vi ? 'Người tham gia đã được giải thích và đồng ý.' : 'The participant has been informed and consents.'}</span>
          </label>
          <div className="enc-modal-actions">
            <button type="button" className="secondary-btn" onClick={() => c.setConsentOpen(false)}>{vi ? 'Huỷ' : 'Cancel'}</button>
            <button type="button" className="primary-btn" disabled={!ok} onClick={() => { unlockAudio(); c.begin(); }}>{vi ? 'Đồng ý & bắt đầu' : 'Agree & start'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
