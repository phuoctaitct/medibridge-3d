import { describe, expect, it } from 'vitest';
import {
  buildCloudTtsUrl,
  mergeTranscript,
  normalizeForSpeech,
  numberToVietnamese,
  splitForCloudTts,
} from '../services/speechAdapter';

describe('speechAdapter Cloud TTS & Normalization', () => {
  it('builds safe /api/tts URLs with Indian English for student_en role and Vietnamese for vi', () => {
    const viUrl = buildCloudTtsUrl('Dạ thưa bác', 'vi', 'doctor');
    expect(viUrl).toContain('/api/tts?lang=vi&text=');
    expect(decodeURIComponent(viUrl)).toContain('Dạ thưa bác');

    const studentUrl = buildCloudTtsUrl('Right lower abdomen pain', 'en', 'student_en');
    expect(studentUrl).toContain('/api/tts?lang=en-IN&text=');

    const doctorEnUrl = buildCloudTtsUrl('Where does it hurt?', 'en', 'doctor');
    expect(doctorEnUrl).toContain('/api/tts?lang=en&text=');
  });

  it('splits long Vietnamese clinical prompts into chunks <= 160 chars without cutting words', () => {
    const longVi =
      'Dạ thưa bác, con là sinh viên y khoa đang thực tập dưới sự hướng dẫn của bác sĩ. Hôm nay bác cảm thấy trong người thế nào, bác đau ở vị trí nào nhất, đau từ lúc nào và có lan đi đâu không ạ?';
    const chunks = splitForCloudTts(longVi, 'vi', 120);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(120);
      expect(c.trim().length).toBeGreaterThan(0);
    }
    expect(chunks.join(' ')).toContain('sinh viên y khoa');
    expect(chunks.join(' ')).toContain('lan đi đâu không ạ?');
  });

  it('normalizes clinical shorthand and scores cleanly before speech synthesis', () => {
    expect(numberToVietnamese(7)).toBe('bảy');
    const viNorm = normalizeForSpeech('BN đau NRS 7/10, uống 500mg.', 'vi');
    expect(viNorm).toContain('bệnh nhân');
    expect(viNorm).toContain('bảy trên mười');
    expect(viNorm).toContain('năm trăm mi-li-gam');

    const enNorm = normalizeForSpeech('Pain NRS 8/10 after 500mg.', 'en');
    expect(enNorm).toContain('8 out of 10');
    expect(enNorm).toContain('500 milligrams');
  });

  it('deduplicates overlapping Android Chrome speech recognition segments cleanly', () => {
    expect(mergeTranscript('tôi bị đau bụng', 'tôi bị đau bụng dưới bên phải')).toBe(
      'tôi bị đau bụng dưới bên phải'
    );
    expect(mergeTranscript('đau bụng dưới', 'bụng dưới bên phải từ sáng')).toBe(
      'đau bụng dưới bên phải từ sáng'
    );
    expect(mergeTranscript('dạ có sốt', 'dạ có sốt')).toBe('dạ có sốt');
    expect(mergeTranscript('tôi tên là Nam', 'năm mươi tuổi')).toBe('tôi tên là Nam năm mươi tuổi');
  });
});
