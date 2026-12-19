/* Maps spoken Vietnamese / English body locations to the 36 region IDs of the
   3D model, with laterality, and separates the pain site from where it spreads
   ("đau hông lưng phải lan xuống bẹn" → pain r_flank, radiation r_hip). */
import { BODY_REGIONS } from '../data/anatomy';
import { normalizeQuery } from './patientBrain';

type Side = 'r' | 'l' | null;

interface PartRule {
  re: RegExp; // diacritic-free
  mid?: string; // midline region
  r?: string; // right region
  l?: string; // left region
  zone: 'head' | 'chest' | 'abdomen' | 'back' | 'legs' | 'full';
  /** default when a paired part is mentioned without a side */
  unsided?: 'both' | 'mid';
}

// Order matters: specific phrases before generic ones.
const RULES: PartRule[] = [
  { re: /(ruot thua|ho chau phai|bung duoi( ben)? phai|ha vi( ben)? phai|(right lower|lower right) (abdomen|belly|tummy|quadrant|side of (my|the) (belly|tummy|abdomen)))/, r: 'r_lower_abd', zone: 'abdomen' },
  { re: /(ho chau trai|bung duoi( ben)? trai|ha vi( ben)? trai|(left lower|lower left) (abdomen|belly|tummy|quadrant|side of (my|the) (belly|tummy|abdomen)))/, l: 'l_lower_abd', zone: 'abdomen' },
  { re: /((ha|duoi) suon|bung tren|vung gan|right upper|left upper)/, r: 'r_upper_abd', l: 'l_upper_abd', zone: 'abdomen', unsided: 'both' },
  { re: /(thuong vi|tren ron|mo ac|bao tu|da day|epigastr|pit of (the|my) stomach)/, mid: 'epigastrium', zone: 'abdomen' },
  { re: /(quanh ron|\bron\b|navel|belly button)/, mid: 'umbilical', zone: 'abdomen' },
  { re: /(tren xuong mu|bang quang|bung duoi|ha vi|vung chau|lower (abdomen|belly)|suprapubic)/, mid: 'lower_abd', zone: 'abdomen' },
  { re: /(hong lung|vung than|\bthan (phai|trai)\b|mang suon|ngang than|flank|kidney)/, r: 'r_flank', l: 'l_flank', zone: 'back', unsided: 'both' },
  { re: /(that lung|lung duoi|moi lung|cot song lung|dau lung|lower back|low back|back pain)/, mid: 'lower_back', zone: 'back' },
  { re: /(lung tren|giua lung|ba vai|xuong ba vai|sau lung|upper back|shoulder blade)/, mid: 'upper_back', zone: 'back' },
  { re: /(nguc|xuong uc|tim nguc|chest|sternum)/, mid: 'chest', r: 'r_chest', l: 'l_chest', zone: 'chest', unsided: 'mid' },
  { re: /(dau dau(?! goi)|nhuc dau(?! goi)|nua dau|thai duong|vung tran|dinh dau|headache|\bhead\b|forehead|temple)/, mid: 'head', zone: 'head' },
  { re: /(sau gay|vung gay|moi gay|cung gay|vung co\b|moi co\b|cung co\b|\bneck\b|nape)/, mid: 'neck', zone: 'head' },
  { re: /(\bvai (phai|trai)\b|(dau|moi|nhuc|tuc|ra|len|o|toi) vai\b(?! (gio|ngay|tuan|thang|nam|lan|phut|hom|bua|con|cai|tieng|buoi))|bo vai|shoulder)/, r: 'r_shoulder', l: 'l_shoulder', zone: 'chest', unsided: 'both' },
  { re: /(khuyu tay|cui cho|elbow)/, r: 'r_elbow', l: 'l_elbow', zone: 'full', unsided: 'both' },
  { re: /(cang tay|forearm)/, r: 'r_forearm', l: 'l_forearm', zone: 'full', unsided: 'both' },
  { re: /(ban tay|ngon tay|co tay|\bhand\b|wrist|finger)/, r: 'r_hand', l: 'l_hand', zone: 'full', unsided: 'both' },
  { re: /(canh tay|bap tay|\btay\b|\barm\b)/, r: 'r_arm', l: 'l_arm', zone: 'chest', unsided: 'both' },
  { re: /((xuong|vung|o|ra|toi|dau) ben\b(?! (phai|trai|canh|nay|kia|trong|ngoai|duoi|tren))|vung hang|khop hang|groin)/, r: 'r_hip', l: 'l_hip', zone: 'abdomen', unsided: 'both' },
  { re: /(\bhong (phai|trai)\b|\bhip\b)/, r: 'r_hip', l: 'l_hip', zone: 'legs', unsided: 'both' },
  { re: /(dau goi|khop goi|\bgoi (phai|trai)\b|knee)/, r: 'r_knee', l: 'l_knee', zone: 'legs', unsided: 'both' },
  { re: /(\bdui\b|thigh)/, r: 'r_thigh', l: 'l_thigh', zone: 'legs', unsided: 'both' },
  { re: /(ban chan|got chan|ngon chan|co chan|\bfoot\b|\bfeet\b|ankle|heel)/, r: 'r_foot', l: 'l_foot', zone: 'legs', unsided: 'both' },
  { re: /(cang chan|bap chan|ong chan|\bchan\b(?! (an|nan|ngan|qua))|\bleg\b|calf|shin)/, r: 'r_leg', l: 'l_leg', zone: 'legs', unsided: 'both' },
];

const RADIATE_RE = /\b(lan|chay|xuyen|toa|kéo|keo|spread|radiat|goes? (down|up|to|through)|shoots?)\b/;

function sideNear(text: string, start: number, end: number): Side {
  const after = text.slice(end, end + 16);
  const before = text.slice(Math.max(0, start - 10), start);
  const s = /\b(phai|right)\b/.test(after) ? 'r' : /\b(trai|left)\b/.test(after) ? 'l' : null;
  if (s) return s;
  return /\b(phai|right)\s*$/.test(before) ? 'r' : /\b(trai|left)\s*$/.test(before) ? 'l' : null;
}

function regionsIn(text: string): { ids: string[]; zone: PartRule['zone'] | null } {
  const ids: string[] = [];
  let zone: PartRule['zone'] | null = null;
  let masked = text;
  for (const rule of RULES) {
    const g = new RegExp(rule.re.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = g.exec(masked))) {
      const start = m.index;
      const end = start + m[0].length;
      let side: Side = /phai|right/.test(m[0]) ? 'r' : /trai|left/.test(m[0]) ? 'l' : null;
      if (!side) side = sideNear(masked, start, end);
      const add = (id?: string) => id && !ids.includes(id) && ids.push(id);
      if (side === 'r' && rule.r) add(rule.r);
      else if (side === 'l' && rule.l) add(rule.l);
      else if (rule.mid && (rule.unsided !== 'both' || !rule.r)) add(rule.mid);
      else if (rule.unsided === 'both') {
        add(rule.r);
        add(rule.l);
      } else add(rule.mid ?? rule.r);
      zone = zone ?? rule.zone;
      // mask so generic rules (e.g. "bung duoi") don't fire again on the same words
      masked = masked.slice(0, start) + ' '.repeat(m[0].length) + masked.slice(end);
      g.lastIndex = end;
    }
  }
  return { ids, zone };
}

export interface SpokenLocation {
  pain: string[];
  radiation: string[];
  zone: 'head' | 'chest' | 'abdomen' | 'back' | 'legs' | 'full' | null;
}

export function extractBodyRegions(raw: string): SpokenLocation {
  const text = normalizeQuery(raw).replace(/[,.;!?]/g, ' , ');
  const m = RADIATE_RE.exec(text);
  const head = m ? text.slice(0, m.index) : text;
  const tail = m ? text.slice(m.index) : '';
  const a = regionsIn(head);
  const b = regionsIn(tail);
  return {
    pain: a.ids,
    radiation: b.ids.filter((id) => !a.ids.includes(id)),
    zone: a.zone ?? b.zone,
  };
}

/** Whether the 3D camera should look from behind for this region. */
export function isBackRegion(id: string): boolean {
  const r = BODY_REGIONS.find((x) => x.id === id);
  return Boolean(r && !r.front && r.back);
}

export type BodyZone = 'full' | 'head' | 'chest' | 'abdomen' | 'back' | 'legs';

/** Which close-up of the 3D body best shows this region. */
export function focusZoneOf(regionId: string): BodyZone {
  if (isBackRegion(regionId)) return 'back';
  const sys = BODY_REGIONS.find((x) => x.id === regionId)?.system;
  if (sys === 'head_neck') return 'head';
  if (sys === 'thorax') return 'chest';
  if (sys === 'abdomen') return 'abdomen';
  if (sys === 'lower_limb') return 'legs';
  return 'full';
}