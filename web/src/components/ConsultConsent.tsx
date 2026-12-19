/* Consent + microphone settings, shown before any consultation starts
   (from the 3D body tab or the AI exam tab). */
import type { Language } from '../types/clinical';
import type { Consultation } from '../hooks/useConsultation';
import { unlockAudio } from '../services/speechAdapter';
import { useEffect, useState } from 'react';

export const SILENCE_OPTIONS: Array<{ ms: number; vi: string; en: string }> = [
  { ms: 1600, vi: 'Nhanh (1,6 s)', en: 'Fast (1.6 s)' },
  { ms: 2500, vi: 'Vừa (2,5 s)', en: 'Normal (2.5 s)' },
  { ms: 4000, vi: 'Chậm (4 s) — người cao tuổi', en: 'Slow (4 s) — elderly' },
];

export function PatientLangPicker({ c, lang }: { c: Consultation; lang: Language }) {
  const vi = lang === 'vi';
  return (
    <div className="seg-group compact cons-lang" role="group" aria-label={vi ? 'Ngôn ngữ người bệnh' : 'Patient language'}>
      <button type="button" data-plang="vi" aria-pressed={c.patientLang === 'vi'} disabled={c.running} onClick={() => c.setPatientLang('vi')}>
        🇻🇳 {vi ? 'Người bệnh nói tiếng Việt' : 'Patient speaks Vietnamese'}
      </button>
      <button type="button" data-plang="en" aria-pressed={c.patientLang === 'en'} disabled={c.running} onClick={() => c.setPatientLang('en')}>
        🇬🇧 {vi ? 'Người bệnh nói tiếng Anh' : 'Patient speaks English'}
      </button>
    </div>
  );
}

export function ConsultConsent({ c, lang }: { c: Consultation; lang: Language }) {
  const vi = lang === 'vi';
  const [ok, setOk] = useState(false);
  // consent is asked again for every new consultation
  useEffect(() => {
    if (c.consentOpen) setOk(false);
  }, [c.consentOpen]);
  if (!c.consentOpen) return null;
  return (
    <div className="enc-modal" role="dialog" aria-modal="true" aria-labelledby="cons-title">
      <div className="enc-modal-box">
        <h3 id="cons-title">{vi ? 'Đồng ý ghi âm & nhận dạng giọng nói' : 'Recording & speech consent'}</h3>
        <ol className="cons-steps">
          <li>{vi ? 'Bác sĩ chào hỏi, giới thiệu buổi khám.' : 'The doctor greets the patient.'}</li>
          <li>{vi ? 'Hệ thống hỏi họ tên, tuổi, giới tính để nhập thông tin.' : 'Name, age and sex are asked and filled in.'}</li>
          <li>{vi ? 'Người bệnh kể triệu chứng của mình.' : 'The patient describes the symptoms.'}</li>
          <li>{vi ? 'Người bệnh chạm vào hình cơ thể 3D để chỉ chỗ đau.' : 'The patient taps the 3D body to show the pain.'}</li>
          <li>{vi ? 'Bác sĩ hỏi tiếp các câu phù hợp nhất, rồi kết thúc.' : 'The doctor asks the best follow-up questions, then closes.'}</li>
        </ol>
        <PatientLangPicker c={c} lang={lang} />
        <ul>
          <li>{vi ? 'Âm thanh được ghi và chỉ lưu trên máy này (không tải lên máy chủ MediBridge).' : 'Audio is recorded and kept on this device only.'}</li>
          <li>{vi ? 'Để chuyển giọng nói thành chữ, Edge/Chrome gửi âm thanh tới dịch vụ nhận dạng của Microsoft/Google.' : 'For speech-to-text, Edge/Chrome send audio to the vendor’s service.'}</li>
          <li>{vi ? 'Không nói số CCCD, địa chỉ, số điện thoại trong buổi khám.' : 'Do not say ID numbers, addresses or phone numbers.'}</li>
        </ul>
        <label className="enc-toggle">
          <input type="checkbox" checked={c.recordAudio} onChange={(e) => c.setRecordAudio(e.target.checked)} disabled={!c.recOk} />
          {vi ? 'Ghi âm buổi khám để đính kèm báo cáo' : 'Record audio for the report'}
        </label>
        <fieldset className="enc-micset" disabled={!c.recordAudio || !c.recOk}>
          <legend>🎚 {vi ? 'Micro & độ nhạy' : 'Microphone & sensitivity'}</legend>
          {c.mics.length > 1 && (
            <label>
              {vi ? 'Micro ghi âm' : 'Recording mic'}
              <select value={c.micId} onChange={(e) => c.setMicId(e.target.value)}>
                <option value="">{vi ? 'Mặc định của hệ thống' : 'System default'}</option>
                {c.mics.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            {vi ? 'Độ nhạy (khuếch đại)' : 'Gain'} <b>×{c.micGain.toFixed(1)}</b>
            <input type="range" min={0.8} max={4} step={0.2} value={c.micGain} onChange={(e) => c.setMicGain(Number(e.target.value))} />
          </label>
          <label className="enc-toggle">
            <input type="checkbox" checked={c.noiseSup} onChange={(e) => c.setNoiseSup(e.target.checked)} />
            {vi ? 'Lọc tiếng ồn (tắt nếu người bệnh nói nhỏ / ở xa micro)' : 'Noise suppression (off for soft/distant voices)'}
          </label>
          <label>
            {vi ? 'Chờ khi người bệnh ngừng nói' : 'End-of-turn pause'}
            <select value={c.endSilence} onChange={(e) => c.setEndSilence(Number(e.target.value))}>
              {SILENCE_OPTIONS.map((o) => (
                <option key={o.ms} value={o.ms}>{vi ? o.vi : o.en}</option>
              ))}
            </select>
          </label>
          <small>{vi ? 'Nhận dạng chữ dùng micro mặc định của Windows — chọn micro tốt nhất trong Cài đặt › Âm thanh.' : 'Speech-to-text uses the Windows default mic.'}</small>
        </fieldset>
        <label className="enc-toggle">
          <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
          {vi ? 'Người tham gia đã được giải thích và đồng ý.' : 'The participant has been informed and consents.'}
        </label>
        <div className="enc-modal-actions">
          <button type="button" className="secondary-btn" onClick={() => c.setConsentOpen(false)}>{vi ? 'Huỷ' : 'Cancel'}</button>
          <button type="button" className="primary-btn" disabled={!ok} onClick={() => { unlockAudio(); c.begin(); }}>{vi ? 'Đồng ý & bắt đầu' : 'Agree & start'}</button>
        </div>
      </div>
    </div>
  );
}
