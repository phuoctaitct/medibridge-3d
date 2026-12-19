import { describe, expect, it } from 'vitest';
import {
  applyAnswer,
  fill,
  emptyEncounter,
  extractFindings,
  nextQuestion,
  parseAge,
  parseName,
  parseNrs,
  parseYesNo,
  rankDiseases,
  rankQuestions,
  type EncounterState,
  type QuestionSpec,
} from '../utils/clinicalReasoner';

function run(answers: Array<[QuestionSpec['kind'], string, string?]>): EncounterState {
  let st = emptyEncounter();
  answers.forEach(([kind, a, feature], i) => {
    const q: QuestionSpec = { key: feature ? `f:${feature}` : kind, kind, vi: '', en: '', feature: feature as never };
    st = applyAnswer(st, q, a, i).state;
  });
  return st;
}

describe('clinical reasoner — parsing', () => {
  it('extracts demographics from natural speech', () => {
    expect(parseName('Dạ tôi tên là nguyễn văn an ạ', true)).toBe('Nguyễn Văn An');
    expect(parseName('Trần Thị Mai', true)).toBe('Trần Thị Mai');
    expect(parseAge('dạ năm nay tôi 45 tuổi rồi', true)).toBe(45);
    expect(parseAge('bốn mươi lăm', true)).toBe(45);
    expect(parseAge('tôi sinh năm 1960', true)).toBe(new Date().getFullYear() - 1960);
    expect(parseNrs('chắc khoảng bảy điểm')).toBe(7);
    expect(parseNrs('8/10')).toBe(8);
  });

  it('handles yes / no / unsure and negation', () => {
    expect(parseYesNo('Dạ có')).toBe(true);
    expect(parseYesNo('dạ hông có')).toBe(false);
    expect(parseYesNo('Không biết nữa')).toBe('unknown');
    const f = extractFindings('Không sốt, nhưng buồn nôn nhiều, chán ăn');
    expect(f.fever).toBe(false);
    expect(f.nausea_vomit).toBe(true);
    expect(f.anorexia).toBe(true);
    // "quanh" (around) must not be read as "quặn" (colicky)
    expect(extractFindings('đau quanh rốn').char_colicky).toBeUndefined();
    expect(extractFindings('đau quặn từng cơn').char_colicky).toBe(true);
  });

  it('infers sex from a Vietnamese middle name', () => {
    const st = run([['name', 'Tôi tên Lê Thị Hoa']]);
    expect(st.demo.sex).toBe('female');
    expect(st.demo.source.sex).toBe('inferred');
  });
});

describe('clinical reasoner — differential', () => {
  it('ranks appendicitis first for classic RLQ migration', () => {
    const st = run([
      ['name', 'Nguyễn Văn Bình'],
      ['age', '22 tuổi'],
      ['chief', 'Đau quanh rốn từ tối qua rồi sáng nay chuyển xuống bụng dưới bên phải'],
      ['nrs', 'bảy'],
      ['yesno', 'Có sốt nhẹ, chán ăn', 'fever'],
      ['yesno', 'có buồn nôn', 'nausea_vomit'],
    ]);
    const r = rankDiseases(st);
    expect(r.list[0].id).toBe('appendicitis');
    expect(r.list[0].support.length).toBeGreaterThan(2);
  });

  it('ranks renal colic for colicky flank pain to the groin', () => {
    const st = run([
      ['age', '35'],
      ['sex', 'nam'],
      ['chief', 'đau quặn từng cơn ở hông lưng phải lan xuống bẹn, tiểu ra máu'],
    ]);
    expect(rankDiseases(st).list[0].id).toBe('renal_colic');
  });

  it('ranks ACS for exertional pressure chest pain with sweating', () => {
    const st = run([
      ['age', '62'],
      ['sex', 'nam'],
      ['chief', 'tức ngực như bị đè nặng, lan ra tay trái, vã mồ hôi lạnh'],
      ['yesno', 'có, tôi bị huyết áp cao', 'htn'],
    ]);
    const r = rankDiseases(st);
    expect(r.list[0].id).toBe('acs');
    expect(r.list[0].redFlag).toBe(true);
  });

  it('places spoken pain sites and radiation on the 3D body, ignoring negated sites', () => {
    const st = run([['chief', 'Tôi không đau ngực, nhưng đau hông lưng phải lan xuống bẹn']]);
    expect(st.regions).toEqual(['r_flank']);
    expect(st.radiation).toEqual([{ from: 'r_flank', to: 'r_hip' }]);
    expect(st.findings.sore_throat).toBeUndefined();
    expect(st.findings.loc_flank).toBe(true);
    const st2 = run([['chief', 'đau ngực'], ['yesno', 'dạ có', 'radiate_arm_jaw']]);
    expect(st2.radiation).toEqual([{ from: 'chest', to: 'l_arm' }]);
  });

  it('addresses the patient by age and sex (anh/em, chú/cháu, bác/con)', () => {
    const demo = (age: number | null, sex: 'male' | 'female' | null) =>
      ({ name: null, age, sex, source: {} }) as unknown as Parameters<typeof fill>[1];
    expect(fill('{X} ơi, {t} hỏi', demo(28, 'male'))).toBe('Anh ơi, em hỏi');
    expect(fill('{X} ơi, {t} hỏi', demo(30, 'female'))).toBe('Chị ơi, em hỏi');
    expect(fill('{X} ơi, {t} hỏi', demo(36, 'male'))).toBe('Chú ơi, cháu hỏi');
    expect(fill('{X} ơi, {t} hỏi', demo(45, 'female'))).toBe('Cô ơi, cháu hỏi');
    expect(fill('{X} ơi, {t} hỏi', demo(51, 'male'))).toBe('Bác ơi, con hỏi');
    expect(fill('{X} ơi, {t} hỏi', demo(35, 'male'))).toBe('Anh ơi, em hỏi');
    expect(fill('{X} ơi, {t} hỏi', demo(50, 'male'))).toBe('Chú ơi, cháu hỏi');
  });

  it('never suggests ectopic pregnancy for a male patient', () => {
    const st = run([['sex', 'nam'], ['chief', 'đau bụng dưới bên phải']]);
    expect(rankDiseases(st).list.some((d) => d.id === 'ectopic')).toBe(false);
  });

  it('asks about pregnancy first for a young woman with lower abdominal pain, and never shows 100 %', () => {
    const st = run([['name', 'Trần Thị Mai'], ['age', '26'], ['chief', 'đau quanh rồi chuyển xuống bụng dưới bên phải từ tối qua'], ['nrs', '7']]);
    const r = rankDiseases(st);
    expect(rankQuestions(st, r, 1)[0].feature).toBe('missed_period');
    expect(st.findings.chronic).toBe(false);
    expect(r.list[0].p).toBeLessThanOrEqual(0.95);
  });

  it('asks history in a natural order, then adaptive questions', () => {
    let st = emptyEncounter();
    expect(nextQuestion(st, rankDiseases(st))?.kind).toBe('name');
    st = run([['name', 'An'], ['age', '30'], ['sex', 'nữ'], ['chief', 'đau ngực']]);
    // after the complaint: confirm / point on the 3D body
    const loc = nextQuestion(st, rankDiseases(st));
    expect(loc?.kind).toBe('location');
    expect(loc?.vi).toContain('ngực');
    expect(loc?.vi).toContain('3D');
    st = run([['name', 'An'], ['age', '30'], ['sex', 'nữ'], ['chief', 'đau ngực'], ['location', 'dạ đúng'], ['onset', 'đột ngột sáng nay'], ['nrs', '6']]);
    const q = nextQuestion(st, rankDiseases(st));
    expect(q?.kind).toBe('yesno');
    const qs = rankQuestions(st, rankDiseases(st), 5);
    expect(qs.length).toBeGreaterThan(2);
    // a chest-pain differential must probe dyspnoea / radiation / sweating early
    expect(qs.map((x) => x.feature)).toEqual(expect.arrayContaining(['dyspnea']));
  });
});

describe('English-speaking patient', () => {
  it('understands English answers through the whole flow', () => {
    let st = emptyEncounter();
    const answers: Record<string, string> = {
      name: 'My name is John Smith',
      age: "I'm 45 years old",
      sex: 'male',
      chief: 'I have a pain in my lower right belly',
      location: "yes that's right",
      onset: 'It started suddenly this morning',
      nrs: 'about 7 out of 10',
    };
    for (let i = 0; i < 8; i++) {
      const q = nextQuestion(st, rankDiseases(st));
      if (!q || q.kind === 'yesno') break;
      expect(q.en.length).toBeGreaterThan(5);
      st = applyAnswer(st, q, answers[q.kind] ?? 'no', i).state;
    }
    expect(st.demo.name).toMatch(/John Smith/);
    expect(st.demo.age).toBe(45);
    expect(st.demo.sex).toBe('male');
    expect(st.regions.length).toBeGreaterThan(0);
    expect(st.nrs).toBe(7);
    expect(parseYesNo("No, I don't")).toBe(false);
    expect(parseYesNo('Yes, I do')).toBe(true);
    expect(parseYesNo("I don't think so")).toBe(false);
  });
});