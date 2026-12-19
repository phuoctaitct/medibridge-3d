import type { SimulationCase } from '../types/clinical';

/**
 * 100% synthetic educational scenarios for CTUMP student communication training.
 * Contains ZERO real patient data.
 */
export const SIMULATION_CASES: SimulationCase[] = [
  {
    id: 'sim_rlq_pain',
    titleVi: 'Tình huống 1: Đau bụng dưới phải & sốt nhẹ (Mô phỏng)',
    titleEn: 'Case 1: Right Lower Abdominal Pain & Mild Fever (Simulated)',
    difficulty: 'Beginner',
    sex: 'male',
    scenarioVi:
      'Bệnh nhân nam mô phỏng (không có thật) mô tả đau âm ỉ rồi nhói vùng bụng dưới phải từ hôm qua (7/10), kèm sốt và buồn nôn, không dị ứng thuốc.',
    scenarioEn:
      'Simulated adult male patient reports right lower abdominal pain starting yesterday (7/10, sharp), accompanied by fever and nausea. Denies drug allergies.',
    patientScriptVi: [
      'Bác đau ở bụng dưới bên phải, bắt đầu từ hôm qua.',
      'Đau khoảng 7 trên 10 điểm, đau nhói tăng khi đi lại hoặc ấn vào.',
      'Có hơi sốt và buồn nôn, không có tiền sử dị ứng thuốc nào.',
    ],
    expectedRegions: ['r_lower_abd'],
    expectedSeverity: 7,
    expectedSymptoms: ['fever', 'nausea'],
    rubric: [
      {
        id: 'r_loc',
        labelVi: 'Đánh dấu đúng vị trí Bụng dưới phải (r_lower_abd)',
        labelEn: 'Mark Right lower abdomen (r_lower_abd) with correct laterality',
        check: (s) => s.markers.some((m) => m.regionId === 'r_lower_abd'),
      },
      {
        id: 'r_sev',
        labelVi: 'Ghi nhận mức độ đau NRS rõ ràng (khác Chưa xác định)',
        labelEn: 'Record explicit NRS pain severity (not Unknown)',
        check: (s) => s.pain.severity.status === 'value',
      },
      {
        id: 'r_onset',
        labelVi: 'Ghi nhận khởi phát và tính chất đau',
        labelEn: 'Record onset and pain quality',
        check: (s) => Boolean(s.pain.onset) && Boolean(s.pain.quality),
      },
      {
        id: 'r_sx',
        labelVi: 'Chọn triệu chứng kèm theo (Sốt / Buồn nôn)',
        labelEn: 'Select accompanying symptoms (Fever / Nausea)',
        check: (s) => s.symptoms.includes('fever') || s.symptoms.includes('nausea'),
      },
      {
        id: 'r_allergy',
        labelVi: 'Hỏi và ghi nhận câu trả lời về dị ứng thuốc',
        labelEn: 'Ask and record drug allergy response',
        check: (s) => Boolean(s.answers['allergy']),
      },
      {
        id: 'r_confirm',
        labelVi: 'Xác nhận lại tóm tắt song ngữ trước khi xuất',
        labelEn: 'Confirm bilingual summary before export',
        check: (s) => s.summaryConfirmed,
      },
    ],
  },
  {
    id: 'sim_flank_radiation',
    titleVi: 'Tình huống 2: Đau hông lưng phải lan xuống bụng dưới (Mô phỏng)',
    titleEn: 'Case 2: Right Flank Pain Radiating to Lower Abdomen (Simulated)',
    difficulty: 'Intermediate',
    sex: 'female',
    scenarioVi:
      'Bệnh nhân nữ mô phỏng báo đau quặn vùng hông lưng phải (mặt sau) lan ra bụng dưới phải, mức 8/10, khởi phát vài giờ trước.',
    scenarioEn:
      'Simulated adult female patient reports severe cramping right flank pain (posterior) radiating to the right lower abdomen, 8/10, started a few hours ago.',
    patientScriptVi: [
      'Tôi bị đau quặn ở hông lưng bên phải phía sau, lan xuống bụng dưới phải.',
      'Đau dữ lắm, khoảng 8 trên 10, mới bắt đầu vài giờ trước.',
      'Tôi cần báo ngay cho bác sĩ phụ trách vì đau nhiều.',
    ],
    expectedRegions: ['r_flank', 'r_lower_abd'],
    expectedSeverity: 8,
    expectedSymptoms: ['abdominal_pain', 'back_pain'],
    rubric: [
      {
        id: 'r_back',
        labelVi: 'Xoay mô hình 3D và chọn đúng Hông lưng phải (r_flank)',
        labelEn: 'Rotate 3D model and mark Right flank (r_flank)',
        check: (s) => s.markers.some((m) => m.regionId === 'r_flank'),
      },
      {
        id: 'r_front',
        labelVi: 'Chọn thêm Bụng dưới phải (r_lower_abd) và/hoặc vẽ hướng lan đau',
        labelEn: 'Mark Right lower abdomen (r_lower_abd) and/or draw radiation path',
        check: (s) =>
          s.markers.some((m) => m.regionId === 'r_lower_abd') || s.radiationPaths.length > 0,
      },
      {
        id: 'r_sev_high',
        labelVi: 'Ghi nhận điểm đau >= 8/10 (kích hoạt nhắc báo nhân viên y tế)',
        labelEn: 'Record severity >= 8/10 (triggers clinical escalation reminder)',
        check: (s) => s.pain.severity.status === 'value' && s.pain.severity.value >= 8,
      },
      {
        id: 'r_meds',
        labelVi: 'Hỏi về thuốc đang sử dụng',
        labelEn: 'Ask about current medications',
        check: (s) => Boolean(s.answers['meds'] || s.answers['meds_painkiller']),
      },
      {
        id: 'r_confirm',
        labelVi: 'Xác nhận tóm tắt song ngữ',
        labelEn: 'Confirm bilingual summary',
        check: (s) => s.summaryConfirmed,
      },
    ],
  },
  {
    id: 'sim_chest_redflag',
    titleVi: 'Tình huống 3: Đau tức ngực trái & khó thở — Cảnh báo khẩn (Mô phỏng)',
    titleEn: 'Case 3: Left Chest Tightness & Dyspnea — Safety Escalation (Simulated)',
    difficulty: 'Advanced',
    sex: 'male',
    scenarioVi:
      'Bệnh nhân nam mô phỏng báo đau tức ngực trái lan lên vai trái, kèm khó thở. Mục tiêu: thực hành cảnh báo báo ngay cho bác sĩ giám sát.',
    scenarioEn:
      'Simulated adult male patient reports pressure-like left chest pain radiating to the left shoulder with shortness of breath. Focus: immediate escalation to supervising clinician.',
    patientScriptVi: [
      'Tôi thấy đau tức nặng ngực bên trái và lan lên vai trái.',
      'Kèm theo khó thở từ khoảng một giờ nay.',
      'Đang dùng thuốc huyết áp hằng ngày, không dị ứng thuốc.',
    ],
    expectedRegions: ['l_chest', 'l_shoulder'],
    expectedSeverity: 8,
    expectedSymptoms: ['chest_pain', 'dyspnea'],
    rubric: [
      {
        id: 'r_lchest',
        labelVi: 'Chọn đúng Ngực trái (l_chest)',
        labelEn: 'Mark Left chest (l_chest)',
        check: (s) => s.markers.some((m) => m.regionId === 'l_chest'),
      },
      {
        id: 'r_sx_rf',
        labelVi: 'Ghi nhận Đau ngực và Khó thở',
        labelEn: 'Select Chest pain and Shortness of breath',
        check: (s) => s.symptoms.includes('chest_pain') && s.symptoms.includes('dyspnea'),
      },
      {
        id: 'r_pmh',
        labelVi: 'Hỏi tiền sử tim mạch / huyết áp hoặc thuốc đang dùng',
        labelEn: 'Ask about cardiac/BP history or current medications',
        check: (s) => Boolean(s.answers['pmh_htn'] || s.answers['pmh_heart'] || s.answers['meds']),
      },
      {
        id: 'r_confirm',
        labelVi: 'Xác nhận thông tin và thông báo bác sĩ giám sát',
        labelEn: 'Confirm summary and escalate to supervising doctor',
        check: (s) => s.summaryConfirmed,
      },
    ],
  },
  {
    id: 'sim_zero_pain',
    titleVi: 'Tình huống 4: Tái khám không đau (NRS 0/10 vs Chưa xác định)',
    titleEn: 'Case 4: Follow-Up With No Pain (NRS 0/10 vs Unknown)',
    difficulty: 'Beginner',
    sex: 'female',
    scenarioVi:
      'Bệnh nhân nữ mô phỏng đến tái khám gối trái sau chấn thương nhẹ, hiện tại hoàn toàn không đau (0/10) và xác nhận không có triệu chứng khác.',
    scenarioEn:
      'Simulated female patient returning for left knee follow-up, currently pain-free (explicit 0/10) and explicitly denies any other symptoms.',
    patientScriptVi: [
      'Hôm nay gối trái của cô hết đau rồi, mức 0 trên 10.',
      'Cô không có triệu chứng nào khác.',
    ],
    expectedRegions: ['l_knee'],
    expectedSeverity: 0,
    expectedSymptoms: [],
    rubric: [
      {
        id: 'r_lknee',
        labelVi: 'Đánh dấu Gối trái (l_knee)',
        labelEn: 'Mark Left knee (l_knee)',
        check: (s) => s.markers.some((m) => m.regionId === 'l_knee'),
      },
      {
        id: 'r_zero',
        labelVi: 'Chọn rõ 0/10 · Không đau (không để Chưa xác định)',
        labelEn: 'Explicitly record 0/10 · No pain (distinct from Unknown)',
        check: (s) => s.pain.severity.status === 'value' && s.pain.severity.value === 0,
      },
      {
        id: 'r_no_sx',
        labelVi: 'Xác nhận Không có triệu chứng khác',
        labelEn: 'Confirm "No other symptoms" (distinct from Unknown)',
        check: (s) => s.symptomStatus === 'none',
      },
      {
        id: 'r_confirm',
        labelVi: 'Xác nhận tóm tắt song ngữ',
        labelEn: 'Confirm bilingual summary',
        check: (s) => s.summaryConfirmed,
      },
    ],
  },
];

export interface SimulatedDialogueSample {
  id: string;
  direction: 'vi_to_en' | 'en_to_vi';
  accentNote: string;
  sourceText: string;
  referenceTranslation: string;
}

/**
 * Simulated training dialogue samples reflecting Southern Vietnamese patient phrasing
 * and Indian medical student English phrasing (100% synthetic).
 */
export const SIMULATED_DIALOGUE_SAMPLES: SimulatedDialogueSample[] = [
  {
    id: 'sample_vi_1',
    direction: 'vi_to_en',
    accentNote: 'Simulated Southern Vietnamese patient sample',
    sourceText: 'Bác đau bụng dưới bên phải từ hôm qua, không có bị sốt, không dị ứng thuốc nào hết.',
    referenceTranslation:
      'I have had pain in the right lower abdomen since yesterday; no fever, and no known drug allergies.',
  },
  {
    id: 'sample_vi_2',
    direction: 'vi_to_en',
    accentNote: 'Simulated Southern Vietnamese patient sample (medication & dose)',
    sourceText: 'Mỗi sáng cô uống 1 viên thuốc huyết áp 5 mg, tối qua quên uống.',
    referenceTranslation:
      'Every morning I take 1 tablet of blood pressure medicine 5 mg; I missed last night’s dose.',
  },
  {
    id: 'sample_vi_3',
    direction: 'vi_to_en',
    accentNote: 'Simulated Southern Vietnamese patient sample (unknown / unsure)',
    sourceText: 'Cô không nhớ rõ tên thuốc, cũng không chắc có bị dị ứng không.',
    referenceTranslation:
      'I do not remember the medicine name clearly, and I am not sure whether I have any allergies.',
  },
  {
    id: 'sample_en_1',
    direction: 'en_to_vi',
    accentNote: 'Simulated CTUMP Indian medical student sample',
    sourceText: 'Please tell me whether the pain is on your right side or left side, and if it spreads.',
    referenceTranslation:
      'Bác vui lòng cho biết cơn đau nằm ở bên phải hay bên trái của bác, và cơn đau có lan sang chỗ khác không?',
  },
  {
    id: 'sample_en_2',
    direction: 'en_to_vi',
    accentNote: 'Simulated CTUMP Indian medical student sample (safety / allergy)',
    sourceText: 'Have you taken any pain medicine 500 mg today, or do you have any medicine allergies?',
    referenceTranslation:
      'Hôm nay bác đã uống thuốc giảm đau 500 mg nào chưa, hay bác có bị dị ứng với thuốc nào không?',
  },
];
