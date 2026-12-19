import type { AnswerCode, InformantRole, SymptomItem } from '../types/clinical';

export interface BilingualOption {
  id: string;
  vi: string;
  en: string;
}

/**
 * Exact 12 symptom illustrations matching assets/symptoms.png (4 columns x 3 rows).
 * Order verified against docs/ASSET_SOURCES.md:
 * Row 1: headache, chest_pain, abdominal_pain, dyspnea
 * Row 2: fever, nausea, dizziness, cough
 * Row 3: sore_throat, back_pain, knee_pain, fatigue
 */
export const SYMPTOMS: SymptomItem[] = [
  { id: 'headache', vi: 'Đau đầu', en: 'Headache', gridIndex: 0 },
  { id: 'chest_pain', vi: 'Đau ngực', en: 'Chest pain', gridIndex: 1, redFlag: true },
  { id: 'abdominal_pain', vi: 'Đau bụng', en: 'Abdominal pain', gridIndex: 2 },
  { id: 'dyspnea', vi: 'Khó thở', en: 'Shortness of breath', gridIndex: 3, redFlag: true },
  { id: 'fever', vi: 'Sốt', en: 'Fever', gridIndex: 4 },
  { id: 'nausea', vi: 'Buồn nôn', en: 'Nausea', gridIndex: 5 },
  { id: 'dizziness', vi: 'Chóng mặt', en: 'Dizziness', gridIndex: 6 },
  { id: 'cough', vi: 'Ho', en: 'Cough', gridIndex: 7 },
  { id: 'sore_throat', vi: 'Đau họng', en: 'Sore throat', gridIndex: 8 },
  { id: 'back_pain', vi: 'Đau lưng', en: 'Back pain', gridIndex: 9 },
  { id: 'knee_pain', vi: 'Đau gối', en: 'Knee pain', gridIndex: 10 },
  { id: 'fatigue', vi: 'Mệt mỏi', en: 'Fatigue', gridIndex: 11 },
];

export const PAIN_QUALITIES: BilingualOption[] = [
  { id: '', vi: 'Chưa xác định', en: 'Unknown' },
  { id: 'sharp', vi: 'Đau nhói', en: 'Sharp pain' },
  { id: 'dull', vi: 'Đau âm ỉ', en: 'Dull / aching pain' },
  { id: 'burning', vi: 'Đau nóng rát', en: 'Burning pain' },
  { id: 'cramping', vi: 'Đau quặn từng cơn', en: 'Cramping / colicky pain' },
  { id: 'pressure', vi: 'Đau tức / đè nặng', en: 'Pressure-like / heavy pain' },
  { id: 'electric', vi: 'Đau như điện giật', en: 'Electric shock-like pain' },
  { id: 'throbbing', vi: 'Đau theo nhịp đập', en: 'Throbbing pain' },
  { id: 'unsure', vi: 'Không rõ / khó mô tả', en: 'Not sure / hard to describe' },
  { id: 'decline', vi: 'Không muốn trả lời', en: 'Prefer not to answer' },
];

export const PAIN_ONSETS: BilingualOption[] = [
  { id: '', vi: 'Chưa xác định', en: 'Unknown' },
  { id: 'now', vi: 'Mới xuất hiện (< 1 giờ)', en: 'Just started (< 1 hour ago)' },
  { id: 'hours', vi: 'Vài giờ trước', en: 'A few hours ago' },
  { id: 'yesterday', vi: 'Hôm qua', en: 'Yesterday' },
  { id: 'days', vi: 'Vài ngày trước', en: 'A few days ago' },
  { id: 'weeks', vi: 'Vài tuần trước', en: 'A few weeks ago' },
  { id: 'months', vi: 'Vài tháng trước', en: 'A few months ago' },
  { id: 'dont_remember', vi: 'Không nhớ rõ', en: 'Do not remember' },
  { id: 'decline', vi: 'Không muốn trả lời', en: 'Prefer not to answer' },
];

export const PAIN_DURATIONS: BilingualOption[] = [
  { id: '', vi: 'Chưa xác định', en: 'Unknown' },
  { id: 'seconds_mins', vi: 'Vài phút rồi hết', en: 'Minutes at a time' },
  { id: 'hours', vi: 'Kéo dài vài giờ', en: 'Lasts several hours' },
  { id: 'constant', vi: 'Đau liên tục không dứt', en: 'Constant / continuous' },
  { id: 'intermittent', vi: 'Đau từng cơn, lúc có lúc không', en: 'Intermittent (comes and goes)' },
  { id: 'dont_remember', vi: 'Không nhớ rõ', en: 'Do not remember' },
  { id: 'decline', vi: 'Không muốn trả lời', en: 'Prefer not to answer' },
];

export const PAIN_PROGRESSIONS: BilingualOption[] = [
  { id: '', vi: 'Chưa xác định', en: 'Unknown' },
  { id: 'worsening', vi: 'Đau tăng dần / nặng hơn', en: 'Getting worse' },
  { id: 'improving', vi: 'Đỡ dần / giảm bớt', en: 'Getting better' },
  { id: 'unchanged', vi: 'Giữ nguyên, không đổi', en: 'Staying the same' },
  { id: 'fluctuating', vi: 'Lúc tăng lúc giảm', en: 'Fluctuating (up and down)' },
  { id: 'unsure', vi: 'Không rõ', en: 'Not sure' },
  { id: 'decline', vi: 'Không muốn trả lời', en: 'Prefer not to answer' },
];

export const AGGRAVATING_FACTORS: BilingualOption[] = [
  { id: 'movement', vi: 'Cử động / đi lại', en: 'Movement / walking' },
  { id: 'deep_breath', vi: 'Hít thở sâu / ho', en: 'Deep breath / coughing' },
  { id: 'eating', vi: 'Sau khi ăn / uống', en: 'After eating / drinking' },
  { id: 'pressure', vi: 'Khi ấn vào vùng đau', en: 'Pressing on the area' },
  { id: 'lying', vi: 'Khi nằm xuống', en: 'Lying down' },
  { id: 'night', vi: 'Về đêm', en: 'At night' },
  { id: 'none', vi: 'Không rõ yếu tố tăng đau', en: 'No known aggravating factor' },
];

export const RELIEVING_FACTORS: BilingualOption[] = [
  { id: 'rest', vi: 'Nghỉ ngơi / nằm yên', en: 'Rest / staying still' },
  { id: 'medication', vi: 'Uống thuốc giảm đau', en: 'Taking pain medicine' },
  { id: 'position', vi: 'Thay đổi tư thế', en: 'Changing position' },
  { id: 'warm_cold', vi: 'Chườm ấm / chườm mát', en: 'Warm or cold compress' },
  { id: 'eating', vi: 'Ăn nhẹ / uống nước ấm', en: 'Light food / warm water' },
  { id: 'none', vi: 'Không có gì làm đỡ đau', en: 'Nothing relieves the pain' },
];

export const ANSWER_OPTIONS: Array<{ code: AnswerCode; vi: string; en: string }> = [
  { code: 'yes', vi: 'Có', en: 'Yes' },
  { code: 'no', vi: 'Không', en: 'No' },
  { code: 'unknown', vi: 'Chưa xác định', en: 'Unknown' },
  { code: 'unsure', vi: 'Không chắc', en: 'Not sure' },
  { code: 'decline', vi: 'Không muốn trả lời', en: 'Prefer not to answer' },
];

export const INFORMANT_OPTIONS: Array<{ id: InformantRole; vi: string; en: string }> = [
  { id: 'patient', vi: 'Bệnh nhân trực tiếp cung cấp', en: 'Patient (direct report)' },
  { id: 'family', vi: 'Người nhà / người đi cùng', en: 'Family member / caregiver' },
  { id: 'student_note', vi: 'Ghi chú / diễn giải của sinh viên', en: 'Student note / interpretation' },
];
