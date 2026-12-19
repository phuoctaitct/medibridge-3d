import { REGION_MAP } from '../data/anatomy';
import type { BodyRegion, ClinicalSession } from '../types/clinical';

export type PatientHonorific = 'bác' | 'cô' | 'chú' | 'anh/chị';

export type ConsultationStage =
  | 'greeting'
  | 'region_focused'
  | 'opqrst'
  | 'focused_ros'
  | 'safety_history'
  | 'confirmation';

export interface PredictedQuestion {
  id: string;
  /** Maps to canonical phrase ID in BILINGUAL_PHRASES (or custom clinical prompt ID) */
  phraseId: string;
  stage: ConsultationStage;
  priority: 'urgent' | 'high' | 'recommended';
  reasonVi: string;
  reasonEn: string;
  vi: string;
  en: string;
  answerable: boolean;
  answered: boolean;
}

export interface DoctorGreetingScript {
  id: string;
  labelVi: string;
  labelEn: string;
  vi: string;
  en: string;
}

export interface PatientSpokenReply {
  code: 'yes' | 'no' | 'unknown' | 'unsure' | 'decline';
  shortVi: string;
  shortEn: string;
  spokenVi: string;
  spokenEn: string;
}

export interface PatientQuickExpression {
  id: string;
  labelVi: string;
  labelEn: string;
  spokenVi: string;
  spokenEn: string;
  doctorAckVi: string;
  doctorAckEn: string;
}

export interface DialogueTurn {
  id: string;
  speaker: 'doctor' | 'patient';
  vi: string;
  en: string;
  tag?: string;
  timestamp: string;
}

/**
 * Natural spoken Vietnamese patient responses when tapping a 3D body region,
 * so the patient actually has a realistic voice in the conversation.
 */
export function buildPatientRegionSpeech(
  region: BodyRegion,
  h: PatientHonorific
): { vi: string; en: string } {
  const self = h === 'cô' ? 'cô' : h === 'chú' ? 'chú' : h === 'anh/chị' ? 'tôi' : 'tôi';
  const locVi = region.vi.toLowerCase();
  const locEn = region.en.toLowerCase();
  return {
    vi: `Dạ bác sĩ ơi, ${self} đang bị đau ở vùng ${locVi} này nè.`,
    en: `Doctor, I have pain right here in my ${locEn}.`,
  };
}

/**
 * Natural spoken Vietnamese patient response when tapping a symptom illustration.
 */
export function buildPatientSymptomSpeech(
  symptomVi: string,
  symptomEn: string,
  h: PatientHonorific
): { vi: string; en: string } {
  const self = h === 'cô' ? 'cô' : h === 'chú' ? 'chú' : 'tôi';
  return {
    vi: `Dạ ngoài ra ${self} còn thấy bị ${symptomVi.toLowerCase()} nữa ạ.`,
    en: `In addition, I am also experiencing ${symptomEn.toLowerCase()}.`,
  };
}

/**
 * Natural spoken Vietnamese patient response when indicating pain score (0-10).
 */
export function buildPatientSeveritySpeech(
  value: number,
  h: PatientHonorific
): { patientVi: string; patientEn: string; doctorAckVi: string; doctorAckEn: string } {
  const self = h === 'cô' ? 'cô' : h === 'chú' ? 'chú' : 'tôi';
  const a = addr(h);
  if (value === 0) {
    return {
      patientVi: `Dạ hiện tại ${self} hết đau rồi, 0 trên 10 điểm ạ.`,
      patientEn: 'Right now I have no pain at all, 0 out of 10.',
      doctorAckVi: `Dạ mừng quá, con đã ghi nhận mức đau hiện tại của ${a} là 0 trên 10 (không đau) ạ.`,
      doctorAckEn: 'I have recorded your current pain as 0 out of 10 (no pain).',
    };
  }
  if (value <= 3) {
    return {
      patientVi: `Dạ ${self} chỉ đau nhẹ thôi, khoảng ${value} trên 10 điểm ạ.`,
      patientEn: `My pain is mild, around ${value} out of 10.`,
      doctorAckVi: `Dạ con ghi nhận mức đau nhẹ ${value} trên 10. ${a} đau âm ỉ hay đau nhói, và bắt đầu từ khi nào ạ?`,
      doctorAckEn: `Recorded mild pain at ${value}/10. Is it dull or sharp, and when did it start?`,
    };
  }
  if (value <= 7) {
    return {
      patientVi: `Dạ đau vừa khó chịu lắm bác sĩ, khoảng ${value} trên 10 điểm ạ.`,
      patientEn: `The pain is quite uncomfortable, about ${value} out of 10.`,
      doctorAckVi: `Dạ con ghi nhận mức đau ${value} trên 10. ${a} cố gắng ngồi thoải mái nhé, cơn đau có lan sang chỗ nào khác không ạ?`,
      doctorAckEn: `Recorded pain at ${value}/10. Please stay comfortable—does the pain spread anywhere else?`,
    };
  }
  return {
    patientVi: `Dạ đau dữ lắm bác sĩ ơi, lên tới ${value} trên 10 điểm rồi!`,
    patientEn: `The pain is very severe, ${value} out of 10!`,
    doctorAckVi: `Dạ thưa ${a}, mức đau ${value} trên 10 là rất nhiều. Con ghi nhận ngay và sẽ báo gấp cho bác sĩ phụ trách đến xem cho ${a} ngay lập tức ạ!`,
    doctorAckEn: `Pain of ${value}/10 is severe. I am noting this and will immediately alert the supervising doctor.`,
  };
}

/**
 * Generates contextual, natural Vietnamese spoken sentences for each of the 5 patient answer
 * options (Yes / No / Unknown / Not sure / Decline) tailored to the Doctor's active question.
 */
export function buildPatientReplyOptions(
  question: PredictedQuestion,
  h: PatientHonorific
): PatientSpokenReply[] {
  const self = h === 'cô' ? 'cô' : h === 'chú' ? 'chú' : 'tôi';
  const pid = question.phraseId;

  const customYesNo: Record<string, { yesVi: string; yesEn: string; noVi: string; noEn: string }> = {
    permission: {
      yesVi: `Dạ được chứ, bác sĩ cứ hỏi ${self} đi ạ.`,
      yesEn: 'Yes, of course—please go ahead and ask me.',
      noVi: `Dạ hiện tại ${self} hơi mệt, để lát nữa hãy hỏi nhé.`,
      noEn: 'I feel a bit tired right now; maybe ask a little later.',
    },
    cc_emergency: {
      yesVi: `Dạ có, bây giờ ${self} đang thấy rất khó thở và đau ngực nhiều lắm!`,
      yesEn: 'Yes, I am having severe shortness of breath and chest pain right now!',
      noVi: `Dạ không, hiện tại ${self} vẫn thở được bình thường, không bị đau ngực dữ dội ạ.`,
      noEn: 'No, I am breathing normally and do not have severe chest pain right now.',
    },
    allergy: {
      yesVi: `Dạ có, trước đây ${self} từng bị dị ứng thuốc rồi ạ.`,
      yesEn: 'Yes, I have had a medicine allergy before.',
      noVi: `Dạ không, xưa giờ ${self} không có bị dị ứng thuốc nào hết ạ.`,
      noEn: 'No, I have no known drug allergies.',
    },
    meds: {
      yesVi: `Dạ có, ${self} đang có uống thuốc ở nhà ạ.`,
      yesEn: 'Yes, I am currently taking medications at home.',
      noVi: `Dạ không, ${self} chưa uống thuốc gì hết ạ.`,
      noEn: 'No, I am not taking any medications right now.',
    },
    fever: {
      yesVi: `Dạ có, ${self} thấy người nóng nóng, có hơi sốt ạ.`,
      yesEn: 'Yes, I feel warm and have had a fever.',
      noVi: `Dạ không, ${self} không có bị sốt ạ.`,
      noEn: 'No, I have not had a fever.',
    },
    nausea: {
      yesVi: `Dạ có, trong bụng thấy lợm giọng buồn nôn lắm ạ.`,
      yesEn: 'Yes, I feel nauseous.',
      noVi: `Dạ không, ${self} không có bị buồn nôn ạ.`,
      noEn: 'No, I do not feel nauseous.',
    },
    press: {
      yesVi: `Dạ có, đi lại hay ấn nhẹ vào là đau nhói lên liền ạ.`,
      yesEn: 'Yes, walking or pressing gently there makes it hurt sharply.',
      noVi: `Dạ không, ấn nhẹ vào cũng không thấy đau tăng thêm ạ.`,
      noEn: 'No, pressing gently does not make it worse.',
    },
    radiation: {
      yesVi: `Dạ có, cơn đau nó cứ lan sang chỗ khác nữa ạ.`,
      yesEn: 'Yes, the pain spreads to another area.',
      noVi: `Dạ không, nó chỉ đau tại đúng một chỗ đó thôi ạ.`,
      noEn: 'No, the pain stays in just that one spot.',
    },
    confirm: {
      yesVi: `Dạ đúng hết rồi bác sĩ ơi, cảm ơn bác sĩ nhiều nha.`,
      yesEn: 'Yes, that is all completely accurate—thank you.',
      noVi: `Dạ chưa đúng chỗ này, để ${self} sửa lại cho bác sĩ nghe nhé.`,
      noEn: 'Not quite—let me correct one detail for you.',
    },
  };

  const c = customYesNo[pid] ?? {
    yesVi: `Dạ có ạ, ${self} có thấy như vậy.`,
    yesEn: 'Yes, I do have that.',
    noVi: `Dạ không có ạ.`,
    noEn: 'No, I do not.',
  };

  return [
    { code: 'yes', shortVi: 'Dạ có', shortEn: 'Yes', spokenVi: c.yesVi, spokenEn: c.yesEn },
    { code: 'no', shortVi: 'Dạ không', shortEn: 'No', spokenVi: c.noVi, spokenEn: c.noEn },
    {
      code: 'unknown',
      shortVi: 'Không nhớ rõ',
      shortEn: "Don't remember",
      spokenVi: `Dạ ${self} không nhớ rõ nữa bác sĩ ơi.`,
      spokenEn: 'I do not remember clearly.',
    },
    {
      code: 'unsure',
      shortVi: 'Không chắc',
      shortEn: 'Not sure',
      spokenVi: `Dạ ${self} cũng không chắc lắm ạ.`,
      spokenEn: 'I am not sure about that.',
    },
    {
      code: 'decline',
      shortVi: 'Xin không trả lời',
      shortEn: 'Prefer not to answer',
      spokenVi: `Dạ cho ${self} xin phép không trả lời câu này nhé.`,
      spokenEn: 'I prefer not to answer this question.',
    },
  ];
}

/**
 * Proactive natural Vietnamese phrases the Patient can tap to speak directly to the Doctor/Student.
 */
export function getPatientQuickExpressions(h: PatientHonorific): PatientQuickExpression[] {
  const self = h === 'cô' ? 'cô' : h === 'chú' ? 'chú' : 'tôi';
  const a = addr(h);
  return [
    {
      id: 'pt_hurts_here',
      labelVi: '“Chỗ này đau lắm bác sĩ”',
      labelEn: '"It hurts a lot here"',
      spokenVi: `Dạ bác sĩ ơi, chỗ ${self} vừa chỉ trên hình đau khó chịu lắm ạ.`,
      spokenEn: 'Doctor, the spot I just pointed to hurts very much.',
      doctorAckVi: `Dạ con nghe rồi ạ. ${a} có thể kéo thanh điểm đau từ 0 đến 10 giúp con xem đau khoảng mấy điểm không ạ?`,
      doctorAckEn: 'I hear you. Could you show me on the 0–10 pain scale how strong it feels?',
    },
    {
      id: 'pt_speak_slow',
      labelVi: '“Nói chậm lại giúp tôi”',
      labelEn: '"Please speak slowly"',
      spokenVi: `Dạ bác sĩ làm ơn nói chậm chậm lại chút, ${self} nghe chưa kịp ạ.`,
      spokenEn: 'Please speak a little more slowly; I did not catch that.',
      doctorAckVi: `Dạ vâng, con xin lỗi ${a}. Con sẽ chỉnh giọng đọc chậm lại và nói thật rõ từng câu ạ.`,
      doctorAckEn: 'Of course, I apologize. I will slow the voice down and speak clearly.',
    },
    {
      id: 'pt_need_doctor',
      labelVi: '“Tôi mệt, muốn gặp bác sĩ”',
      labelEn: '"I feel unwell, need doctor"',
      spokenVi: `Dạ ${self} thấy trong người mệt và khó chịu nhiều, nhờ gọi bác sĩ giúp ${self} nhé.`,
      spokenEn: 'I feel very unwell and uncomfortable; please call the doctor for me.',
      doctorAckVi: `Dạ thưa ${a}, ${a} cứ ngồi nghỉ yên tại chỗ nhé, con gọi ngay bác sĩ phụ trách đến hỗ trợ ${a} liền ạ!`,
      doctorAckEn: 'Please rest right here; I will notify the supervising doctor immediately.',
    },
  ];
}

function addr(h: PatientHonorific): string {
  return h;
}

/**
 * Culturally respectful Southern Vietnamese / Mekong Delta bedside greetings
 * ("Dạ thưa bác/cô/chú...") paired with clinical English equivalents.
 * Strictly communication & rapport prompts — non-diagnostic, marked DRAFT.
 */
export function getDoctorGreetingScripts(h: PatientHonorific): DoctorGreetingScript[] {
  const a = addr(h);
  return [
    {
      id: 'greet_da_thua',
      labelVi: 'Dạ thưa · Chào hỏi đầu buổi',
      labelEn: 'Warm Bedside Greeting',
      vi: `Dạ thưa ${a}, con là sinh viên y khoa đang thực tập dưới sự hướng dẫn của bác sĩ. Hôm nay ${a} thấy trong người khó chịu hay đau ở đâu ạ? ${a} có thể chạm trực tiếp lên mô hình cơ thể 3D giúp con nhé.`,
      en: `Hello, I am a medical student training under the supervision of a doctor. What is bothering you or hurting the most today? You may tap directly on the 3D body model to show me.`,
    },
    {
      id: 'greet_permission',
      labelVi: 'Dạ xin phép hỏi thăm',
      labelEn: 'Ask Permission Politely',
      vi: `Dạ thưa ${a}, con xin phép hỏi ${a} vài câu về tình trạng sức khỏe để ghi nhận chính xác và báo lại cho bác sĩ phụ trách nhé. Nếu có câu nào ${a} chưa rõ hoặc không muốn trả lời thì cứ nói với con ạ.`,
      en: `May I ask you a few questions about your health so I can record everything accurately for the supervising doctor? Please let me know if anything is unclear or if you prefer not to answer.`,
    },
    {
      id: 'greet_severity',
      labelVi: 'Hỏi mức độ đau 0–10',
      labelEn: 'Ask Pain Score (0–10)',
      vi: `Dạ thưa ${a}, trên thang điểm từ 0 là hoàn toàn không đau đến 10 là đau dữ dội nhất, hiện tại ${a} thấy mức độ đau khoảng mấy điểm ạ?`,
      en: `On a scale from 0 (no pain at all) to 10 (the worst pain imaginable), how severe is your pain right now?`,
    },
    {
      id: 'greet_allergy_meds',
      labelVi: 'Hỏi dị ứng & thuốc',
      labelEn: 'Ask Allergies & Meds',
      vi: `Dạ thưa ${a}, trước khi đến đây ${a} có uống thuốc gì chưa, và ${a} có biết mình bị dị ứng với loại thuốc nào không ạ?`,
      en: `Have you taken any medicines before coming here, and do you know whether you are allergic to any medications?`,
    },
    {
      id: 'greet_confirm',
      labelVi: 'Đọc lại & xác nhận với bác',
      labelEn: 'Read Back & Confirm',
      vi: `Dạ thưa ${a}, con xin phép đọc lại những thông tin ${a} vừa chia sẻ để kiểm tra xem bên phải, bên trái và mức độ đau đã chính xác hết chưa ạ.`,
      en: `May I repeat back the information you shared so we can verify that the side, location, and pain level are completely accurate?`,
    },
  ];
}

/**
 * Generates an immediate polite doctor voice prompt when a user taps any
 * anatomical region on the 3D model or 2D map ("click vào là chạy").
 */
export function buildRegionTapPrompt(
  region: BodyRegion,
  h: PatientHonorific
): { vi: string; en: string } {
  const a = addr(h);
  const locVi = region.vi.toLowerCase();
  const locEn = region.en.toLowerCase();

  if (['chest', 'l_chest', 'r_chest'].includes(region.id)) {
    return {
      vi: `Dạ thưa ${a}, con ghi nhận ${a} vừa chỉ vùng ${locVi}. Hiện tại ${a} có cảm thấy đau tức nặng ngực hay khó thở không ạ? Nếu đang khó thở hoặc đau dữ dội, con sẽ báo ngay bác sĩ phụ trách ạ.`,
      en: `I have noted the ${locEn}. Are you currently feeling chest pressure or shortness of breath? If it is severe, I will notify the supervising doctor right away.`,
    };
  }
  if (['r_lower_abd', 'l_lower_abd', 'epigastrium', 'r_upper_abd', 'l_upper_abd', 'umbilical', 'lower_abd'].includes(region.id)) {
    return {
      vi: `Dạ thưa ${a}, con ghi nhận vị trí đau ở vùng ${locVi}. Cơn đau vùng ${locVi} này bắt đầu từ khi nào, đau âm ỉ hay đau quặn từng cơn ạ?`,
      en: `I have recorded pain in the ${locEn}. When did this pain start, and does it feel dull, sharp, or cramping?`,
    };
  }
  if (['r_flank', 'l_flank', 'lower_back', 'upper_back'].includes(region.id)) {
    return {
      vi: `Dạ thưa ${a}, con thấy ${a} vừa chọn vùng ${locVi} phía sau. Cơn đau này có lan sang chỗ khác hoặc đau tăng khi cử động không ạ?`,
      en: `I see you selected the ${locEn} on the back. Does this pain spread anywhere else or get worse when moving?`,
    };
  }
  if (['head', 'neck'].includes(region.id)) {
    return {
      vi: `Dạ thưa ${a}, con ghi nhận khó chịu ở vùng ${locVi}. Cơn đau xuất hiện đột ngột hay từ từ, và ${a} có kèm chóng mặt hay sốt không ạ?`,
      en: `I have noted discomfort in the ${locEn}. Did it start suddenly or gradually, and do you also feel dizzy or have a fever?`,
    };
  }
  return {
    vi: `Dạ thưa ${a}, con đã đánh dấu vùng ${locVi}. ${a} bắt đầu đau vùng này từ khi nào, và có đau tăng hơn khi cử động hoặc ấn vào không ạ?`,
    en: `I have marked the ${locEn}. When did the pain start here, and does movement or pressing on it make it worse?`,
  };
}

/**
 * Generates an immediate polite doctor voice prompt when a symptom card is tapped.
 */
export function buildSymptomTapPrompt(
  symptomVi: string,
  symptomEn: string,
  h: PatientHonorific
): { vi: string; en: string } {
  const a = addr(h);
  return {
    vi: `Dạ thưa ${a}, con ghi nhận ${a} có biểu hiện ${symptomVi.toLowerCase()}. Triệu chứng này xuất hiện từ khi nào và có nặng dần lên không ạ?`,
    en: `I have recorded ${symptomEn.toLowerCase()}. When did this symptom begin, and has it been getting worse?`,
  };
}

/**
 * Context-Aware Clinical Question Predictor (SOCRATES / OPQRST + Focused ROS + Safety).
 * Predicts the most clinically appropriate next communication questions based on
 * selected 3D regions, symptoms, pain characteristics, and unanswered safety checks.
 * Strictly non-diagnostic: never suggests a diagnosis or treatment.
 */
export function predictNextDoctorQuestions(
  session: ClinicalSession,
  h: PatientHonorific = 'bác'
): {
  stageLabelVi: string;
  stageLabelEn: string;
  completionPct: number;
  questions: PredictedQuestion[];
} {
  const a = addr(h);
  const questions: PredictedQuestion[] = [];
  const seen = new Set<string>();
  const regionIds = Array.from(new Set(session.markers.map((m) => m.regionId)));
  const lastRegionId = session.markers[session.markers.length - 1]?.regionId ?? null;
  const lastRegion = lastRegionId ? REGION_MAP[lastRegionId] : null;

  const isAnswered = (phraseId: string) => Boolean(session.answers[phraseId]);

  const pushQ = (q: Omit<PredictedQuestion, 'answered'>) => {
    if (seen.has(q.id)) return;
    seen.add(q.id);
    questions.push({ ...q, answered: isAnswered(q.phraseId) });
  };

  // 1. Opening / Bedside Rapport if nothing selected yet
  if (regionIds.length === 0 && session.symptoms.length === 0) {
    pushQ({
      id: 'pred_permission',
      phraseId: 'permission',
      stage: 'greeting',
      priority: 'high',
      reasonVi: 'Bước 1 · Mở đầu & xin phép',
      reasonEn: 'Step 1 · Warm opening & consent',
      vi: `Dạ thưa ${a}, con là sinh viên y khoa. Con có thể hỏi ${a} một vài câu về sức khỏe hôm nay không ạ?`,
      en: 'Hello, I am a medical student. May I ask you a few questions about your health today?',
      answerable: true,
    });
    pushQ({
      id: 'pred_location',
      phraseId: 'location',
      stage: 'greeting',
      priority: 'high',
      reasonVi: 'Bước 1 · Xác định vị trí đau',
      reasonEn: 'Step 1 · Locate primary discomfort',
      vi: `Dạ hôm nay ${a} thấy khó chịu hoặc đau nhất ở vị trí nào ạ? ${a} chạm trực tiếp vào cơ thể 3D giúp con nhé.`,
      en: 'Where does it hurt or feel most uncomfortable today? Please tap the area on the 3D body model.',
      answerable: false,
    });
    pushQ({
      id: 'pred_emergency_screen',
      phraseId: 'cc_emergency',
      stage: 'greeting',
      priority: 'urgent',
      reasonVi: 'Sàng lọc an toàn giao tiếp',
      reasonEn: 'Safety escalation check',
      vi: `Dạ hiện tại ${a} có đang thấy rất khó thở hay đau ngực dữ dội không ạ?`,
      en: 'Are you currently experiencing severe shortness of breath or severe chest pain?',
      answerable: true,
    });
  }

  // 2. Region-specific clinical history predictions (based on tapped 3D anatomical area)
  const hasChest = regionIds.some((r) => ['chest', 'l_chest', 'r_chest'].includes(r));
  const hasRLQ = regionIds.includes('r_lower_abd');
  const hasAbd = regionIds.some((r) =>
    ['epigastrium', 'r_upper_abd', 'l_upper_abd', 'umbilical', 'r_lower_abd', 'l_lower_abd', 'lower_abd'].includes(r)
  );
  const hasFlankOrBack = regionIds.some((r) =>
    ['r_flank', 'l_flank', 'lower_back', 'upper_back'].includes(r)
  );
  const hasHeadOrNeck = regionIds.some((r) => ['head', 'neck'].includes(r));
  const hasLimb = regionIds.some((r) =>
    ['r_shoulder', 'l_shoulder', 'r_arm', 'l_arm', 'r_elbow', 'l_elbow', 'r_forearm', 'l_forearm', 'r_hand', 'l_hand', 'r_hip', 'l_hip', 'r_thigh', 'l_thigh', 'r_knee', 'l_knee', 'r_leg', 'l_leg', 'r_foot', 'l_foot'].includes(r)
  );

  if (hasChest || session.symptoms.includes('chest_pain') || session.symptoms.includes('dyspnea')) {
    pushQ({
      id: 'pred_chest_emergency',
      phraseId: 'cc_emergency',
      stage: 'region_focused',
      priority: 'urgent',
      reasonVi: 'Ưu tiên an toàn · Vùng ngực / Khó thở',
      reasonEn: 'Safety Priority · Chest / Breathing',
      vi: `Dạ thưa ${a}, hiện tại ${a} có đang thấy rất khó thở hay đau tức ngực dữ dội không ạ? (Nếu có, con báo ngay bác sĩ phụ trách).`,
      en: 'Are you currently having severe shortness of breath or severe chest pain? (I will alert the supervising doctor immediately if yes.)',
      answerable: true,
    });
    pushQ({
      id: 'pred_chest_radiation',
      phraseId: 'radiation',
      stage: 'region_focused',
      priority: 'high',
      reasonVi: 'Dự đoán theo vùng Ngực · Hướng lan',
      reasonEn: 'Predicted for Chest · Spread',
      vi: `Dạ cơn đau ngực này có lan lên vai trái, cánh tay, cổ hàm hay ra sau lưng không ạ?`,
      en: 'Does the chest pain spread to your left shoulder, arm, jaw, or back?',
      answerable: true,
    });
    pushQ({
      id: 'pred_chest_breath',
      phraseId: 'hpi_breath_pain',
      stage: 'region_focused',
      priority: 'high',
      reasonVi: 'Dự đoán theo vùng Ngực · Hô hấp',
      reasonEn: 'Predicted for Chest · Respiration',
      vi: `Dạ khi ${a} hít thở sâu hoặc ho thì ngực có đau nhói tăng lên không ạ?`,
      en: 'Does the pain get worse when you take a deep breath or cough?',
      answerable: true,
    });
    pushQ({
      id: 'pred_chest_palp',
      phraseId: 'ros_palpitation',
      stage: 'focused_ros',
      priority: 'recommended',
      reasonVi: 'Dự đoán hệ Tim mạch',
      reasonEn: 'Cardiovascular ROS Prompt',
      vi: `Dạ ${a} có thấy tim đập nhanh, hồi hộp đánh trống ngực hay vã mồ hôi không ạ?`,
      en: 'Do you feel your heart racing/pounding (palpitations) or sweating?',
      answerable: true,
    });
  }

  if (hasRLQ) {
    pushQ({
      id: 'pred_rlq_press',
      phraseId: 'press',
      stage: 'region_focused',
      priority: 'high',
      reasonVi: 'Dự đoán theo vùng Bụng dưới phải',
      reasonEn: 'Predicted for Right Lower Abdomen',
      vi: `Dạ thưa ${a}, khi đi lại, ho hoặc ấn nhẹ vào vùng bụng dưới bên phải thì có đau chói tăng lên không ạ?`,
      en: 'Does the right lower abdominal pain get sharper when walking, coughing, or pressing gently there?',
      answerable: true,
    });
    pushQ({
      id: 'pred_rlq_fever',
      phraseId: 'fever',
      stage: 'focused_ros',
      priority: 'high',
      reasonVi: 'Dự đoán theo vùng Bụng dưới phải · Sốt',
      reasonEn: 'Predicted for RLQ · Fever check',
      vi: `Dạ kèm theo đau bụng dưới phải, ${a} có bị sốt hay ớn lạnh không ạ?`,
      en: 'Along with the right lower abdominal pain, have you had a fever or chills?',
      answerable: true,
    });
    pushQ({
      id: 'pred_rlq_nausea',
      phraseId: 'nausea',
      stage: 'focused_ros',
      priority: 'high',
      reasonVi: 'Dự đoán theo vùng Bụng dưới phải · Tiêu hóa',
      reasonEn: 'Predicted for RLQ · GI check',
      vi: `Dạ ${a} có cảm thấy buồn nôn, nôn ói hay chán ăn từ lúc bắt đầu đau không ạ?`,
      en: 'Have you felt nauseous, vomited, or lost your appetite since the pain started?',
      answerable: true,
    });
  } else if (hasAbd || session.symptoms.includes('abdominal_pain')) {
    pushQ({
      id: 'pred_abd_food',
      phraseId: 'hpi_food_pain',
      stage: 'region_focused',
      priority: 'high',
      reasonVi: `Dự đoán theo vùng ${lastRegion?.vi ?? 'Bụng'} · Bữa ăn`,
      reasonEn: `Predicted for ${lastRegion?.en ?? 'Abdomen'} · Meals`,
      vi: `Dạ thưa ${a}, cơn đau bụng này có liên quan đến bữa ăn (đau hơn lúc đói hay sau khi ăn) không ạ?`,
      en: 'Is this abdominal pain related to meals (worse when hungry or after eating)?',
      answerable: true,
    });
    pushQ({
      id: 'pred_abd_nausea',
      phraseId: 'nausea',
      stage: 'focused_ros',
      priority: 'high',
      reasonVi: 'Dự đoán hệ Tiêu hóa · Buồn nôn',
      reasonEn: 'GI ROS Prompt · Nausea',
      vi: `Dạ ${a} có cảm thấy buồn nôn hay nôn ói không ạ?`,
      en: 'Do you feel nauseous or have you been vomiting?',
      answerable: true,
    });
    pushQ({
      id: 'pred_abd_bowel',
      phraseId: 'ros_bowel',
      stage: 'focused_ros',
      priority: 'recommended',
      reasonVi: 'Dự đoán hệ Tiêu hóa · Đại tiện',
      reasonEn: 'GI ROS Prompt · Bowel habits',
      vi: `Dạ gần đây ${a} đi tiêu có bị tiêu chảy, táo bón hay thay đổi bất thường không ạ?`,
      en: 'Have you recently had diarrhea, constipation, or any unusual bowel changes?',
      answerable: true,
    });
  }

  if (hasFlankOrBack || session.symptoms.includes('back_pain')) {
    pushQ({
      id: 'pred_flank_urine',
      phraseId: 'ros_urine',
      stage: 'region_focused',
      priority: 'high',
      reasonVi: 'Dự đoán theo vùng Hông lưng · Tiết niệu',
      reasonEn: 'Predicted for Flank/Back · Urinary',
      vi: `Dạ thưa ${a}, ${a} đi tiểu có bị đau buốt, tiểu gắt hay tiểu ra máu không ạ?`,
      en: 'Do you have any pain, burning, or blood when urinating?',
      answerable: true,
    });
    pushQ({
      id: 'pred_flank_rad',
      phraseId: 'radiation',
      stage: 'region_focused',
      priority: 'high',
      reasonVi: 'Dự đoán theo vùng Hông lưng · Hướng lan',
      reasonEn: 'Predicted for Flank/Back · Spread',
      vi: `Dạ cơn đau sau lưng/hông này có lan ra bụng dưới hay lan xuống chân không ạ?`,
      en: 'Does the flank or back pain spread to your lower abdomen or down your leg?',
      answerable: true,
    });
    pushQ({
      id: 'pred_back_numb',
      phraseId: 'ros_numbness',
      stage: 'focused_ros',
      priority: 'recommended',
      reasonVi: 'Dự đoán Thần kinh – Cột sống',
      reasonEn: 'Neurologic Prompt · Numbness',
      vi: `Dạ ${a} có thấy tê bì hay yếu chân bên nào kèm theo đau lưng không ạ?`,
      en: 'Do you feel any numbness or weakness in either leg along with the back pain?',
      answerable: true,
    });
  }

  if (hasHeadOrNeck || session.symptoms.includes('headache') || session.symptoms.includes('dizziness')) {
    pushQ({
      id: 'pred_head_dizzy',
      phraseId: 'ros_dizziness',
      stage: 'region_focused',
      priority: 'high',
      reasonVi: 'Dự đoán theo vùng Đầu/Cổ · Thần kinh',
      reasonEn: 'Predicted for Head/Neck · Neuro',
      vi: `Dạ thưa ${a}, kèm theo đau đầu/cổ, ${a} có bị chóng mặt, hoa mắt hay mờ mắt không ạ?`,
      en: 'Along with head or neck discomfort, do you feel dizzy, lightheaded, or have blurry vision?',
      answerable: true,
    });
    pushQ({
      id: 'pred_head_bp',
      phraseId: 'pmh_htn',
      stage: 'safety_history',
      priority: 'recommended',
      reasonVi: 'Dự đoán tiền sử · Huyết áp',
      reasonEn: 'Predicted History · Blood pressure',
      vi: `Dạ trước đây ${a} có tiền sử huyết áp cao (tăng huyết áp) không ạ?`,
      en: 'Do you have a history of high blood pressure (hypertension)?',
      answerable: true,
    });
  }

  if (hasLimb || session.symptoms.includes('knee_pain')) {
    pushQ({
      id: 'pred_limb_injury',
      phraseId: 'hpi_injury',
      stage: 'region_focused',
      priority: 'high',
      reasonVi: `Dự đoán theo vùng ${lastRegion?.vi ?? 'Chi/Khớp'} · Chấn thương`,
      reasonEn: `Predicted for ${lastRegion?.en ?? 'Limb/Joint'} · Trauma`,
      vi: `Dạ thưa ${a}, gần đây ${a} có bị té ngã, va đập hay mang vác nặng ở vùng này không ạ?`,
      en: 'Have you recently fallen, been bumped, or lifted something heavy affecting this area?',
      answerable: true,
    });
    pushQ({
      id: 'pred_limb_move',
      phraseId: 'movement',
      stage: 'region_focused',
      priority: 'high',
      reasonVi: 'Dự đoán theo vùng Chi/Khớp · Vận động',
      reasonEn: 'Predicted for Limb/Joint · Movement',
      vi: `Dạ khi ${a} co duỗi hoặc đi lại thì có đau tăng lên hay sưng lên không ạ?`,
      en: 'Does bending, straightening, or walking make the pain worse or cause swelling?',
      answerable: true,
    });
  }

  // 3. Symptom-driven follow-ups (Fever / Cough)
  if (session.symptoms.includes('fever')) {
    pushQ({
      id: 'pred_sx_chills',
      phraseId: 'ros_chills',
      stage: 'focused_ros',
      priority: 'high',
      reasonVi: 'Dự đoán theo triệu chứng Sốt',
      reasonEn: 'Predicted for Fever',
      vi: `Dạ khi sốt ${a} có bị ớn lạnh run người hay đổ mồ hôi nhiều ban đêm không ạ?`,
      en: 'With the fever, have you had chills or heavy night sweats?',
      answerable: true,
    });
  }
  if (session.symptoms.includes('cough') || session.symptoms.includes('sore_throat')) {
    pushQ({
      id: 'pred_sx_cough',
      phraseId: 'ros_cough',
      stage: 'focused_ros',
      priority: 'high',
      reasonVi: 'Dự đoán theo triệu chứng Ho / Đau họng',
      reasonEn: 'Predicted for Cough / Sore throat',
      vi: `Dạ ${a} ho khan hay ho có đờm, và có bị khó thở kèm theo không ạ?`,
      en: 'Is your cough dry or with phlegm, and do you have shortness of breath with it?',
      answerable: true,
    });
  }

  // 4. Core OPQRST completeness gaps
  if (regionIds.length > 0 && !session.pain.onset) {
    pushQ({
      id: 'pred_opqrst_onset',
      phraseId: 'onset',
      stage: 'opqrst',
      priority: 'high',
      reasonVi: 'Khung OPQRST · Chưa có mốc khởi phát',
      reasonEn: 'OPQRST Gap · Onset missing',
      vi: `Dạ thưa ${a}, cơn đau này bắt đầu từ lúc nào (vài giờ trước, hôm qua hay vài ngày rồi) ạ?`,
      en: 'When did this pain start (a few hours ago, yesterday, or several days ago)?',
      answerable: false,
    });
  }
  if (regionIds.length > 0 && session.pain.severity.status === 'unknown') {
    pushQ({
      id: 'pred_opqrst_sev',
      phraseId: 'hpi_severity',
      stage: 'opqrst',
      priority: 'high',
      reasonVi: 'Khung OPQRST · Chưa ghi điểm đau 0–10',
      reasonEn: 'OPQRST Gap · NRS 0–10 missing',
      vi: `Dạ trên thang điểm từ 0 đến 10, hiện tại ${a} thấy đau khoảng mấy điểm ạ?`,
      en: 'On a scale from 0 to 10, how severe is your pain right now?',
      answerable: false,
    });
  }

  // 5. Mandatory Safety History Predictions (Allergies, Meds, Surgery)
  pushQ({
    id: 'pred_safety_allergy',
    phraseId: 'allergy',
    stage: 'safety_history',
    priority: 'high',
    reasonVi: 'Bắt buộc an toàn · Dị ứng thuốc',
    reasonEn: 'Safety Check · Drug allergies',
    vi: `Dạ thưa ${a}, ${a} có biết mình bị dị ứng với loại thuốc nào không ạ?`,
    en: 'Do you know whether you are allergic to any medicines?',
    answerable: true,
  });
  pushQ({
    id: 'pred_safety_meds',
    phraseId: 'meds',
    stage: 'safety_history',
    priority: 'recommended',
    reasonVi: 'Bắt buộc an toàn · Thuốc đang dùng',
    reasonEn: 'Safety Check · Current medications',
    vi: `Dạ hiện tại ${a} có đang dùng thuốc hằng ngày hay mới uống thuốc giảm đau nào hôm nay không ạ?`,
    en: 'Are you currently taking any daily medications or have you taken pain medicine today?',
    answerable: true,
  });
  pushQ({
    id: 'pred_safety_surgery',
    phraseId: 'surgery',
    stage: 'safety_history',
    priority: 'recommended',
    reasonVi: 'Tiền sử phẫu thuật',
    reasonEn: 'Surgical History Check',
    vi: `Dạ trước đây ${a} đã từng phẫu thuật lần nào chưa ạ?`,
    en: 'Have you ever had surgery before?',
    answerable: true,
  });

  // 6. Final Confirmation & Read-back
  if (!session.summaryConfirmed) {
    pushQ({
      id: 'pred_final_confirm',
      phraseId: 'confirm',
      stage: 'confirmation',
      priority: regionIds.length > 0 && isAnswered('allergy') ? 'high' : 'recommended',
      reasonVi: 'Bước cuối · Đọc lại & xác nhận',
      reasonEn: 'Final Step · Read-back & confirm',
      vi: `Dạ thưa ${a}, con xin nhắc lại toàn bộ thông tin đã ghi nhận. ${a} nghe xem đã đúng hết chưa ạ?`,
      en: 'May I repeat all the recorded information back to you? Please confirm if everything is accurate.',
      answerable: true,
    });
  }

  // Sort: unanswered first, then urgent -> high -> recommended
  const prioWeight = { urgent: 0, high: 1, recommended: 2 };
  questions.sort((x, y) => {
    if (x.answered !== y.answered) return x.answered ? 1 : -1;
    return prioWeight[x.priority] - prioWeight[y.priority];
  });

  // Compute clinical interview completeness % (educational guide)
  const checkpoints = [
    regionIds.length > 0,
    session.pain.severity.status !== 'unknown',
    Boolean(session.pain.onset),
    session.symptomStatus !== 'unknown',
    isAnswered('allergy'),
    isAnswered('meds'),
    session.summaryConfirmed,
  ];
  const completionPct = Math.round(
    (checkpoints.filter(Boolean).length / checkpoints.length) * 100
  );

  let stageLabelVi = 'Bước 1: Dạ thưa & Mở đầu thăm khám';
  let stageLabelEn = 'Stage 1: Warm Greeting & Opening';
  if (session.summaryConfirmed) {
    stageLabelVi = 'Hoàn tất xác nhận song ngữ';
    stageLabelEn = 'Confirmed & Ready to Report';
  } else if (regionIds.length > 0 && isAnswered('allergy') && isAnswered('meds')) {
    stageLabelVi = 'Bước 4: Đọc lại & Xác nhận cùng người bệnh';
    stageLabelEn = 'Stage 4: Read-back & Patient Confirmation';
  } else if (regionIds.length > 0 && session.pain.severity.status !== 'unknown') {
    stageLabelVi = 'Bước 3: Triệu chứng kèm theo, Thuốc & Dị ứng';
    stageLabelEn = 'Stage 3: Associated Symptoms, Meds & Allergies';
  } else if (regionIds.length > 0) {
    stageLabelVi = `Bước 2: Khai thác chi tiết vùng ${lastRegion?.vi ?? ''}`;
    stageLabelEn = `Stage 2: Focused History (${lastRegion?.en ?? 'Pain'})`;
  }

  return {
    stageLabelVi,
    stageLabelEn,
    completionPct,
    questions: questions.slice(0, 6),
  };
}
