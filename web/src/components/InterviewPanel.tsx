import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  MicOff,
  Search,
  Volume2,
} from './Icons';
import { ANSWER_OPTIONS, INFORMANT_OPTIONS } from '../data/painOptions';
import { BILINGUAL_PHRASES, PHRASE_CATEGORIES } from '../data/phrases';
import { SIMULATED_DIALOGUE_SAMPLES } from '../data/simulations';
import { getSpeechAdapterStatus, translateUtterance } from '../services/speechAdapter';
import type {
  AnswerCode,
  BidirectionalUtterance,
  InformantRole,
  Language,
  PhraseCategory,
  RecordedPhraseAnswer,
} from '../types/clinical';
import { auditBilingualFidelity } from '../utils/clinicalSafety';

interface InterviewPanelProps {
  lang: Language;
  answers: Record<string, RecordedPhraseAnswer>;
  utterances: BidirectionalUtterance[];
  onRecordAnswer: (phraseId: string, answer: AnswerCode, note?: string, informant?: InformantRole) => void;
  onAddUtterance: (u: BidirectionalUtterance) => void;
  onToggleConfirmUtterance: (id: string) => void;
  onSpeak: (text: string, targetLang: Language) => void;
}

export const InterviewPanel: React.FC<InterviewPanelProps> = ({
  lang,
  answers,
  utterances,
  onRecordAnswer,
  onAddUtterance,
  onToggleConfirmUtterance,
  onSpeak,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<PhraseCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeNotePhrase, setActiveNotePhrase] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  // Bidirectional speech/translation workspace state
  const [direction, setDirection] = useState<'vi_to_en' | 'en_to_vi'>('vi_to_en');
  const [sourceDraft, setSourceDraft] = useState('');
  const [targetDraft, setTargetDraft] = useState('');
  const [utterInformant, setUtterInformant] = useState<InformantRole>('patient');
  const [adapterNotice, setAdapterNotice] = useState<string>('');
  const [sourceMethod, setSourceMethod] = useState<BidirectionalUtterance['sourceMethod']>('manual_entry');
  const [serverConsent, setServerConsent] = useState(false);
  const [micConsent, setMicConsent] = useState(false);

  const adapterStatus = useMemo(() => getSpeechAdapterStatus(), []);

  const filteredPhrases = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase();
    return BILINGUAL_PHRASES.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.en.toLowerCase().includes(q) ||
        p.vi.toLocaleLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery]);

  const safetyAudit = useMemo(() => {
    if (!sourceDraft.trim() || !targetDraft.trim()) return null;
    return auditBilingualFidelity(
      sourceDraft,
      targetDraft,
      direction === 'vi_to_en' ? 'vi' : 'en'
    );
  }, [sourceDraft, targetDraft, direction]);

  const handleTranslate = async () => {
    const srcLang: Language = direction === 'vi_to_en' ? 'vi' : 'en';
    const res = await translateUtterance(sourceDraft, srcLang, serverConsent);
    setAdapterNotice(lang === 'vi' ? res.noteVi : res.noteEn);
    if (res.ok) {
      setTargetDraft(res.translatedText);
      setSourceMethod(res.method === 'curated_match' ? 'curated_match' : 'server_api');
    }
  };

  const handleLoadSample = (sampleId: string) => {
    const sample = SIMULATED_DIALOGUE_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    setDirection(sample.direction);
    setSourceDraft(sample.sourceText);
    setTargetDraft(sample.referenceTranslation);
    setSourceMethod('simulated_sample');
    setUtterInformant(sample.direction === 'vi_to_en' ? 'patient' : 'student_note');
    setAdapterNotice(`[SIMULATED SAMPLE] ${sample.accentNote}`);
  };

  const handleSaveUtterance = (confirmed: boolean) => {
    if (!sourceDraft.trim() || !targetDraft.trim()) return;
    const srcLang: Language = direction === 'vi_to_en' ? 'vi' : 'en';
    const tgtLang: Language = direction === 'vi_to_en' ? 'en' : 'vi';
    const audit = auditBilingualFidelity(sourceDraft, targetDraft, srcLang);
    onAddUtterance({
      id: `utt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      direction,
      sourceLang: srcLang,
      targetLang: tgtLang,
      sourceText: sourceDraft.trim().slice(0, 500),
      translatedText: targetDraft.trim().slice(0, 500),
      sourceMethod,
      informant: utterInformant,
      safetyWarnings: audit.warnings,
      confirmed,
      timestamp: new Date().toISOString(),
    });
    setSourceDraft('');
    setTargetDraft('');
    setAdapterNotice('');
  };

  return (
    <section className="panel" aria-labelledby="phraseHeading">
      <div className="section-head">
        <div>
          <h2 id="phraseHeading">
            {lang === 'vi'
              ? `Thư viện hỏi bệnh song ngữ (${BILINGUAL_PHRASES.length} câu)`
              : `Bilingual Clinical Interview Library (${BILINGUAL_PHRASES.length} phrases)`}
          </h2>
          <p>
            {lang === 'vi'
              ? 'Sinh viên chọn câu tiếng Anh → hiển thị & phát tiếng Việt → ghi nhận đáp án xác nhận từ bệnh nhân.'
              : 'Student selects an English question → displays & speaks Vietnamese → records confirmed patient response.'}
          </p>
        </div>
        <span className="draft-pill" title="Requires clinical faculty language verification">
          DRAFT · {BILINGUAL_PHRASES.length} items
        </span>
      </div>

      {/* Bidirectional Speech / Translation Verification Box */}
      <div className="translator-box">
        <div className="translator-head">
          <h3>
            <ArrowLeftRight size={17} />{' '}
            {lang === 'vi'
              ? 'Đối chiếu hai chiều (STT / Dịch thuật / TTS có kiểm tra an toàn)'
              : 'Bidirectional Speech & Translation Verification'}
          </h3>
          <span className="adapter-pill">
            {adapterStatus.serverEndpointConfigured
              ? 'Server API configured'
              : 'Server STT/AI adapter: Unavailable (Offline Mode)'}
          </span>
        </div>

        <div className="translator-controls">
          <div className="seg-group compact">
            <button
              type="button"
              aria-pressed={direction === 'vi_to_en'}
              onClick={() => setDirection('vi_to_en')}
            >
              🇻🇳 VI → EN (Bệnh nhân nói)
            </button>
            <button
              type="button"
              aria-pressed={direction === 'en_to_vi'}
              onClick={() => setDirection('en_to_vi')}
            >
              EN → 🇻🇳 VI (Student asks)
            </button>
          </div>

          <select
            aria-label="Load simulated dialogue sample"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) handleLoadSample(e.target.value);
              e.target.value = '';
            }}
          >
            <option value="">
              {lang === 'vi'
                ? '🧪 Nạp mẫu hội thoại mô phỏng (Miền Nam / Ấn Độ)...'
                : '🧪 Load simulated training sample (Southern VI / Indian EN)...'}
            </option>
            {SIMULATED_DIALOGUE_SAMPLES.map((s) => (
              <option key={s.id} value={s.id}>
                [{s.direction === 'vi_to_en' ? 'VI→EN' : 'EN→VI'}] {s.sourceText.slice(0, 56)}…
              </option>
            ))}
          </select>
        </div>

        <div className="consent-strip">
          <label>
            <input
              type="checkbox"
              checked={micConsent}
              onChange={(e) => setMicConsent(e.target.checked)}
            />{' '}
            {lang === 'vi'
              ? 'Tôi hiểu ứng dụng không tự bật micro; chỉ thu âm khi được đồng ý.'
              : 'I understand microphone is disabled by default and requires explicit consent.'}
          </label>
          <button
            type="button"
            className="secondary-btn compact-btn"
            disabled={!micConsent || !adapterStatus.serverEndpointConfigured}
            title="Requires configured server STT endpoint and consent"
          >
            <MicOff size={14} />{' '}
            {adapterStatus.serverEndpointConfigured
              ? 'Start STT'
              : lang === 'vi'
                ? 'STT máy chủ chưa sẵn sàng'
                : 'Server STT unavailable'}
          </button>
          {adapterStatus.serverEndpointConfigured && (
            <label>
              <input
                type="checkbox"
                checked={serverConsent}
                onChange={(e) => setServerConsent(e.target.checked)}
              />{' '}
              Allow server API translation
            </label>
          )}
        </div>

        <div className="translator-grid">
          <div>
            <div className="label-between">
              <label htmlFor="srcUtterance">
                {direction === 'vi_to_en'
                  ? 'Văn bản gốc (Tiếng Việt)'
                  : 'Source Text (English)'}
              </label>
              <button
                type="button"
                className="link-btn"
                onClick={() => onSpeak(sourceDraft, direction === 'vi_to_en' ? 'vi' : 'en')}
              >
                <Volume2 size={14} /> {lang === 'vi' ? 'Phát lại' : 'Replay'}
              </button>
            </div>
            <textarea
              id="srcUtterance"
              rows={2}
              maxLength={500}
              placeholder={
                direction === 'vi_to_en'
                  ? 'Nhập hoặc nạp mẫu tiếng Việt (không nhập tên/CCCD)...'
                  : 'Enter or load English clinical question (no PII)...'
              }
              value={sourceDraft}
              onChange={(e) => {
                setSourceDraft(e.target.value);
                setSourceMethod('manual_entry');
              }}
            />
          </div>

          <div>
            <div className="label-between">
              <label htmlFor="tgtUtterance">
                {direction === 'vi_to_en'
                  ? 'Bản dịch (English — cho phép sửa)'
                  : 'Bản dịch (Tiếng Việt — cho phép sửa)'}
              </label>
              <button
                type="button"
                className="link-btn"
                onClick={() => onSpeak(targetDraft, direction === 'vi_to_en' ? 'en' : 'vi')}
              >
                <Volume2 size={14} /> {lang === 'vi' ? 'Phát lại' : 'Replay'}
              </button>
            </div>
            <textarea
              id="tgtUtterance"
              rows={2}
              maxLength={500}
              placeholder={
                direction === 'vi_to_en'
                  ? 'Bản dịch tiếng Anh để kiểm tra và xác nhận...'
                  : 'Bản dịch tiếng Việt để kiểm tra và xác nhận...'
              }
              value={targetDraft}
              onChange={(e) => setTargetDraft(e.target.value)}
            />
          </div>
        </div>

        {adapterNotice && (
          <p className="adapter-notice" role="status">
            {adapterNotice}
          </p>
        )}

        {safetyAudit && !safetyAudit.passed && (
          <div className="fidelity-warning" role="alert" data-testid="fidelity-warning">
            <AlertTriangle size={16} />
            <div>
              {safetyAudit.warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </div>
          </div>
        )}

        <div className="translator-actions">
          <select
            aria-label="Utterance speaker role"
            value={utterInformant}
            onChange={(e) => setUtterInformant(e.target.value as InformantRole)}
          >
            {INFORMANT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt[lang]}
              </option>
            ))}
          </select>
          <button type="button" className="secondary-btn" onClick={handleTranslate}>
            {lang === 'vi' ? 'Đối chiếu thư viện / Dịch' : 'Match library / Translate'}
          </button>
          <button
            type="button"
            className="primary-btn inline-btn"
            disabled={!sourceDraft.trim() || !targetDraft.trim()}
            onClick={() => handleSaveUtterance(true)}
          >
            <CheckCircle2 size={15} />{' '}
            {lang === 'vi' ? 'Xác nhận & Lưu vào tóm tắt' : 'Confirm & Record'}
          </button>
        </div>

        {utterances.length > 0 && (
          <div className="utterance-log">
            {utterances.map((u) => (
              <div key={u.id} className="utterance-row">
                <div>
                  <span className="role-badge">
                    {u.informant === 'student_note' ? 'Student note' : 'Patient verbatim'} · {u.sourceMethod}
                  </span>
                  <p>
                    <strong>{u.sourceText}</strong> → {u.translatedText}
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={u.confirmed}
                  onClick={() => onToggleConfirmUtterance(u.id)}
                >
                  {u.confirmed ? '✓ Confirmed' : 'Unconfirmed'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Category Filter + Search */}
      <div className="phrase-filters">
        <div className="search-wrap">
          <Search size={16} />
          <input
            id="phraseSearch"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'Tìm trong 108 câu hỏi (VD: dị ứng, allergy, thuốc, sốt...)'
                : 'Search 108 clinical phrases (e.g., allergic, fever, surgery, meds...)'
            }
            aria-label="Search clinical phrases"
          />
        </div>
        <div className="category-pills" role="tablist" aria-label="Phrase categories">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
          >
            {lang === 'vi' ? `Tất cả (${BILINGUAL_PHRASES.length})` : `All (${BILINGUAL_PHRASES.length})`}
          </button>
          {PHRASE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.id}
              onClick={() => setSelectedCategory(cat.id)}
            >
              {cat[lang]}
            </button>
          ))}
        </div>
      </div>

      {/* Phrase Cards */}
      <div className="phrase-list" data-testid="phrase-list">
        {filteredPhrases.length === 0 ? (
          <p className="muted-sm">
            {lang === 'vi'
              ? 'Không tìm thấy câu hỏi phù hợp.'
              : 'No matching phrases found.'}
          </p>
        ) : (
          filteredPhrases.map((phrase) => {
            const recorded = answers[phrase.id];
            return (
              <article key={phrase.id} className="phrase-card" data-phrase-id={phrase.id}>
                <div className="phrase-top">
                  <div>
                    <strong className="phrase-primary">
                      {lang === 'en' ? phrase.en : phrase.vi}
                    </strong>
                    <p className="phrase-secondary">
                      {lang === 'en' ? phrase.vi : phrase.en}
                    </p>
                  </div>
                  <span className="status-tag">{phrase.reviewStatus}</span>
                </div>

                <div className="phrase-actions">
                  <button
                    type="button"
                    className="speak-pill"
                    onClick={() => onSpeak(phrase.vi, 'vi')}
                  >
                    <Volume2 size={14} /> Tiếng Việt
                  </button>
                  <button
                    type="button"
                    className="speak-pill"
                    onClick={() => onSpeak(phrase.en, 'en')}
                  >
                    <Volume2 size={14} /> English
                  </button>

                  {phrase.answerable &&
                    ANSWER_OPTIONS.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        className="answer-pill"
                        aria-pressed={recorded?.answer === opt.code}
                        onClick={() => onRecordAnswer(phrase.id, opt.code, recorded?.verbatimNote, 'patient')}
                      >
                        {opt[lang]}
                      </button>
                    ))}

                  {phrase.answerable && (
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => {
                        setActiveNotePhrase(activeNotePhrase === phrase.id ? null : phrase.id);
                        setNoteDraft(recorded?.verbatimNote ?? '');
                      }}
                    >
                      {lang === 'vi' ? '+ Ghi chú' : '+ Note'}
                    </button>
                  )}
                </div>

                {activeNotePhrase === phrase.id && (
                  <div className="phrase-note-editor">
                    <input
                      type="text"
                      maxLength={200}
                      placeholder={
                        lang === 'vi'
                          ? 'Ghi nguyên văn ngắn (VD: 500 mg, sáng nay) — không nhập thông tin định danh'
                          : 'Short verbatim detail (e.g. 500 mg, this morning) — no PII'
                      }
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="secondary-btn compact-btn"
                      onClick={() => {
                        onRecordAnswer(
                          phrase.id,
                          recorded?.answer ?? 'unknown',
                          noteDraft,
                          'student_note'
                        );
                        setActiveNotePhrase(null);
                      }}
                    >
                      {lang === 'vi' ? 'Lưu ghi chú SV' : 'Save student note'}
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
