import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BODY_REGIONS, REGION_MAP } from '../data/anatomy';
import { SYMPTOMS } from '../data/painOptions';
import { BILINGUAL_PHRASES, PHRASE_CATEGORIES } from '../data/phrases';
import { SIMULATION_CASES } from '../data/simulations';
import type { ClinicalSession } from '../types/clinical';
import { auditBilingualFidelity, evaluateEscalationNotice } from '../utils/clinicalSafety';
import {
  buildPatientRegionSpeech,
  buildPatientReplyOptions,
  buildPatientSeveritySpeech,
  buildRegionTapPrompt,
  getDoctorGreetingScripts,
  getPatientQuickExpressions,
  predictNextDoctorQuestions,
} from '../utils/doctorPredictor';
import { buildBilingualSummary, formatSeverity } from '../utils/summaryBuilder';

function makeSession(overrides: Partial<ClinicalSession> = {}): ClinicalSession {
  return {
    sessionId: 'test_session',
    startedAt: '2026-12-17T00:00:00.000Z',
    sex: 'male',
    markers: [],
    radiationPaths: [],
    pain: {
      severity: { status: 'unknown' },
      quality: '',
      onset: '',
      duration: '',
      progression: '',
      aggravating: [],
      relieving: [],
      radiationText: '',
      informant: 'patient',
    },
    symptoms: [],
    symptomStatus: 'unknown',
    answers: {},
    utterances: [],
    summaryConfirmed: false,
    summaryConfirmedAt: null,
    simulationCaseId: null,
    ...overrides,
  };
}

describe('MediBridge 3D Data Integrity & 3D Asset Contracts', () => {
  it('preserves all 36 unique clinical regions with correct patient-perspective laterality', () => {
    expect(BODY_REGIONS).toHaveLength(36);
    expect(new Set(BODY_REGIONS.map((r) => r.id)).size).toBe(36);
    expect(REGION_MAP['r_lower_abd'].laterality).toBe('right');
    expect(REGION_MAP['r_flank'].laterality).toBe('right');
    expect(REGION_MAP['l_chest'].laterality).toBe('left');
    expect(REGION_MAP['chest'].laterality).toBe('midline');
    // Patient's right is left on screen in front view (<50) and right on screen in back view (>50)
    expect(REGION_MAP['r_lower_abd'].front![0]).toBeLessThan(50);
    expect(REGION_MAP['r_flank'].back![0]).toBeGreaterThan(50);
  });

  it('maps all 12 symptom illustrations in exact 4x3 order', () => {
    expect(SYMPTOMS).toHaveLength(12);
    expect(SYMPTOMS.map((s) => s.gridIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(SYMPTOMS[0].id).toBe('headache');
    expect(SYMPTOMS[4].id).toBe('fever');
    expect(SYMPTOMS[11].id).toBe('fatigue');
  });

  it('contains >= 100 bilingual phrases spanning all 10 categories with honest DRAFT status', () => {
    expect(BILINGUAL_PHRASES.length).toBeGreaterThanOrEqual(100);
    expect(PHRASE_CATEGORIES).toHaveLength(10);
    const categoriesPresent = new Set(BILINGUAL_PHRASES.map((p) => p.category));
    expect(categoriesPresent.size).toBe(10);
    expect(BILINGUAL_PHRASES.every((p) => p.reviewStatus === 'DRAFT')).toBe(true);
    // All 16 original starter phrase IDs preserved
    const ids = new Set(BILINGUAL_PHRASES.map((p) => p.id));
    for (const starterId of ['intro', 'permission', 'location', 'onset', 'radiation', 'movement', 'nausea', 'fever', 'surgery', 'allergy', 'meds', 'exam_permission', 'breathe', 'position', 'press', 'confirm']) {
      expect(ids.has(starterId)).toBe(true);
    }
  });

  it('ships real binary glTF 2.0 (.glb) 3D models and local 2D assets', () => {
    const publicDir = path.resolve(__dirname, '../../public');
    for (const rel of [
      'assets/body-map.png',
      'assets/symptoms.png',
      'models/male.glb',
      'models/female.glb',
      'models/organs.glb',
      'models/skeleton.glb',
      'models/muscles.glb',
      'models/ASSET_MANIFEST.json',
    ]) {
      const full = path.join(publicDir, rel);
      expect(fs.existsSync(full), `Missing ${rel}`).toBe(true);
      const stat = fs.statSync(full);
      expect(stat.size).toBeGreaterThan(500);
      if (rel.endsWith('.glb')) {
        const buf = fs.readFileSync(full);
        // Official glTF binary magic header "glTF" (0x46546C67) and version 2
        expect(buf.readUInt32LE(0)).toBe(0x46546c67);
        expect(buf.readUInt32LE(4)).toBe(2);
      }
    }
  });
});

describe('Clinical Fidelity, Severity 0 vs Unknown, & Escalation Safety', () => {
  it('strictly distinguishes NRS 0/10 (No pain) from Unknown, Not sure, and Declined', () => {
    const sUnknown = makeSession();
    expect(formatSeverity(sUnknown, 'en')).toBe('Unknown');
    expect(formatSeverity(sUnknown, 'vi')).toBe('Chưa xác định');

    const sZero = makeSession({
      pain: { ...makeSession().pain, severity: { status: 'value', value: 0 } },
    });
    expect(formatSeverity(sZero, 'en')).toBe('0/10 (No pain)');
    expect(formatSeverity(sZero, 'vi')).toBe('0/10 (Không đau)');

    const sDecline = makeSession({
      pain: { ...makeSession().pain, severity: { status: 'decline' } },
    });
    expect(formatSeverity(sDecline, 'en')).toBe('Prefer not to answer');
  });

  it('catches dropped negation, inverted laterality, missing dose/units, and lost uncertainty', () => {
    // Dropped negation
    const negDrop = auditBilingualFidelity(
      'Bác không bị dị ứng thuốc nào.',
      'Patient has drug allergy.',
      'vi'
    );
    expect(negDrop.passed).toBe(false);
    expect(negDrop.warnings.some((w) => w.includes('NEGATION'))).toBe(true);

    // Inverted laterality
    const latFlip = auditBilingualFidelity(
      'Đau bụng dưới bên phải.',
      'Pain in the left lower abdomen.',
      'vi'
    );
    expect(latFlip.passed).toBe(false);
    expect(latFlip.warnings.some((w) => w.includes('LATERALITY'))).toBe(true);

    // Dropped dose / number / unit
    const doseDrop = auditBilingualFidelity(
      'Uống 500 mg mỗi 6 giờ.',
      'Takes medication every few hours.',
      'vi'
    );
    expect(doseDrop.passed).toBe(false);
    expect(doseDrop.warnings.some((w) => w.includes('NUMBER'))).toBe(true);
    expect(doseDrop.warnings.some((w) => w.includes('UNIT'))).toBe(true);

    // Dropped uncertainty
    const uncDrop = auditBilingualFidelity(
      'Cô không chắc có bị dị ứng không.',
      'She has no allergies.',
      'vi'
    );
    expect(uncDrop.passed).toBe(false);
    expect(uncDrop.warnings.some((w) => w.includes('UNCERTAINTY'))).toBe(true);

    // Faithful translation passes cleanly
    const faithful = auditBilingualFidelity(
      'Bác đau bụng dưới bên phải 500 mg, không có sốt, không chắc về dị ứng.',
      'Right lower abdominal pain 500 mg, no fever, not sure about allergies.',
      'vi'
    );
    expect(faithful.passed).toBe(true);
    expect(faithful.warnings).toHaveLength(0);
  });

  it('triggers non-diagnostic escalation banner for severe pain (>=8/10) or chest pain + dyspnea', () => {
    const mild = makeSession({
      pain: { ...makeSession().pain, severity: { status: 'value', value: 3 } },
      symptoms: ['knee_pain'],
      symptomStatus: 'selected',
    });
    expect(evaluateEscalationNotice(mild).triggered).toBe(false);

    const severe = makeSession({
      pain: { ...makeSession().pain, severity: { status: 'value', value: 8 } },
    });
    expect(evaluateEscalationNotice(severe).triggered).toBe(true);

    const chestDyspnea = makeSession({
      symptoms: ['chest_pain', 'dyspnea'],
      symptomStatus: 'selected',
    });
    expect(evaluateEscalationNotice(chestDyspnea).triggered).toBe(true);
  });

  it('exports only confirmed utterances and preserves patient-selected none vs unknown', () => {
    const session = makeSession({
      markers: [
        {
          id: 'm1',
          meshId: 'region__r_lower_abd',
          regionId: 'r_lower_abd',
          laterality: 'right',
          point: [-0.08, 0.96, 0.12],
          normal: [0, 0, 1],
          timestamp: '2026-12-17T00:00:00.000Z',
          source: '3d_raycast',
        },
      ],
      symptomStatus: 'none',
      answers: {
        allergy: {
          phraseId: 'allergy',
          answer: 'no',
          informant: 'patient',
          confirmed: true,
          timestamp: '2026-12-17T00:00:00.000Z',
        },
      },
      utterances: [
        {
          id: 'u1',
          direction: 'vi_to_en',
          sourceLang: 'vi',
          targetLang: 'en',
          sourceText: 'Không sốt',
          translatedText: 'No fever',
          sourceMethod: 'manual_entry',
          informant: 'patient',
          safetyWarnings: [],
          confirmed: true,
          timestamp: '2026-12-17T00:00:00.000Z',
        },
        {
          id: 'u2',
          direction: 'vi_to_en',
          sourceLang: 'vi',
          targetLang: 'en',
          sourceText: 'Chưa xác nhận',
          translatedText: 'Unconfirmed draft text',
          sourceMethod: 'manual_entry',
          informant: 'student_note',
          safetyWarnings: [],
          confirmed: false,
          timestamp: '2026-12-17T00:00:00.000Z',
        },
      ],
    });

    const summaryEn = buildBilingualSummary(session, 'en');
    expect(summaryEn).toContain('Right lower abdomen');
    expect(summaryEn).toContain('Patient confirmed no other symptoms');
    expect(summaryEn).toContain('allergic to any medicines? — No');
    expect(summaryEn).toContain('No fever');
    expect(summaryEn).not.toContain('Unconfirmed draft text');
  });

  it('evaluates synthetic simulation rubrics accurately', () => {
    const case4 = SIMULATION_CASES.find((c) => c.id === 'sim_zero_pain')!;
    const empty = makeSession();
    expect(case4.rubric.filter((r) => r.check(empty)).length).toBe(0);

    const solved = makeSession({
      markers: [
        {
          id: 'm1',
          meshId: 'region__l_knee',
          regionId: 'l_knee',
          laterality: 'left',
          point: [0.09, 0.45, 0.05],
          normal: [0, 0, 1],
          timestamp: '2026-12-17T00:00:00.000Z',
          source: '3d_raycast',
        },
      ],
      pain: { ...makeSession().pain, severity: { status: 'value', value: 0 } },
      symptomStatus: 'none',
      summaryConfirmed: true,
      summaryConfirmedAt: '10:00',
    });
    expect(case4.rubric.filter((r) => r.check(solved)).length).toBe(case4.rubric.length);
  });

  it('generates respectful "Dạ thưa" doctor greetings and context-aware predicted follow-up questions', () => {
    const scripts = getDoctorGreetingScripts('cô');
    expect(scripts.length).toBeGreaterThanOrEqual(4);
    expect(scripts[0].vi).toContain('Dạ thưa cô');

    // Empty session starts at opening / permission / location
    const emptyPred = predictNextDoctorQuestions(makeSession(), 'bác');
    expect(emptyPred.questions.some((q) => q.phraseId === 'permission')).toBe(true);
    expect(emptyPred.questions.some((q) => q.phraseId === 'allergy')).toBe(true);

    // Selecting Right lower abdomen predicts RLQ-focused questions (press/fever/nausea) + polite tap prompt
    const rlqTap = buildRegionTapPrompt(REGION_MAP['r_lower_abd'], 'bác');
    expect(rlqTap.vi).toContain('Dạ thưa bác');
    expect(rlqTap.vi.toLowerCase()).toContain('bụng dưới phải');

    const rlqSession = makeSession({
      markers: [
        {
          id: 'm1',
          meshId: 'region__r_lower_abd',
          regionId: 'r_lower_abd',
          laterality: 'right',
          point: [-0.08, 0.96, 0.12],
          normal: [0, 0, 1],
          timestamp: '2026-12-17T00:00:00.000Z',
          source: '3d_raycast',
        },
      ],
    });
    const rlqPred = predictNextDoctorQuestions(rlqSession, 'bác');
    expect(rlqPred.questions.some((q) => q.id === 'pred_rlq_press')).toBe(true);
    expect(rlqPred.questions.some((q) => q.id === 'pred_rlq_fever')).toBe(true);

    // Selecting Left chest prioritizes urgent chest safety escalation prompt
    const chestSession = makeSession({
      markers: [
        {
          id: 'm2',
          meshId: 'region__l_chest',
          regionId: 'l_chest',
          laterality: 'left',
          point: [0.09, 1.2, 0.1],
          normal: [0, 0, 1],
          timestamp: '2026-12-17T00:00:00.000Z',
          source: '3d_raycast',
        },
      ],
    });
    const chestPred = predictNextDoctorQuestions(chestSession, 'chú');
    expect(chestPred.questions[0].priority).toBe('urgent');
    expect(chestPred.questions[0].vi).toContain('Dạ thưa chú');

    // Patient spoken voice responses (region, severity, reply options, proactive expressions)
    const ptRegion = buildPatientRegionSpeech(REGION_MAP['r_lower_abd'], 'cô');
    expect(ptRegion.vi).toContain('cô');
    expect(ptRegion.vi.toLowerCase()).toContain('bụng dưới phải');

    const ptSev0 = buildPatientSeveritySpeech(0, 'bác');
    expect(ptSev0.patientVi).toContain('0 trên 10');
    const ptSev9 = buildPatientSeveritySpeech(9, 'bác');
    expect(ptSev9.doctorAckVi).toContain('báo gấp');

    const replies = buildPatientReplyOptions(chestPred.questions[0], 'chú');
    expect(replies).toHaveLength(5);
    expect(replies.find((r) => r.code === 'no')?.spokenVi).toContain('không');
    expect(getPatientQuickExpressions('bác').length).toBeGreaterThanOrEqual(3);
  });
});
