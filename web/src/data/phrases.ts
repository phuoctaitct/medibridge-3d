import type { BilingualPhrase, PhraseCategory } from '../types/clinical';

export interface CategoryMeta {
  id: PhraseCategory;
  vi: string;
  en: string;
}

export const PHRASE_CATEGORIES: CategoryMeta[] = [
  { id: 'intro_consent', vi: '1. Giới thiệu & Xin phép', en: '1. Introduction & Consent' },
  { id: 'chief_complaint', vi: '2. Lý do gặp / Khám bệnh', en: '2. Chief Complaint' },
  { id: 'hpi', vi: '3. Bệnh sử hiện tại (HPI)', en: '3. History of Present Illness' },
  { id: 'pmh', vi: '4. Tiền sử bệnh lý', en: '4. Past Medical History' },
  { id: 'surgery', vi: '5. Phẫu thuật & Thủ thuật', en: '5. Surgical History' },
  { id: 'medications', vi: '6. Thuốc đang dùng', en: '6. Medications' },
  { id: 'allergies', vi: '7. Dị ứng', en: '7. Allergies' },
  { id: 'family_social', vi: '8. Gia đình & Xã hội', en: '8. Family & Social History' },
  { id: 'ros_exam', vi: '9. Khám theo hệ cơ quan', en: '9. Review of Systems & Exam' },
  { id: 'summary_confirm', vi: '10. Tóm tắt & Xác nhận', en: '10. Summary & Confirmation' },
];

type RawPhrase = [string, PhraseCategory, string, string, boolean];

/**
 * 108 structured Vietnamese-English clinical communication phrases.
 * Preserves all 16 original starter IDs and expands across all 10 clinical interview domains.
 * All entries are explicitly marked DRAFT until reviewed by bilingual clinical faculty.
 */
const RAW_PHRASES: RawPhrase[] = [
  // 1. Introduction & Consent (10)
  ['intro', 'intro_consent', 'Xin chào bác, tôi là sinh viên y khoa.', 'Hello, I am a medical student.', false],
  ['permission', 'intro_consent', 'Tôi có thể hỏi bác một vài câu về sức khỏe không?', 'May I ask you a few questions about your health?', true],
  ['intro_supervisor', 'intro_consent', 'Tôi đang thực tập dưới sự hướng dẫn của bác sĩ tại bệnh viện.', 'I am training under the supervision of a doctor at the hospital.', false],
  ['intro_tool', 'intro_consent', 'Tôi xin phép dùng ứng dụng này để hỗ trợ trao đổi tiếng Việt với bác.', 'May I use this communication tool to help talk with you in Vietnamese?', true],
  ['intro_privacy', 'intro_consent', 'Bác có quyền không trả lời bất kỳ câu hỏi nào nếu thấy không thoải mái.', 'You may choose not to answer any question if you feel uncomfortable.', false],
  ['intro_slow', 'intro_consent', 'Bác có thể nói chậm lại hoặc chỉ vào hình giúp tôi được không?', 'Could you please speak slowly or point to the picture for me?', true],
  ['intro_hear', 'intro_consent', 'Bác có nghe rõ câu hỏi từ máy không?', 'Can you hear the question from the device clearly?', true],
  ['intro_family', 'intro_consent', 'Người đi cùng có đang trả lời thay bác không?', 'Is your accompanying family member answering on your behalf?', true],
  ['intro_comfort', 'intro_consent', 'Bác hiện tại có đang ngồi hoặc nằm thoải mái không?', 'Are you sitting or lying comfortably right now?', true],
  ['intro_interpreter', 'intro_consent', 'Nếu có vấn đề quan trọng, tôi sẽ gọi bác sĩ hoặc nhân viên y tế hỗ trợ ngay.', 'If anything important comes up, I will call the doctor or medical staff right away.', false],

  // 2. Chief Complaint (10)
  ['cc_main', 'chief_complaint', 'Hôm nay bác thấy khó chịu nhất ở điểm nào?', 'What is bothering you the most today?', false],
  ['cc_reason', 'chief_complaint', 'Lý do chính khiến bác đến khám hôm nay là gì?', 'What is the main reason you came to the clinic today?', false],
  ['location', 'chief_complaint', 'Bác đau ở đâu? Bác có thể chạm vào vị trí trên hình.', 'Where does it hurt? You can tap the spot on the model.', false],
  ['cc_side', 'chief_complaint', 'Cơn đau nằm ở bên phải hay bên trái cơ thể của bác?', 'Is the pain on the right side or the left side of your body?', false],
  ['cc_multiple', 'chief_complaint', 'Ngoài chỗ này, bác còn thấy đau ở vị trí nào khác không?', 'Besides this spot, do you have pain anywhere else?', true],
  ['cc_emergency', 'chief_complaint', 'Hiện tại bác có đang thấy rất khó thở hay đau ngực dữ dội không?', 'Are you currently having severe shortness of breath or severe chest pain?', true],
  ['cc_first_time', 'chief_complaint', 'Đây có phải lần đầu tiên bác bị triệu chứng này không?', 'Is this the first time you have had this symptom?', true],
  ['cc_referral', 'chief_complaint', 'Bác đã đi khám ở phòng khám hay bệnh viện khác trước khi tới đây chưa?', 'Have you visited another clinic or hospital before coming here?', true],
  ['cc_worry', 'chief_complaint', 'Điều gì làm bác lo lắng nhất lúc này?', 'What worries you the most right now?', false],
  ['cc_daily', 'chief_complaint', 'Triệu chứng này có ảnh hưởng đến sinh hoạt hoặc giấc ngủ của bác không?', 'Does this symptom affect your daily activities or sleep?', true],

  // 3. History of Present Illness — HPI (14)
  ['onset', 'hpi', 'Bác bắt đầu đau từ khi nào?', 'When did the pain start?', false],
  ['hpi_sudden', 'hpi', 'Cơn đau xuất hiện đột ngột hay từ từ tăng dần?', 'Did the pain start suddenly or come on gradually?', false],
  ['hpi_duration', 'hpi', 'Mỗi cơn đau thường kéo dài bao lâu?', 'How long does each episode of pain usually last?', false],
  ['hpi_constant', 'hpi', 'Bác đau liên tục hay đau từng cơn rồi giảm?', 'Is the pain constant, or does it come and go?', false],
  ['hpi_severity', 'hpi', 'Trên thang điểm từ 0 đến 10, hiện tại bác đau khoảng mấy điểm?', 'On a scale from 0 to 10, how severe is your pain right now?', false],
  ['hpi_worst', 'hpi', 'Lúc đau nhất, mức độ đau lên tới mấy điểm trên 10?', 'At its worst, how severe was the pain out of 10?', false],
  ['radiation', 'hpi', 'Cơn đau có lan sang chỗ khác không?', 'Does the pain spread anywhere?', true],
  ['hpi_progression', 'hpi', 'Từ lúc bắt đầu đến giờ, cơn đau nặng hơn, đỡ hơn hay giữ nguyên?', 'Since it started, has the pain gotten worse, better, or stayed the same?', false],
  ['movement', 'hpi', 'Bác có đau hơn khi cử động không?', 'Does movement make the pain worse?', true],
  ['hpi_breath_pain', 'hpi', 'Bác có đau hơn khi hít thở sâu hoặc khi ho không?', 'Does the pain get worse when you take a deep breath or cough?', true],
  ['hpi_food_pain', 'hpi', 'Cơn đau có liên quan đến bữa ăn (trước hoặc sau khi ăn) không?', 'Is the pain related to meals (before or after eating)?', true],
  ['hpi_relieve', 'hpi', 'Bác có làm gì thấy đỡ đau hơn không (như nghỉ ngơi hay uống thuốc)?', 'Does anything make the pain feel better (such as rest or medication)?', true],
  ['hpi_night', 'hpi', 'Cơn đau có làm bác thức giấc vào ban đêm không?', 'Does the pain wake you up at night?', true],
  ['hpi_injury', 'hpi', 'Gần đây bác có bị té ngã, va đập hay mang vác nặng không?', 'Have you recently fallen, been bumped, or lifted something heavy?', true],

  // 4. Past Medical History — PMH (10)
  ['pmh_chronic', 'pmh', 'Bác có bệnh mạn tính nào đang theo dõi không?', 'Do you have any chronic medical conditions being followed?', true],
  ['pmh_htn', 'pmh', 'Bác có tiền sử tăng huyết áp (huyết áp cao) không?', 'Do you have a history of high blood pressure (hypertension)?', true],
  ['pmh_dm', 'pmh', 'Bác có bị tiểu đường (đái tháo đường) không?', 'Do you have diabetes?', true],
  ['pmh_heart', 'pmh', 'Bác có từng được chẩn đoán bệnh tim mạch không?', 'Have you ever been diagnosed with heart disease?', true],
  ['pmh_asthma', 'pmh', 'Bác có bị hen suyễn hoặc bệnh phổi mạn tính không?', 'Do you have asthma or chronic lung disease?', true],
  ['pmh_kidney', 'pmh', 'Bác có tiền sử bệnh thận hoặc sỏi thận không?', 'Do you have a history of kidney disease or kidney stones?', true],
  ['pmh_liver', 'pmh', 'Bác có tiền sử bệnh gan hoặc viêm gan không?', 'Do you have a history of liver disease or hepatitis?', true],
  ['pmh_stomach', 'pmh', 'Bác có từng bị viêm loét dạ dày hoặc trào ngược không?', 'Have you ever had stomach ulcers or acid reflux?', true],
  ['pmh_hosp', 'pmh', 'Trong vòng 1 năm qua, bác có từng phải nhập viện không?', 'Have you been hospitalized in the past year?', true],
  ['pmh_tb', 'pmh', 'Trước đây bác có từng điều trị bệnh lao phổi chưa?', 'Have you ever been treated for tuberculosis in the past?', true],

  // 5. Surgical History (8)
  ['surgery', 'surgery', 'Trước đây bác đã từng phẫu thuật chưa?', 'Have you had surgery before?', true],
  ['surg_when', 'surgery', 'Bác đã phẫu thuật vào khoảng năm nào?', 'Approximately what year did you have the surgery?', false],
  ['surg_where', 'surgery', 'Bác đã phẫu thuật ở bộ phận nào trên cơ thể?', 'Which part of your body was operated on?', false],
  ['surg_anesthesia', 'surgery', 'Khi gây mê hoặc gây tê trước đây, bác có gặp phản ứng bất thường nào không?', 'Have you ever had an unusual reaction to anesthesia before?', true],
  ['surg_complication', 'surgery', 'Sau cuộc phẫu thuật đó, bác có gặp biến chứng hay nhiễm trùng không?', 'Did you have any complications or infection after that surgery?', true],
  ['surg_implant', 'surgery', 'Trong người bác hiện có đặt nẹp vít, stent tim hay thiết bị cấy ghép nào không?', 'Do you currently have any metal plates, heart stents, or implanted devices?', true],
  ['surg_transfusion', 'surgery', 'Trước đây bác đã từng được truyền máu chưa?', 'Have you ever received a blood transfusion before?', true],
  ['surg_procedure', 'surgery', 'Gần đây bác có làm thủ thuật nội soi hay sinh thiết nào không?', 'Have you recently had an endoscopy or biopsy procedure?', true],

  // 6. Medications (10)
  ['meds', 'medications', 'Bác có đang sử dụng thuốc nào không?', 'Are you currently taking any medications?', true],
  ['meds_list', 'medications', 'Bác có mang theo toa thuốc hoặc vỏ hộp thuốc hôm nay không?', 'Did you bring your prescription or medicine packages today?', true],
  ['meds_painkiller', 'medications', 'Hôm nay bác đã uống thuốc giảm đau hoặc hạ sốt nào chưa?', 'Have you taken any pain relievers or fever medicine today?', true],
  ['meds_herbal', 'medications', 'Bác có đang uống thuốc Nam, thuốc Bắc hay thực phẩm chức năng nào không?', 'Are you taking any traditional herbal medicines or supplements?', true],
  ['meds_anticoag', 'medications', 'Bác có đang dùng thuốc chống đông máu hoặc thuốc làm loãng máu không?', 'Are you taking any blood thinners or anticoagulants?', true],
  ['meds_regular', 'medications', 'Bác có uống thuốc hằng ngày đều đặn theo đúng liều bác sĩ dặn không?', 'Do you take your daily medicines regularly at the prescribed dose?', true],
  ['meds_missed', 'medications', 'Gần đây bác có quên hoặc tự ngưng thuốc nào không?', 'Have you recently missed or stopped taking any medication?', true],
  ['meds_dose', 'medications', 'Bác nhớ mỗi ngày uống mấy viên hoặc bao nhiêu miligam không?', 'Do you remember how many tablets or milligrams you take each day?', true],
  ['meds_sideeffect', 'medications', 'Khi uống thuốc đó, bác có thấy tác dụng phụ nào không?', 'Have you noticed any side effects from that medicine?', true],
  ['meds_antibiotic', 'medications', 'Trong 2 tuần qua bác có dùng thuốc kháng sinh nào không?', 'Have you taken any antibiotics in the past two weeks?', true],

  // 7. Allergies (8)
  ['allergy', 'allergies', 'Bác có biết mình bị dị ứng với thuốc nào không?', 'Do you know whether you are allergic to any medicines?', true],
  ['allergy_antibiotic', 'allergies', 'Bác có bị dị ứng với thuốc kháng sinh (như Penicillin) không?', 'Are you allergic to any antibiotics (such as penicillin)?', true],
  ['allergy_pain', 'allergies', 'Bác có bị dị ứng với thuốc giảm đau hoặc kháng viêm không?', 'Are you allergic to any painkillers or anti-inflammatory medicines?', true],
  ['allergy_food', 'allergies', 'Bác có bị dị ứng với thức ăn nào (như hải sản, đậu phộng) không?', 'Are you allergic to any foods (such as seafood or peanuts)?', true],
  ['allergy_contrast', 'allergies', 'Bác có từng bị dị ứng với thuốc cản quang hay cao su y tế không?', 'Have you ever been allergic to contrast dye or medical latex?', true],
  ['allergy_reaction', 'allergies', 'Khi bị dị ứng, bác thường bị nổi mẩn ngứa, sưng mặt hay khó thở?', 'When you have an allergic reaction, do you get a rash, facial swelling, or difficulty breathing?', false],
  ['allergy_severe', 'allergies', 'Bác có từng bị sốc phản vệ hay phải cấp cứu vì dị ứng chưa?', 'Have you ever had anaphylaxis or needed emergency care for an allergy?', true],
  ['allergy_confirm_none', 'allergies', 'Tôi ghi nhận bác cho biết hiện chưa phát hiện dị ứng thuốc nào, có đúng không?', 'I am noting that you report no known drug allergies—is that correct?', true],

  // 8. Family & Social History (10)
  ['fs_family_disease', 'family_social', 'Trong gia đình bác (cha mẹ, anh chị em) có ai bị bệnh tim, tiểu đường hay tăng huyết áp không?', 'Does anyone in your family (parents, siblings) have heart disease, diabetes, or high blood pressure?', true],
  ['fs_family_cancer', 'family_social', 'Trong gia đình bác có ai từng mắc bệnh ung thư không?', 'Has anyone in your family had cancer?', true],
  ['fs_smoking', 'family_social', 'Bác có đang hút thuốc lá hoặc trước đây từng hút không?', 'Do you currently smoke tobacco, or have you smoked in the past?', true],
  ['fs_alcohol', 'family_social', 'Bác có uống rượu bia không? Khoảng bao nhiêu mỗi tuần?', 'Do you drink alcohol? Approximately how much per week?', true],
  ['fs_occupation', 'family_social', 'Công việc hằng ngày của bác có phải lao động nặng hoặc tiếp xúc hóa chất không?', 'Does your daily work involve heavy physical labor or chemical exposure?', true],
  ['fs_living', 'family_social', 'Hiện tại bác sống cùng gia đình hay sống một mình?', 'Do you currently live with family or live alone?', false],
  ['fs_caregiver', 'family_social', 'Ở nhà có ai hỗ trợ chăm sóc và nhắc bác uống thuốc không?', 'Is there someone at home who helps care for you and remind you about medicines?', true],
  ['fs_diet', 'family_social', 'Gần đây bác ăn uống có ngon miệng như bình thường không?', 'Have you been eating with your usual appetite recently?', true],
  ['fs_sleep', 'family_social', 'Gần đây bác ngủ có đủ giấc không?', 'Have you been sleeping well recently?', true],
  ['fs_travel', 'family_social', 'Trong tháng vừa qua bác có đi xa hoặc tiếp xúc với người đang bị bệnh truyền nhiễm không?', 'Have you traveled recently or been in contact with someone with an infectious illness?', true],

  // 9. Review of Systems & Physical Exam (20)
  ['fever', 'ros_exam', 'Bác có bị sốt không?', 'Have you had a fever?', true],
  ['ros_chills', 'ros_exam', 'Bác có bị ớn lạnh hay đổ mồ hôi nhiều vào ban đêm không?', 'Have you had chills or heavy night sweats?', true],
  ['ros_weight', 'ros_exam', 'Gần đây bác có bị sụt cân bất thường không?', 'Have you had any unexplained weight loss recently?', true],
  ['ros_cough', 'ros_exam', 'Bác có bị ho không? Ho khan hay ho có đờm?', 'Do you have a cough? Is it dry or with phlegm?', true],
  ['ros_dyspnea', 'ros_exam', 'Bác có cảm thấy khó thở khi đi lại hoặc khi nằm đầu thấp không?', 'Do you feel short of breath when walking or lying flat?', true],
  ['ros_palpitation', 'ros_exam', 'Bác có thấy tim đập nhanh hay hồi hộp đánh trống ngực không?', 'Do you feel your heart racing or pounding (palpitations)?', true],
  ['ros_edema', 'ros_exam', 'Bác có thấy sưng phù ở hai chân hoặc mắt cá chân không?', 'Have you noticed swelling in your legs or ankles?', true],
  ['nausea', 'ros_exam', 'Bác có cảm thấy buồn nôn không?', 'Do you feel nauseous?', true],
  ['ros_vomit', 'ros_exam', 'Bác có bị nôn ói không? Nôn mấy lần hôm nay?', 'Have you been vomiting? How many times today?', true],
  ['ros_bowel', 'ros_exam', 'Gần đây bác đi tiêu có bị tiêu chảy, táo bón hay phân có máu không?', 'Have you recently had diarrhea, constipation, or blood in your stool?', true],
  ['ros_urine', 'ros_exam', 'Bác đi tiểu có bị đau buốt, tiểu gắt hay tiểu ra máu không?', 'Do you have pain, burning, or blood when urinating?', true],
  ['ros_dizziness', 'ros_exam', 'Bác có bị chóng mặt, hoa mắt hay muốn ngất không?', 'Do you feel dizzy, lightheaded, or faint?', true],
  ['ros_numbness', 'ros_exam', 'Bác có thấy tê bì hoặc yếu tay chân bên nào không?', 'Do you feel numbness or weakness in either arm or leg?', true],
  ['ros_vision', 'ros_exam', 'Bác có bị mờ mắt hay nhìn đôi không?', 'Have you had blurry vision or double vision?', true],
  ['ros_rash', 'ros_exam', 'Trên da bác có xuất hiện mẩn đỏ, ngứa hay vết bầm mới không?', 'Have you noticed any new rash, itching, or bruising on your skin?', true],
  ['exam_permission', 'ros_exam', 'Tôi có thể khám cho bác dưới sự giám sát của bác sĩ không?', 'May I examine you under the supervision of a doctor?', true],
  ['breathe', 'ros_exam', 'Bác vui lòng hít một hơi thật sâu, rồi thở ra chậm.', 'Please take a deep breath in, then breathe out slowly.', false],
  ['position', 'ros_exam', 'Bác vui lòng nằm ngửa và thả lỏng bụng.', 'Please lie on your back and relax your abdomen.', false],
  ['press', 'ros_exam', 'Khi tôi ấn nhẹ vào đây, bác có đau không?', 'Does it hurt when I press gently here?', true],
  ['exam_move', 'ros_exam', 'Bác vui lòng co duỗi nhẹ tay hoặc chân bên đau giúp tôi.', 'Please gently bend and straighten your affected arm or leg.', false],

  // 10. Summary & Confirmation (10)
  ['confirm', 'summary_confirm', 'Tôi xin nhắc lại thông tin. Bác có thấy đúng không?', 'May I repeat the information? Is it correct?', true],
  ['sum_side_check', 'summary_confirm', 'Tôi ghi nhận đau ở bên phải/bên trái như trên hình, bác xác nhận đúng chưa?', 'I have recorded the right/left side shown on the model—please confirm if that is right.', true],
  ['sum_sev_check', 'summary_confirm', 'Bác xác nhận mức độ đau hiện tại đúng như con số đã chọn chứ?', 'Can you confirm your current pain level matches the number selected?', true],
  ['sum_neg_check', 'summary_confirm', 'Những mục bác trả lời "Không" đã chính xác chưa, hay bác muốn sửa lại?', 'Are the items you answered "No" to accurate, or would you like to change any?', true],
  ['sum_missing', 'summary_confirm', 'Bác có muốn bổ sung thêm triệu chứng hay thông tin nào nữa không?', 'Would you like to add any other symptoms or information?', true],
  ['sum_clarify', 'summary_confirm', 'Tôi chưa hiểu rõ ý này, bác vui lòng giải thích thêm giúp tôi được không?', 'I did not understand this part clearly—could you please clarify?', true],
  ['sum_doctor', 'summary_confirm', 'Tôi sẽ báo cáo lại toàn bộ thông tin đã xác nhận này cho bác sĩ phụ trách.', 'I will report all of this confirmed information to the supervising doctor.', false],
  ['sum_questions', 'summary_confirm', 'Bác có câu hỏi nào muốn gửi tới bác sĩ không?', 'Do you have any questions you would like to ask the doctor?', true],
  ['sum_wait', 'summary_confirm', 'Bác vui lòng chờ trong giây lát, bác sĩ sẽ đến trao đổi trực tiếp với bác.', 'Please wait a moment; the doctor will come to speak with you directly.', false],
  ['sum_thanks', 'summary_confirm', 'Cảm ơn bác rất nhiều đã hợp tác và kiên nhẫn trao đổi với tôi.', 'Thank you very much for your patience and cooperation.', false],
];

export const BILINGUAL_PHRASES: BilingualPhrase[] = RAW_PHRASES.map(
  ([id, category, vi, en, answerable]) => ({
    id,
    category,
    vi,
    en,
    answerable,
    reviewStatus: 'DRAFT', // Honest provenance: requires clinical faculty review before clinical deployment
  })
);
