/* Encounter audio recorder — stays on the device (Blob in memory).
   Uses MediaRecorder (Opus/WebM on Chrome/Edge, MP4/AAC on Safari) and an
   AnalyserNode for a live level meter. Nothing is uploaded. */

export interface EncounterRecorder {
  /** seconds since recording started */
  elapsed: () => number;
  /** 0..1 current input level */
  level: () => number;
  pause: () => void;
  resume: () => void;
  stop: () => Promise<Blob | null>;
  mimeType: string;
}

export function isRecordingSupported(): boolean {
  return typeof window !== 'undefined' && 'MediaRecorder' in window && Boolean(navigator.mediaDevices?.getUserMedia);
}

function pickMime(): string {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const m of options) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* ignore */
    }
  }
  return '';
}

export interface RecorderOptions {
  deviceId?: string;
  /** input boost, 1 = unchanged, up to 4 */
  gain?: number;
  /** browser noise suppression can swallow soft or distant voices */
  noiseSuppression?: boolean;
}

export interface MicDevice {
  id: string;
  label: string;
}

export async function listMicrophones(): Promise<MicDevice[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  return all
    .filter((d) => d.kind === 'audioinput')
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Micro ${i + 1}` }));
}

export async function startRecorder(opts: RecorderOptions = {}): Promise<EncounterRecorder & { setGain: (g: number) => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: opts.deviceId ? { exact: opts.deviceId } : undefined,
      echoCancellation: true,
      noiseSuppression: opts.noiseSuppression ?? true,
      autoGainControl: true,
      channelCount: 1,
      sampleRate: 48000,
    },
  });

  // Processing chain: mic → gain (boost) → compressor (evens out soft/loud
  // speech) → recorder. Falls back to the raw stream if Web Audio fails.
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let gainNode: GainNode | null = null;
  let buf: Uint8Array<ArrayBuffer> | null = null;
  let recordStream: MediaStream = stream;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      ctx = new AC();
      const src = ctx.createMediaStreamSource(stream);
      gainNode = ctx.createGain();
      gainNode.gain.value = Math.min(4, Math.max(0.5, opts.gain ?? 1.6));
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -30;
      comp.knee.value = 20;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.25;
      analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      const dest = ctx.createMediaStreamDestination();
      src.connect(gainNode);
      gainNode.connect(comp);
      comp.connect(dest);
      comp.connect(analyser);
      buf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      recordStream = dest.stream;
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    }
  } catch {
    recordStream = stream;
  }

  const mimeType = pickMime();
  const rec = new MediaRecorder(recordStream, mimeType ? { mimeType, audioBitsPerSecond: 64000 } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  rec.start(1000); // 1 s slices: a crash or tab close loses at most a second

  const t0 = performance.now();
  let pausedAt: number | null = null;
  let pausedTotal = 0;

  return {
    setGain: (g: number) => {
      if (gainNode) gainNode.gain.value = Math.min(4, Math.max(0.5, g));
    },
    mimeType: rec.mimeType || mimeType || 'audio/webm',
    elapsed: () => ((pausedAt ?? performance.now()) - t0 - pausedTotal) / 1000,
    level: () => {
      if (!analyser || !buf) return 0;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i += 1) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / buf.length) * 4);
    },
    pause: () => {
      if (rec.state === 'recording') {
        rec.pause();
        pausedAt = performance.now();
      }
    },
    resume: () => {
      if (rec.state === 'paused') {
        rec.resume();
        if (pausedAt !== null) pausedTotal += performance.now() - pausedAt;
        pausedAt = null;
      }
    },
    stop: () =>
      new Promise<Blob | null>((resolve) => {
        const finish = () => {
          stream.getTracks().forEach((t) => t.stop());
          ctx?.close().catch(() => {});
          resolve(chunks.length ? new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' }) : null);
        };
        if (rec.state === 'inactive') finish();
        else {
          rec.onstop = finish;
          rec.stop();
        }
      }),
  };
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
