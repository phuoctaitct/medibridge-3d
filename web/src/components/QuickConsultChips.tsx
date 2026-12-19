import type { QuestionSpec } from '../utils/clinicalReasoner';
import type { Language } from '../types/clinical';

interface Props {
  q: QuestionSpec;
  lang: Language;
  patientLang: Language;
  hasRegions: boolean;
  onAnswer: (text: string) => void;
}

const ONSET_CHIPS = [
  { vi: 'Mới đau hôm nay', en: 'Started today' },
  { vi: 'Khoảng 2–3 ngày nay', en: '2–3 days ago' },
  { vi: 'Khoảng 1 tuần nay', en: 'About a week ago' },
  { vi: 'Kéo dài nhiều tuần rồi', en: 'For several weeks' },
];

const NRS_CHIPS = [
  { val: '0/10', vi: '0 · Không đau', en: '0 · None', tone: 'low' },
  { val: '2/10', vi: '2 · Nhẹ', en: '2 · Mild', tone: 'low' },
  { val: '5/10', vi: '5 · Vừa', en: '5 · Moderate', tone: 'mid' },
  { val: '7/10', vi: '7 · Đau nhiều', en: '7 · Severe', tone: 'high' },
  { val: '9/10', vi: '9 · Dữ dội', en: '9 · Intense', tone: 'high' },
];

/**
 * Tap-first quick answers for consultation steps so patients NEVER have to speak
 * unless they want to press 🎙 to explain more.
 */
export function QuickConsultChips({ q, lang, patientLang, hasRegions, onAnswer }: Props) {
  const vi = lang === 'vi';
  const enP = patientLang === 'en';

  if (q.kind === 'sex') {
    return (
      <div className="enc-yn quick-chips-row">
        <button type="button" onClick={() => onAnswer(enP ? 'Male' : 'Nam')}>
          👨 {vi ? 'Nam' : 'Male'}
        </button>
        <button type="button" onClick={() => onAnswer(enP ? 'Female' : 'Nữ')}>
          👩 {vi ? 'Nữ' : 'Female'}
        </button>
      </div>
    );
  }

  if (q.kind === 'yesno') {
    return (
      <div className="enc-yn quick-chips-row">
        <button type="button" onClick={() => onAnswer(enP ? 'Yes' : 'Dạ có')}>
          {vi ? 'Có' : 'Yes'}
        </button>
        <button type="button" onClick={() => onAnswer(enP ? 'No' : 'Dạ không')}>
          {vi ? 'Không' : 'No'}
        </button>
        <button type="button" onClick={() => onAnswer(enP ? "I don't know" : 'Không rõ')}>
          {vi ? 'Không rõ' : 'Unsure'}
        </button>
      </div>
    );
  }

  if (q.kind === 'onset') {
    return (
      <div className="quick-chip-grid" role="group" aria-label={vi ? 'Chọn nhanh thời điểm đau' : 'Quick onset options'}>
        {ONSET_CHIPS.map((o) => (
          <button key={o.vi} type="button" className="quick-tap-chip" onClick={() => onAnswer(enP ? o.en : o.vi)}>
            {vi ? o.vi : o.en}
          </button>
        ))}
      </div>
    );
  }

  if (q.kind === 'nrs') {
    return (
      <div className="quick-chip-grid nrs-grid" role="group" aria-label={vi ? 'Chọn nhanh mức đau' : 'Quick pain score'}>
        {NRS_CHIPS.map((n) => (
          <button
            key={n.val}
            type="button"
            className={`quick-tap-chip nrs-${n.tone}`}
            onClick={() => onAnswer(n.val)}
          >
            {vi ? n.vi : n.en}
          </button>
        ))}
      </div>
    );
  }

  if ((q.kind === 'chief' || q.kind === 'location') && hasRegions) {
    return (
      <button
        type="button"
        className="quick-confirm-3d"
        onClick={() => onAnswer(enP ? 'Yes, it hurts right where I tapped on the 3D body.' : 'Dạ đúng, tôi đau ngay vị trí đã chạm trên hình 3D.')}
      >
        ✓ {vi ? 'Xác nhận đau ở vị trí 3D đã chọn (tiếp tục)' : 'Confirm tapped 3D pain site (continue)'}
      </button>
    );
  }

  return null;
}
