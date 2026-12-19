/* =====================================================================
   Clinical reasoner — offline, explainable "AI" for the encounter mode.
   1. Extracts findings (with negation) from free Vietnamese/English speech.
   2. Extracts name / age / sex and pain score from answers.
   3. Scores 18 common pain-presenting conditions with transparent
      evidence weights (log-likelihood-ratio style) → relative probability.
   4. Chooses the next most informative question (information value over
      the current differential, with red-flag priority).
   EDUCATIONAL SIMULATION ONLY — never a diagnosis.
   ===================================================================== */
import type { ClinicalSession } from '../types/clinical';
import { normalizeQuery } from './patientBrain';
import { extractBodyRegions } from './speechRegions';
import { REGION_MAP as REGION_NAMES } from '../data/anatomy';

/* ------------------------------ features ------------------------------ */

export const FEATURE_IDS = [
  'loc_rlq', 'loc_llq', 'loc_suprapubic', 'loc_periumbilical', 'loc_epigastric', 'loc_ruq', 'loc_luq',
  'loc_chest', 'loc_flank', 'loc_lowback', 'loc_head', 'sore_throat',
  'onset_sudden', 'chronic', 'char_colicky', 'char_pressure', 'char_burning', 'char_sharp', 'char_throbbing',
  'migrate_rlq', 'radiate_groin', 'radiate_arm_jaw', 'radiate_back', 'radiate_r_shoulder',
  'fever', 'nausea_vomit', 'anorexia', 'diarrhea', 'dysuria', 'urinary_freq', 'hematuria',
  'dyspnea', 'sweating', 'cough', 'sputum', 'hemoptysis', 'photophobia', 'neck_stiff', 'aura',
  'after_fatty_meal', 'after_meal', 'relief_food', 'worse_lying', 'worse_movement', 'worse_breath',
  'exertional', 'rest_relief', 'leg_swelling', 'missed_period', 'vaginal_bleeding',
  'alcohol', 'smoking', 'htn', 'diabetes', 'heavy_lifting', 'numbness_leg', 'trauma', 'dizziness', 'fatigue',
] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];
export type Findings = Partial<Record<FeatureId, boolean>>;

interface FeatureDef {
  vi: string;
  en: string;
  re: RegExp; // tested on diacritic-free lower-case text
  q?: [string, string]; // question (vi, en) — {x} = how to address the patient
  loc?: boolean;
}

export const FEATURES: Record<FeatureId, FeatureDef> = {
  loc_rlq: { vi: 'Đau hố chậu / bụng dưới phải', en: 'Right lower quadrant pain', loc: true,
    re: /((bung duoi|ha vi|ho chau|vung chau)( ben)? phai|ruot thua|right lower|\brlq\b|right iliac)/ },
  loc_llq: { vi: 'Đau bụng dưới trái', en: 'Left lower quadrant pain', loc: true,
    re: /((bung duoi|ha vi|ho chau)( ben)? trai|left lower|\bllq\b)/ },
  loc_suprapubic: { vi: 'Đau hạ vị / trên xương mu', en: 'Suprapubic pain', loc: true,
    re: /(tren xuong mu|bung duoi giua|vung bang quang|suprapubic|lower (middle|central) (abdomen|belly))/ },
  loc_periumbilical: { vi: 'Đau quanh rốn', en: 'Periumbilical pain', loc: true,
    re: /(quanh ron|\bron\b|periumbilical|around (the )?(navel|belly button))/ },
  loc_epigastric: { vi: 'Đau thượng vị', en: 'Epigastric pain', loc: true,
    re: /(thuong vi|tren ron|mo ac|bao tu|da day|epigastr|upper (middle|central)|pit of (the|my) stomach)/ },
  loc_ruq: { vi: 'Đau hạ sườn phải', en: 'Right upper quadrant pain', loc: true,
    re: /((ha|duoi) suon phai|bung tren( ben)? phai|vung gan|right upper|\bruq\b|under (my|the) right ribs)/ },
  loc_luq: { vi: 'Đau hạ sườn trái', en: 'Left upper quadrant pain', loc: true,
    re: /((ha|duoi) suon trai|bung tren( ben)? trai|left upper|\bluq\b)/ },
  loc_chest: { vi: 'Đau ngực', en: 'Chest pain', loc: true, re: /(nguc|xuong uc|chest|sternum)/ },
  loc_flank: { vi: 'Đau hông lưng / vùng thận', en: 'Flank pain', loc: true,
    re: /(hong lung|vung than|dau than|ngang than|flank|kidney|loin)/ },
  loc_lowback: { vi: 'Đau thắt lưng', en: 'Low back pain', loc: true,
    re: /(that lung|lung duoi|dau lung|moi lung|cot song|lower back|low back|back pain)/ },
  loc_head: { vi: 'Đau đầu', en: 'Headache', loc: true,
    re: /(dau dau|nhuc dau|nua dau|thai duong|cang dau|headache|migraine|my head)/ },
  sore_throat: { vi: 'Đau họng / nuốt đau', en: 'Sore throat', loc: true,
    re: /(dau hong(?! (lung|phai|trai|ben|than|suon))|rat hong|viem hong|nuot (dau|vuong)|sore throat|throat|swallow)/,
    q: ['{X} có đau họng hay nuốt đau không?', 'Do you have a sore throat or pain when swallowing?'] },

  onset_sudden: { vi: 'Khởi phát đột ngột', en: 'Sudden onset',
    re: /(dot ngot|dot nhien|bat ngo|thinh linh|tu nhien dau|sudden|all of a sudden)/,
    q: ['Cơn đau bắt đầu đột ngột hay từ từ ạ?', 'Did the pain start suddenly or gradually?'] },
  chronic: { vi: 'Kéo dài / tái đi tái lại', en: 'Chronic / recurrent',
    re: /(nhieu thang|may thang|nhieu tuan|nhieu nam|lau roi|tai di tai lai|tai phat|hay bi|thuong xuyen bi|for months|for years|recurr|on and off)/,
    q: ['Tình trạng này đã bị nhiều lần trước đây hoặc kéo dài nhiều tuần chưa ạ?', 'Has this happened before, or lasted for weeks?'] },
  char_colicky: { vi: 'Đau quặn từng cơn', en: 'Colicky pain',
    re: /(dau quan\b|\bquan (len|lai|tung|tho|ruot|bung)\b|tung con|lan song|cramp|colic|comes in waves)/,
    q: ['Đau có quặn lên từng cơn, lúc dữ dội lúc dịu không ạ?', 'Does the pain come in waves or cramps?'] },
  char_pressure: { vi: 'Đau tức, đè nặng, bóp nghẹt', en: 'Pressure / tightness',
    re: /(de nang|tuc nguc|bop nghet|that chat|nang nguc|chat nguc|\btuc\b|pressure|squeez|tightness|heavy)/,
    q: ['Cảm giác như bị đè nặng, bóp nghẹt hay thắt chặt không ạ?', 'Does it feel like pressure, squeezing or tightness?'] },
  char_burning: { vi: 'Đau nóng rát', en: 'Burning pain',
    re: /(nong rat|rat bong|bong rat|o nong|o chua|burning|heartburn)/,
    q: ['{X} có thấy nóng rát, ợ chua không?', 'Is it burning, with heartburn or acid reflux?'] },
  char_sharp: { vi: 'Đau nhói, như dao đâm', en: 'Sharp / stabbing',
    re: /(nhoi|dao dam|nhu kim|chich|sharp|stabbing)/ },
  char_throbbing: { vi: 'Đau theo nhịp mạch đập', en: 'Throbbing',
    re: /(giat giat|theo nhip|bung bung|thinh thich|throbbing|pulsat|pounding)/,
    q: ['Đau có giật giật theo nhịp mạch đập không ạ?', 'Is the pain throbbing or pounding?'] },
  migrate_rlq: { vi: 'Đau khởi đầu quanh rốn rồi khu trú hố chậu phải', en: 'Migration to RLQ',
    re: /((quanh ron|thuong vi|tren ron|giua bung).{0,40}(chuyen|lan|xuong|sang|roi|ra).{0,30}(phai|ho chau|bung duoi)|moved (down )?to the (lower )?right|started (around|near) (the|my) (navel|belly button))/,
    q: ['Lúc đầu đau quanh rốn hay vùng thượng vị, rồi sau đó mới chuyển xuống bụng dưới bên phải phải không ạ?', 'Did it start around the navel and then move to the lower right?'] },
  radiate_groin: { vi: 'Lan xuống bẹn / bộ phận sinh dục', en: 'Radiates to groin',
    re: /(xuong ben|vung ben|ra ben|toi ben|bo phan sinh duc|\bhang\b|groin|testic|genital)/,
    q: ['Cơn đau có lan xuống bẹn hoặc bộ phận sinh dục không ạ?', 'Does the pain spread down to the groin?'] },
  radiate_arm_jaw: { vi: 'Lan ra tay trái / hàm / cổ', en: 'Radiates to arm / jaw',
    re: /(tay trai|canh tay|vai trai|quai ham|\bham\b|len co|left arm|jaw|down (my|the) arm)/,
    q: ['Đau có lan ra tay trái, vai trái, lên cổ hay hàm không ạ?', 'Does it spread to your left arm, neck or jaw?'] },
  radiate_back: { vi: 'Lan / xuyên ra sau lưng', en: 'Radiates to back',
    re: /((lan|xuyen|ra|thau|toi) (ra |toi )?sau lung|xuyen ra lung|through to (my|the) back|goes to (my|the) back)/,
    q: ['Đau có xuyên ra sau lưng không ạ?', 'Does the pain go through to your back?'] },
  radiate_r_shoulder: { vi: 'Lan lên vai phải / bả vai phải', en: 'Radiates to right shoulder',
    re: /(vai phai|ba vai phai|right shoulder)/,
    q: ['Đau có lan lên vai phải hoặc bả vai phải không ạ?', 'Does it spread to your right shoulder blade?'] },

  fever: { vi: 'Sốt', en: 'Fever', re: /(\bsot\b|nong nguoi|on lanh|ret run|fever|chills|high temperature)/,
    q: ['{X} có bị sốt hay ớn lạnh không?', 'Have you had a fever or chills?'] },
  nausea_vomit: { vi: 'Buồn nôn / nôn', en: 'Nausea / vomiting', re: /(buon non|non oi|oi mua|\bnon\b|nausea|vomit|throw(ing)? up)/,
    q: ['{X} có buồn nôn hay bị nôn không?', 'Any nausea or vomiting?'] },
  anorexia: { vi: 'Chán ăn', en: 'Loss of appetite', re: /(chan an|khong muon an|bieng an|an khong ngon|khong them an|loss of appetite|no appetite|not hungry)/,
    q: ['Mấy hôm nay {x} ăn uống thế nào, có chán ăn không?', 'Have you lost your appetite?'] },
  diarrhea: { vi: 'Tiêu chảy', en: 'Diarrhoea', re: /(tieu chay|di ngoai nhieu|di cau long|phan long|di tieu chay|diarrh|loose stool|watery stool)/,
    q: ['{X} có bị tiêu chảy, đi ngoài phân lỏng không?', 'Any diarrhoea or loose stools?'] },
  dysuria: { vi: 'Tiểu buốt / tiểu rát', en: 'Painful urination', re: /(tieu buot|tieu rat|tieu dau|tieu gat|dau khi (di )?tieu|\bbuot\b|burn.{0,10}urin|pain(ful)? (when|on) (i )?urinat|dysuria)/,
    q: ['Khi đi tiểu {x} có thấy buốt, rát hay đau không?', 'Does it burn or hurt when you pass urine?'] },
  urinary_freq: { vi: 'Tiểu nhiều lần / tiểu gấp', en: 'Urinary frequency', re: /(tieu nhieu lan|tieu lat nhat|mac tieu lien tuc|di tieu nhieu|tieu gap|frequen|urgency)/,
    q: ['{X} có phải đi tiểu nhiều lần, lắt nhắt không?', 'Are you passing urine more often or urgently?'] },
  hematuria: { vi: 'Tiểu máu', en: 'Blood in urine', re: /(tieu (ra )?mau|nuoc tieu (do|hong|co mau|mau)|blood in (the |my )?urine|hematuria|pink urine)/,
    q: ['Nước tiểu có màu hồng, đỏ hay có máu không ạ?', 'Have you seen blood in your urine?'] },
  dyspnea: { vi: 'Khó thở', en: 'Shortness of breath', re: /(kho tho|hut hoi|tho gap|ngop tho|tho doc|short(ness)? of breath|breathless|can'?t breathe|dyspn)/,
    q: ['{X} có thấy khó thở, hụt hơi không?', 'Are you short of breath?'] },
  sweating: { vi: 'Vã mồ hôi', en: 'Sweating', re: /(va mo hoi|ra mo hoi|do mo hoi|mo hoi lanh|sweat)/,
    q: ['Lúc đau {x} có vã mồ hôi lạnh không?', 'Did you break out in a cold sweat?'] },
  cough: { vi: 'Ho', en: 'Cough', re: /(\bho\b|ho khan|ho dam|ho nhieu|cough)/,
    q: ['{X} có ho không?', 'Do you have a cough?'] },
  sputum: { vi: 'Ho có đàm', en: 'Productive cough', re: /(ho (ra |co )?dam|khac dam|dam (vang|xanh|dac)|phlegm|sputum)/,
    q: ['Ho có khạc đàm không, đàm màu gì ạ?', 'Are you coughing up phlegm?'] },
  hemoptysis: { vi: 'Ho ra máu', en: 'Coughing blood', re: /(ho ra mau|khac ra mau|cough(ing)? (up )?blood|hemopty)/,
    q: ['{X} có ho ra máu không?', 'Have you coughed up any blood?'] },
  photophobia: { vi: 'Sợ ánh sáng', en: 'Photophobia', re: /(so anh sang|choi mat|so sang|kho chiu (voi|khi) anh sang|sensitive to light|light hurts|photophob)/,
    q: ['Khi đau đầu, {x} có thấy chói mắt, sợ ánh sáng không?', 'Does light bother your eyes?'] },
  neck_stiff: { vi: 'Cứng gáy', en: 'Neck stiffness', re: /(cung co|cung gay|co cung|khong cui (duoc|dau)|stiff neck|neck (is )?stiff)/,
    q: ['{X} có thấy cứng gáy, cúi đầu xuống khó không?', 'Is your neck stiff when you bend it forward?'] },
  aura: { vi: 'Tiền triệu (nhìn thấy chớp sáng)', en: 'Aura', re: /(chop sang|tia sang|dom sang|nhin thay (dom|tia|chop)|aura|zigzag|flashing lights)/,
    q: ['Trước khi đau đầu {x} có thấy chớp sáng hay đốm sáng trước mắt không?', 'Do you see flashing lights before the headache?'] },
  after_fatty_meal: { vi: 'Đau sau bữa ăn nhiều dầu mỡ', en: 'After fatty meal', re: /(an (do |nhieu )?(mo|chien|beo|dau mo)|sau (bua )?an (do )?(beo|mo|chien)|fatty|greasy|fried food)/,
    q: ['Cơn đau có xuất hiện sau khi ăn đồ nhiều dầu mỡ không ạ?', 'Does it come on after fatty or fried food?'] },
  after_meal: { vi: 'Liên quan bữa ăn', en: 'Related to meals', re: /(sau (khi )?an|an xong|an vao (la|thi)? ?(dau|dau hon)|after (eating|meals?)|when i eat)/,
    q: ['Đau có liên quan đến bữa ăn không, ví dụ đau khi đói hay sau khi ăn?', 'Is the pain related to meals?'] },
  relief_food: { vi: 'Đỡ khi ăn / dùng thuốc dạ dày', en: 'Relieved by food / antacid', re: /(an (vao )?(thi |la )?(do|bot) (dau)?|uong sua (thi )?do|thuoc da day (thi )?do|antacid|eating helps|better after eating)/ },
  worse_lying: { vi: 'Tăng khi nằm', en: 'Worse lying down', re: /(nam xuong (thi |la )?(dau|tang|nang)|khi nam (thi )?(dau|tang)|lying down|lie down)/,
    q: ['Khi nằm xuống thì đau có tăng lên không ạ?', 'Is it worse when you lie down?'] },
  worse_movement: { vi: 'Tăng khi vận động / xóc', en: 'Worse with movement', re: /(cu dong|di lai|van dong|xoay nguoi|xe xoc|nhuc khi di|movement|moving|walking|bump)/,
    q: ['Khi đi lại, cử động hay xe xóc thì đau có tăng không ạ?', 'Is it worse when you move or walk?'] },
  worse_breath: { vi: 'Tăng khi hít sâu / ho', en: 'Worse on deep breath', re: /(hit sau|hit vao|tho manh|ho (thi|la) dau|deep breath|breathe in|pleuritic)/,
    q: ['Khi hít thở sâu hoặc ho thì đau có tăng không ạ?', 'Is it worse when you breathe in deeply?'] },
  exertional: { vi: 'Xuất hiện khi gắng sức', en: 'On exertion', re: /(gang suc|leo (cau thang|doc)|di bo nhanh|lam viec nang|exert|climb|stairs|uphill)/,
    q: ['Đau có xuất hiện khi gắng sức như leo cầu thang, đi nhanh không ạ?', 'Does it come on with exertion, like climbing stairs?'] },
  rest_relief: { vi: 'Đỡ khi nghỉ', en: 'Relieved by rest', re: /(nghi (ngoi )?(thi |la )?(do|bot|het)|nam nghi (thi )?(do|bot)|rest(ing)? (helps|relieves)|better (with|after) rest)/,
    q: ['Khi nghỉ ngơi thì đau có đỡ không ạ?', 'Does resting make it better?'] },
  leg_swelling: { vi: 'Sưng / đau bắp chân', en: 'Leg swelling', re: /(phu chan|sung (bap )?chan|chan (bi )?sung|cang chan sung|leg swell|swollen (leg|calf))/,
    q: ['{X} có bị sưng hay đau một bên bắp chân không?', 'Is one of your legs or calves swollen?'] },
  missed_period: { vi: 'Trễ kinh / có thể có thai', en: 'Missed period', re: /(tre kinh|chua co kinh|mat kinh|tre (ky )?kinh|co thai|co bau|missed (my )?period|period is late|pregnan)/,
    q: ['Kỳ kinh gần nhất của {x} là khi nào, có bị trễ kinh không ạ?', 'When was your last period — is it late?'] },
  vaginal_bleeding: { vi: 'Ra huyết âm đạo bất thường', en: 'Vaginal bleeding', re: /(ra huyet|(chay|ra) mau (am dao|vung kin)|vaginal bleed|spotting)/,
    q: ['{X} có ra huyết âm đạo bất thường không?', 'Any unusual vaginal bleeding?'] },
  alcohol: { vi: 'Uống rượu bia nhiều', en: 'Alcohol use', re: /(uong ruou|uong bia|nhau nhet|di nhau|ruou bia|drink(ing)? (alcohol|beer)|alcohol)/,
    q: ['{X} có hay uống rượu bia không, gần đây có uống nhiều không?', 'Do you drink alcohol, especially recently?'] },
  smoking: { vi: 'Hút thuốc lá', en: 'Smoker', re: /(hut thuoc|thuoc la|smok|cigarette)/,
    q: ['{X} có hút thuốc lá không?', 'Do you smoke?'] },
  htn: { vi: 'Tăng huyết áp', en: 'Hypertension', re: /(huyet ap cao|cao huyet ap|tang huyet ap|hypertens|high blood pressure)/,
    q: ['{X} có bệnh huyết áp cao không?', 'Do you have high blood pressure?'] },
  diabetes: { vi: 'Đái tháo đường', en: 'Diabetes', re: /(tieu duong|dai thao duong|duong huyet cao|diabet|high (blood )?sugar)/,
    q: ['{X} có bị tiểu đường không?', 'Do you have diabetes?'] },
  heavy_lifting: { vi: 'Sau mang vác nặng', en: 'After heavy lifting', re: /(khieng|be vac|mang vac|vat nang|cui xuong nhac|lift(ing|ed)?|carr(y|ied|ying) heavy)/,
    q: ['Trước khi đau, {x} có mang vác vật nặng hay cúi người sai tư thế không?', 'Did you lift something heavy before it started?'] },
  numbness_leg: { vi: 'Tê / lan xuống chân', en: 'Numbness down leg', re: /(te chan|te bi|lan xuong chan|te (dui|mong)|numb|tingling|down (my|the) leg|sciatica)/,
    q: ['Đau có lan xuống chân hoặc làm tê chân không ạ?', 'Does it shoot down your leg or cause numbness?'] },
  trauma: { vi: 'Có chấn thương', en: 'Trauma', re: /(te nga|bi nga|nga xe|va cham|tai nan|chan thuong|fell|injur|accident)/ },
  dizziness: { vi: 'Chóng mặt / choáng', en: 'Dizziness', re: /(chong mat|hoa mat|choang|xay xam|dizz|lightheaded|faint)/,
    q: ['{X} có chóng mặt, choáng váng hay muốn xỉu không?', 'Do you feel dizzy or faint?'] },
  fatigue: { vi: 'Mệt mỏi', en: 'Fatigue', re: /(met moi|met lu|uong nguoi|kiet suc|tired|fatigue|exhaust)/ },
};

/* ------------------------------ diseases ------------------------------ */

export interface Demographics {
  name: string;
  age: number | null;
  sex: 'male' | 'female' | null;
  /** how each field was obtained — shown as a badge in the UI */
  source: { name?: 'speech' | 'manual'; age?: 'speech' | 'manual'; sex?: 'speech' | 'manual' | 'inferred' | 'model' };
}

interface DiseaseDef {
  id: string;
  vi: string;
  en: string;
  icd: string;
  prior: number;
  redFlag?: boolean;
  locs: FeatureId[];
  w: Partial<Record<FeatureId | 'severe_pain', number>>;
  adjust?: (d: Demographics) => number; // -Infinity excludes
  workupVi: string;
  workupEn: string;
}

const LOC_IDS = FEATURE_IDS.filter((f) => FEATURES[f].loc);

export const DISEASES: DiseaseDef[] = [
  {
    id: 'appendicitis', vi: 'Viêm ruột thừa cấp', en: 'Acute appendicitis', icd: 'K35', prior: 0, redFlag: true,
    locs: ['loc_rlq', 'loc_periumbilical'],
    w: { loc_rlq: 3, loc_periumbilical: 1, migrate_rlq: 3, anorexia: 1.5, fever: 1, nausea_vomit: 1, worse_movement: 1.2, severe_pain: 0.4, diarrhea: -0.8, chronic: -2, dysuria: -1 },
    adjust: (d) => (d.age !== null && d.age >= 8 && d.age <= 40 ? 0.5 : 0),
    workupVi: 'Khám điểm McBurney, Blumberg, Rovsing; công thức máu, CRP; siêu âm bụng hoặc CT; hội chẩn ngoại khoa.',
    workupEn: 'McBurney, Blumberg, Rovsing signs; FBC, CRP; abdominal ultrasound or CT; surgical review.',
  },
  {
    id: 'renal_colic', vi: 'Cơn đau quặn thận (sỏi niệu)', en: 'Renal colic (urolithiasis)', icd: 'N23', prior: 0,
    locs: ['loc_flank', 'loc_lowback', 'loc_rlq', 'loc_llq'],
    w: { loc_flank: 3, char_colicky: 2, radiate_groin: 3, hematuria: 2.2, nausea_vomit: 0.6, onset_sudden: 1, severe_pain: 1, fever: -0.8, worse_movement: -0.8 },
    adjust: (d) => (d.sex === 'male' ? 0.3 : 0),
    workupVi: 'Tổng phân tích nước tiểu, creatinin; siêu âm hệ tiết niệu hoặc CT không cản quang; giảm đau NSAID.',
    workupEn: 'Urinalysis, creatinine; renal ultrasound or non-contrast CT KUB; NSAID analgesia.',
  },
  {
    id: 'pyelonephritis', vi: 'Viêm thận bể thận cấp', en: 'Acute pyelonephritis', icd: 'N10', prior: -0.3, redFlag: true,
    locs: ['loc_flank', 'loc_lowback', 'loc_suprapubic'],
    w: { loc_flank: 2.2, fever: 2.5, dysuria: 1.8, urinary_freq: 1.2, nausea_vomit: 0.8, fatigue: 0.4 },
    adjust: (d) => (d.sex === 'female' ? 0.6 : 0),
    workupVi: 'Rung thận; tổng phân tích và cấy nước tiểu, công thức máu, CRP, creatinin; siêu âm thận.',
    workupEn: 'CVA tenderness; urinalysis and culture, FBC, CRP, creatinine; renal ultrasound.',
  },
  {
    id: 'cystitis', vi: 'Nhiễm khuẩn tiết niệu dưới (viêm bàng quang)', en: 'Lower UTI (cystitis)', icd: 'N30', prior: 0,
    locs: ['loc_suprapubic'],
    w: { loc_suprapubic: 2.5, dysuria: 3, urinary_freq: 2.2, hematuria: 0.6, fever: -1, loc_flank: -0.8 },
    adjust: (d) => (d.sex === 'female' ? 1 : -0.6),
    workupVi: 'Tổng phân tích nước tiểu (nitrit, bạch cầu), cấy nước tiểu nếu cần.',
    workupEn: 'Urine dipstick (nitrite, leucocytes), urine culture if indicated.',
  },
  {
    id: 'acs', vi: 'Hội chứng vành cấp', en: 'Acute coronary syndrome', icd: 'I20–I24', prior: 0, redFlag: true,
    locs: ['loc_chest', 'loc_epigastric'],
    w: { loc_chest: 2.5, char_pressure: 2.5, radiate_arm_jaw: 3, sweating: 2, dyspnea: 1, exertional: 1.6, rest_relief: 0.6, nausea_vomit: 0.5, htn: 0.8, diabetes: 0.8, smoking: 0.8, worse_breath: -1.5, char_sharp: -1, worse_movement: -1, fever: -0.8, cough: -0.8 },
    adjust: (d) => (d.age === null ? 0 : d.age >= 55 ? 1.2 : d.age >= 40 ? 0.6 : d.age < 30 ? -1.5 : 0) + (d.sex === 'male' ? 0.3 : 0),
    workupVi: 'ĐIỆN TÂM ĐỒ 12 chuyển đạo trong 10 phút, troponin; SpO₂, huyết áp; báo bác sĩ/cấp cứu ngay.',
    workupEn: '12-lead ECG within 10 min, troponin; SpO₂, BP; escalate to senior/emergency now.',
  },
  {
    id: 'pe', vi: 'Thuyên tắc phổi', en: 'Pulmonary embolism', icd: 'I26', prior: -1, redFlag: true,
    locs: ['loc_chest'],
    w: { dyspnea: 2.6, loc_chest: 1, worse_breath: 1.6, leg_swelling: 2.2, hemoptysis: 2, onset_sudden: 1.2, dizziness: 0.6, char_sharp: 0.5 },
    workupVi: 'Thang điểm Wells, SpO₂, D-dimer; CT mạch phổi; báo cấp cứu nếu SpO₂ thấp.',
    workupEn: 'Wells score, SpO₂, D-dimer; CT pulmonary angiography; escalate if hypoxic.',
  },
  {
    id: 'pneumonia', vi: 'Viêm phổi', en: 'Pneumonia', icd: 'J18', prior: -0.2, redFlag: false,
    locs: ['loc_chest'],
    w: { cough: 2.5, fever: 2, sputum: 2, worse_breath: 1, dyspnea: 1, fatigue: 0.4, char_pressure: -0.5 },
    workupVi: 'Nghe phổi, SpO₂, nhịp thở; X-quang ngực, công thức máu, CRP; thang điểm CURB-65.',
    workupEn: 'Chest auscultation, SpO₂, RR; chest X-ray, FBC, CRP; CURB-65.',
  },
  {
    id: 'chest_wall', vi: 'Đau thành ngực / viêm sụn sườn', en: 'Chest wall pain / costochondritis', icd: 'M94.0', prior: -0.3,
    locs: ['loc_chest'],
    w: { loc_chest: 1.5, char_sharp: 1, worse_movement: 1.6, worse_breath: 0.6, trauma: 1.5, heavy_lifting: 0.8, sweating: -1.2, radiate_arm_jaw: -1, dyspnea: -0.6 },
    workupVi: 'Ấn đau khu trú thành ngực; vẫn cần ĐTĐ để loại trừ nguyên nhân tim.',
    workupEn: 'Reproducible chest wall tenderness; still obtain an ECG to exclude cardiac cause.',
  },
  {
    id: 'gerd_pud', vi: 'Viêm dạ dày / loét dạ dày tá tràng / trào ngược', en: 'Gastritis / peptic ulcer / GERD', icd: 'K21, K25–K29', prior: 0.2,
    locs: ['loc_epigastric', 'loc_chest'],
    w: { loc_epigastric: 2.5, char_burning: 2.5, after_meal: 1.4, relief_food: 1.4, worse_lying: 1, chronic: 1, nausea_vomit: 0.4, fever: -1.2, radiate_back: -0.3 },
    workupVi: 'Khai thác thuốc NSAID, rượu; test H. pylori; nội soi dạ dày nếu có dấu hiệu báo động.',
    workupEn: 'Ask about NSAIDs, alcohol; H. pylori test; endoscopy if alarm features.',
  },
  {
    id: 'cholecystitis', vi: 'Viêm túi mật cấp / cơn đau quặn mật', en: 'Acute cholecystitis / biliary colic', icd: 'K80–K81', prior: 0,
    redFlag: false,
    locs: ['loc_ruq', 'loc_epigastric'],
    w: { loc_ruq: 3, after_fatty_meal: 2.5, radiate_r_shoulder: 1.8, fever: 1.4, nausea_vomit: 1, char_colicky: 0.6, severe_pain: 0.4 },
    adjust: (d) => (d.sex === 'female' ? 0.5 : 0) + (d.age !== null && d.age >= 40 ? 0.3 : 0),
    workupVi: 'Dấu Murphy; công thức máu, men gan, bilirubin; siêu âm gan mật.',
    workupEn: "Murphy's sign; FBC, LFTs, bilirubin; RUQ ultrasound.",
  },
  {
    id: 'pancreatitis', vi: 'Viêm tụy cấp', en: 'Acute pancreatitis', icd: 'K85', prior: -0.6, redFlag: true,
    locs: ['loc_epigastric', 'loc_luq', 'loc_periumbilical'],
    w: { loc_epigastric: 2, radiate_back: 2.6, alcohol: 2.5, nausea_vomit: 1.5, severe_pain: 1, after_fatty_meal: 0.6, fever: 0.4, char_burning: -0.8 },
    workupVi: 'Lipase/amylase máu, công thức máu, men gan, triglycerid; siêu âm/CT bụng.',
    workupEn: 'Serum lipase/amylase, FBC, LFTs, triglycerides; ultrasound/CT abdomen.',
  },
  {
    id: 'gastroenteritis', vi: 'Viêm dạ dày ruột cấp', en: 'Acute gastroenteritis', icd: 'A09', prior: 0.2,
    locs: ['loc_periumbilical', 'loc_epigastric', 'loc_llq', 'loc_rlq', 'loc_suprapubic'],
    w: { diarrhea: 3, nausea_vomit: 1.5, char_colicky: 1, loc_periumbilical: 0.8, fever: 0.6, migrate_rlq: -1.5 },
    workupVi: 'Đánh giá mất nước (mạch, huyết áp, nếp véo da); bù dịch đường uống; điện giải nếu nặng.',
    workupEn: 'Assess dehydration (HR, BP, skin turgor); oral rehydration; electrolytes if severe.',
  },
  {
    id: 'ectopic', vi: 'Thai ngoài tử cung', en: 'Ectopic pregnancy', icd: 'O00', prior: -0.8, redFlag: true,
    locs: ['loc_rlq', 'loc_llq', 'loc_suprapubic'],
    w: { missed_period: 3.2, vaginal_bleeding: 2.5, loc_rlq: 1, loc_llq: 1, loc_suprapubic: 1, dizziness: 1, onset_sudden: 0.6 },
    adjust: (d) => (d.sex === 'male' ? -Infinity : d.age !== null && (d.age < 12 || d.age > 55) ? -Infinity : 0),
    workupVi: 'Thử thai (β-hCG) NGAY; mạch, huyết áp; siêu âm đầu dò âm đạo; báo sản khoa.',
    workupEn: 'Urgent β-hCG; HR, BP; transvaginal ultrasound; obstetric review.',
  },
  {
    id: 'mech_lbp', vi: 'Đau thắt lưng cơ học (± thoát vị đĩa đệm)', en: 'Mechanical low back pain (± disc)', icd: 'M54.5', prior: 0.2,
    locs: ['loc_lowback'],
    w: { loc_lowback: 3, heavy_lifting: 2, worse_movement: 1.5, rest_relief: 1, numbness_leg: 0.8, chronic: 0.4, fever: -2, hematuria: -1.5, char_colicky: -1 },
    workupVi: 'Khám thần kinh chi dưới, Lasègue; hỏi dấu hiệu báo động (yếu chân, rối loạn cơ vòng).',
    workupEn: 'Lower-limb neuro exam, straight-leg raise; ask red flags (weakness, sphincter change).',
  },
  {
    id: 'migraine', vi: 'Đau nửa đầu (migraine)', en: 'Migraine', icd: 'G43', prior: 0,
    locs: ['loc_head'],
    w: { loc_head: 2.5, char_throbbing: 2, photophobia: 2, nausea_vomit: 1, aura: 2, chronic: 1, worse_movement: 0.5, fever: -1.5, neck_stiff: -1.5 },
    adjust: (d) => (d.sex === 'female' ? 0.5 : 0),
    workupVi: 'Khám thần kinh; nhật ký đau đầu; hỏi dấu hiệu báo động (SNOOP).',
    workupEn: 'Neuro exam; headache diary; screen red flags (SNOOP).',
  },
  {
    id: 'tension_headache', vi: 'Đau đầu do căng thẳng', en: 'Tension-type headache', icd: 'G44.2', prior: 0.2,
    locs: ['loc_head'],
    w: { loc_head: 2.5, char_pressure: 1.5, chronic: 1, fatigue: 0.6, photophobia: -0.6, nausea_vomit: -0.8, severe_pain: -1, fever: -1.5 },
    workupVi: 'Khám thần kinh bình thường; tư vấn giấc ngủ, căng thẳng, tư thế.',
    workupEn: 'Normal neuro exam; advise sleep, stress, posture.',
  },
  {
    id: 'meningitis', vi: 'Viêm màng não', en: 'Meningitis', icd: 'G03', prior: -1.6, redFlag: true,
    locs: ['loc_head'],
    w: { loc_head: 1.5, fever: 2.5, neck_stiff: 3.5, photophobia: 1, nausea_vomit: 0.8, severe_pain: 0.5, chronic: -2 },
    workupVi: 'Dấu màng não (Kernig, Brudzinski), ý thức; cấy máu; báo cấp cứu ngay.',
    workupEn: 'Meningism (Kernig, Brudzinski), consciousness; blood cultures; emergency escalation.',
  },
  {
    id: 'pharyngitis', vi: 'Viêm họng cấp', en: 'Acute pharyngitis', icd: 'J02', prior: 0,
    locs: ['sore_throat'],
    w: { sore_throat: 3.5, fever: 1, cough: 0.3, fatigue: 0.4 },
    workupVi: 'Khám họng, hạch cổ; thang điểm Centor/McIsaac.',
    workupEn: 'Throat and neck node exam; Centor/McIsaac score.',
  },
];

const OTHER_SCORE = 2.2; // "insufficient data / other cause" competitor

/* ------------------------------ text parsing ------------------------------ */

const NEG_RE = /\b(khong|ko|hong|chua|chang|het|no|not|never|without|deny|denies|dont|don't)\b/;

export function extractFindings(text: string): Findings {
  const out: Findings = {};
  const norm = normalizeQuery(text);
  const clauses = norm.split(/[,.;!?]|\bnhung\b|\bbut\b|\bvoi lai\b/);
  for (const clause of clauses) {
    for (const id of FEATURE_IDS) {
      const m = FEATURES[id].re.exec(clause);
      if (!m) continue;
      const before = clause.slice(0, m.index).trim().split(/\s+/).slice(-4).join(' ');
      const negated = NEG_RE.test(before);
      // A later positive mention wins over an earlier negative one.
      if (negated) {
        if (out[id] !== true) out[id] = false;
      } else out[id] = true;
    }
  }
  // "dau lung" also matches flank phrases — keep the more specific one
  if (out.loc_flank && out.loc_lowback && !/that lung|lung duoi|cot song/.test(norm)) delete out.loc_lowback;
  return out;
}

export type YesNo = true | false | 'unknown' | null;

export function parseYesNo(text: string): YesNo {
  const n = normalizeQuery(text).replace(/[,.!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return null;
  if (/(khong|chua|hong) (biet|ro|nho|chac|de y)|not sure|don'?t know|no idea|khong ro lam/.test(n)) return 'unknown';
  const lead = n.split(' ').slice(0, 5).join(' ');
  if (/^(well |oh |um )?(i )?(do ?n'?t|do not|have ?n'?t|have not|am not|i'?m not|did ?n'?t|did not|not really|no)\b/.test(lead)) return false;
  if (/^((da|vang|thua|u|uh|a|ah|bac|chau|con|em|toi)\s)*(khong|ko|hong|chua|chang|no|nope|never|khong co|hong co)\b/.test(lead)) return false;
  if (/^((da|vang|thua|u|uh|a|ah|bac|chau|con|em|toi)\s)*(co|bi|dung|phai|yes|yeah|yep|roi|hay|thinh thoang|thuong|nhieu|it)\b/.test(lead)) return true;
  if (/^(da|vang|u|uh|ok|okay|yes)( a)?$/.test(n)) return true;
  if (/^(well |oh |um )?(i )?(do|have|am|did|sure|right|correct|that'?s right|it does|a little|sometimes|yes)\b/.test(lead)) return true;
  return null;
}

const VI_UNITS: Record<string, number> = { khong: 0, mot: 1, mo: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };

/** Parses digits or spoken Vietnamese numbers ("bốn mươi lăm" → 45). */
export function parseNumber(text: string): number | null {
  const d = /(\d{1,3})/.exec(text);
  if (d) return Number(d[1]);
  const toks = normalizeQuery(text).replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  let value: number | null = null;
  let i = 0;
  while (i < toks.length) {
    const t = toks[i];
    if (t === 'muoi') {
      // "mười" alone = 10 (+ following unit)
      value = (value ?? 0) + 10;
      const nx = toks[i + 1];
      if (nx && VI_UNITS[nx] !== undefined && nx !== 'khong') {
        value += VI_UNITS[nx];
        i += 1;
      }
      i += 1;
      continue;
    }
    if (VI_UNITS[t] !== undefined) {
      const nx = toks[i + 1];
      if (nx === 'muoi' || nx === 'chuc') {
        let v = VI_UNITS[t] * 10;
        const after = toks[i + 2];
        if (after && VI_UNITS[after] !== undefined && after !== 'khong') {
          v += VI_UNITS[after];
          i += 1;
        }
        value = (value ?? 0) + v;
        i += 2;
        continue;
      }
      if (nx === 'tram') {
        value = (value ?? 0) + VI_UNITS[t] * 100;
        i += 2;
        continue;
      }
      if (value === null) {
        // a bare unit; ignore "nam" (year/male) & "tu" when not clearly numeric
        if (t !== 'nam' && t !== 'tu' && t !== 'mo' && t !== 'ba') return VI_UNITS[t];
        if (t === 'ba' && toks.length <= 3) return 3;
      }
    }
    i += 1;
  }
  return value;
}

export function parseNrs(text: string): number | null {
  const frac = /(\d{1,2})\s*(\/|tren|trên|out of)\s*10/.exec(normalizeQuery(text));
  if (frac) return Math.min(10, Number(frac[1]));
  const n = parseNumber(text);
  return n !== null && n >= 0 && n <= 10 ? n : null;
}

const NAME_STOP = new Set(['a', 'ạ', 'nhe', 'nhé', 'nam', 'năm', 'nay', 'tuoi', 'tuổi', 'o', 'ở', 'va', 'và', 'la', 'là', 'dạ', 'vâng']);

function titleCase(w: string): string {
  return w.charAt(0).toLocaleUpperCase('vi') + w.slice(1).toLocaleLowerCase('vi');
}

/** Name from an answer such as "Dạ tôi tên là Nguyễn Văn An ạ". */
export function parseName(raw: string, asking: boolean): string | null {
  let s = raw.replace(/[.,!?;:"“”]/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /(?:tên(?: của)?(?: tôi| em| con| cháu| mình| bác| chú| cô)?(?: là)?|my name is|i am|i'm|name's)\s+(.+)/iu.exec(s);
  if (m) s = m[1];
  else if (!asking) return null;
  s = s.replace(/^(dạ|vâng|thưa|tôi|em|con|cháu|mình|là)\s+/giu, '').replace(/^(dạ|vâng|thưa|tôi|em|con|cháu|mình|là)\s+/giu, '');
  const words: string[] = [];
  for (const w of s.split(' ')) {
    if (!w || NAME_STOP.has(w.toLocaleLowerCase('vi')) || /\d/.test(w)) break;
    if (!/^[\p{L}]+$/u.test(w)) break;
    words.push(titleCase(w));
    if (words.length === 4) break;
  }
  return words.length ? words.join(' ') : null;
}

export function inferSexFromName(name: string): 'male' | 'female' | null {
  const n = normalizeQuery(name);
  if (/\bthi\b/.test(n)) return 'female';
  if (/\bvan\b/.test(n)) return 'male';
  return null;
}

export function parseSex(raw: string, asking: boolean): 'male' | 'female' | null {
  const n = normalizeQuery(raw);
  if (/(phu nu|dan ba|con gai|gioi tinh nu|\bfemale\b|\bwoman\b|\bnu\b)/.test(n)) return 'female';
  if (/(dan ong|con trai|gioi tinh nam|\bmale\b|\bman\b)/.test(n)) return 'male';
  if (asking && /\bnam\b/.test(n)) return 'male';
  return null;
}

export function parseAge(raw: string, asking: boolean): number | null {
  const n = normalizeQuery(raw);
  const m = /(\d{1,3})\s*(tuoi|years?|yo\b)/.exec(n);
  let age: number | null = m ? Number(m[1]) : null;
  if (age === null && (asking || /tuoi/.test(n))) {
    const birth = /(?:sinh nam|nam sinh|born in)\s*(19\d\d|20\d\d)/.exec(n);
    if (birth) age = new Date().getFullYear() - Number(birth[1]);
    else age = parseNumber(n.replace(/tuoi.*/, ''));
  }
  return age !== null && age > 0 && age < 115 ? age : null;
}

/* ------------------------------ encounter state ------------------------------ */

export interface QAItem {
  key: string;
  q: string;
  a: string;
  t: number; // seconds since recording start
}

export interface EncounterState {
  demo: Demographics;
  findings: Findings;
  nrs: number | null;
  onsetText: string;
  chiefText: string;
  asked: string[];
  qa: QAItem[];
  /** 3D region IDs the patient said (or pointed to) hurt */
  regions: string[];
  /** pain spreading from → to (region IDs) */
  radiation: Array<{ from: string; to: string }>;
}

export function emptyEncounter(): EncounterState {
  return {
    demo: { name: '', age: null, sex: null, source: {} },
    findings: {},
    nrs: null,
    onsetText: '',
    chiefText: '',
    asked: [],
    qa: [],
    regions: [],
    radiation: [],
  };
}

const REGION_TO_FEATURE: Record<string, FeatureId> = {
  r_lower_abd: 'loc_rlq', l_lower_abd: 'loc_llq', lower_abd: 'loc_suprapubic', umbilical: 'loc_periumbilical',
  epigastrium: 'loc_epigastric', r_upper_abd: 'loc_ruq', l_upper_abd: 'loc_luq', chest: 'loc_chest', r_chest: 'loc_chest',
  l_chest: 'loc_chest', r_flank: 'loc_flank', l_flank: 'loc_flank', lower_back: 'loc_lowback', head: 'loc_head',
};
const SYMPTOM_TO_FEATURE: Record<string, FeatureId> = {
  headache: 'loc_head', chest_pain: 'loc_chest', dyspnea: 'dyspnea', fever: 'fever', nausea: 'nausea_vomit',
  dizziness: 'dizziness', cough: 'cough', sore_throat: 'sore_throat', back_pain: 'loc_lowback', fatigue: 'fatigue',
};
const QUALITY_TO_FEATURE: Record<string, FeatureId> = {
  cramping: 'char_colicky', pressure: 'char_pressure', burning: 'char_burning', sharp: 'char_sharp', throbbing: 'char_throbbing',
};

/** Merges what the student already captured on the 3D body / symptom cards. */
export function findingsFromSession(session: ClinicalSession): { findings: Findings; nrs: number | null } {
  const f: Findings = {};
  session.markers.forEach((m) => {
    const id = REGION_TO_FEATURE[m.regionId];
    if (id) f[id] = true;
  });
  session.symptoms.forEach((s) => {
    const id = SYMPTOM_TO_FEATURE[s];
    if (id) f[id] = true;
  });
  const q = QUALITY_TO_FEATURE[session.pain.quality];
  if (q) f[q] = true;
  if (session.pain.onset === 'now') f.onset_sudden = true;
  if (session.pain.onset === 'weeks' || session.pain.onset === 'months') f.chronic = true;
  if (session.pain.duration === 'intermittent') f.char_colicky = f.char_colicky ?? true;
  const agg = session.pain.aggravating;
  if (agg.includes('movement')) f.worse_movement = true;
  if (agg.includes('deep_breath')) f.worse_breath = true;
  if (agg.includes('eating')) f.after_meal = true;
  if (agg.includes('lying')) f.worse_lying = true;
  const rel = session.pain.relieving;
  if (rel.includes('rest')) f.rest_relief = true;
  if (rel.includes('eating')) f.relief_food = true;
  const sev = session.pain.severity;
  return { findings: f, nrs: sev.status === 'value' ? sev.value : null };
}

/* ------------------------------ scoring ------------------------------ */

export interface Evidence {
  feature: FeatureId | 'severe_pain' | 'demographics';
  label: string;
  weight: number;
}

export interface RankedDx {
  id: string;
  vi: string;
  en: string;
  icd: string;
  redFlag: boolean;
  p: number;
  score: number;
  support: Evidence[];
  against: Evidence[];
  missing: FeatureId[];
  workupVi: string;
  workupEn: string;
}

export interface Ranking {
  list: RankedDx[];
  otherP: number;
  known: number;
  confidence: 'low' | 'moderate' | 'high';
}

export function rankDiseases(st: EncounterState, lang: 'vi' | 'en' = 'vi'): Ranking {
  const f = st.findings;
  const knownLocs = LOC_IDS.filter((id) => f[id] === true);
  const severe = st.nrs !== null && st.nrs >= 7;
  const raw: RankedDx[] = [];
  for (const d of DISEASES) {
    const adj = d.adjust ? d.adjust(st.demo) : 0;
    if (adj === -Infinity) continue;
    let score = d.prior + adj;
    const support: Evidence[] = [];
    const against: Evidence[] = [];
    const missing: FeatureId[] = [];
    if (adj > 0.25) support.push({ feature: 'demographics', label: lang === 'vi' ? 'Tuổi / giới phù hợp' : 'Age / sex fit', weight: adj });
    if (adj < -0.25) against.push({ feature: 'demographics', label: lang === 'vi' ? 'Tuổi / giới ít phù hợp' : 'Age / sex less typical', weight: adj });
    for (const [key, w] of Object.entries(d.w) as Array<[FeatureId | 'severe_pain', number]>) {
      if (key === 'severe_pain') {
        if (severe) {
          score += w;
          (w > 0 ? support : against).push({ feature: key, label: lang === 'vi' ? `Đau nặng (NRS ${st.nrs}/10)` : `Severe pain (NRS ${st.nrs}/10)`, weight: w });
        }
        continue;
      }
      const v = f[key];
      const label = lang === 'vi' ? FEATURES[key].vi : FEATURES[key].en;
      if (v === true) {
        score += w;
        (w > 0 ? support : against).push({ feature: key, label, weight: w });
      } else if (v === false && w >= 1.8) {
        // a key feature explicitly absent
        score -= w * 0.45;
        against.push({ feature: key, label: (lang === 'vi' ? 'Không có: ' : 'No ') + label.toLocaleLowerCase(), weight: -w * 0.45 });
      } else if (v === false && w < 0) {
        score += Math.abs(w) * 0.2;
      } else if (v === undefined && w >= 1.8 && !FEATURES[key].loc) missing.push(key);
    }
    // Pain located somewhere this condition never hurts → strongly against
    if (knownLocs.length && !knownLocs.some((l) => d.locs.includes(l))) {
      score -= 3;
      against.push({ feature: knownLocs[0], label: lang === 'vi' ? 'Vị trí đau không điển hình' : 'Atypical pain location', weight: -3 });
    }
    raw.push({ id: d.id, vi: d.vi, en: d.en, icd: d.icd, redFlag: Boolean(d.redFlag), p: 0, score, support, against, missing, workupVi: d.workupVi, workupEn: d.workupEn });
  }
  const known = Object.keys(f).length + (st.nrs !== null ? 1 : 0);
  const other = OTHER_SCORE + Math.max(0, 3 - known) * 0.6;
  // Temperature-calibrated softmax; an "other / not enough data" competitor
  // always keeps ≥ 5 % so the tool never claims certainty.
  const T = 1.5;
  const max = Math.max(other, ...raw.map((r) => r.score));
  const exps = raw.map((r) => Math.exp((r.score - max) / T));
  const expOther = Math.exp((other - max) / T);
  const sum = exps.reduce((a, b) => a + b, 0) + expOther;
  let otherP = expOther / sum;
  const scale = otherP < 0.05 ? 0.95 / (1 - otherP) : 1;
  if (otherP < 0.05) otherP = 0.05;
  raw.forEach((r, i) => {
    r.p = (exps[i] / sum) * scale;
    r.support.sort((a, b) => b.weight - a.weight);
    r.against.sort((a, b) => a.weight - b.weight);
  });
  raw.sort((a, b) => b.p - a.p);
  const top = raw[0]?.p ?? 0;
  const confidence = known >= 7 && top >= 0.55 ? 'high' : known >= 4 && top >= 0.3 ? 'moderate' : 'low';
  return { list: raw, otherP, known, confidence };
}

/* ------------------------------ question planning ------------------------------ */

export type QuestionKind = 'name' | 'age' | 'sex' | 'chief' | 'location' | 'onset' | 'nrs' | 'yesno';

export interface QuestionSpec {
  key: string;
  kind: QuestionKind;
  feature?: FeatureId;
  vi: string;
  en: string;
  value?: number;
  whyVi?: string;
  whyEn?: string;
}

/** How a Vietnamese clinician would address this patient. */
//   ≤ 15 tuổi : gọi "em"            – xưng "tôi"
//   16–35     : gọi "anh" / "chị"   – xưng "em"
//   36–50     : gọi "chú" / "cô"    – xưng "cháu"
//   > 50      : gọi "bác"           – xưng "con"
export function addressOf(d: Demographics): string {
  const f = d.sex === 'female';
  const m = d.sex === 'male';
  if (d.age === null) return f ? 'chị' : m ? 'anh' : 'anh chị';
  if (d.age <= 15) return 'em';
  if (d.age <= 35) return f ? 'chị' : m ? 'anh' : 'anh chị';
  if (d.age <= 50) return f ? 'cô' : m ? 'chú' : 'cô chú';
  return 'bác';
}

/** How the clinician refers to themself when talking to this patient. */
export function selfOf(d: Demographics): string {
  if (d.age === null) return d.sex ? 'em' : 'tôi';
  if (d.age <= 15) return 'tôi';
  if (d.age <= 35) return 'em';
  if (d.age <= 50) return 'cháu';
  return 'con';
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** {X}/{x} = patient, {T}/{t} = clinician (self). */
export function fill(t: string, d: Demographics): string {
  const x = addressOf(d);
  const me = selfOf(d);
  return t
    .replace(/\{X\}/g, cap(x))
    .replace(/\{x\}/g, x)
    .replace(/\{T\}/g, cap(me))
    .replace(/\{t\}/g, me);
}

function baseQuestion(kind: QuestionKind, d: Demographics): QuestionSpec {
  switch (kind) {
    case 'name':
      return { key: 'name', kind, vi: 'Đầu tiên, cho tôi xin họ và tên đầy đủ của mình ạ?', en: 'First, may I have your full name, please?' };
    case 'age':
      return { key: 'age', kind, vi: fill('Dạ, năm nay {x} bao nhiêu tuổi ạ?', d), en: 'How old are you?' };
    case 'sex':
      return { key: 'sex', kind, vi: fill('Cho {t} hỏi giới tính của mình là nam hay nữ ạ?', d), en: 'May I confirm your sex — male or female?' };
    case 'chief':
      return { key: 'chief', kind, vi: fill('Hôm nay {x} thấy khó chịu ở đâu, kể cho {t} nghe với ạ?', d), en: 'What brings you in today? Tell me what is bothering you.' };
    case 'location':
      return { key: 'location', kind, vi: fill('{X} chạm vào hình cơ thể 3D để chỉ giúp {t} chỗ đau nhất, hoặc nói rõ vị trí đau ạ? Ví dụ bụng dưới bên phải, ngực, hông lưng…', d), en: 'Please tap the 3D body to show me where it hurts most, or tell me where the pain is — for example lower right belly, chest, flank…' };
    case 'onset':
      return { key: 'onset', kind, vi: fill('{X} bắt đầu đau từ khi nào, đau đột ngột hay từ từ ạ?', d), en: 'When did it start — suddenly or gradually?' };
    case 'nrs':
      return { key: 'nrs', kind, vi: fill('Nếu 0 là không đau và 10 là đau nhất tưởng tượng được, thì bây giờ {x} đau mấy điểm ạ?', d), en: 'On a scale of 0 to 10, where 10 is the worst pain imaginable, how bad is it now?' };
    default:
      return { key: kind, kind, vi: '', en: '' };
  }
}

function featureQuestion(id: FeatureId, d: Demographics, value: number, ranking: Ranking): QuestionSpec {
  const q = FEATURES[id].q!;
  const best = ranking.list.find((r) => r.missing.includes(id)) ?? ranking.list[0];
  return {
    key: `f:${id}`,
    kind: 'yesno',
    feature: id,
    vi: fill(q[0], d),
    en: q[1],
    value,
    whyVi: best ? `Giúp phân biệt ${best.vi.toLocaleLowerCase('vi')}` : undefined,
    whyEn: best ? `Helps confirm or exclude ${best.en.toLowerCase()}` : undefined,
  };
}

/** Ranked list of the most informative questions still worth asking. */
export function rankQuestions(st: EncounterState, ranking: Ranking, n = 5): QuestionSpec[] {
  const asked = new Set(st.asked);
  const top = ranking.list.slice(0, 6);
  const t1 = DISEASES.find((d) => d.id === top[0]?.id);
  const t2 = DISEASES.find((d) => d.id === top[1]?.id);
  const out: QuestionSpec[] = [];
  for (const id of FEATURE_IDS) {
    const def = FEATURES[id];
    if (!def.q || (def.loc && id !== 'sore_throat')) continue;
    if (st.findings[id] !== undefined || asked.has(`f:${id}`)) continue;
    if ((id === 'missed_period' || id === 'vaginal_bleeding') && (st.demo.sex === 'male' || (st.demo.age !== null && (st.demo.age < 12 || st.demo.age > 55)))) continue;
    let value = 0;
    for (const r of top) {
      const d = DISEASES.find((x) => x.id === r.id)!;
      const w = d.w[id] ?? 0;
      value += r.p * Math.abs(w);
      if (d.redFlag && w >= 1.8 && r.p >= 0.06) value += 0.35; // never miss a dangerous cause
    }
    if (t1 && t2) value += 0.35 * Math.abs((t1.w[id] ?? 0) - (t2.w[id] ?? 0));
    // Clinical rule: any woman of reproductive age with lower abdominal pain
    // must be asked about pregnancy (ectopic) early, whatever the ranking says.
    if (id === 'missed_period' && st.demo.sex === 'female' && (st.demo.age === null || (st.demo.age >= 12 && st.demo.age <= 55)) &&
      (st.findings.loc_rlq || st.findings.loc_llq || st.findings.loc_suprapubic || st.findings.loc_periumbilical)) value += 6;
    // Chest pain: always screen breathlessness and radiation early
    if ((id === 'dyspnea' || id === 'radiate_arm_jaw' || id === 'sweating') && st.findings.loc_chest) value += 1.2;
    if (value > 0.12) out.push(featureQuestion(id, st.demo, value, ranking));
  }
  out.sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  return out.slice(0, n);
}

export const MAX_ADAPTIVE = 14;

/** The next question in a natural clinical order, then adaptive questions. */
export function nextQuestion(st: EncounterState, ranking: Ranking): QuestionSpec | null {
  const asked = new Set(st.asked);
  const d = st.demo;
  if (!d.name && !asked.has('name')) return baseQuestion('name', d);
  if (d.age === null && !asked.has('age')) return baseQuestion('age', d);
  if (!d.sex && !asked.has('sex')) return baseQuestion('sex', d);
  if (!asked.has('chief')) return baseQuestion('chief', d);
  const hasLoc = st.regions.length > 0 || LOC_IDS.some((id) => st.findings[id] === true);
  // after the complaint the patient always shows the place on the 3D body (or confirms what was heard)
  if (!asked.has('location')) {
    if (st.regions.length) {
      const vi = st.regions.slice(0, 2).map((r) => (REGION_NAMES[r]?.vi ?? r).toLocaleLowerCase('vi')).join(' và ');
      const en = st.regions.slice(0, 2).map((r) => (REGION_NAMES[r]?.en ?? r).toLowerCase()).join(' and ');
      return {
        key: 'location',
        kind: 'location',
        vi: fill(`Dạ, {x} đau ở ${vi} như trên hình phải không ạ? {X} chạm vào hình cơ thể 3D để chỉ rõ chỗ đau nhất giúp {t} nhé.`, d),
        en: `So the pain is in your ${en}, as shown on the body — is that right? Please tap the 3D body to show me exactly where it hurts most.`,
      };
    }
    if (!hasLoc) return baseQuestion('location', d);
  }
  if (!st.onsetText && st.findings.onset_sudden === undefined && st.findings.chronic === undefined && !asked.has('onset'))
    return baseQuestion('onset', d);
  if (st.nrs === null && !asked.has('nrs')) return baseQuestion('nrs', d);
  const adaptiveAsked = st.asked.filter((k) => k.startsWith('f:')).length;
  if (adaptiveAsked >= MAX_ADAPTIVE) return null;
  const qs = rankQuestions(st, ranking, 1);
  if (!qs.length) return null;
  // Stop early once confident and nothing dangerous is still unexplored
  if (ranking.confidence === 'high' && adaptiveAsked >= 6 && (qs[0].value ?? 0) < 0.9) return null;
  return qs[0];
}

/** Applies one spoken/typed answer to the encounter state. */
export function applyAnswer(st: EncounterState, q: QuestionSpec, answer: string, t: number): { state: EncounterState; understood: string[] } {
  const next: EncounterState = {
    ...st,
    demo: { ...st.demo, source: { ...st.demo.source } },
    findings: { ...st.findings },
    asked: st.asked.includes(q.key) ? st.asked : [...st.asked, q.key],
    qa: [...st.qa, { key: q.key, q: q.vi, a: answer, t }],
  };
  const understood: string[] = [];
  const demo = next.demo;

  const name = parseName(answer, q.kind === 'name');
  if (name && (q.kind === 'name' || !demo.name)) {
    demo.name = name;
    demo.source.name = 'speech';
    understood.push(`Họ tên: ${name}`);
    if (!demo.sex) {
      const s = inferSexFromName(name);
      if (s) {
        demo.sex = s;
        demo.source.sex = 'inferred';
        understood.push(`Giới (suy từ tên): ${s === 'female' ? 'Nữ' : 'Nam'}`);
      }
    }
  }
  const age = parseAge(answer, q.kind === 'age');
  if (age !== null && (q.kind === 'age' || demo.age === null)) {
    demo.age = age;
    demo.source.age = 'speech';
    understood.push(`Tuổi: ${age}`);
  }
  const sex = parseSex(answer, q.kind === 'sex');
  if (sex && (q.kind === 'sex' || !demo.sex || demo.source.sex === 'inferred' || demo.source.sex === 'model')) {
    demo.sex = sex;
    demo.source.sex = 'speech';
    understood.push(`Giới: ${sex === 'female' ? 'Nữ' : 'Nam'}`);
  }
  if (q.kind === 'nrs') {
    const nrs = parseNrs(answer);
    if (nrs !== null) {
      next.nrs = nrs;
      understood.push(`Mức đau: ${nrs}/10`);
    }
  }
  if (q.kind === 'chief') next.chiefText = answer.trim();
  if (q.kind === 'onset' || q.kind === 'chief') {
    if (q.kind === 'onset') next.onsetText = answer.trim();
    const n = normalizeQuery(answer);
    // a recent start answers "is it chronic?" without asking
    if (next.findings.chronic === undefined && /(hom qua|toi qua|dem qua|sang nay|chieu nay|toi nay|hom nay|vai gio|may gio|\d+ ?gio|mot hai ngay|yesterday|this morning|today|last night|hours? ago)/.test(n))
      next.findings.chronic = false;
    if (next.findings.onset_sudden === undefined && /(tu tu|tang dan|gradual|slowly)/.test(n)) next.findings.onset_sudden = false;
  }

  // Free-text findings from every answer (patients volunteer information)
  if (q.kind !== 'name') {
    const found = extractFindings(answer);
    for (const [id, v] of Object.entries(found) as Array<[FeatureId, boolean]>) {
      if (next.findings[id] === v) continue;
      next.findings[id] = v;
      understood.push(`${v ? '+' : '−'} ${FEATURES[id].vi}`);
    }
  }
  if (q.kind === 'yesno' && q.feature) {
    const yn = parseYesNo(answer);
    if ((yn === true || yn === false) && next.findings[q.feature] === undefined) {
      next.findings[q.feature] = yn;
      understood.push(`${yn ? '+' : '−'} ${FEATURES[q.feature].vi}`);
    } else if (yn === 'unknown') understood.push('Người bệnh không chắc');
  }

  // Body locations → 3D regions (skip negated clauses: "không đau ngực")
  if (q.kind !== 'name' && q.kind !== 'age') {
    const loc = locationsFromAnswer(answer);
    const before = next.regions.length;
    next.regions = [...next.regions, ...loc.pain.filter((r) => !next.regions.includes(r))];
    const origin = loc.pain[0] ?? next.regions[0];
    if (origin) {
      loc.radiation.forEach((to) => {
        if (!next.radiation.some((x) => x.from === origin && x.to === to)) next.radiation = [...next.radiation, { from: origin, to }];
      });
    }
    if (next.regions.length > before) understood.push(`📍 ${loc.pain.length} vị trí trên cơ thể 3D`);
  }
  // A "yes" to a radiation question also draws the path on the body
  if (q.kind === 'yesno' && q.feature && next.findings[q.feature] === true && next.regions.length) {
    const origin = next.regions[0];
    const right = !origin.startsWith('l_');
    const target: Partial<Record<FeatureId, string>> = {
      radiate_groin: right ? 'r_hip' : 'l_hip',
      radiate_arm_jaw: 'l_arm',
      radiate_back: ['chest', 'l_chest', 'r_chest', 'epigastrium'].includes(origin) ? 'upper_back' : 'lower_back',
      radiate_r_shoulder: 'r_shoulder',
    };
    const to = target[q.feature];
    if (to && to !== origin && !next.radiation.some((x) => x.to === to)) next.radiation = [...next.radiation, { from: origin, to }];
  }
  // keep the reasoner's location findings consistent with the 3D regions
  next.regions.forEach((r) => {
    const f = REGION_TO_FEATURE[r];
    if (f && next.findings[f] === undefined) next.findings[f] = true;
  });
  return { state: next, understood };
}

/** Free speech at the body map: "đau bụng dưới phải, lan ra sau lưng, đau 7 điểm". */
export function parsePainFromSpeech(text: string): {
  pain: string[];
  radiation: Array<{ from: string; to: string }>;
  nrs: number | null;
} {
  const loc = locationsFromAnswer(text);
  const n = normalizeQuery(text);
  const m = /\b(\d{1,2}|khong|mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi)\s*(diem|tren muoi|tren 10|\/\s*10)\b/.exec(n);
  let nrs: number | null = null;
  if (m) {
    const v = m[1] === 'muoi' ? 10 : parseNumber(m[1]);
    if (v !== null && v >= 0 && v <= 10) nrs = v;
  }
  const from = loc.pain[0];
  return { pain: loc.pain, radiation: from ? loc.radiation.map((to) => ({ from, to })) : [], nrs };
}

function locationsFromAnswer(answer: string): { pain: string[]; radiation: string[] } {
  const pain: string[] = [];
  const radiation: string[] = [];
  normalizeQuery(answer)
    .split(/[,.;!?]|\bnhung\b|\bbut\b/)
    .forEach((clause) => {
      // "hông lưng / hông phải" is the flank, not the southern "hông" = không
      const lead = clause.trim().replace(/\bhong (lung|phai|trai|ben)\b/g, 'flank').split(/\s+/).slice(0, 4).join(' ');
      if (NEG_RE.test(lead) && !/\b(lan|xuyen)\b/.test(clause)) return;
      const r = extractBodyRegions(clause);
      r.pain.forEach((x) => !pain.includes(x) && pain.push(x));
      // unsided target ("lan xuống bẹn") follows the side of the pain site
      const side = r.pain.concat(pain).find((x) => /^[rl]_/.test(x))?.slice(0, 2);
      const targets = side
        ? r.radiation.filter((x) => !/^[rl]_/.test(x) || x.startsWith(side) || !r.radiation.includes(side + x.slice(2)))
        : r.radiation;
      targets.forEach((x) => !radiation.includes(x) && radiation.push(x));
    });
  return { pain, radiation };
}

/** Patient pointed at (or un-pointed) a region on the 3D body. */
export function toggleRegion(st: EncounterState, regionId: string, t: number, label: string): EncounterState {
  const has = st.regions.includes(regionId);
  const regions = has ? st.regions.filter((r) => r !== regionId) : [...st.regions, regionId];
  const findings = { ...st.findings };
  const f = REGION_TO_FEATURE[regionId];
  if (f && !has) findings[f] = true;
  return {
    ...st,
    regions,
    findings,
    radiation: has ? st.radiation.filter((x) => x.from !== regionId && x.to !== regionId) : st.radiation,
    qa: [...st.qa, { key: 'point', q: 'Chỉ vị trí đau trên mô hình 3D', a: `${has ? 'Bỏ chọn' : 'Chỉ vào'}: ${label}`, t }],
  };
}

/* ------------------------------ narrative ------------------------------ */

export function presentingNarrative(st: EncounterState, lang: 'vi' | 'en' = 'vi'): string {
  const d = st.demo;
  const f = st.findings;
  const pos = FEATURE_IDS.filter((id) => f[id] === true);
  const neg = FEATURE_IDS.filter((id) => f[id] === false);
  const L = (id: FeatureId) => (lang === 'vi' ? FEATURES[id].vi : FEATURES[id].en).toLocaleLowerCase(lang);
  const locs = pos.filter((id) => FEATURES[id].loc).map(L);
  const other = pos.filter((id) => !FEATURES[id].loc).map(L);
  const risk = ['htn', 'diabetes', 'smoking', 'alcohol'] as FeatureId[];
  if (lang === 'vi') {
    const who = `Người bệnh ${d.sex === 'female' ? 'nữ' : d.sex === 'male' ? 'nam' : '(chưa rõ giới)'}${d.age !== null ? `, ${d.age} tuổi` : ''}`;
    const parts = [`${who}, đến khám vì ${locs.length ? locs.join(', ') : 'khó chịu chưa xác định vị trí'}.`];
    if (st.onsetText) parts.push(`Khởi phát: "${st.onsetText}".`);
    if (st.nrs !== null) parts.push(`Mức độ đau NRS ${st.nrs}/10.`);
    const sym = other.filter((x) => !risk.map(L).includes(x));
    if (sym.length) parts.push(`Kèm theo: ${sym.join(', ')}.`);
    if (neg.length) parts.push(`Không có: ${neg.map(L).join(', ')}.`);
    const rk = risk.filter((id) => f[id] === true).map(L);
    if (rk.length) parts.push(`Yếu tố nguy cơ/tiền sử: ${rk.join(', ')}.`);
    return parts.join(' ');
  }
  const who = `${d.age !== null ? `${d.age}-year-old ` : ''}${d.sex ?? 'patient'}`;
  const parts = [`${who} presenting with ${locs.length ? locs.join(', ') : 'discomfort of unclear location'}.`];
  if (st.onsetText) parts.push(`Onset (patient's words): "${st.onsetText}".`);
  if (st.nrs !== null) parts.push(`Pain NRS ${st.nrs}/10.`);
  if (other.length) parts.push(`Associated: ${other.join(', ')}.`);
  if (neg.length) parts.push(`Denies: ${neg.map(L).join(', ')}.`);
  return parts.join(' ');
}
