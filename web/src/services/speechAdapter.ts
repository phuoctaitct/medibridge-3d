import { BILINGUAL_PHRASES } from '../data/phrases';
import type { Language } from '../types/clinical';

export type SpeakerRole = 'doctor' | 'patient' | 'student_en';

export interface TtsResult {
  ok: boolean;
  messageVi: string;
  messageEn: string;
  voiceName?: string;
}

export interface SpeakOptions {
  sex?: "male" | "female";
  rate?: number;
  pitch?: number;
  role?: SpeakerRole;
  emotion?: VoiceEmotion;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface SpeechQueueItem {
  text: string;
  lang: Language;
  role: SpeakerRole;
  rate?: number;
  sex?: 'male' | 'female';
  emotion?: VoiceEmotion;
  onStart?: () => void;
  onEnd?: () => void;
}

export interface VoiceAvailability {
  supported: boolean;
  viVoice: string | null;
  enVoice: string | null;
  totalVoices: number;
  /** True when the best Vietnamese voice is a neural / online natural voice. */
  viNatural: boolean;
  viVoiceCount: number;
  /** True when the MediBridge server /api/tts MP3 audio endpoint can be used. */
  cloudTtsAvailable: boolean;
}

export interface SttAdapterStatus {
  localWebSpeechAvailable: boolean;
  serverEndpointConfigured: boolean;
  serverEndpointUrl: string | null;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';
const MAX_INPUT_LEN = 500;

export function getSpeechAdapterStatus(): SttAdapterStatus {
  const hasBrowserStt =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  return {
    localWebSpeechAvailable: hasBrowserStt,
    serverEndpointConfigured: Boolean(API_BASE),
    serverEndpointUrl: API_BASE || null,
  };
}

/* ------------------------------------------------------------------ */
/*  Human-like voice engine                                            */
/*  1. Ranks voices: neural "Online (Natural)" > Google > local SAPI.   */
/*  2. Gives doctor / patient different voices (or pitch if only one).  */
/*  3. Normalises text so numbers, "7/10", "mg"… are read as words.     */
/*  4. Splits speech into breath groups with natural pauses, jitter and */
/*     emotion-driven rate/pitch (pain, anxiety, calm…).                */
/* ------------------------------------------------------------------ */

export type VoiceEmotion = 'neutral' | 'warm' | 'pain' | 'severe' | 'anxious' | 'calm';
type VoiceSex = 'male' | 'female';

const FEMALE_NAME = /hoaimy|hoai my|linh|female|\bnu\b|zira|aria|jenny|neerja|heera|swara|sonia|libby|natasha|emma|michelle|ava|samantha|karen|veena/i;
const MALE_NAME = /namminh|nam minh|\ban\b|male|david|mark|guy|prabhat|ravi|ryan|christopher|eric|andrew|brian|daniel|rishi/i;

function isNaturalVoice(v: SpeechSynthesisVoice): boolean {
  return /natural|neural|online|premium|enhanced/i.test(v.name) || v.localService === false;
}

function voiceSex(v: SpeechSynthesisVoice): VoiceSex | null {
  if (FEMALE_NAME.test(v.name)) return 'female';
  if (MALE_NAME.test(v.name)) return 'male';
  return null;
}

function scoreVoice(v: SpeechSynthesisVoice, lang: Language, wantSex?: VoiceSex): number {
  const l = v.lang.toLowerCase().replace('_', '-');
  let s = 0;
  if (lang === 'vi') {
    if (!l.startsWith('vi')) return -1;
    if (l === 'vi-vn') s += 5;
  } else {
    if (!l.startsWith('en')) return -1;
    if (l === 'en-in') s += 30; // Indian English for CTUMP students
    else if (l === 'en-gb' || l === 'en-us') s += 8;
  }
  if (/natural|neural/i.test(v.name)) s += 120;
  else if (/online/i.test(v.name)) s += 100;
  else if (/google/i.test(v.name)) s += 60;
  else if (v.localService === false) s += 50;
  if (wantSex) {
    const sx = voiceSex(v);
    if (sx === wantSex) s += 25;
    else if (sx && sx !== wantSex) s -= 15;
  }
  return s;
}

function defaultSexForRole(role: SpeakerRole): VoiceSex | undefined {
  if (role === 'doctor') return 'female';
  if (role === 'patient') return 'male';
  return undefined;
}

function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  lang: Language,
  role: SpeakerRole = 'doctor',
  sex?: VoiceSex
): SpeechSynthesisVoice | undefined {
  const want = sex ?? defaultSexForRole(role);
  const prefix = lang === 'vi' ? 'vi' : 'en';
  let best: SpeechSynthesisVoice | undefined;
  let bestScore = -Infinity;
  for (const v of voices) {
    // Eligibility is by language only; the sex preference just ranks voices.
    // (Previously a lone male "Microsoft An" scored below zero for the doctor
    // role and was discarded, leaving the doctor silent.)
    if (!v.lang.toLowerCase().replace('_', '-').startsWith(prefix)) continue;
    const sc = scoreVoice(v, lang, want);
    if (sc > bestScore) {
      best = v;
      bestScore = sc;
    }
  }
  return best;
}

function isOnlineBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function isEdgeNeuralVoice(v: SpeechSynthesisVoice | undefined): boolean {
  return Boolean(v && /microsoft.*(natural|neural|online)/i.test(v.name));
}

export function getVoiceAvailability(): VoiceAvailability {
  const cloudTtsAvailable = isOnlineBrowser() && typeof Audio !== 'undefined';
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {
      supported: cloudTtsAvailable,
      viVoice: null,
      enVoice: null,
      totalVoices: 0,
      viNatural: false,
      viVoiceCount: 0,
      cloudTtsAvailable,
    };
  }
  const voices = window.speechSynthesis.getVoices();
  const vi = pickBestVoice(voices, 'vi', 'doctor');
  const en = pickBestVoice(voices, 'en', 'student_en');
  return {
    supported: true,
    viVoice: vi ? `${vi.name} (${vi.lang})` : null,
    enVoice: en ? `${en.name} (${en.lang})` : null,
    totalVoices: voices.length,
    viNatural: Boolean(vi && isNaturalVoice(vi)),
    viVoiceCount: voices.filter((v) => v.lang.toLowerCase().startsWith('vi')).length,
    cloudTtsAvailable,
  };
}

/* ---------------- Vietnamese / English text normalisation ---------------- */

const VI_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

export function numberToVietnamese(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (n < 0) return `âm ${numberToVietnamese(-n)}`;
  if (!Number.isInteger(n)) {
    const [i, d] = String(n).split('.');
    return `${numberToVietnamese(Number(i))} phẩy ${d.split('').map((c) => VI_DIGITS[Number(c)]).join(' ')}`;
  }
  if (n < 10) return VI_DIGITS[n];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const u = n % 10;
    const tens = t === 1 ? 'mười' : `${VI_DIGITS[t]} mươi`;
    if (u === 0) return tens;
    if (u === 1) return `${tens} ${t === 1 ? 'một' : 'mốt'}`;
    if (u === 5) return `${tens} lăm`;
    if (u === 4 && t > 1) return `${tens} tư`;
    return `${tens} ${VI_DIGITS[u]}`;
  }
  if (n < 1000) {
    const h = Math.floor(n / 100);
    const r = n % 100;
    if (r === 0) return `${VI_DIGITS[h]} trăm`;
    if (r < 10) return `${VI_DIGITS[h]} trăm lẻ ${VI_DIGITS[r]}`;
    return `${VI_DIGITS[h]} trăm ${numberToVietnamese(r)}`;
  }
  if (n < 1_000_000) {
    const th = Math.floor(n / 1000);
    const r = n % 1000;
    if (r === 0) return `${numberToVietnamese(th)} nghìn`;
    const rest = r < 100 ? `không trăm ${r < 10 ? 'lẻ ' : ''}${numberToVietnamese(r)}` : numberToVietnamese(r);
    return `${numberToVietnamese(th)} nghìn ${rest}`;
  }
  return String(n);
}

export function normalizeForSpeech(text: string, lang: Language): string {
  let t = text
    // drop emoji / pictographs and bracketed technical tags
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[“”"«»]/g, '')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\.{3,}|…/g, '… ');

  if (lang === 'vi') {
    t = t
      .replace(/\bNRS\b/gi, 'thang điểm đau')
      .replace(/\bBN\b/g, 'bệnh nhân')
      .replace(/\bBS\b/g, 'bác sĩ')
      .replace(/\bSV\b/g, 'sinh viên')
      .replace(/(\d+)\s*\/\s*10\b/g, (_m, a) => `${numberToVietnamese(Number(a))} trên mười`)
      .replace(/(\d+)\s*mg\b/gi, (_m, a) => `${numberToVietnamese(Number(a))} mi-li-gam`)
      .replace(/(\d+)\s*ml\b/gi, (_m, a) => `${numberToVietnamese(Number(a))} mi-li-lít`)
      .replace(/(\d+)\s*°\s*C?\b/g, (_m, a) => `${numberToVietnamese(Number(a))} độ`)
      .replace(/(\d+)\s*%/g, (_m, a) => `${numberToVietnamese(Number(a))} phần trăm`)
      .replace(/\d+([.,]\d+)?/g, (m) => numberToVietnamese(Number(m.replace(',', '.'))))
      .replace(/\bx\b/gi, 'lần');
  } else {
    t = t
      .replace(/\bNRS\b/g, 'pain score')
      .replace(/(\d+)\s*\/\s*10\b/g, '$1 out of 10')
      .replace(/(\d+)\s*mg\b/gi, '$1 milligrams');
  }
  return t.replace(/\s{2,}/g, ' ').trim();
}

/* ---------------- Prosody planner (breath groups + emotion) ---------------- */

interface ProsodyChunk {
  text: string;
  rate: number;
  pitch: number;
  volume: number;
  pauseAfterMs: number;
}

const EMOTION_PROFILE: Record<VoiceEmotion, { rate: number; pitch: number; pause: number; volume: number }> = {
  neutral: { rate: 1, pitch: 1, pause: 1, volume: 1 },
  warm: { rate: 0.97, pitch: 1.03, pause: 1.05, volume: 0.95 },
  calm: { rate: 0.95, pitch: 0.99, pause: 1.15, volume: 0.9 },
  pain: { rate: 0.88, pitch: 0.95, pause: 1.45, volume: 0.92 },
  severe: { rate: 0.84, pitch: 0.93, pause: 1.7, volume: 1 },
  anxious: { rate: 1.06, pitch: 1.06, pause: 0.85, volume: 1 },
};

const ROLE_PITCH: Record<SpeakerRole, number> = {
  doctor: 1.02,
  patient: 0.96,
  student_en: 1.0,
};

function jitter(amount: number): number {
  return 1 + (Math.random() * 2 - 1) * amount;
}

function planProsody(
  raw: string,
  lang: Language,
  role: SpeakerRole,
  baseRate: number,
  emotion: VoiceEmotion,
  natural: boolean,
  singleVoiceForBothRoles: boolean
): ProsodyChunk[] {
  const text = normalizeForSpeech(raw, lang);
  if (!text) return [];
  const prof = EMOTION_PROFILE[emotion];
  // When only one Vietnamese voice exists, separate doctor & patient by pitch.
  const rolePitch = singleVoiceForBothRoles ? (role === 'patient' ? 0.9 : 1.08) : ROLE_PITCH[role];

  // Sentences first, then breath groups (commas) only for robotic local voices:
  // neural voices already phrase naturally and every extra utterance adds latency.
  const sentences = text.match(/[^.!?…]+[.!?…]*/g) ?? [text];
  const chunks: ProsodyChunk[] = [];
  sentences.forEach((sentenceRaw, si) => {
    const sentence = sentenceRaw.trim();
    if (!sentence) return;
    const isQuestion = /\?\s*$/.test(sentence);
    const isExclaim = /!\s*$/.test(sentence);
    const isEllipsis = /…\s*$/.test(sentence);
    const parts = natural
      ? [sentence]
      : sentence
          .split(/(?<=[,;:])\s+/)
          .reduce<string[]>((acc, p) => {
            // keep very short fragments ("Dạ,", "Ừm,") attached to the next phrase for flow
            if (acc.length && acc[acc.length - 1].split(/\s+/).length <= 1) {
              acc[acc.length - 1] = `${acc[acc.length - 1]} ${p}`;
            } else acc.push(p);
            return acc;
          }, []);

    parts.forEach((part, pi) => {
      const lastInSentence = pi === parts.length - 1;
      const lastOverall = lastInSentence && si === sentences.length - 1;
      let rate = baseRate * prof.rate * jitter(0.025);
      let pitch = rolePitch * prof.pitch * jitter(0.02);
      if (isQuestion && lastInSentence) pitch *= 1.05;
      if (isExclaim) rate *= 1.04;
      // Speakers slow slightly on the final phrase of a sentence.
      if (lastInSentence && !natural) rate *= 0.96;
      const basePause = lastInSentence ? (isEllipsis ? 620 : 300 + Math.random() * 160) : 110 + Math.random() * 90;
      chunks.push({
        text: part,
        rate: Math.min(1.5, Math.max(0.6, rate)),
        pitch: Math.min(1.6, Math.max(0.6, pitch)),
        volume: prof.volume,
        pauseAfterMs: lastOverall ? 0 : Math.round(basePause * prof.pause * (natural ? 0.6 : 1)),
      });
    });
  });
  return chunks;
}

/* Keep references to live utterances: Chrome garbage-collects them otherwise and onend never fires. */
const liveUtterances = new Set<SpeechSynthesisUtterance>();

/* ------------------------------------------------------------------ */
/*  Persistent HTML5 Audio + AudioContext unlock & Cloud /api/tts      */
/*  Guarantees crisp Vietnamese & English speech on Vercel across      */
/*  Chrome, Safari, iOS, Android, Firefox, Edge & in-app WebViews.     */
/* ------------------------------------------------------------------ */

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
const MAX_CLOUD_CHUNK_LEN = 160;
const MAX_BLOB_CACHE_ENTRIES = 40;

let sharedAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;
let cloudAudioActive = false;
let cloudRetryAfter = 0;
let nativeNeuralDegraded = false;
let activeQueueToken = 0;

const audioBlobCache = new Map<string, string>();
const inflightPrefetch = new Set<string>();

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
    sharedAudio.setAttribute('playsinline', '');
    sharedAudio.setAttribute('webkit-playsinline', '');
  }
  return sharedAudio;
}

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Synchronously unlocks Web Audio, HTML5 <audio>, and speechSynthesis inside a
 * user gesture so subsequent async or multi-turn speech never hits autoplay locks.
 */
export function unlockAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const ctx = getSharedAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    /* ignore */
  }
  try {
    if ('speechSynthesis' in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  } catch {
    /* ignore */
  }
  if (!audioUnlocked && !cloudAudioActive) {
    const audio = getSharedAudio();
    if (audio && audio.paused) {
      audioUnlocked = true;
      audio.muted = true;
      audio.src = SILENT_WAV_DATA_URI;
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (audio.src === SILENT_WAV_DATA_URI && !cloudAudioActive) {
            audio.pause();
            audio.currentTime = 0;
            audio.muted = false;
          }
        }).catch(() => {
          if (audio.src === SILENT_WAV_DATA_URI && !cloudAudioActive) {
            audio.muted = false;
            audioUnlocked = false;
          }
        });
      } else {
        audio.muted = false;
      }
    }
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const onFirstGesture = () => {
    unlockAudio();
    if (audioUnlocked) {
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('touchstart', onFirstGesture, true);
      window.removeEventListener('click', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    }
  };
  window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
  window.addEventListener('click', onFirstGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
}

export function buildCloudTtsUrl(text: string, lang: Language, role: SpeakerRole = 'doctor'): string {
  const ttsLang = lang === 'vi' ? 'vi' : role === 'student_en' ? 'en-IN' : 'en';
  const base = API_BASE ? API_BASE.replace(/\/$/, '') : '';
  return `${base}/api/tts?lang=${encodeURIComponent(ttsLang)}&text=${encodeURIComponent(text)}`;
}

/**
 * Splits normalized speech text into natural sentence/clause chunks <= maxLen
 * characters so /api/tts synthesizes quickly without truncating any word.
 */
export function splitForCloudTts(raw: string, lang: Language, maxLen = MAX_CLOUD_CHUNK_LEN): string[] {
  const normalized = normalizeForSpeech(raw, lang);
  if (!normalized) return [];

  const pushWrapped = (segment: string, out: string[]) => {
    const clean = segment.trim();
    if (!clean) return;
    if (clean.length <= maxLen) {
      out.push(clean);
      return;
    }
    const clauses = clean.split(/(?<=[,;:])\s+/);
    let buf = '';
    for (const clause of clauses) {
      if (!clause.trim()) continue;
      if (buf && buf.length + 1 + clause.length <= maxLen) {
        buf = `${buf} ${clause}`;
        continue;
      }
      if (buf) {
        out.push(buf.trim());
        buf = '';
      }
      if (clause.length <= maxLen) {
        buf = clause;
      } else {
        const words = clause.split(/\s+/);
        for (const w of words) {
          if (!w) continue;
          if (!buf) {
            buf = w.slice(0, maxLen);
          } else if (buf.length + 1 + w.length <= maxLen) {
            buf = `${buf} ${w}`;
          } else {
            out.push(buf.trim());
            buf = w.slice(0, maxLen);
          }
        }
      }
    }
    if (buf.trim()) out.push(buf.trim());
  };

  const sentences = normalized.match(/[^.!?…]+[.!?…]*/g) ?? [normalized];
  const chunks: string[] = [];
  for (const s of sentences) {
    pushWrapped(s, chunks);
  }
  return chunks;
}

function rememberBlobUrl(key: string, blobUrl: string): void {
  if (audioBlobCache.has(key)) {
    URL.revokeObjectURL(blobUrl);
    return;
  }
  if (audioBlobCache.size >= MAX_BLOB_CACHE_ENTRIES) {
    const oldestKey = audioBlobCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = audioBlobCache.get(oldestKey);
      audioBlobCache.delete(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
    }
  }
  audioBlobCache.set(key, blobUrl);
}

function prefetchCloudAudio(url: string): void {
  if (
    typeof fetch === 'undefined' ||
    typeof URL === 'undefined' ||
    !URL.createObjectURL ||
    audioBlobCache.has(url) ||
    inflightPrefetch.has(url) ||
    Date.now() < cloudRetryAfter
  ) {
    return;
  }
  inflightPrefetch.add(url);
  fetch(url)
    .then(async (res) => {
      if (!res.ok) return;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('audio')) return;
      const blob = await res.blob();
      if (blob.size >= 256) {
        rememberBlobUrl(url, URL.createObjectURL(blob));
      }
    })
    .catch(() => {
      /* prefetch failure is silent; actual playback handles fallback */
    })
    .finally(() => {
      inflightPrefetch.delete(url);
    });
}

function canUseCloudTts(): boolean {
  return isOnlineBrowser() && typeof Audio !== 'undefined' && Date.now() >= cloudRetryAfter;
}

function stopSharedAudio(): void {
  cloudAudioActive = false;
  if (!sharedAudio) return;
  try {
    sharedAudio.onplaying = null;
    sharedAudio.onended = null;
    sharedAudio.onerror = null;
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
  } catch {
    /* ignore */
  }
}

interface CloudSegment {
  itemIndex: number;
  url: string;
  playbackRate: number;
  volume: number;
  pauseAfterMs: number;
  isFirstInItem: boolean;
  isLastInItem: boolean;
}

function buildCloudSegments(items: SpeechQueueItem[], startIdx: number, baseRate: number): CloudSegment[] {
  const segs: CloudSegment[] = [];
  for (let idx = startIdx; idx < items.length; idx += 1) {
    const item = items[idx];
    const emotion = item.emotion ?? (item.role === 'doctor' ? 'warm' : 'neutral');
    const prof = EMOTION_PROFILE[emotion];
    const rate = Math.min(1.35, Math.max(0.72, (item.rate ?? baseRate) * prof.rate));
    const parts = splitForCloudTts(item.text.slice(0, 1200), item.lang);
    const nextItem = items[idx + 1];
    parts.forEach((part, pi) => {
      const isLastInItem = pi === parts.length - 1;
      const isLastOverall = isLastInItem && idx === items.length - 1;
      const pauseAfterMs = isLastOverall
        ? 0
        : isLastInItem
          ? nextItem && nextItem.role !== item.role
            ? 420
            : 220
          : 120;
      segs.push({
        itemIndex: idx,
        url: buildCloudTtsUrl(part, item.lang, item.role),
        playbackRate: rate,
        volume: prof.volume,
        pauseAfterMs,
        isFirstInItem: pi === 0,
        isLastInItem,
      });
    });
  }
  return segs;
}

function playCloudItems(
  items: SpeechQueueItem[],
  startIdx: number,
  baseRate: number,
  isCurrent: () => boolean,
  handlers: {
    onDone: () => void;
    onFallbackToNative: (failedItemIdx: number) => void;
    onHardError: () => void;
  }
): boolean {
  const audio = getSharedAudio();
  if (!audio) return false;
  const segs = buildCloudSegments(items, startIdx, baseRate);
  if (!segs.length) {
    handlers.onDone();
    return true;
  }

  let watchdog: number | null = null;
  const clearWatchdog = () => {
    if (watchdog !== null) {
      window.clearTimeout(watchdog);
      watchdog = null;
    }
  };

  const runSeg = (sIdx: number) => {
    if (!isCurrent()) {
      clearWatchdog();
      return;
    }
    if (sIdx >= segs.length) {
      clearWatchdog();
      cloudAudioActive = false;
      handlers.onDone();
      return;
    }
    const seg = segs[sIdx];
    const item = items[seg.itemIndex];
    if (segs[sIdx + 1]) {
      prefetchCloudAudio(segs[sIdx + 1].url);
    }

    let settled = false;
    let startedThisSeg = false;
    const failSegment = () => {
      if (settled || !isCurrent()) return;
      settled = true;
      clearWatchdog();
      stopSharedAudio();
      cloudRetryAfter = Date.now() + 30_000;
      handlers.onFallbackToNative(seg.itemIndex);
    };

    const markStarted = () => {
      if (startedThisSeg || !isCurrent()) return;
      startedThisSeg = true;
      clearWatchdog();
      audioUnlocked = true;
      if (seg.isFirstInItem) {
        item.onStart?.();
      }
    };

    clearWatchdog();
    watchdog = window.setTimeout(failSegment, 9000);

    cloudAudioActive = true;
    audio.onplaying = markStarted;
    audio.onended = () => {
      if (settled || !isCurrent()) return;
      settled = true;
      clearWatchdog();
      if (seg.isLastInItem) {
        item.onEnd?.();
      }
      if (seg.pauseAfterMs > 0) {
        window.setTimeout(() => runSeg(sIdx + 1), seg.pauseAfterMs);
      } else {
        runSeg(sIdx + 1);
      }
    };
    audio.onerror = failSegment;

    const cached = audioBlobCache.get(seg.url);
    audio.muted = false;
    audio.volume = seg.volume;
    audio.src = cached ?? seg.url;
    try {
      audio.playbackRate = seg.playbackRate;
    } catch {
      /* ignore unsupported playbackRate */
    }
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (!isCurrent()) {
            stopSharedAudio();
            return;
          }
          markStarted();
          // Cache audio in background for instant replay next time
          if (!cached) prefetchCloudAudio(seg.url);
        })
        .catch((err) => {
          if (!isCurrent()) return;
          if (err && (err as { name?: string }).name === 'AbortError') return;
          failSegment();
        });
    }
  };

  runSeg(0);
  return true;
}

function speakChunks(
  chunks: ProsodyChunk[],
  voice: SpeechSynthesisVoice | undefined,
  fallbackLang: Language,
  isCurrent: () => boolean,
  handlers: { onStart?: () => void; onDone: () => void; onError?: () => void }
): void {
  let started = false;
  let startWatchdog: number | null = null;
  const clearWatchdog = () => {
    if (startWatchdog !== null) {
      window.clearTimeout(startWatchdog);
      startWatchdog = null;
    }
  };

  const run = (i: number) => {
    if (!isCurrent()) {
      clearWatchdog();
      return;
    }
    if (i >= chunks.length) {
      clearWatchdog();
      handlers.onDone();
      return;
    }
    const c = chunks[i];
    const u = new SpeechSynthesisUtterance(c.text);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    } else {
      u.lang = fallbackLang === 'vi' ? 'vi-VN' : 'en-US';
    }
    u.rate = c.rate;
    u.pitch = c.pitch;
    u.volume = c.volume;
    liveUtterances.add(u);

    let failedEarly = false;
    if (i === 0) {
      clearWatchdog();
      startWatchdog = window.setTimeout(() => {
        if (!started && isCurrent()) {
          failedEarly = true;
          liveUtterances.delete(u);
          try {
            window.speechSynthesis.cancel();
          } catch {
            /* ignore */
          }
          handlers.onError?.();
        }
      }, 2200);
    }

    u.onstart = () => {
      clearWatchdog();
      if (!started && isCurrent()) {
        started = true;
        handlers.onStart?.();
      }
    };
    u.onend = () => {
      clearWatchdog();
      liveUtterances.delete(u);
      if (failedEarly || !isCurrent()) return;
      if (c.pauseAfterMs > 0) window.setTimeout(() => run(i + 1), c.pauseAfterMs);
      else run(i + 1);
    };
    u.onerror = (ev) => {
      clearWatchdog();
      liveUtterances.delete(u);
      if (failedEarly || !isCurrent()) return;
      const errCode = (ev as SpeechSynthesisErrorEvent).error;
      if (errCode === 'interrupted' || errCode === 'canceled') return;
      if (!started) {
        failedEarly = true;
        handlers.onError?.();
        return;
      }
      run(i + 1);
    };
    window.speechSynthesis.speak(u);
  };
  run(0);
}

export function subscribeVoices(cb: (avail: VoiceAvailability) => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const handler = () => cb(getVoiceAvailability());
  if ('speechSynthesis' in window) {
    window.speechSynthesis.addEventListener?.('voiceschanged', handler);
  }
  window.addEventListener('online', handler);
  window.addEventListener('offline', handler);
  handler();
  return () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
    }
    window.removeEventListener('online', handler);
    window.removeEventListener('offline', handler);
  };
}

export function playSoftActivationTone(role: SpeakerRole = 'doctor'): void {
  if (typeof window === 'undefined') return;
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startFreq = role === 'patient' ? 493.88 : 587.33; // B4 warm vs D5 clear
    const endFreq = role === 'patient' ? 659.25 : 880.0;
    osc.frequency.setValueAtTime(startFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch {
    // Ignore autoplay restrictions
  }
}

function onlyOneVietnameseVoice(voices: SpeechSynthesisVoice[]): boolean {
  return voices.filter((v) => v.lang.toLowerCase().startsWith('vi')).length <= 1;
}

function unavailableMessage(lang: Language): TtsResult {
  return {
    ok: false,
    messageVi:
      lang === 'vi'
        ? 'Chưa phát được âm thanh tiếng Việt. Vui lòng kiểm tra kết nối mạng hoặc bật loa thiết bị.'
        : 'Chưa phát được âm thanh tiếng Anh trên thiết bị.',
    messageEn:
      lang === 'vi'
        ? 'Vietnamese audio unavailable. Please check your network connection or device audio.'
        : 'English audio unavailable on this device.',
  };
}

/**
 * Speaks one utterance with human-like phrasing: breath-group pauses,
 * emotion-driven rate/pitch and automatic Cloud MP3 (/api/tts) + Web Speech hybrid engine.
 */
export function speakText(text: string, lang: Language, options: SpeakOptions = {}): TtsResult {
  const clean = text.trim().slice(0, 1200);
  if (!clean) {
    return { ok: false, messageVi: 'Không có nội dung để đọc.', messageEn: 'No text to read.' };
  }
  return speakSequence(
    [
      {
        text: clean,
        lang,
        role: options.role ?? 'doctor',
        sex: options.sex,
        emotion: options.emotion,
        rate: options.rate,
        onStart: options.onStart,
      },
    ],
    options.rate ?? 0.95,
    options.onEnd,
    options.onError
  );
}

/**
 * Speaks a natural back-and-forth multi-turn sequence (patient → optional EN
 * bridge → doctor) using the best available engine:
 *  1. Microsoft Edge native neural voices (HoaiMy / NamMinh) when present & healthy
 *  2. MediBridge Server Cloud TTS (/api/tts audio/mpeg) on Chrome, Safari, iOS, Android, etc.
 *  3. Automatic bidirectional fallback to local Web Speech when offline or if cloud fails.
 */
export function speakSequence(
  items: SpeechQueueItem[],
  baseRate = 0.95,
  onSequenceEnd?: () => void,
  onFirstError?: () => void
): TtsResult {
  if (!items.length) {
    return { ok: false, messageVi: 'Không có hội thoại.', messageEn: 'Empty sequence.' };
  }
  if (typeof window === 'undefined') {
    onSequenceEnd?.();
    return {
      ok: false,
      messageVi: 'Thiết bị không hỗ trợ phát âm.',
      messageEn: 'Speech synthesis unavailable.',
    };
  }

  const hasNativeSynth = 'speechSynthesis' in window;
  const cloudReady = canUseCloudTts();
  if (!hasNativeSynth && !cloudReady) {
    onFirstError?.();
    onSequenceEnd?.();
    return unavailableMessage(items[0].lang);
  }

  activeQueueToken += 1;
  const myToken = activeQueueToken;
  const isCurrent = () => myToken === activeQueueToken;

  stopSharedAudio();
  const synth = hasNativeSynth ? window.speechSynthesis : null;
  const wasSpeakingNative = Boolean(synth && (synth.speaking || synth.pending));
  if (synth && wasSpeakingNative) {
    synth.cancel();
    synth.resume?.();
  }

  let finished = false;
  let keepAlive: number | null = null;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (keepAlive !== null) {
      window.clearInterval(keepAlive);
      keepAlive = null;
    }
    onSequenceEnd?.();
  };

  let voices = synth ? synth.getVoices() : [];
  const firstVoice = synth ? pickBestVoice(voices, items[0].lang, items[0].role, items[0].sex) : undefined;

  const startNativeFrom = (startIdx: number, allowCloudFallback: boolean) => {
    if (!isCurrent()) return;
    if (!synth) {
      onFirstError?.();
      finish();
      return;
    }
    voices = synth.getVoices();
    if (keepAlive === null) {
      keepAlive = window.setInterval(() => {
        if (!isCurrent()) {
          if (keepAlive !== null) {
            window.clearInterval(keepAlive);
            keepAlive = null;
          }
          return;
        }
        if (synth.paused) synth.resume();
      }, 4000);
    }

    const runIndex = (idx: number) => {
      if (!isCurrent()) {
        finish();
        return;
      }
      if (idx >= items.length) {
        finish();
        return;
      }
      const item = items[idx];
      const voice = pickBestVoice(voices, item.lang, item.role, item.sex);
      const single = item.lang === 'vi' && onlyOneVietnameseVoice(voices);
      const chunks = planProsody(
        item.text.slice(0, 1200),
        item.lang,
        item.role,
        item.rate ?? baseRate,
        item.emotion ?? (item.role === 'doctor' ? 'warm' : 'neutral'),
        Boolean(voice && isNaturalVoice(voice)),
        single
      );
      if (!chunks.length) {
        runIndex(idx + 1);
        return;
      }
      speakChunks(chunks, voice, item.lang, isCurrent, {
        onStart: item.onStart,
        onError: () => {
          if (!isCurrent()) return;
          if (allowCloudFallback && canUseCloudTts()) {
            nativeNeuralDegraded = true;
            if (keepAlive !== null) {
              window.clearInterval(keepAlive);
              keepAlive = null;
            }
            playCloudItems(items, idx, baseRate, isCurrent, {
              onDone: finish,
              onFallbackToNative: () => {
                onFirstError?.();
                finish();
              },
              onHardError: () => {
                onFirstError?.();
                finish();
              },
            });
            return;
          }
          if (idx === startIdx) onFirstError?.();
          finish();
        },
        onDone: () => {
          item.onEnd?.();
          const next = items[idx + 1];
          const gap = next && next.role !== item.role ? 480 + Math.random() * 220 : 240;
          window.setTimeout(() => runIndex(idx + 1), gap);
        },
      });
    };

    if (wasSpeakingNative && startIdx === 0) {
      window.setTimeout(() => runIndex(startIdx), 60);
    } else {
      // Speak synchronously to preserve browser user-activation gesture on HTTPS
      runIndex(startIdx);
    }
  };

  // Prefer Microsoft Edge's built-in Neural voices (HoaiMy / NamMinh) when available & healthy.
  const preferEdgeNeural =
    Boolean(synth) &&
    !nativeNeuralDegraded &&
    isEdgeNeuralVoice(firstVoice) &&
    items.every((it) => Boolean(pickBestVoice(voices, it.lang, it.role, it.sex)));

  if (preferEdgeNeural && firstVoice) {
    startNativeFrom(0, cloudReady);
    return {
      ok: true,
      voiceName: `${firstVoice.name} (${firstVoice.lang})`,
      messageVi: `🔊 ${firstVoice.name} · giọng tự nhiên`,
      messageEn: `🔊 ${firstVoice.name} · natural voice`,
    };
  }

  // Primary cross-browser engine on Vercel: /api/tts audio/mpeg through persistent unlocked <audio>
  if (cloudReady) {
    const started = playCloudItems(items, 0, baseRate, isCurrent, {
      onDone: finish,
      onFallbackToNative: (failedIdx) => {
        if (synth) {
          startNativeFrom(failedIdx, false);
        } else {
          onFirstError?.();
          finish();
        }
      },
      onHardError: () => {
        onFirstError?.();
        finish();
      },
    });
    if (started) {
      return {
        ok: true,
        voiceName: items[0].lang === 'vi' ? 'MediBridge Cloud VI' : 'MediBridge Cloud EN',
        messageVi:
          items[0].lang === 'vi'
            ? '🔊 Giọng đọc tiếng Việt (MediBridge Audio)'
            : '🔊 Giọng đọc tiếng Anh (MediBridge Audio)',
        messageEn:
          items[0].lang === 'vi'
            ? '🔊 Vietnamese Audio (MediBridge TTS)'
            : '🔊 English Audio (MediBridge TTS)',
      };
    }
  }

  // Offline / fallback path: native browser Web Speech
  if (synth) {
    if (voices.length === 0) {
      let resolved = false;
      const onVoices = () => {
        if (resolved || !isCurrent()) return;
        resolved = true;
        synth.removeEventListener?.('voiceschanged', onVoices);
        startNativeFrom(0, false);
      };
      synth.addEventListener?.('voiceschanged', onVoices);
      window.setTimeout(onVoices, 900);
      return {
        ok: true,
        messageVi: '🔊 Đang tải giọng đọc thiết bị…',
        messageEn: '🔊 Loading device voice…',
      };
    }
    startNativeFrom(0, false);
    const natural = firstVoice ? isNaturalVoice(firstVoice) : false;
    return {
      ok: true,
      voiceName: firstVoice ? `${firstVoice.name} (${firstVoice.lang})` : items[0].lang,
      messageVi: firstVoice
        ? `🔊 ${firstVoice.name}${natural ? ' · giọng tự nhiên' : ''}`
        : '🔊 Giọng đọc mặc định của thiết bị',
      messageEn: firstVoice
        ? `🔊 ${firstVoice.name}${natural ? ' · natural voice' : ''}`
        : '🔊 Device default speech voice',
    };
  }

  onFirstError?.();
  finish();
  return unavailableMessage(items[0].lang);
}

export function stopSpeaking(): void {
  activeQueueToken += 1;
  liveUtterances.clear();
  stopSharedAudio();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/* ---------------- Local speech recognition (opt-in microphone) ---------------- */

interface MinimalRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onaudiostart?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

/**
 * Merges a new speech recognition segment onto previously committed text while
 * stripping overlapping prefixes that Android Chrome occasionally repeats.
 */
export function mergeTranscript(committed: string, nextPart: string): string {
  const prev = committed.replace(/\s+/g, ' ').trim();
  const next = nextPart.replace(/\s+/g, ' ').trim();
  if (!prev) return next;
  if (!next) return prev;
  const prevLower = prev.toLocaleLowerCase('vi');
  const nextLower = next.toLocaleLowerCase('vi');
  if (nextLower === prevLower || prevLower.endsWith(nextLower)) return prev;
  if (nextLower.startsWith(prevLower)) return next;

  // Check word-level suffix/prefix overlap (up to 6 words)
  const prevWords = prev.split(' ');
  const nextWords = next.split(' ');
  const maxOverlap = Math.min(6, prevWords.length, nextWords.length);
  for (let k = maxOverlap; k >= 1; k -= 1) {
    const tail = prevWords.slice(-k).join(' ').toLocaleLowerCase('vi');
    const head = nextWords.slice(0, k).join(' ').toLocaleLowerCase('vi');
    if (tail === head) {
      return `${prev} ${nextWords.slice(k).join(' ')}`.trim();
    }
  }
  return `${prev} ${next}`.trim();
}

function pickBestAlternative(res: ArrayLike<{ transcript: string }>): string {
  for (let i = 0; i < res.length; i += 1) {
    const t = res[i]?.transcript?.trim();
    if (t) return t;
  }
  return '';
}

export function isSpeechRecognitionSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
  );
}

/**
 * Starts browser speech recognition. Returns a stop function.
 * NOTE: in Chrome/Edge audio is processed by the browser vendor's cloud
 * service, so the UI must ask for explicit consent before calling this.
 */
export function startListening(
  lang: Language,
  handlers: {
    onPartial?: (text: string) => void;
    onFinal: (text: string) => void;
    onError?: (code: string) => void;
    onEnd?: () => void;
  },
  opts: { continuous?: boolean; keepSpeech?: boolean } = {}
): () => void {
  const w = window as unknown as {
    SpeechRecognition?: new () => MinimalRecognition;
    webkitSpeechRecognition?: new () => MinimalRecognition;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) {
    handlers.onError?.('unsupported');
    handlers.onEnd?.();
    return () => {};
  }
  if (!opts.keepSpeech) stopSpeaking();
  const rec = new Ctor();
  rec.lang = lang === 'vi' ? 'vi-VN' : 'en-IN';
  rec.interimResults = true;
  rec.continuous = isMobileBrowser() ? false : Boolean(opts.continuous);
  rec.maxAlternatives = 3;
  rec.onresult = (ev) => {
    let interim = '';
    let finalText = '';
    for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
      const r = ev.results[i];
      const phrase = pickBestAlternative(r);
      if (!phrase) continue;
      if (r.isFinal) finalText += `${phrase} `;
      else interim += `${phrase} `;
    }
    if (interim.trim()) handlers.onPartial?.(interim.trim());
    if (finalText.trim()) handlers.onFinal(finalText.trim().slice(0, MAX_INPUT_LEN));
  };
  rec.onerror = (ev) => handlers.onError?.(ev.error);
  rec.onend = () => handlers.onEnd?.();
  try {
    rec.start();
  } catch {
    handlers.onError?.('start_failed');
    handlers.onEnd?.();
  }
  return () => {
    try {
      rec.stop();
    } catch {
      /* already stopped */
    }
  };
}

/* ---------------- Robust listening session (encounter mode) ----------------
 * Fixes for answers being missed or cut off on mobile & desktop:
 *  - waits up to `initialTimeoutMs` (15–20 s) for the patient to START speaking;
 *  - extends immediately on `onsoundstart` / `onspeechstart` before cloud STT returns text;
 *  - uses single-utterance mode + transparent restart on mobile Chrome/Safari to avoid
 *    Android's broken `continuous=true` duplication/stall bug;
 *  - deduplicates overlapping prefixes via `mergeTranscript`;
 *  - preserves interim words when ending the turn.
 */
export interface ListeningSession {
  /** End the turn now and deliver what has been heard. */
  finish: () => void;
  /** Cancel without delivering. */
  cancel: () => void;
}

export function createListeningSession(
  lang: Language,
  handlers: {
    onText: (fullText: string, isFinalPart: boolean) => void;
    onSpeechStart?: () => void;
    onDone: (text: string) => void;
    onError?: (code: string) => void;
  },
  opts: { initialTimeoutMs?: number; endSilenceMs?: number; maxMs?: number } = {}
): ListeningSession {
  const initialTimeout = opts.initialTimeoutMs ?? 15000;
  const endSilence = opts.endSilenceMs ?? 3000;
  const maxMs = opts.maxMs ?? 120000;
  const mobile = isMobileBrowser();
  const w = window as unknown as {
    SpeechRecognition?: new () => MinimalRecognition;
    webkitSpeechRecognition?: new () => MinimalRecognition;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) {
    handlers.onError?.('unsupported');
    handlers.onDone('');
    return { finish: () => {}, cancel: () => {} };
  }

  let committed = ''; // text from previous recognition instances
  let currentFinal = ''; // finals of the live instance
  let currentInterim = '';
  let heardSpeech = false;
  let heardSound = false;
  let closed = false;
  let restarts = 0;
  let abortedCount = 0;
  let rec: MinimalRecognition | null = null;
  let timer: number | null = null;
  const startedAt = Date.now();

  const fullText = () => {
    const live = mergeTranscript(currentFinal, currentInterim);
    return mergeTranscript(committed, live);
  };
  const clear = () => {
    if (timer) window.clearTimeout(timer);
    timer = null;
  };
  const arm = (ms: number) => {
    clear();
    timer = window.setTimeout(() => finish(), ms);
  };

  function deliver() {
    if (closed) return;
    closed = true;
    clear();
    handlers.onDone(fullText().slice(0, 1200));
  }

  function finish() {
    if (closed) return;
    // keep interim words: deliver what we have right now, then stop the engine
    const r = rec;
    rec = null;
    deliver();
    try {
      r?.abort();
    } catch {
      /* ignore */
    }
  }

  function start() {
    if (closed) return;
    const r = new Ctor!();
    rec = r;
    r.lang = lang === 'vi' ? 'vi-VN' : 'en-IN';
    r.interimResults = true;
    // On mobile Android/iOS, continuous=false + transparent onend restart is vastly more reliable
    r.continuous = !mobile;
    r.maxAlternatives = 3;
    currentFinal = '';
    currentInterim = '';

    const noteVoiceActivity = () => {
      if (rec !== r || closed) return;
      if (!heardSound) {
        heardSound = true;
        handlers.onSpeechStart?.();
      }
      // Give cloud STT plenty of time to return interim tokens while patient is talking
      arm(Math.max(endSilence + 2000, 4800));
    };

    r.onsoundstart = noteVoiceActivity;
    r.onspeechstart = noteVoiceActivity;

    r.onresult = (ev) => {
      if (rec !== r) return;
      let fin = '';
      let interim = '';
      // rebuild from all results of this instance: robust to resultIndex quirks
      for (let i = 0; i < ev.results.length; i += 1) {
        const res = ev.results[i];
        const phrase = pickBestAlternative(res);
        if (!phrase) continue;
        if (res.isFinal) fin = mergeTranscript(fin, phrase);
        else interim = mergeTranscript(interim, phrase);
      }
      const wasFinalGrowth = fin.trim().length > currentFinal.trim().length;
      currentFinal = fin.trim();
      currentInterim = interim.trim();
      if (!heardSpeech && fullText()) {
        heardSpeech = true;
        heardSound = true;
        handlers.onSpeechStart?.();
      }
      handlers.onText(fullText(), wasFinalGrowth);
      if (heardSpeech) arm(endSilence);
      if (Date.now() - startedAt > maxMs) finish();
    };

    r.onerror = (ev) => {
      if (rec !== r) return;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'audio-capture') {
        handlers.onError?.(ev.error);
        rec = null;
        deliver();
        return;
      }
      if (ev.error === 'network') {
        handlers.onError?.('network');
      }
      if (ev.error === 'aborted') {
        abortedCount += 1;
        if (abortedCount >= 2 && !heardSpeech) {
          handlers.onError?.('audio-capture');
          rec = null;
          deliver();
        }
      }
      // 'no-speech' and transient aborts → handled cleanly by onend restart
    };

    r.onend = () => {
      if (rec !== r || closed) return;
      // Browser stopped on its own: keep what we heard and listen again
      const live = mergeTranscript(currentFinal, currentInterim);
      committed = mergeTranscript(committed, live);
      currentFinal = '';
      currentInterim = '';
      const elapsed = Date.now() - startedAt;
      if (restarts < 14 && elapsed < maxMs) {
        restarts += 1;
        // Shorter restart delay on mobile so continuous conversation feels seamless
        window.setTimeout(start, mobile ? 90 : 120);
      } else {
        deliver();
      }
    };

    try {
      r.start();
    } catch {
      window.setTimeout(() => {
        if (!closed && rec === r) {
          try {
            r.start();
          } catch {
            handlers.onError?.('start_failed');
            deliver();
          }
        }
      }, 280);
    }
  }

  start();
  arm(initialTimeout); // waiting for the patient to begin
  return {
    finish,
    cancel: () => {
      closed = true;
      clear();
      try {
        rec?.abort();
      } catch {
        /* ignore */
      }
      rec = null;
    },
  };
}

export interface TranslationAdapterResult {
  ok: boolean;
  translatedText: string;
  method: 'curated_match' | 'server_api' | 'unavailable';
  matchedPhraseId?: string;
  noteVi: string;
  noteEn: string;
}

export async function translateUtterance(
  text: string,
  sourceLang: Language,
  serverConsentGranted: boolean
): Promise<TranslationAdapterResult> {
  const clean = text.trim().slice(0, MAX_INPUT_LEN);
  if (!clean) {
    return {
      ok: false,
      translatedText: '',
      method: 'unavailable',
      noteVi: 'Vui lòng nhập nội dung cần đối chiếu.',
      noteEn: 'Please enter text to translate.',
    };
  }

  const norm = clean.toLocaleLowerCase().replace(/[?.!,]/g, '').trim();
  const exact = BILINGUAL_PHRASES.find((p) => {
    const candidate = (sourceLang === 'vi' ? p.vi : p.en)
      .toLocaleLowerCase()
      .replace(/[?.!,]/g, '')
      .trim();
    return candidate === norm || (norm.length >= 12 && candidate.includes(norm));
  });

  if (exact) {
    return {
      ok: true,
      translatedText: sourceLang === 'vi' ? exact.en : exact.vi,
      method: 'curated_match',
      matchedPhraseId: exact.id,
      noteVi: `Khớp câu mẫu nội bộ (${exact.reviewStatus}). Hãy kiểm tra và xác nhận.`,
      noteEn: `Matched local phrase library (${exact.reviewStatus}). Please verify and confirm.`,
    };
  }

  if (API_BASE) {
    if (!serverConsentGranted) {
      return {
        ok: false,
        translatedText: '',
        method: 'unavailable',
        noteVi: 'Cần xác nhận đồng ý trước khi gửi dữ liệu mô phỏng tới máy chủ dịch.',
        noteEn: 'Explicit consent is required before sending text to the translation server.',
      };
    }
    try {
      const resp = await fetch(`${API_BASE.replace(/\/$/, '')}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          sourceLang,
          targetLang: sourceLang === 'vi' ? 'en' : 'vi',
        }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as { translatedText?: string };
      if (!data.translatedText) throw new Error('Empty response');
      return {
        ok: true,
        translatedText: data.translatedText,
        method: 'server_api',
        noteVi: 'Bản dịch từ server adapter — bắt buộc kiểm tra và xác nhận trước khi lưu.',
        noteEn: 'Server adapter translation — review and confirm before recording.',
      };
    } catch {
      return {
        ok: false,
        translatedText: '',
        method: 'unavailable',
        noteVi: 'Kết nối máy chủ dịch không khả dụng.',
        noteEn: 'Translation server unavailable.',
      };
    }
  }

  return {
    ok: false,
    translatedText: '',
    method: 'unavailable',
    noteVi:
      'Chưa cấu hình máy chủ dịch mở (API server unavailable). Chỉ hỗ trợ khớp thư viện câu mẫu hoặc mẫu mô phỏng; không tự bịa bản dịch.',
    noteEn:
      'Open AI translation server not configured (unavailable). Use the structured phrase library, simulated samples, or enter a manual verified translation.',
  };
}

