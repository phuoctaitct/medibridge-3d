import { describe, expect, it } from 'vitest';
import type { ClinicalSession } from '../types/clinical';
import { applyAnswer, emptyEncounter, parsePainFromSpeech, type QuestionSpec } from '../utils/clinicalReasoner';
import { buildMedicalRecordHtml, emptyReportForm } from '../utils/medicalRecordReport';

function session(): ClinicalSession {
  return {
    sessionId: 'sess_test_123456',
    startedAt: '2026-12-18T08:00:00.000Z',
    sex: 'male',
    markers: [],
    radiationPaths: [],
    pain: { severity: { status: 'unknown' }, quality: '', onset: '', duration: '', progression: '', aggravating: [], relieving: [], radiationText: '', informant: 'patient' },
    symptoms: [],
    symptomStatus: 'selected',
    answers: {},
    utterances: [],
    summaryConfirmed: false,
    summaryConfirmedAt: null,
    simulationCaseId: null,
  } as unknown as ClinicalSession;
}

describe('speech at the body map', () => {
  it('reads sites, same-side spread and NRS from free speech', () => {
    const r = parsePainFromSpeech('Tôi đau hông lưng bên phải, lan xuống bẹn, đau khoảng 7 điểm, từ 2 ngày nay');
    expect(r.pain).toEqual(['r_flank']);
    expect(r.radiation).toEqual([{ from: 'r_flank', to: 'r_hip' }]);
    expect(r.nrs).toBe(7);
    expect(parsePainFromSpeech('đau đầu 2 ngày nay').nrs).toBeNull();
  });
});

describe('standard medical record (bệnh án)', () => {
  it('contains the standard sections, the pain diagram and escapes input', () => {
    let st = emptyEncounter();
    const ask = (kind: QuestionSpec['kind'], a: string) => {
      st = applyAnswer(st, { key: kind, kind, vi: '', en: '' } as QuestionSpec, a, 1).state;
    };
    ask('name', 'Nguyễn Văn Hùng');
    ask('age', '45 tuổi');
    ask('chief', 'đau hông lưng phải lan xuống bẹn');
    const form = { ...emptyReportForm(), examiner: '<script>x</script>', bp: '130/80' };
    const html = buildMedicalRecordHtml({
      session: session(),
      encounter: { st, startedAt: '2026-12-18T08:00:00.000Z', durationSec: 95, encounterId: 'EN-TEST1', note: '' },
      form,
      audios: [],
      voiceNotes: [],
    });
    for (const h of ['A. Phần hành chính', 'B. Phần chuyên môn', 'I. Lý do đến khám', 'II. Bệnh sử', 'III. Tiền sử', 'IV. Lược qua các cơ quan', 'V. Khám lâm sàng', 'VI. Tóm tắt bệnh án', 'VII. Chẩn đoán', 'VIII. Đề nghị cận lâm sàng', 'IX. Hướng xử trí']) {
      expect(html).toContain(h);
    }
    expect(html).toContain('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM');
    expect(html).toContain('NGUYỄN VĂN HÙNG');
    expect(html).toContain('Năm sinh');
    expect(html).toContain('Mặt sau'); // flank → back view of the diagram
    expect(html).toContain('130/80');
    expect(html).toContain('Phụ lục 1');
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toMatch(/margin:20mm 15mm 20mm 30mm/);
  });
});
