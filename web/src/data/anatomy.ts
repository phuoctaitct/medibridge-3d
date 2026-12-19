import type { BodyRegion, Laterality } from '../types/clinical';

function latOf(id: string): Laterality {
  if (id.startsWith('r_')) return 'right';
  if (id.startsWith('l_')) return 'left';
  return 'midline';
}

/**
 * Canonical 36 clinical body regions preserving exact IDs from starter data.js
 * and calibrated 2D fallback coordinates matching assets/body-map.png.
 * Right/Left are strictly from the PATIENT'S anatomical perspective.
 */
const RAW_REGIONS: BodyRegion[] = [
  { id: 'head', vi: 'Đầu', en: 'Head', laterality: 'midline', front: [50, 10], back: [50, 9], system: 'head_neck' },
  { id: 'neck', vi: 'Cổ', en: 'Neck', laterality: 'midline', front: [50, 17.5], back: [50, 17], system: 'head_neck' },
  { id: 'r_shoulder', vi: 'Vai phải', en: 'Right shoulder', laterality: 'right', front: [26, 22], back: [74, 23], system: 'upper_limb' },
  { id: 'l_shoulder', vi: 'Vai trái', en: 'Left shoulder', laterality: 'left', front: [74, 22], back: [26, 23], system: 'upper_limb' },

  { id: 'chest', vi: 'Ngực', en: 'Chest', laterality: 'midline', front: [50, 27], back: null, system: 'thorax' },
  { id: 'r_chest', vi: 'Ngực phải', en: 'Right chest', laterality: 'right', front: [35, 29], back: null, system: 'thorax' },
  { id: 'l_chest', vi: 'Ngực trái', en: 'Left chest', laterality: 'left', front: [65, 29], back: null, system: 'thorax' },

  { id: 'epigastrium', vi: 'Thượng vị', en: 'Epigastric area', laterality: 'midline', front: [50, 34], back: null, system: 'abdomen' },
  { id: 'r_upper_abd', vi: 'Bụng trên phải', en: 'Right upper abdomen', laterality: 'right', front: [34, 36], back: null, system: 'abdomen' },
  { id: 'l_upper_abd', vi: 'Bụng trên trái', en: 'Left upper abdomen', laterality: 'left', front: [66, 36], back: null, system: 'abdomen' },
  { id: 'umbilical', vi: 'Quanh rốn', en: 'Area around the navel', laterality: 'midline', front: [50, 39], back: null, system: 'abdomen' },
  { id: 'r_lower_abd', vi: 'Bụng dưới phải', en: 'Right lower abdomen', laterality: 'right', front: [34, 42.5], back: null, system: 'abdomen' },
  { id: 'l_lower_abd', vi: 'Bụng dưới trái', en: 'Left lower abdomen', laterality: 'left', front: [66, 42.5], back: null, system: 'abdomen' },
  { id: 'lower_abd', vi: 'Bụng dưới giữa', en: 'Central lower abdomen', laterality: 'midline', front: [50, 44], back: null, system: 'abdomen' },

  { id: 'r_arm', vi: 'Cánh tay phải', en: 'Right upper arm', laterality: 'right', front: [20, 29.5], back: [80, 29.5], system: 'upper_limb' },
  { id: 'l_arm', vi: 'Cánh tay trái', en: 'Left upper arm', laterality: 'left', front: [80, 29.5], back: [20, 29.5], system: 'upper_limb' },
  { id: 'r_elbow', vi: 'Khuỷu tay phải', en: 'Right elbow', laterality: 'right', front: [15, 36.5], back: [84, 36.5], system: 'upper_limb' },
  { id: 'l_elbow', vi: 'Khuỷu tay trái', en: 'Left elbow', laterality: 'left', front: [85, 36.5], back: [16, 36.5], system: 'upper_limb' },
  { id: 'r_forearm', vi: 'Cẳng tay phải', en: 'Right forearm', laterality: 'right', front: [12, 44], back: [87, 44], system: 'upper_limb' },
  { id: 'l_forearm', vi: 'Cẳng tay trái', en: 'Left forearm', laterality: 'left', front: [88, 44], back: [13, 44], system: 'upper_limb' },
  { id: 'r_hand', vi: 'Bàn tay phải', en: 'Right hand', laterality: 'right', front: [9, 53], back: [91, 53], system: 'upper_limb' },
  { id: 'l_hand', vi: 'Bàn tay trái', en: 'Left hand', laterality: 'left', front: [91, 53], back: [9, 53], system: 'upper_limb' },

  { id: 'upper_back', vi: 'Lưng trên', en: 'Upper back', laterality: 'midline', front: null, back: [50, 29], system: 'back' },
  { id: 'r_flank', vi: 'Hông lưng phải', en: 'Right flank', laterality: 'right', front: null, back: [66, 39], system: 'back' },
  { id: 'l_flank', vi: 'Hông lưng trái', en: 'Left flank', laterality: 'left', front: null, back: [34, 39], system: 'back' },
  { id: 'lower_back', vi: 'Thắt lưng', en: 'Lower back', laterality: 'midline', front: null, back: [50, 42], system: 'back' },

  { id: 'r_hip', vi: 'Hông phải', en: 'Right hip', laterality: 'right', front: [27, 48], back: [73, 48], system: 'lower_limb' },
  { id: 'l_hip', vi: 'Hông trái', en: 'Left hip', laterality: 'left', front: [73, 48], back: [27, 48], system: 'lower_limb' },
  { id: 'r_thigh', vi: 'Đùi phải', en: 'Right thigh', laterality: 'right', front: [36, 61], back: [64, 61], system: 'lower_limb' },
  { id: 'l_thigh', vi: 'Đùi trái', en: 'Left thigh', laterality: 'left', front: [64, 61], back: [36, 61], system: 'lower_limb' },
  { id: 'r_knee', vi: 'Gối phải', en: 'Right knee', laterality: 'right', front: [34, 69], back: [65, 70], system: 'lower_limb' },
  { id: 'l_knee', vi: 'Gối trái', en: 'Left knee', laterality: 'left', front: [66, 69], back: [35, 70], system: 'lower_limb' },
  { id: 'r_leg', vi: 'Cẳng chân phải', en: 'Right lower leg', laterality: 'right', front: [31, 80], back: [67, 80], system: 'lower_limb' },
  { id: 'l_leg', vi: 'Cẳng chân trái', en: 'Left lower leg', laterality: 'left', front: [69, 80], back: [33, 80], system: 'lower_limb' },
  { id: 'r_foot', vi: 'Bàn chân phải', en: 'Right foot', laterality: 'right', front: [26, 93.5], back: [73, 93.5], system: 'lower_limb' },
  { id: 'l_foot', vi: 'Bàn chân trái', en: 'Left foot', laterality: 'left', front: [74, 93.5], back: [27, 93.5], system: 'lower_limb' },
];

export const BODY_REGIONS: BodyRegion[] = RAW_REGIONS.map((r) => ({ ...r, laterality: latOf(r.id) }));

export const REGION_MAP: Record<string, BodyRegion> = Object.fromEntries(
  BODY_REGIONS.map((r) => [r.id, r])
);

export const FEMALE_UPPER_OFFSET_IDS = new Set([
  'head',
  'neck',
  'r_shoulder',
  'l_shoulder',
  'chest',
  'r_chest',
  'l_chest',
  'epigastrium',
  'r_upper_abd',
  'l_upper_abd',
  'umbilical',
  'r_lower_abd',
  'l_lower_abd',
  'lower_abd',
]);

export function formatLaterality(lat: Laterality, lang: 'vi' | 'en'): string {
  if (lang === 'vi') {
    if (lat === 'right') return 'Bên phải (bệnh nhân)';
    if (lat === 'left') return 'Bên trái (bệnh nhân)';
    return 'Đường giữa';
  }
  if (lat === 'right') return "Patient's right";
  if (lat === 'left') return "Patient's left";
  return 'Midline';
}
