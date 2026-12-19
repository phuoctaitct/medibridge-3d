export type Language = 'vi' | 'en';
export type BodySex = 'male' | 'female';
export type BodyView = 'front' | 'back' | 'left' | 'right';
export type Laterality = 'right' | 'left' | 'midline';
export type AnatomyLayer = 'skin' | 'muscles' | 'skeleton' | 'organs';
export type ReviewStatus = 'DRAFT' | 'REVIEWED';

export type AnswerCode = 'yes' | 'no' | 'unknown' | 'unsure' | 'decline';
export type InformantRole = 'patient' | 'family' | 'student_note';
export type SeverityState =
  | { status: 'value'; value: number } // 0..10 explicitly including 0 = no pain
  | { status: 'unknown' }
  | { status: 'unsure' }
  | { status: 'decline' };

export type SymptomStatus = 'selected' | 'none' | 'unknown' | 'unsure' | 'decline';

export interface BodyRegion {
  id: string;
  vi: string;
  en: string;
  laterality: Laterality;
  front: [number, number] | null; // 2D fallback percentage coords
  back: [number, number] | null;
  system: 'head_neck' | 'thorax' | 'abdomen' | 'back' | 'upper_limb' | 'lower_limb';
}

export interface PainMarker3D {
  id: string;
  meshId: string;
  regionId: string;
  laterality: Laterality;
  point: [number, number, number]; // local model coordinates (meters)
  normal: [number, number, number];
  timestamp: string;
  note?: string;
  source: '3d_raycast' | '2d_fallback' | 'list_select';
}

export interface RadiationPath {
  id: string;
  fromRegionId: string;
  toRegionId: string;
  fromPoint?: [number, number, number];
  toPoint?: [number, number, number];
  timestamp: string;
}

export interface SymptomItem {
  id: string;
  vi: string;
  en: string;
  gridIndex: number; // 0..11 in assets/symptoms.png (4 cols x 3 rows)
  redFlag?: boolean;
}

export type PhraseCategory =
  | 'intro_consent'
  | 'chief_complaint'
  | 'hpi'
  | 'pmh'
  | 'surgery'
  | 'medications'
  | 'allergies'
  | 'family_social'
  | 'ros_exam'
  | 'summary_confirm';

export interface BilingualPhrase {
  id: string;
  category: PhraseCategory;
  vi: string;
  en: string;
  answerable: boolean;
  reviewStatus: ReviewStatus;
  tags?: string[];
}

export interface RecordedPhraseAnswer {
  phraseId: string;
  answer: AnswerCode;
  verbatimNote?: string;
  informant: InformantRole;
  confirmed: boolean;
  timestamp: string;
}

export interface BidirectionalUtterance {
  id: string;
  direction: 'vi_to_en' | 'en_to_vi';
  sourceLang: Language;
  targetLang: Language;
  sourceText: string;
  translatedText: string;
  sourceMethod: 'curated_match' | 'simulated_sample' | 'manual_entry' | 'server_api';
  informant: InformantRole;
  safetyWarnings: string[];
  confirmed: boolean;
  timestamp: string;
}

export interface PainCharacteristics {
  severity: SeverityState;
  quality: string;
  onset: string;
  duration: string;
  progression: string;
  aggravating: string[];
  relieving: string[];
  radiationText: string;
  informant: InformantRole;
}

export interface ClinicalSession {
  sessionId: string;
  startedAt: string;
  sex: BodySex;
  markers: PainMarker3D[];
  radiationPaths: RadiationPath[];
  pain: PainCharacteristics;
  symptoms: string[];
  symptomStatus: SymptomStatus;
  answers: Record<string, RecordedPhraseAnswer>;
  utterances: BidirectionalUtterance[];
  summaryConfirmed: boolean;
  summaryConfirmedAt: string | null;
  simulationCaseId: string | null;
}

export interface SimulationStep {
  id: string;
  labelVi: string;
  labelEn: string;
  check: (session: ClinicalSession) => boolean;
}

export interface SimulationCase {
  id: string;
  titleVi: string;
  titleEn: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  sex: BodySex;
  scenarioVi: string;
  scenarioEn: string;
  patientScriptVi: string[];
  expectedRegions: string[];
  expectedSeverity: number;
  expectedSymptoms: string[];
  rubric: SimulationStep[];
}

export interface SimulationAttemptLog {
  id: string;
  caseId: string;
  caseTitleEn: string;
  completedAt: string;
  score: number;
  maxScore: number;
  regionsSelected: number;
  phrasesAnswered: number;
  confirmedSummary: boolean;
}
