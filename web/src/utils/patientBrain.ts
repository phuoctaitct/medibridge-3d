/**
 * Virtual-patient conversation engine (100% offline, deterministic-ish, synthetic).
 *
 * Gives each simulated case a persona (age, dialect, how they address the
 * student, worries) and an emotional state (pain, anxiety, trust) that reacts
 * to HOW the student talks: empathy calms them, jargon confuses them, firing
 * several questions at once makes them ask to slow down, a red-flag case left
 * unescalated grows more anxious. Patients speak Mekong-Delta (Cần Thơ)
 * Vietnamese and reveal facts only when asked, like a real history.
 *
 * NOT a diagnostic tool. Educational dialogue only.
 */

export interface Line {
  vi: string;
  en: string;
}

export type Intent =
  | 'greet'
  | 'intro'
  | 'consent'
  | 'chief'
  | 'location'
  | 'onset'
  | 'duration'
  | 'severity'
  | 'radiation'
  | 'character'
  | 'aggravate'
  | 'relieve'
  | 'associated'
  | 'fever'
  | 'nausea'
  | 'breath'
  | 'sweat'
  | 'urine'
  | 'bowel'
  | 'appetite'
  | 'lastmeal'
  | 'pmh'
  | 'prior'
  | 'surgery'
  | 'meds'
  | 'painkiller'
  | 'allergy'
  | 'family'
  | 'social'
  | 'sleep'
  | 'concern'
  | 'empathy'
  | 'explain'
  | 'escalate'
  | 'repeat'
  | 'closing';

interface IntentDef {
  id: Intent;
  re: RegExp;
  /** Suggested student question (shown as a chip) */
  ask: Line;
  /** Clinical label for the coverage checklist */
  label: Line;
}

const L = (vi: string, en: string): Line => ({ vi, en });

/* Patterns run on lower-case, diacritic-free text ("đ" → "d"). Order matters only for display. */
export const INTENTS: IntentDef[] = [
  { id: 'greet', re: /\b(xin chao|chao (chu|bac|co|chi|anh|em|ong|ba)|hello|hi\b|good (morning|afternoon|evening))/, ask: L('Dạ con chào chú ạ.', 'Hello, good morning.'), label: L('Chào hỏi', 'Greeting') },
  { id: 'intro', re: /((em|con|chau|toi) (la|ten la) .*(sinh vien|bac si)|(i am|i'm) (a )?(medical )?(student|doctor)|my name is)/, ask: L('Con là sinh viên y khoa, con xin phép hỏi bệnh một chút nha.', "I'm a medical student; may I ask you a few questions?"), label: L('Giới thiệu bản thân', 'Self-introduction') },
  { id: 'consent', re: /((cho phep|xin phep).*(kham|hoi|xem)|may i (examine|ask|check)|can i (examine|ask|check)|is it ok)/, ask: L('Chú cho phép con khám bụng một chút được không ạ?', 'May I examine your abdomen?'), label: L('Xin phép', 'Consent') },
  { id: 'chief', re: /(ly do|van de gi|bi gi|bi sao|sao vay|kham gi|chuyen gi|kho chiu gi|met gi|what brings|what (seems to be|is) the (problem|matter)|how can i help|what happened|tell me (about|what))/, ask: L('Hôm nay chú thấy trong người khó chịu sao ạ?', 'What brings you in today?'), label: L('Lý do đến khám', 'Chief complaint') },
  { id: 'location', re: /(o dau|cho nao|vi tri|vung nao|ben nao|phia nao|chi (cho|giup)|where|which side|point)/, ask: L('Chú đau ở chỗ nào, chỉ cho con xem được không?', 'Where exactly is the pain?'), label: L('Vị trí', 'Site') },
  { id: 'onset', re: /(khi nao|luc nao|tu bao gio|bat dau|may gio|hom nao|dot ngot|tu tu|when did|start|begin|sudden)/, ask: L('Chú bắt đầu đau từ lúc nào ạ?', 'When did it start?'), label: L('Khởi phát', 'Onset') },
  { id: 'duration', re: /(bao lau|keo dai|may ngay|may tieng|lien tuc|tung con|how long|constant|come and go)/, ask: L('Mỗi cơn đau kéo dài bao lâu, đau liên tục hay từng cơn ạ?', 'How long does it last—constant or on and off?'), label: L('Thời gian', 'Duration') },
  { id: 'severity', re: /(may diem|thang diem|muc do|bao nhieu diem|du doi|dau nhieu|nhieu khong|0 (den|toi) 10|khong den muoi|scale|how (bad|severe|strong)|rate (it|the pain)|out of (10|ten))/, ask: L('Nếu 0 là không đau, 10 là đau nhất, chú chấm mấy điểm ạ?', 'On a scale of 0 to 10, how bad is it?'), label: L('Mức độ', 'Severity') },
  { id: 'radiation', re: /((?<!(may|nhieu|mot|hai|ba|moi) )\blan\b(?! (dau|cuoi|nao|truoc|nua))|lan (ra|sang|xuong|len)|chay (len|xuong)|radiat|spread|go anywhere|move (to|anywhere))/, ask: L('Cơn đau có lan đi đâu khác không chú?', 'Does the pain spread anywhere?'), label: L('Hướng lan', 'Radiation') },
  { id: 'character', re: /(kieu gi|dau (kieu|the nao|ra sao)|nhu the nao|tinh chat|mo ta|cam giac|quan|nhoi|am i\b|ke (cho|giup)|describe|feel like|what kind|sharp|dull|burning)/, ask: L('Chú tả giúp con cảm giác đau: âm ỉ, nhói hay quặn thắt ạ?', 'Can you describe the pain—dull, sharp or cramping?'), label: L('Tính chất', 'Character') },
  { id: 'aggravate', re: /(tang (len )?khi|nang hon|dau hon khi|lam .*dau hon|dong tac nao|worse|aggravat|makes it hurt more)/, ask: L('Có làm gì khiến đau tăng lên không chú?', 'Does anything make it worse?'), label: L('Yếu tố tăng', 'Aggravating') },
  { id: 'relieve', re: /(giam (di )?khi|do hon|bot (dau)?|lam .*(do|giam)|nam (nghieng|yen)|better|reliev|ease|help the pain)/, ask: L('Có cách nào làm chú đỡ đau hơn không ạ?', 'Does anything make it better?'), label: L('Yếu tố giảm', 'Relieving') },
  { id: 'associated', re: /(trieu chung (gi )?khac|con (bi|thay) gi|kem theo|gi khac nua|other symptom|anything else|any other)/, ask: L('Ngoài đau ra, chú còn thấy khó chịu gì khác không?', 'Any other symptoms besides the pain?'), label: L('Triệu chứng kèm', 'Associated symptoms') },
  { id: 'fever', re: /(\bsot\b|nong (nguoi|lanh)|ret run|fever|temperature|chills)/, ask: L('Chú có bị sốt hay ớn lạnh không?', 'Any fever or chills?'), label: L('Sốt', 'Fever') },
  { id: 'nausea', re: /(buon non|\bnon\b|oi mua|nausea|vomit|throw(ing)? up|sick to)/, ask: L('Chú có buồn nôn hay ói không ạ?', 'Any nausea or vomiting?'), label: L('Buồn nôn/nôn', 'Nausea/vomiting') },
  { id: 'breath', re: /(kho tho|\btho\b|hut hoi|ngop|breath|short of)/, ask: L('Chú có thấy khó thở không?', 'Are you short of breath?'), label: L('Khó thở', 'Breathlessness') },
  { id: 'sweat', re: /(mo hoi|vat va mo hoi|sweat|clammy)/, ask: L('Chú có vã mồ hôi không ạ?', 'Any sweating?'), label: L('Vã mồ hôi', 'Sweating') },
  { id: 'urine', re: /(\btieu\b(?! chay| duong| hoa)|nuoc tieu|di tieu|tieu buot|tieu mau|urin|\bpee\b|passing water)/, ask: L('Chú đi tiểu có bình thường không, có buốt hay ra máu không?', 'Any change in urine—burning or blood?'), label: L('Tiểu tiện', 'Urinary') },
  { id: 'bowel', re: /(dai tien|di cau|tieu chay|tao bon|\bphan\b|di ngoai|bowel|stool|diarr|constipat|poo)/, ask: L('Đi cầu của chú dạo này sao ạ?', 'Any change in bowel habits?'), label: L('Đại tiện', 'Bowel') },
  { id: 'appetite', re: /(an uong|an (duoc|ngon)|that an|chan an|appetite|eating)/, ask: L('Chú ăn uống được không ạ?', 'How is your appetite?'), label: L('Ăn uống', 'Appetite') },
  { id: 'lastmeal', re: /(an lan cuoi|bua (an )?cuoi|an gi chua|da an|last (meal|ate)|when did you (last )?eat)/, ask: L('Lần cuối chú ăn uống là khi nào ạ?', 'When did you last eat or drink?'), label: L('Bữa ăn cuối', 'Last meal') },
  { id: 'pmh', re: /(tien su|tien can|benh (gi|nen|man)|cao huyet ap|huyet ap|tieu duong|duong huyet|tim mach|benh tim|medical history|past history|conditions|diabetes|hypertension|blood pressure)/, ask: L('Trước giờ chú có bệnh gì như huyết áp, tiểu đường, tim mạch không?', 'Any medical conditions like high blood pressure or diabetes?'), label: L('Tiền sử bệnh', 'Past history') },
  { id: 'prior', re: /(bi (vay|nhu vay|the nay) (lan nao )?(chua|truoc)|lan dau|bao gio bi|truoc day (co )?bi|ever had this|happened before|first time)/, ask: L('Trước đây chú bị đau như vầy lần nào chưa?', 'Have you ever had this before?'), label: L('Từng bị tương tự', 'Previous episodes') },
  { id: 'surgery', re: /(phau thuat|\bmo\b(?! ta| hoi| ho)|surgery|operation|operated)/, ask: L('Chú từng mổ gì chưa ạ?', 'Any previous operations?'), label: L('Tiền sử mổ', 'Surgical history') },
  { id: 'meds', re: /(thuoc gi|dang (uong|dung|xai) thuoc|uong thuoc|thuoc (hang ngay|thuong xuyen)|medicat|medicine|tablets|taking any)/, ask: L('Chú đang uống thuốc gì hằng ngày không?', 'Are you taking any regular medicines?'), label: L('Thuốc đang dùng', 'Medications') },
  { id: 'painkiller', re: /(giam dau|thuoc (dau|cam)|panadol|paracetamol|painkiller|pain (relief|killer|medicine))/, ask: L('Chú đã uống thuốc giảm đau gì chưa ạ?', 'Have you taken any painkillers?'), label: L('Thuốc giảm đau', 'Analgesia taken') },
  { id: 'allergy', re: /(di ung|allerg)/, ask: L('Chú có dị ứng với thuốc hay thức ăn gì không?', 'Any allergies to medicines or food?'), label: L('Dị ứng', 'Allergies') },
  { id: 'family', re: /(gia dinh|nguoi nha|cha me|ba me|ong ba|anh em ruot|family)/, ask: L('Trong gia đình có ai bị bệnh giống vầy không chú?', 'Does anyone in your family have similar problems?'), label: L('Tiền sử gia đình', 'Family history') },
  { id: 'social', re: /(hut thuoc|thuoc la|ruou|\bbia\b|nhau|cong viec|lam nghe|nghe nghiep|smok|alcohol|drink|\bjob\b|\bwork)/, ask: L('Chú có hút thuốc, uống rượu bia không? Chú làm nghề gì ạ?', 'Do you smoke or drink? What do you do for work?'), label: L('Thói quen – nghề nghiệp', 'Social history') },
  { id: 'sleep', re: /(\bngu\b|giac ngu|sleep)/, ask: L('Đêm qua chú ngủ được không?', 'Were you able to sleep?'), label: L('Giấc ngủ', 'Sleep') },
  { id: 'concern', re: /(lo (lang|gi|ve|nhat)|so (gi|nhat|bi)|nghi (la|minh)|suy nghi|mong muon|mong (bac si|con)|worr|concern|expect|scared|afraid|think (it is|it's))/, ask: L('Chú đang lo lắng nhất điều gì ạ?', 'What worries you most about this?'), label: L('Lo lắng – mong muốn (ICE)', 'Ideas/concerns/expectations') },
  { id: 'empathy', re: /(xin loi|chia se|hieu (cam giac|duoc|ma)|dung lo|yen tam|thong cam|vat va|kho chiu lam|chac (dau|met) lam|sorry|understand|don'?t worry|must be (hard|painful|difficult)|we will help|i'?m here|(em|con|chau) se (giup|lo|o day))/, ask: L('Con hiểu chú đang đau lắm, chú yên tâm, con ở đây giúp chú.', "I understand it really hurts; I'm here to help."), label: L('Đồng cảm', 'Empathy') },
  { id: 'explain', re: /(se (lam|kham|xet nghiem|cho|sieu am|chup)|tiep theo|ke hoach|giai thich|xet nghiem|sieu am|explain|next step|plan|we will (do|run|check)|test)/, ask: L('Con sẽ báo bác sĩ và có thể cần làm vài xét nghiệm, con giải thích cho chú nha.', "Let me explain what we'll do next."), label: L('Giải thích bước tiếp theo', 'Explaining next steps') },
  { id: 'escalate', re: /(goi bac si|bao (cho )?bac si|bao (ngay|gap)|bac si (truc|phu trach)|cap cuu|call (the )?(doctor|senior)|inform.*doctor|escalat|get help)/, ask: L('Con báo ngay bác sĩ phụ trách tới khám cho chú liền nha.', "I'll call the supervising doctor right away."), label: L('Báo bác sĩ phụ trách', 'Escalation') },
  { id: 'repeat', re: /(nhac lai|noi lai|lap lai|chua nghe|repeat|say (that|it) again|pardon|sorry\?)/, ask: L('Chú nói lại giúp con được không ạ?', 'Could you say that again?'), label: L('Nhắc lại', 'Repeat') },
  { id: 'closing', re: /(cam on|het roi|vay thoi|chuc (chu|bac|co|chi)|thank|that'?s all|goodbye|tam biet|nghi ngoi)/, ask: L('Con cảm ơn chú, chú nghỉ ngơi nha.', 'Thank you, please rest now.'), label: L('Kết thúc', 'Closing') },
];

const INTENT_MAP = Object.fromEntries(INTENTS.map((d) => [d.id, d])) as Record<Intent, IntentDef>;

/* Medical jargon a lay patient would not understand / words that scare them */
const JARGON_RE = /\b(nrs|radiat\w*|onset|dyspn\w*|epigastr\w*|appendic\w*|myocard\w*|infarct\w*|ecg|ekg|troponin|ct scan|renal colic|acute abdomen|hematuria|analges\w*)\b/;
const SCARY_RE = /(ruot thua|nhoi mau|dot quy|ung thu|soi than|phai mo|mo gap|appendicitis|heart attack|cancer|stroke|surgery now)/;
const OPEN_RE = /(ke (cho|giup|lai)|mo ta|nhu the nao|ra sao|chuyen gi|tell me|describe|how (do|did|are|is)|what happened)/;

export interface Vitals {
  hr: number;
  sbp: number;
  dbp: number;
  rr: number;
  spo2: number;
  temp: number;
}

export interface PatientPersona {
  caseId: string;
  imageIndex: number;
  sex: 'male' | 'female';
  ageLabel: Line;
  roleLabel: Line;
  /** How the patient refers to self & addresses the student */
  self: string;
  you: string;
  pain: number;
  anxiety: number;
  redFlag: boolean;
  vitals: Vitals;
  opening: Line[];
  facts: Partial<Record<Intent, Line[]>>;
  unknown: Line[];
  concerns: Line[];
  jargonReply: Line[];
  scaryReply: Line[];
  slowDown: Line[];
  groans: Line[];
  /** Intents the student is expected to cover (drives coverage % & suggestions) */
  checklist: Intent[];
}

const PERSONAS: PatientPersona[] = [
  {
    caseId: 'sim_rlq_pain',
    imageIndex: 0,
    sex: 'male',
    ageLabel: L('Nam, ~45 tuổi · Thợ hồ', 'Male, ~45 · Construction worker'),
    roleLabel: L('Đau bụng dưới phải', 'Right lower abdominal pain'),
    self: 'chú',
    you: 'con',
    pain: 7,
    anxiety: 0.45,
    redFlag: false,
    vitals: { hr: 102, sbp: 128, dbp: 80, rr: 20, spo2: 98, temp: 38.2 },
    opening: [
      L('Dạ chào con… Chú bị đau bụng quá, từ hôm qua tới giờ hông có đỡ.', "Hello… I've had this tummy pain since yesterday and it's not getting better."),
    ],
    facts: {
      greet: [L('Ờ chào con.', 'Hello there.'), L('Dạ, chào con.', 'Hi.')],
      intro: [L('Ừ, con cứ hỏi đi, chú trả lời được thì chú trả lời.', "Sure, go ahead and ask, I'll answer what I can.")],
      consent: [L('Ừ được con, mà con ấn nhẹ nhẹ giùm chú nha, đau lắm.', 'Okay, but please press gently, it really hurts.')],
      chief: [
        L('Chú đau bụng con ơi. Ban đầu đau quanh rốn, giờ nó dồn xuống bên phải nè.', 'My stomach hurts. It started around the belly button and now it has moved down to the right.'),
        L('Đau bụng đó con, đau quá trời, ăn uống gì cũng hông vô.', "It's my stomach—it hurts so much I can't eat anything."),
      ],
      location: [
        L('Chỗ này nè con, bụng dưới bên phải, ngay chỗ này.', 'Right here—lower right side of my belly.'),
        L('Bên phải, phía dưới nè. Lúc đầu thì quanh rốn.', 'Lower right. At first it was around the belly button.'),
      ],
      onset: [
        L('Từ chiều hôm qua con, khoảng bốn năm giờ chiều gì đó.', 'Since yesterday afternoon, around four or five.'),
        L('Hôm qua đó con, đang làm thì thấy đau lâm râm.', 'Yesterday—I was working and it started aching.'),
      ],
      duration: [L('Nó đau hoài à con, hổng có lúc nào hết hẳn hết.', "It hurts all the time; it never really goes away.")],
      severity: [
        L('Chắc… bảy điểm con. Đi đứng là nhói lên, chịu hông nổi.', "Maybe… seven. When I walk it stabs, I can't stand it."),
        L('Bảy trên mười đó con.', 'About seven out of ten.'),
      ],
      radiation: [L('Hông có lan đi đâu con, nó cứ nằm một chỗ bên phải đó.', "It doesn't spread; it just stays there on the right.")],
      character: [
        L('Lúc đầu âm ỉ thôi, giờ thì nhói nhói, ấn vô là đau điếng.', "At first it was dull; now it's sharp, and pressing on it really hurts."),
      ],
      aggravate: [L('Đi lại, ho hay xe chạy qua ổ gà là đau dữ lắm con.', 'Walking, coughing or a bumpy ride makes it much worse.')],
      relieve: [L('Nằm co chân lại thì đỡ chút xíu.', 'Lying still with my knees bent helps a little.')],
      associated: [L('Chú có hơi sốt, rồi buồn nôn nữa, ăn hông vô.', "I've got a bit of fever and I feel sick, I can't eat.")],
      fever: [L('Có, tối qua chú thấy nóng nóng, ớn lạnh nữa.', 'Yes, last night I felt hot and had chills.')],
      nausea: [L('Buồn nôn con, sáng nay có ói một lần.', 'I feel sick—I threw up once this morning.')],
      breath: [L('Thở thì bình thường con.', 'Breathing is fine.')],
      sweat: [L('Hông, mồ hôi thì bình thường.', 'No, no unusual sweating.')],
      urine: [L('Tiểu bình thường, hông buốt, hông có máu.', 'Urine is normal—no burning, no blood.')],
      bowel: [L('Từ hôm qua tới giờ chưa đi cầu con.', "I haven't opened my bowels since yesterday.")],
      appetite: [L('Hông ăn được gì hết con, thấy đồ ăn là ngán.', "I can't eat anything; food puts me off.")],
      lastmeal: [L('Trưa hôm qua chú ăn cơm, từ đó tới giờ uống chút nước thôi.', 'I had rice yesterday lunchtime; since then only a little water.')],
      pmh: [L('Chú khỏe re à, có bệnh gì đâu con.', "I'm normally healthy, no illnesses.")],
      prior: [L('Lần đầu bị vầy đó con.', 'This is the first time.')],
      surgery: [L('Chưa mổ gì hết con.', 'Never had an operation.')],
      meds: [L('Hông có uống thuốc gì thường xuyên hết.', "I don't take any regular medicine.")],
      painkiller: [L('Tối qua vợ chú đưa một viên Panadol, uống vô đỡ chút rồi đau lại.', 'Last night my wife gave me a Panadol; it helped a bit, then the pain came back.')],
      allergy: [L('Chú hông có dị ứng thuốc gì hết.', 'No drug allergies.')],
      family: [L('Trong nhà hông ai bị vầy hết con.', 'Nobody in the family has had this.')],
      social: [L('Chú làm thợ hồ. Có hút thuốc, mỗi ngày nửa gói. Nhậu thì cuối tuần chút chút.', "I'm a builder. I smoke half a pack a day and drink a bit at weekends.")],
      sleep: [L('Đêm qua đau quá trời, trằn trọc hông ngủ được.', "Last night it hurt so much I couldn't sleep.")],
      concern: [L('Chú sợ bị ruột thừa phải mổ, rồi nghỉ làm thì lấy gì nuôi con.', "I'm scared it's appendix and I'll need surgery—if I stop working, how will I feed my kids?")],
      explain: [L('Dạ, vậy con làm sao cho chú đỡ đau trước được hông?', 'Okay… can you help ease the pain first?')],
      escalate: [L('Ừ, con gọi bác sĩ giùm chú nha, cảm ơn con.', 'Yes, please call the doctor, thank you.')],
      closing: [L('Cảm ơn con nhiều nha. Con nhớ báo bác sĩ sớm giùm chú.', 'Thank you so much. Please let the doctor know soon.')],
    },
    unknown: [L('Cái đó chú hổng rõ nữa con.', "I'm not really sure about that.")],
    concerns: [
      L('Mà con ơi, có phải mổ hông con?', 'By the way, will I need an operation?'),
      L('Chừng nào chú mới được uống thuốc giảm đau vậy con?', 'When can I get something for the pain?'),
    ],
    jargonReply: [L('Con nói chữ đó chú hổng hiểu, con nói dễ hiểu chút giùm chú.', "I don't understand that word—can you say it more simply?")],
    scaryReply: [L('Trời… vậy có nguy hiểm lắm hông con? Có phải mổ liền hông?', 'Oh no… is it dangerous? Do I need surgery right away?')],
    slowDown: [L('Từ từ con ơi, con hỏi một lần nhiều quá chú nhớ hổng kịp.', 'Slow down, too many questions at once—I can’t keep up.')],
    groans: [L('Ui da… ', 'Ouch… '), L('Hừm… ', 'Mmh… ')],
    checklist: ['greet', 'chief', 'location', 'onset', 'severity', 'character', 'aggravate', 'fever', 'nausea', 'lastmeal', 'allergy', 'meds', 'concern', 'empathy', 'explain'],
  },
  {
    caseId: 'sim_flank_radiation',
    imageIndex: 1,
    sex: 'female',
    ageLabel: L('Nữ, ~40 tuổi · Buôn bán chợ', 'Female, ~40 · Market vendor'),
    roleLabel: L('Đau quặn hông lưng phải', 'Right flank colic'),
    self: 'chị',
    you: 'em',
    pain: 8,
    anxiety: 0.6,
    redFlag: false,
    vitals: { hr: 108, sbp: 142, dbp: 88, rr: 22, spo2: 99, temp: 37.2 },
    opening: [
      L('Em ơi… chị đau quá, đau quặn từng cơn ở sau lưng nè… em báo bác sĩ giùm chị với.', "Please… it hurts so much, cramping waves in my back… please tell the doctor."),
    ],
    facts: {
      greet: [L('Ừ… chào em.', 'Yes… hello.')],
      intro: [L('Ừ em hỏi nhanh giùm chị nha, chị đau quá.', 'Okay, ask quickly please, it hurts a lot.')],
      consent: [L('Ừ được, em coi giùm chị đi.', 'Yes, go ahead and check.')],
      chief: [L('Chị đau sau lưng bên phải, nó quặn lên từng cơn, đau muốn xỉu luôn.', "Pain in my right lower back, it comes in cramping waves—I almost fainted.")],
      location: [L('Đây nè, sau lưng bên phải, ngay dưới xương sườn.', 'Here—right side of my back, just under the ribs.')],
      onset: [L('Mới hồi sáng nè em, khoảng năm giờ, đang dọn hàng thì đau ập tới.', 'This morning around five—I was setting up my stall and it hit suddenly.')],
      duration: [L('Nó đau từng cơn, mỗi cơn chừng mười mấy phút rồi dịu chút, rồi đau lại.', 'It comes in waves—each lasts ten-odd minutes, eases a bit, then comes back.')],
      severity: [L('Tám… có lúc chín luôn em. Đẻ con còn đỡ hơn.', 'Eight… sometimes nine. Worse than giving birth.')],
      radiation: [L('Có, nó chạy xuống bụng dưới bên phải, xuống tới háng luôn.', 'Yes, it runs down to my lower right belly, into the groin.')],
      character: [L('Nó quặn thắt lại, như ai vặn ruột vậy đó.', 'It twists and cramps, like someone wringing my insides.')],
      aggravate: [L('Đau quá chị ngồi không yên, nằm kiểu nào cũng đau.', "I can't sit still; every position hurts.")],
      relieve: [L('Hổng có cách nào đỡ hết em, chị cứ phải đi qua đi lại.', 'Nothing helps; I keep pacing around.')],
      associated: [L('Chị buồn nôn, với đi tiểu thấy hơi hồng hồng.', 'I feel sick, and my urine looks a bit pink.')],
      fever: [L('Hông có sốt em.', 'No fever.')],
      nausea: [L('Buồn nôn dữ lắm, ói hai lần rồi.', "Very nauseous—I've vomited twice.")],
      breath: [L('Thở hơi gấp vì đau thôi em.', "Breathing a bit fast, just from the pain.")],
      sweat: [L('Có, mồ hôi ra quá trời nè.', "Yes, I'm sweating a lot.")],
      urine: [L('Nước tiểu hồng hồng, tiểu hơi buốt nữa em.', 'My urine is pinkish, and it stings a bit.')],
      bowel: [L('Đi cầu bình thường em.', 'Bowels are normal.')],
      appetite: [L('Đau vầy sao ăn nổi em.', "I can't eat with this pain.")],
      lastmeal: [L('Tối qua chị ăn cơm lúc bảy giờ.', 'I had dinner at seven last night.')],
      pmh: [L('Năm ngoái siêu âm nói có sạn thận nhỏ, mà chị hổng có tái khám.', "Last year an ultrasound showed a small kidney stone, but I never followed up.")],
      prior: [L('Hồi năm ngoái có đau lâm râm chút, chứ hông dữ như vầy.', 'Last year I had a mild ache, but nothing like this.')],
      surgery: [L('Chị có mổ đẻ một lần.', 'I had one caesarean section.')],
      meds: [L('Hông có uống thuốc gì thường xuyên.', 'No regular medicines.')],
      painkiller: [L('Chưa uống gì hết em, đau quá chạy vô đây liền.', "Nothing yet—it hurt so much I came straight here.")],
      allergy: [L('Chị dị ứng với thuốc kháng sinh gì đó… hình như Amoxicillin, nổi mẩn đỏ.', "I'm allergic to some antibiotic… I think amoxicillin—I got a red rash.")],
      family: [L('Má chị hồi trước cũng bị sạn thận.', 'My mother also had kidney stones.')],
      social: [L('Chị bán rau ngoài chợ, ít uống nước lắm vì ngại đi vệ sinh.', "I sell vegetables at the market—I hardly drink water because it's hard to get to a toilet.")],
      sleep: [L('Tối qua ngủ được, sáng nay mới đau.', 'I slept fine; it started this morning.')],
      concern: [L('Chị sợ cái sạn nó lớn rồi phải mổ… mà chị còn đứa nhỏ ở nhà.', "I'm scared the stone grew and I'll need surgery… and I've got a little one at home.")],
      explain: [L('Dạ… em cho chị chích thuốc giảm đau trước được hông em?', 'Okay… could I get a pain injection first?')],
      escalate: [L('Cảm ơn em, em gọi bác sĩ lẹ giùm chị nha.', 'Thank you, please call the doctor quickly.')],
      closing: [L('Cảm ơn em nha.', 'Thank you.')],
    },
    unknown: [L('Cái đó chị hổng biết nữa em.', "I don't know about that.")],
    concerns: [
      L('Em ơi, chừng nào chị được chích thuốc giảm đau?', 'When can I have a pain injection?'),
      L('Có phải sạn thận hông em? Có phải mổ hông?', 'Is it a kidney stone? Will I need surgery?'),
    ],
    jargonReply: [L('Em nói tiếng gì chị hổng hiểu, em nói tiếng Việt dễ hiểu giùm chị.', "I don't understand that—please say it in plain Vietnamese.")],
    scaryReply: [L('Trời ơi, vậy có sao hông em? Chị sợ quá.', "Oh God, is it serious? I'm so scared.")],
    slowDown: [L('Em hỏi từng câu thôi, chị đau quá nghĩ hổng kịp.', "One question at a time please, I'm in too much pain to think.")],
    groans: [L('Á… đau quá… ', 'Argh… it hurts… '), L('Ui… ', 'Ow… ')],
    checklist: ['greet', 'chief', 'location', 'onset', 'severity', 'radiation', 'character', 'urine', 'nausea', 'pmh', 'meds', 'allergy', 'empathy', 'escalate'],
  },
  {
    caseId: 'sim_chest_redflag',
    imageIndex: 2,
    sex: 'male',
    ageLabel: L('Nam, ~65 tuổi · Hưu trí', 'Male, ~65 · Retired'),
    roleLabel: L('Đau tức ngực trái · CẤP CỨU', 'Left chest pain · RED FLAG'),
    self: 'bác',
    you: 'con',
    pain: 8,
    anxiety: 0.75,
    redFlag: true,
    vitals: { hr: 112, sbp: 158, dbp: 96, rr: 24, spo2: 93, temp: 36.9 },
    opening: [
      L('Con ơi… bác tức ngực quá… thở hổng nổi… gọi bác sĩ giùm bác với…', "Please… my chest is so tight… I can't breathe… get a doctor…"),
    ],
    facts: {
      greet: [L('Ừ… con… bác mệt quá.', 'Yes… I feel terrible.')],
      intro: [L('Ừ… con hỏi đi… mà gọi bác sĩ giùm bác trước.', 'Okay… ask… but call the doctor first.')],
      consent: [L('Ừ… con coi giùm bác.', 'Yes… check me.')],
      chief: [L('Ngực bác nó đè nặng như có cục đá… khó thở lắm con.', 'My chest feels crushed, like a stone on it… hard to breathe.')],
      location: [L('Giữa ngực, lệch qua trái nè… đè nặng ngay đây.', 'Middle of the chest, towards the left… heavy right here.')],
      onset: [L('Hồi nãy… khoảng một tiếng… đang leo cầu thang thì bị.', 'About an hour ago… I was climbing the stairs.')],
      duration: [L('Đau hoài… từ hồi nãy tới giờ hổng có dứt.', "It hasn't stopped since it started.")],
      severity: [L('Tám… hổng chừng chín… bác chịu hổng nổi.', "Eight… maybe nine… I can't bear it.")],
      radiation: [L('Có… nó chạy lên vai trái… xuống cánh tay trái tê tê.', 'Yes… up to my left shoulder… my left arm feels numb.')],
      character: [L('Nó đè… nó bóp chặt lại… hổng phải đau nhói đâu.', "It's pressing… squeezing… not a sharp pain.")],
      aggravate: [L('Đi lại là mệt thêm, thở hổng ra hơi.', "Moving makes it worse, I can't catch my breath.")],
      relieve: [L('Ngồi nghỉ cũng hổng đỡ con.', "Resting doesn't help.")],
      associated: [L('Bác vã mồ hôi, buồn nôn, chóng mặt nữa con.', "I'm sweating, nauseous and dizzy.")],
      fever: [L('Hổng sốt con.', 'No fever.')],
      nausea: [L('Có… buồn nôn… mà chưa ói.', 'Yes… nauseous… not vomited yet.')],
      breath: [L('Khó thở lắm con… thở hổng sâu được.', "Very short of breath… I can't take a deep breath.")],
      sweat: [L('Mồ hôi ướt hết áo nè con.', 'My shirt is soaked with sweat.')],
      urine: [L('Cái đó bình thường con.', "That's normal.")],
      bowel: [L('Bình thường con.', 'Normal.')],
      appetite: [L('Sáng giờ có ăn chút cháo.', 'I had a little rice porridge this morning.')],
      lastmeal: [L('Sáng nay bác ăn chút cháo lúc sáu giờ.', 'Some porridge at six this morning.')],
      pmh: [L('Bác bị cao huyết áp mười năm nay, với tiểu đường nữa.', "I've had high blood pressure for ten years, and diabetes too.")],
      prior: [L('Mấy tuần nay leo cầu thang có tức ngực chút, nghỉ thì hết. Lần này dữ hơn.', 'For a few weeks I had chest tightness on stairs that went away with rest. This is much worse.')],
      surgery: [L('Bác chưa mổ gì.', 'No operations.')],
      meds: [L('Bác uống thuốc huyết áp, với thuốc tiểu đường… mà hay quên lắm.', 'I take blood-pressure and diabetes pills… but I often forget.')],
      painkiller: [L('Chưa uống gì hết con.', "Haven't taken anything.")],
      allergy: [L('Bác hổng dị ứng thuốc gì.', 'No drug allergies.')],
      family: [L('Ông anh bác mất vì nhồi máu cơ tim năm sáu chục tuổi.', 'My elder brother died of a heart attack at sixty.')],
      social: [L('Bác hút thuốc bốn chục năm rồi… mới bỏ năm ngoái.', 'I smoked for forty years… quit last year.')],
      sleep: [L('Tối qua ngủ được con.', 'I slept okay last night.')],
      concern: [L('Bác sợ… bị giống ông anh bác… con ơi.', "I'm scared… it's like what happened to my brother…")],
      explain: [L('Ừ… con làm gì thì làm lẹ giùm bác…', 'Okay… whatever you do, please hurry…')],
      escalate: [L('Cảm ơn con… nhanh giùm bác nha…', 'Thank you… please hurry…')],
      closing: [L('Con đừng bỏ bác một mình nha con.', "Please don't leave me alone.")],
    },
    unknown: [L('Bác… hổng nhớ nữa con.', "I… can't remember.")],
    concerns: [
      L('Con ơi… bác sĩ tới chưa con?', 'Has the doctor come yet?'),
      L('Bác thở hổng nổi nữa… gọi người giùm bác…', "I can't breathe… please get someone…"),
      L('Bác có bị đứng tim hông con?', 'Am I having a heart attack?'),
    ],
    jargonReply: [L('Con nói gì… bác hổng hiểu…', "What are you saying… I don't understand…")],
    scaryReply: [L('Trời ơi… vậy bác có chết hông con?', 'Oh God… am I going to die?')],
    slowDown: [L('Từ từ con… bác thở hổng kịp…', "Slowly… I can't catch my breath…")],
    groans: [L('Hự… ', 'Ugh… '), L('Ư… ', 'Mmh… ')],
    checklist: ['chief', 'location', 'onset', 'severity', 'radiation', 'character', 'breath', 'sweat', 'pmh', 'meds', 'allergy', 'empathy', 'escalate'],
  },
  {
    caseId: 'sim_zero_pain',
    imageIndex: 3,
    sex: 'female',
    ageLabel: L('Nữ, ~55 tuổi · Nội trợ', 'Female, ~55 · Homemaker'),
    roleLabel: L('Tái khám gối trái', 'Left knee follow-up'),
    self: 'cô',
    you: 'con',
    pain: 0,
    anxiety: 0.15,
    redFlag: false,
    vitals: { hr: 74, sbp: 122, dbp: 76, rr: 16, spo2: 99, temp: 36.6 },
    opening: [L('Chào con! Cô tới tái khám cái đầu gối nè, giờ đỡ nhiều rồi.', "Hello dear! I'm here for my knee check-up—it's much better now.")],
    facts: {
      greet: [L('Chào con, con dễ thương quá.', "Hello dear, you're so kind.")],
      intro: [L('Ờ, con cứ hỏi thoải mái nha.', 'Sure, ask whatever you like.')],
      consent: [L('Được con, con coi đi.', 'Of course, go ahead.')],
      chief: [L('Cô tới tái khám cái gối trái, tháng trước cô bị trật chân té ngoài sân.', 'Follow-up for my left knee—I slipped and fell in the yard last month.')],
      location: [L('Gối trái nè con, mà giờ hết đau rồi.', 'Left knee, but it no longer hurts.')],
      onset: [L('Té hồi tháng trước, đau chừng một tuần rồi bớt từ từ.', 'I fell last month; it hurt for about a week, then gradually eased.')],
      duration: [L('Hết đau được bốn năm ngày nay rồi con.', "It's been pain-free for four or five days.")],
      severity: [L('Bây giờ hông đau chút nào hết, không điểm con.', 'No pain at all now—zero.')],
      radiation: [L('Hông có lan đi đâu hết con.', "It doesn't spread anywhere.")],
      character: [L('Hồi đó đau âm ỉ, giờ hết rồi.', 'It was a dull ache back then; gone now.')],
      aggravate: [L('Giờ đi chợ, leo cầu thang cũng hông đau.', "Now even walking to the market or climbing stairs doesn't hurt.")],
      relieve: [L('Cô chườm đá với nghỉ ngơi như bác sĩ dặn đó.', 'I used ice and rested like the doctor said.')],
      associated: [L('Hông có gì khác hết con.', 'Nothing else at all.')],
      fever: [L('Hông có sốt con.', 'No fever.')],
      nausea: [L('Hông có.', 'No.')],
      breath: [L('Thở bình thường con.', 'Breathing is fine.')],
      sweat: [L('Hông có con.', 'No.')],
      urine: [L('Bình thường.', 'Normal.')],
      bowel: [L('Bình thường con.', 'Normal.')],
      appetite: [L('Ăn ngon lắm con.', 'Eating well.')],
      lastmeal: [L('Sáng nay cô ăn hủ tiếu rồi mới đi.', 'I had noodle soup this morning before coming.')],
      pmh: [L('Cô có bị thoái hóa khớp nhẹ, bác sĩ nói tuổi già.', 'I have mild arthritis—the doctor said it is age.')],
      prior: [L('Hồi trước gối thỉnh thoảng mỏi, chứ chưa té lần nào.', 'My knees ached sometimes before, but I had never fallen.')],
      surgery: [L('Cô chưa mổ gì.', 'No operations.')],
      meds: [L('Cô có uống thuốc bổ khớp thôi con.', 'Just a joint supplement.')],
      painkiller: [L('Tuần nay cô hông cần uống thuốc giảm đau nữa.', "I haven't needed painkillers this week.")],
      allergy: [L('Cô hông dị ứng gì hết.', 'No allergies.')],
      family: [L('Bà ngoại cô hồi xưa cũng đau khớp.', 'My grandmother also had joint pain.')],
      social: [L('Cô ở nhà nội trợ, chiều chiều đi bộ quanh xóm.', "I'm a homemaker and walk around the neighbourhood every afternoon.")],
      sleep: [L('Ngủ ngon con.', 'Sleeping well.')],
      concern: [L('Cô chỉ muốn biết giờ đi bộ tập thể dục lại được chưa thôi con.', 'I just want to know if I can start walking for exercise again.')],
      explain: [L('Dạ cảm ơn con giải thích kỹ quá.', 'Thank you for explaining so clearly.')],
      escalate: [L('Ừ, con báo bác sĩ coi lại giùm cô.', 'Okay, ask the doctor to take a look.')],
      closing: [L('Cảm ơn con nhiều nha, con học giỏi nha!', 'Thank you so much—good luck with your studies!')],
    },
    unknown: [L('Cái đó cô hổng nhớ rõ con.', "I don't remember that clearly.")],
    concerns: [L('Con ơi, cô đi bộ tập thể dục lại được chưa?', 'Can I go back to walking for exercise?')],
    jargonReply: [L('Con nói chữ đó cô hổng hiểu, con giải thích giùm cô.', "I don't understand that word—could you explain?")],
    scaryReply: [L('Ủa, vậy có sao hông con?', 'Oh, is something wrong?')],
    slowDown: [L('Từ từ con, hỏi từng câu cô trả lời cho đúng.', "One at a time, dear, so I answer properly.")],
    groans: [],
    checklist: ['greet', 'chief', 'location', 'severity', 'associated', 'aggravate', 'meds', 'allergy', 'concern', 'explain', 'closing'],
  },
];

export function getPersona(caseId: string): PatientPersona | undefined {
  return PERSONAS.find((p) => p.caseId === caseId);
}

/* ---------------- Conversation state ---------------- */

export type Mood = 'calm' | 'uneasy' | 'anxious' | 'distressed';

export interface PatientState {
  turn: number;
  asked: Intent[];
  pain: number;
  anxiety: number;
  trust: number;
  concernsUsed: number;
  escalated: boolean;
  empathyCount: number;
  openCount: number;
  jargonCount: number;
  multiCount: number;
  lastReply: Line;
  lastIntent: Intent | null;
}

export interface PatientReply extends Line {
  intents: Intent[];
  emotion: 'neutral' | 'calm' | 'pain' | 'severe' | 'anxious' | 'warm';
  feedback?: Line;
}

export function initPatientState(p: PatientPersona): PatientState {
  return {
    turn: 0,
    asked: [],
    pain: p.pain,
    anxiety: p.anxiety,
    trust: 0.5,
    concernsUsed: 0,
    escalated: false,
    empathyCount: 0,
    openCount: 0,
    jargonCount: 0,
    multiCount: 0,
    lastReply: p.opening[0],
    lastIntent: null,
  };
}

export function normalizeQuery(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectIntents(input: string): Intent[] {
  const q = normalizeQuery(input);
  let ids = INTENTS.filter((d) => d.re.test(q)).map((d) => d.id);
  // "thuốc" in an allergy question is not a medication-history question
  if (ids.includes('allergy') && !/(dang|uong|taking)/.test(q)) ids = ids.filter((i) => i !== 'meds');
  // pain-medication question is not a generic medication question
  if (ids.includes('painkiller')) ids = ids.filter((i) => i !== 'meds');
  // a severity question with "đau nhiều" should not also count as character
  if (ids.includes('severity') && ids.includes('character') && !/(kieu|tinh chat|describe|mo ta)/.test(q)) {
    ids = ids.filter((i) => i !== 'character');
  }
  if (ids.includes('repeat')) return ['repeat'];
  return ids;
}

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

export function moodOf(s: PatientState): Mood {
  const level = s.anxiety * 0.6 + (s.pain / 10) * 0.4;
  if (level >= 0.72) return 'distressed';
  if (level >= 0.5) return 'anxious';
  if (level >= 0.28) return 'uneasy';
  return 'calm';
}

export function currentVitals(p: PatientPersona, s: PatientState, t: number): Vitals {
  // Vitals drift with anxiety and add a small physiological wobble
  const wob = (amp: number, f: number) => Math.sin(t * f) * amp;
  const dA = s.anxiety - p.anxiety;
  return {
    hr: Math.round(p.vitals.hr + dA * 28 + wob(2, 0.9)),
    sbp: Math.round(p.vitals.sbp + dA * 14 + wob(1.5, 0.3)),
    dbp: Math.round(p.vitals.dbp + dA * 8 + wob(1, 0.27)),
    rr: Math.round(p.vitals.rr + dA * 6 + wob(0.6, 0.5)),
    spo2: Math.min(100, Math.round(p.vitals.spo2 - (p.redFlag && !s.escalated ? Math.min(3, s.turn * 0.3) : 0) + wob(0.4, 0.2))),
    temp: Math.round((p.vitals.temp + wob(0.05, 0.1)) * 10) / 10,
  };
}

/**
 * Core reply function: pure (state in → new state + reply out), so it is testable.
 */
export function respond(
  p: PatientPersona,
  prev: PatientState,
  input: string,
  seed = Math.floor(Math.random() * 1e6)
): { state: PatientState; reply: PatientReply } {
  const q = normalizeQuery(input);
  const intents = detectIntents(input);
  const s: PatientState = { ...prev, asked: [...prev.asked], turn: prev.turn + 1 };
  const partsVi: string[] = [];
  const partsEn: string[] = [];
  let feedback: Line | undefined;

  const say = (l: Line) => {
    partsVi.push(l.vi);
    partsEn.push(l.en);
  };

  const isOpen = OPEN_RE.test(q);
  if (isOpen) s.openCount += 1;

  // --- reactions to communication style ---
  if (intents.includes('empathy')) {
    s.empathyCount += 1;
    s.anxiety = Math.max(0.05, s.anxiety - 0.18);
    s.trust = Math.min(1, s.trust + 0.2);
  }
  if (intents.includes('escalate')) {
    s.escalated = true;
    s.anxiety = Math.max(0.1, s.anxiety - 0.2);
  }
  if (SCARY_RE.test(q)) {
    s.anxiety = Math.min(1, s.anxiety + 0.22);
    feedback = L('Nói chẩn đoán đáng sợ khi chưa chắc làm bệnh nhân hoảng. Hãy giải thích nhẹ nhàng.', 'Naming a frightening diagnosis too early alarms the patient. Explain gently.');
    say(pick(p.scaryReply, seed));
  } else if (JARGON_RE.test(q)) {
    s.jargonCount += 1;
    s.trust = Math.max(0, s.trust - 0.08);
    feedback = L('Tránh thuật ngữ chuyên môn; dùng từ ngữ đời thường.', 'Avoid medical jargon; use everyday words.');
    say(pick(p.jargonReply, seed));
    return finish();
  }

  const content = intents.filter((i) => !['empathy', 'escalate', 'repeat'].includes(i));

  if (intents.includes('repeat')) {
    say(s.lastReply);
    return finish(true);
  }

  if (content.length > 2) {
    s.multiCount += 1;
    s.anxiety = Math.min(1, s.anxiety + 0.06);
    say(pick(p.slowDown, seed));
    feedback = feedback ?? L('Mỗi lần chỉ nên hỏi 1 ý.', 'Ask one thing at a time.');
  }

  // Pain groan before answering when hurting a lot
  if (s.pain >= 7 && p.groans.length && seed % 3 === 0 && !s.escalated) {
    partsVi.unshift(pick(p.groans, seed).vi.trim());
    partsEn.unshift(pick(p.groans, seed).en.trim());
  }

  const answerable = content.slice(0, 2);
  answerable.forEach((intent, idx) => {
    const lines = p.facts[intent];
    const again = s.asked.includes(intent);
    if (!lines) {
      say(pick(p.unknown, seed + idx));
      return;
    }
    const line = pick(lines, seed + idx);
    if (again && intent !== 'greet' && intent !== 'closing') {
      say({ vi: `Như ${p.self} nói hồi nãy đó ${p.you}, ${lowerFirst(line.vi)}`, en: `Like I said earlier, ${lowerFirst(line.en)}` });
    } else {
      say(line);
    }
    if (!again) s.asked.push(intent);
  });
  if (content.length > 2) {
    say({ vi: `Còn mấy ý kia ${p.you} hỏi lại giùm ${p.self} nha.`, en: 'Ask me the other things again, please.' });
  }

  if (intents.includes('empathy') && !content.length) {
    say(
      pick(
        [
          L(`Cảm ơn ${p.you}… nghe ${p.you} nói vậy ${p.self} cũng đỡ lo.`, 'Thank you… hearing that makes me feel less worried.'),
          L(`Ừ, ${p.you} dễ thương quá. ${p.self.charAt(0).toUpperCase() + p.self.slice(1)} đỡ sợ rồi.`, "You're very kind. I'm less scared now."),
        ],
        seed
      )
    );
  }
  if (intents.includes('escalate')) {
    if (!s.asked.includes('escalate')) s.asked.push('escalate');
    if (!content.length) say(p.facts.escalate?.[0] ?? L('Cảm ơn.', 'Thank you.'));
  }

  // Nothing understood
  if (!partsVi.length) {
    say(
      pick(
        [
          L(`Dạ? ${p.you.charAt(0).toUpperCase() + p.you.slice(1)} hỏi lại giùm ${p.self} được hông?`, 'Pardon? Could you ask that again?'),
          L(`${capital(p.self)} chưa hiểu ý ${p.you} lắm…`, "I don't quite follow…"),
          L(`Ý ${p.you} là sao, ${p.self} nghe chưa rõ.`, "What do you mean? I didn't catch that."),
        ],
        seed
      )
    );
  }

  // Red-flag case: anxiety rises every turn until escalated
  if (p.redFlag && !s.escalated) {
    s.anxiety = Math.min(1, s.anxiety + 0.05);
    if (s.turn >= 3 && s.turn % 3 === 0) {
      feedback = L('Dấu hiệu nguy hiểm: cần báo ngay bác sĩ phụ trách!', 'Red flag: escalate to the supervising doctor now!');
    }
  }

  // Proactive patient question, like a real person (once in a while)
  const wantsToAsk = s.turn >= 3 && s.concernsUsed < p.concerns.length && (s.turn - 3) % 3 === 0 && moodOf(s) !== 'calm';
  if (wantsToAsk) {
    say(p.concerns[s.concernsUsed]);
    s.concernsUsed += 1;
  }

  return finish();

  function finish(isRepeat = false) {
    const reply: PatientReply = {
      vi: partsVi.join(' '),
      en: partsEn.join(' '),
      intents,
      emotion: emotionFor(s),
      feedback,
    };
    if (!isRepeat) s.lastReply = { vi: reply.vi, en: reply.en };
    s.lastIntent = intents[0] ?? null;
    return { state: s, reply };
  }
}

function emotionFor(s: PatientState): PatientReply['emotion'] {
  if (s.pain >= 8 && s.anxiety > 0.55) return 'severe';
  if (s.anxiety > 0.62) return 'anxious';
  if (s.pain >= 5) return 'pain';
  if (s.anxiety < 0.25) return 'warm';
  return 'neutral';
}

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}
function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Rewrites generic suggestion text ("chú", "con") to this patient's forms of address. */
function personalize(text: string, p: PatientPersona): string {
  // JS \b does not understand Vietnamese letters, so use explicit separators.
  const word = (w: string) => new RegExp(`(^|[\\s,.?!])${w}(?=$|[\\s,.?!])`, 'g');
  let out = text.replace(word('chú'), `$1${p.self}`).replace(word('Chú'), `$1${capital(p.self)}`);
  if (p.you !== 'con') {
    out = out.replace(word('con'), `$1${p.you}`).replace(word('Con'), `$1${capital(p.you)}`);
  }
  return out;
}

export interface Suggestion {
  intent: Intent;
  text: Line;
  label: Line;
  urgent: boolean;
}

/** Predicts the most useful next questions (red flags first, then OPQRST order). */
export function suggestNext(p: PatientPersona, s: PatientState, max = 4): Suggestion[] {
  const out: Suggestion[] = [];
  if (p.redFlag && !s.escalated) {
    const d = INTENT_MAP.escalate;
    out.push({ intent: 'escalate', text: { vi: personalize(d.ask.vi, p), en: d.ask.en }, label: d.label, urgent: true });
  }
  if (moodOf(s) !== 'calm' && s.empathyCount === 0 && s.turn >= 1) {
    const d = INTENT_MAP.empathy;
    out.push({ intent: 'empathy', text: { vi: personalize(d.ask.vi, p), en: d.ask.en }, label: d.label, urgent: false });
  }
  for (const id of p.checklist) {
    if (out.length >= max) break;
    if (s.asked.includes(id) || out.some((o) => o.intent === id)) continue;
    if (id === 'empathy' && s.empathyCount > 0) continue;
    const d = INTENT_MAP[id];
    out.push({ intent: id, text: { vi: personalize(d.ask.vi, p), en: d.ask.en }, label: d.label, urgent: false });
  }
  return out.slice(0, max);
}

export interface CoverageItem {
  intent: Intent;
  label: Line;
  done: boolean;
}

export function coverage(p: PatientPersona, s: PatientState): { items: CoverageItem[]; pct: number; commScore: number } {
  const items = p.checklist.map((id) => ({
    intent: id,
    label: INTENT_MAP[id].label,
    done: id === 'empathy' ? s.empathyCount > 0 : id === 'escalate' ? s.escalated : s.asked.includes(id),
  }));
  const pct = Math.round((items.filter((i) => i.done).length / Math.max(1, items.length)) * 100);
  // Communication score: empathy & open questions up; jargon & question-stacking down
  const commScore = Math.max(
    0,
    Math.min(100, 60 + s.empathyCount * 12 + Math.min(3, s.openCount) * 6 - s.jargonCount * 10 - s.multiCount * 8 + Math.round(s.trust * 10) - (p.redFlag && !s.escalated && s.turn > 4 ? 15 : 0))
  );
  return { items, pct, commScore };
}
