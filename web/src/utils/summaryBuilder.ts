import { REGION_MAP, formatLaterality } from '../data/anatomy';
import {
  AGGRAVATING_FACTORS,
  ANSWER_OPTIONS,
  INFORMANT_OPTIONS,
  PAIN_DURATIONS,
  PAIN_ONSETS,
  PAIN_PROGRESSIONS,
  PAIN_QUALITIES,
  RELIEVING_FACTORS,
  SYMPTOMS,
} from '../data/painOptions';
import { BILINGUAL_PHRASES } from '../data/phrases';
import type { ClinicalSession, Language } from '../types/clinical';

function lookupLabel(
  list: Array<{ id: string; vi: string; en: string }>,
  id: string,
  lang: Language
): string {
  const unknown = lang === 'vi' ? 'Chưa xác định' : 'Unknown';
  if (!id) return unknown;
  const found = list.find((item) => item.id === id);
  return found ? found[lang] : unknown;
}

export function formatSeverity(session: ClinicalSession, lang: Language): string {
  const s = session.pain.severity;
  if (s.status === 'value') {
    if (s.value === 0) {
      return lang === 'vi' ? '0/10 (Không đau)' : '0/10 (No pain)';
    }
    return `${s.value}/10`;
  }
  if (s.status === 'unsure') return lang === 'vi' ? 'Không chắc / Không rõ' : 'Not sure / Unclear';
  if (s.status === 'decline') return lang === 'vi' ? 'Không muốn trả lời' : 'Prefer not to answer';
  return lang === 'vi' ? 'Chưa xác định' : 'Unknown';
}

export function buildBilingualSummary(session: ClinicalSession, lang: Language): string {
  const vi = lang === 'vi';
  const unknown = vi ? 'Chưa xác định' : 'Unknown';

  // Unique region labels preserving patient laterality
  const uniqueRegionIds = Array.from(new Set(session.markers.map((m) => m.regionId)));
  const regionLabels = uniqueRegionIds
    .map((id) => REGION_MAP[id]?.[lang])
    .filter(Boolean);

  const markerDetailLines = session.markers
    .filter((m) => m.note && m.note.trim())
    .map((m) => {
      const r = REGION_MAP[m.regionId];
      return `  • ${r ? r[lang] : m.regionId} (${formatLaterality(m.laterality, lang)}): ${m.note}`;
    });

  const radLines = session.radiationPaths.map((p) => {
    const fromR = REGION_MAP[p.fromRegionId]?.[lang] ?? p.fromRegionId;
    const toR = REGION_MAP[p.toRegionId]?.[lang] ?? p.toRegionId;
    return `${fromR} → ${toR}`;
  });
  if (session.pain.radiationText.trim()) {
    radLines.push(session.pain.radiationText.trim());
  }

  const sxLabels = SYMPTOMS.filter((s) => session.symptoms.includes(s.id)).map((s) => s[lang]);
  let sxSummary = unknown;
  if (sxLabels.length > 0) {
    sxSummary = sxLabels.join(', ');
  } else if (session.symptomStatus === 'none') {
    sxSummary = vi ? 'Bệnh nhân xác nhận không có triệu chứng khác' : 'Patient confirmed no other symptoms';
  } else if (session.symptomStatus === 'unsure') {
    sxSummary = vi ? 'Không chắc / Không nhớ' : 'Not sure / Do not remember';
  } else if (session.symptomStatus === 'decline') {
    sxSummary = vi ? 'Không muốn trả lời' : 'Prefer not to answer';
  }

  const aggLabels = AGGRAVATING_FACTORS.filter((f) => session.pain.aggravating.includes(f.id)).map(
    (f) => f[lang]
  );
  const relLabels = RELIEVING_FACTORS.filter((f) => session.pain.relieving.includes(f.id)).map(
    (f) => f[lang]
  );
  const informantLabel =
    INFORMANT_OPTIONS.find((i) => i.id === session.pain.informant)?.[lang] ?? unknown;

  const lines: string[] = [
    vi
      ? `[PHIÊN MÔ PHỎNG / ĐÀO TẠO${session.simulationCaseId ? ` · ${session.simulationCaseId}` : ''} — KHÔNG PHẢI CHẨN ĐOÁN]`
      : `[TRAINING / SIMULATION SESSION${session.simulationCaseId ? ` · ${session.simulationCaseId}` : ''} — NOT A CLINICAL DIAGNOSIS]`,
    (vi ? 'Nguồn thông tin: ' : 'Informant: ') + informantLabel,
    (vi ? 'Vị trí đau: ' : 'Pain location: ') + (regionLabels.length ? regionLabels.join(', ') : unknown),
    ...markerDetailLines,
    (vi ? 'Mức độ đau (NRS): ' : 'Pain severity (NRS): ') + formatSeverity(session, lang),
    (vi ? 'Tính chất đau: ' : 'Pain quality: ') + lookupLabel(PAIN_QUALITIES, session.pain.quality, lang),
    (vi ? 'Khởi phát: ' : 'Onset: ') + lookupLabel(PAIN_ONSETS, session.pain.onset, lang),
    (vi ? 'Thời lượng: ' : 'Duration: ') + lookupLabel(PAIN_DURATIONS, session.pain.duration, lang),
    (vi ? 'Diễn tiến: ' : 'Progression: ') + lookupLabel(PAIN_PROGRESSIONS, session.pain.progression, lang),
    (vi ? 'Hướng lan đau (bệnh nhân chỉ): ' : 'Patient-indicated spread: ') +
      (radLines.length ? radLines.join('; ') : unknown),
    (vi ? 'Yếu tố tăng đau: ' : 'Aggravating factors: ') + (aggLabels.length ? aggLabels.join(', ') : unknown),
    (vi ? 'Yếu tố giảm đau: ' : 'Relieving factors: ') + (relLabels.length ? relLabels.join(', ') : unknown),
    (vi ? 'Triệu chứng kèm theo: ' : 'Associated symptoms: ') + sxSummary,
  ];

  // Recorded interview answers
  const answered = BILINGUAL_PHRASES.filter((p) => Boolean(session.answers[p.id]));
  if (answered.length > 0) {
    lines.push(vi ? '\n--- Hỏi bệnh song ngữ ---' : '\n--- Bilingual Interview Responses ---');
    for (const phrase of answered) {
      const rec = session.answers[phrase.id];
      const ansObj = ANSWER_OPTIONS.find((a) => a.code === rec.answer);
      const ansText = ansObj ? ansObj[lang] : unknown;
      const roleTag =
        rec.informant === 'student_note'
          ? vi
            ? ' [Ghi chú SV]'
            : ' [Student note]'
          : rec.informant === 'family'
            ? vi
              ? ' [Người nhà]'
              : ' [Family]'
            : '';
      const notePart = rec.verbatimNote?.trim() ? ` ("${rec.verbatimNote.trim()}")` : '';
      lines.push(`• ${phrase[lang]} — ${ansText}${roleTag}${notePart}`);
    }
  }

  // Confirmed bidirectional utterances only
  const confirmedUtterances = session.utterances.filter((u) => u.confirmed);
  if (confirmedUtterances.length > 0) {
    lines.push(vi ? '\n--- Trao đổi đã xác nhận ---' : '\n--- Confirmed Utterances ---');
    for (const u of confirmedUtterances) {
      const text = lang === u.sourceLang ? u.sourceText : u.translatedText;
      const role =
        u.informant === 'student_note'
          ? vi
            ? '[Diễn giải SV]'
            : '[Student interpretation]'
          : vi
            ? '[Lời người bệnh]'
            : '[Patient verbatim]';
      lines.push(`• ${role} ${text}`);
    }
  }

  lines.push(
    vi
      ? `\nTrạng thái xác nhận: ${session.summaryConfirmed ? `ĐÃ XÁC NHẬN (${session.summaryConfirmedAt ?? ''})` : 'CHƯA XÁC NHẬN — Cần kiểm tra lại cùng bệnh nhân trước khi xuất'}`
      : `\nConfirmation status: ${session.summaryConfirmed ? `CONFIRMED (${session.summaryConfirmedAt ?? ''})` : 'UNCONFIRMED — Verify with patient before export'}`
  );

  return lines.join('\n');
}
