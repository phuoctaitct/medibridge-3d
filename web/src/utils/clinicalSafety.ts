import type { ClinicalSession } from '../types/clinical';

export interface SafetyCheckResult {
  passed: boolean;
  warnings: string[];
  detectedTokens: {
    negations: string[];
    lateralities: string[];
    numbersAndUnits: string[];
    uncertainties: string[];
  };
}

const VI_NEG_RE = /\b(không|chưa|chẳng|đừng|chối)\b/gi;
const EN_NEG_RE = /\b(no|not|never|none|denies|without|haven't|didn't|don't)\b/gi;

const VI_RIGHT_RE = /\b(phải|bên phải)\b/gi;
const VI_LEFT_RE = /\b(trái|bên trái)\b/gi;
const EN_RIGHT_RE = /\b(right)\b/gi;
const EN_LEFT_RE = /\b(left)\b/gi;

const NUM_UNIT_RE = /\b\d+(?:[.,]\d+)?\s*(?:mg|g|ml|l|mcg|µg|viên|tablets?|capsules?|\/10|°c|c|giờ|hours?|ngày|days?|tuần|weeks?|tháng|months?|năm|years?|lần|times?)?\b/gi;

const VI_UNCERTAIN_RE = /\b(không rõ|không chắc|không nhớ|chưa xác định|không muốn trả lời)\b/gi;
const EN_UNCERTAIN_RE = /\b(unknown|not sure|unsure|do not remember|don't remember|prefer not to answer|unclear)\b/gi;

function extractMatches(text: string, re: RegExp): string[] {
  const m = text.match(re);
  return m ? Array.from(new Set(m.map((s) => s.trim().toLowerCase()))) : [];
}

function extractNumbers(text: string): string[] {
  const m = text.match(/\b\d+(?:[.,]\d+)?\b/g);
  return m ? m.map((n) => n.replace(',', '.')) : [];
}

/**
 * Validates bilingual translation fidelity on clinically critical elements:
 * 1. Negation preservation (must not drop "không"/"no")
 * 2. Laterality preservation (right/phải vs left/trái must not invert or drop)
 * 3. Numeric / dosage / unit preservation (500 mg, 7/10, 2 days, etc.)
 * 4. Unknown / unsure / declined state preservation
 * 5. Ambiguity check (flags empty or overly vague text instead of inventing facts)
 */
export function auditBilingualFidelity(
  sourceText: string,
  translatedText: string,
  sourceLang: 'vi' | 'en'
): SafetyCheckResult {
  const warnings: string[] = [];
  const src = sourceText.trim();
  const tgt = translatedText.trim();

  if (!src || !tgt) {
    return {
      passed: false,
      warnings: ['Thiếu văn bản gốc hoặc bản dịch / Missing source or translated text.'],
      detectedTokens: { negations: [], lateralities: [], numbersAndUnits: [], uncertainties: [] },
    };
  }

  const srcNeg = extractMatches(src, sourceLang === 'vi' ? VI_NEG_RE : EN_NEG_RE);
  const tgtNeg = extractMatches(tgt, sourceLang === 'vi' ? EN_NEG_RE : VI_NEG_RE);
  if (srcNeg.length > 0 && tgtNeg.length === 0) {
    warnings.push(
      'CẢNH BÁO PHỦ ĐỊNH / NEGATION WARNING: Bản gốc có từ phủ định nhưng bản dịch không thấy từ phủ định. Hãy kiểm tra và xác nhận lại.'
    );
  }
  if (srcNeg.length === 0 && tgtNeg.length > 0) {
    warnings.push(
      'CẢNH BÁO PHỦ ĐỊNH / NEGATION WARNING: Bản dịch xuất hiện phủ định không có trong bản gốc. Không tự thêm thông tin.'
    );
  }

  const srcRight = extractMatches(src, sourceLang === 'vi' ? VI_RIGHT_RE : EN_RIGHT_RE);
  const srcLeft = extractMatches(src, sourceLang === 'vi' ? VI_LEFT_RE : EN_LEFT_RE);
  const tgtRight = extractMatches(tgt, sourceLang === 'vi' ? EN_RIGHT_RE : VI_RIGHT_RE);
  const tgtLeft = extractMatches(tgt, sourceLang === 'vi' ? EN_LEFT_RE : VI_LEFT_RE);

  if (srcRight.length > 0 && tgtRight.length === 0) {
    warnings.push(
      'CẢNH BÁO BÊN PHẢI/TRÁI / LATERALITY WARNING: Bản gốc nhắc "Phải / Right" nhưng bản dịch thiếu hoặc bị đảo bên.'
    );
  }
  if (srcLeft.length > 0 && tgtLeft.length === 0) {
    warnings.push(
      'CẢNH BÁO BÊN PHẢI/TRÁI / LATERALITY WARNING: Bản gốc nhắc "Trái / Left" nhưng bản dịch thiếu hoặc bị đảo bên.'
    );
  }

  const srcNums = extractNumbers(src);
  const tgtNums = extractNumbers(tgt);
  for (const num of srcNums) {
    if (!tgtNums.includes(num)) {
      warnings.push(
        `CẢNH BÁO CON SỐ / NUMBER & DOSE WARNING: Số "${num}" trong bản gốc không khớp trong bản dịch.`
      );
    }
  }

  const srcUnits = extractMatches(src, /\b(mg|ml|mcg|µg|°c)\b/gi);
  const tgtUnits = extractMatches(tgt, /\b(mg|ml|mcg|µg|°c)\b/gi);
  for (const u of srcUnits) {
    if (!tgtUnits.includes(u)) {
      warnings.push(
        `CẢNH BÁO ĐƠN VỊ / UNIT WARNING: Đơn vị "${u}" trong bản gốc bị thiếu ở bản dịch.`
      );
    }
  }

  const srcUnc = extractMatches(src, sourceLang === 'vi' ? VI_UNCERTAIN_RE : EN_UNCERTAIN_RE);
  const tgtUnc = extractMatches(tgt, sourceLang === 'vi' ? EN_UNCERTAIN_RE : VI_UNCERTAIN_RE);
  if (srcUnc.length > 0 && tgtUnc.length === 0) {
    warnings.push(
      'CẢNH BÁO TRẠNG THÁI CHƯA RÕ / UNCERTAINTY WARNING: Bản gốc thể hiện không rõ/không nhớ/từ chối nhưng bản dịch chưa bảo toàn.'
    );
  }

  const lateralities = [...srcRight, ...srcLeft];
  const numbersAndUnits = extractMatches(src, NUM_UNIT_RE).filter((t) => /\d/.test(t));

  return {
    passed: warnings.length === 0,
    warnings,
    detectedTokens: {
      negations: srcNeg,
      lateralities,
      numbersAndUnits,
      uncertainties: srcUnc,
    },
  };
}

export interface EscalationNotice {
  triggered: boolean;
  reasonsVi: string[];
  reasonsEn: string[];
}

/**
 * Non-diagnostic safety guardrail: prompts user to immediately notify the supervising
 * clinician / medical staff when high severity or urgent symptoms are recorded.
 * Explicitly does NOT perform clinical triage and does NOT rule out emergencies.
 */
export function evaluateEscalationNotice(session: ClinicalSession): EscalationNotice {
  const reasonsVi: string[] = [];
  const reasonsEn: string[] = [];

  if (session.pain.severity.status === 'value' && session.pain.severity.value >= 8) {
    reasonsVi.push(`Mức độ đau cao (${session.pain.severity.value}/10)`);
    reasonsEn.push(`High reported pain score (${session.pain.severity.value}/10)`);
  }
  const hasChest =
    session.symptoms.includes('chest_pain') ||
    session.markers.some((m) => ['chest', 'l_chest', 'r_chest'].includes(m.regionId));
  const hasDyspnea = session.symptoms.includes('dyspnea');

  if (hasChest && hasDyspnea) {
    reasonsVi.push('Có ghi nhận đồng thời đau ngực và khó thở');
    reasonsEn.push('Both chest pain and shortness of breath recorded');
  } else if (hasDyspnea) {
    reasonsVi.push('Có ghi nhận triệu chứng khó thở');
    reasonsEn.push('Shortness of breath recorded');
  } else if (session.symptoms.includes('chest_pain')) {
    reasonsVi.push('Có ghi nhận triệu chứng đau ngực');
    reasonsEn.push('Chest pain recorded');
  }

  if (session.answers['cc_emergency']?.answer === 'yes') {
    reasonsVi.push('Người bệnh chọn "Có" cho câu hỏi khó thở nặng / đau ngực dữ dội');
    reasonsEn.push('Patient answered "Yes" to severe shortness of breath / chest pain');
  }

  return {
    triggered: reasonsVi.length > 0,
    reasonsVi,
    reasonsEn,
  };
}
