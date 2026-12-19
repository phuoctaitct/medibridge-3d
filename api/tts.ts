/**
 * Vercel Serverless Function: /api/tts
 * Synthesizes Vietnamese (vi) and English (en / en-IN / en-US / en-GB) speech
 * as audio/mpeg so every browser and mobile device (Chrome, Safari, iOS,
 * Android, Firefox, Edge, in-app WebViews) plays clear audio reliably without
 * depending on OS-installed SpeechSynthesis voice packs.
 *
 * Zero external dependencies · Zero client secrets · Never logs spoken text.
 */

const ALLOWED_LANGS: Record<string, string> = {
  vi: 'vi',
  'vi-vn': 'vi',
  en: 'en',
  'en-us': 'en',
  'en-gb': 'en-GB',
  'en-in': 'en-IN',
};

const MAX_TEXT_LEN = 200;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

function sanitizeText(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= MAX_TEXT_LEN) return cleaned;
  const sliced = cleaned.slice(0, MAX_TEXT_LEN);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > MAX_TEXT_LEN * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim();
}

function buildUpstreamUrls(text: string, tl: string): string[] {
  const q = encodeURIComponent(text);
  const langParam = encodeURIComponent(tl);
  return [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${langParam}&q=${q}`,
    `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${langParam}&q=${q}`,
  ];
}

async function fetchAudioFromUpstream(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'audio/mpeg, audio/*;q=0.9',
        Referer: 'https://translate.google.com/',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      console.error('[api/tts] upstream_http_error', { status: res.status });
      return null;
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('audio') && !contentType.includes('octet-stream')) {
      console.error('[api/tts] unexpected_content_type', { contentType });
      return null;
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 256) {
      console.error('[api/tts] empty_audio_payload', { bytes: buf.byteLength });
      return null;
    }
    return buf;
  } catch (err) {
    console.error('[api/tts] upstream_fetch_failed', {
      code: err instanceof Error ? err.name : 'unknown',
    });
    return null;
  }
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const rawText = url.searchParams.get('text') ?? '';
  const rawLang = (url.searchParams.get('lang') ?? 'vi').toLowerCase().trim();

  const text = sanitizeText(rawText);
  if (!text) {
    return Response.json(
      { error: 'missing_text' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const tl = ALLOWED_LANGS[rawLang] ?? 'vi';
  const urls = buildUpstreamUrls(text, tl);

  for (const upstreamUrl of urls) {
    const audio = await fetchAudioFromUpstream(upstreamUrl);
    if (audio) {
      return new Response(audio, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(audio.byteLength),
          'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
          'X-Content-Type-Options': 'nosniff',
          'X-TTS-Lang': tl,
        },
      });
    }
  }

  return Response.json(
    { error: 'tts_upstream_unavailable' },
    { status: 502, headers: { 'Cache-Control': 'no-store' } }
  );
}
