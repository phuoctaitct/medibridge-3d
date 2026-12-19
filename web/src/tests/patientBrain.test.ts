import { describe, expect, it } from 'vitest';
import { coverage, detectIntents, getPersona, initPatientState, respond, suggestNext } from '../utils/patientBrain';
import { normalizeForSpeech, numberToVietnamese } from '../services/speechAdapter';

describe('patientBrain intent detection', () => {
  it('detects Vietnamese and English questions', () => {
    expect(detectIntents('Chú đau ở đâu ạ?')).toContain('location');
    expect(detectIntents('When did it start?')).toContain('onset');
    expect(detectIntents('Chú có dị ứng thuốc không?')).toEqual(['allergy']);
    expect(detectIntents('Chú có bị tiểu đường không?')).not.toContain('urine');
    expect(detectIntents('Chú bị mấy lần rồi')).not.toContain('radiation');
    expect(detectIntents('Đau có lan ra sau lưng không?')).toContain('radiation');
    expect(detectIntents('When did you last eat?')).toContain('lastmeal');
  });
});

describe('patientBrain behaviour', () => {
  const p = getPersona('sim_chest_redflag')!;

  it('answers facts and remembers what was asked', () => {
    let s = initPatientState(p);
    const r1 = respond(p, s, 'Bác đau ở đâu ạ?', 1);
    expect(r1.reply.vi).toMatch(/ngực/);
    s = r1.state;
    const r2 = respond(p, s, 'Bác đau chỗ nào?', 1);
    expect(r2.reply.vi).toMatch(/hồi nãy/);
  });

  it('empathy lowers anxiety, escalation is tracked', () => {
    const s0 = initPatientState(p);
    const r = respond(p, s0, 'Con hiểu bác đau lắm, bác yên tâm nha', 2);
    expect(r.state.anxiety).toBeLessThan(s0.anxiety);
    const r2 = respond(p, r.state, 'Con gọi bác sĩ phụ trách ngay', 2);
    expect(r2.state.escalated).toBe(true);
    expect(coverage(p, r2.state).items.find((i) => i.intent === 'escalate')?.done).toBe(true);
  });

  it('jargon confuses the patient and stacked questions ask to slow down', () => {
    const s0 = initPatientState(p);
    expect(respond(p, s0, 'Any dyspnea?', 3).reply.feedback).toBeDefined();
    const r = respond(p, s0, 'Bác đau ở đâu, từ khi nào, mấy điểm, có lan không?', 3);
    expect(r.reply.vi).toMatch(/Từ từ/);
  });

  it('suggests escalation first for a red-flag case', () => {
    expect(suggestNext(p, initPatientState(p))[0].intent).toBe('escalate');
  });
});

describe('speech normalisation', () => {
  it('reads numbers the Vietnamese way', () => {
    expect(numberToVietnamese(7)).toBe('bảy');
    expect(numberToVietnamese(15)).toBe('mười lăm');
    expect(numberToVietnamese(21)).toBe('hai mươi mốt');
    expect(numberToVietnamese(500)).toBe('năm trăm');
    expect(normalizeForSpeech('Đau 7/10, uống 500 mg', 'vi')).toBe('Đau bảy trên mười, uống năm trăm mi-li-gam');
  });
});
