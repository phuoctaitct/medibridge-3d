import React from 'react';
import { Volume2 } from './Icons';
import { SYMPTOMS } from '../data/painOptions';
import type { Language, SymptomStatus } from '../types/clinical';

interface SymptomPanelProps {
  lang: Language;
  selectedSymptoms: string[];
  symptomStatus: SymptomStatus;
  onToggleSymptom: (id: string) => void;
  onSetSymptomStatus: (status: SymptomStatus) => void;
  onSpeak: (text: string, lang: Language) => void;
}

export const SymptomPanel: React.FC<SymptomPanelProps> = ({
  lang,
  selectedSymptoms,
  symptomStatus,
  onToggleSymptom,
  onSetSymptomStatus,
  onSpeak,
}) => {
  const [compact,setCompact]=React.useState(false);
  const vi=lang==='vi';
  return (
    <section className="panel" aria-labelledby="symptomHeading">
      <div className="section-head">
        <div>
          <h2 id="symptomHeading">
            {lang === 'vi' ? 'Bạn còn triệu chứng nào khác?' : 'Do you have any other symptoms?'}
          </h2>
          <p>
            {lang === 'vi'
              ? 'Chạm hình để chọn và phát tiếng Anh. Chạm lại để bỏ chọn.'
              : 'Tap a picture to ask in Vietnamese. Use + to record a confirmed symptom.'}
          </p>
        </div>
        <button
          type="button"
          className="audio-btn"
          aria-label={lang === 'vi' ? 'Nghe câu hỏi triệu chứng' : 'Play symptom question'}
          onClick={() =>
            vi ? onSpeak('I would like to describe my symptoms.', 'en') : onSpeak('Bác còn triệu chứng nào khác không ạ?', 'vi')
          }
        >
          <Volume2 size={20} />
        </button>
      </div>

      <div className="bridge-mode">
        <Volume2 size={18}/> {vi?'Phát tiếng Anh':'Speaks Vietnamese'}
        <button aria-pressed={compact} onClick={()=>setCompact(!compact)}>{vi?(compact?'Hiện chữ':'Ẩn chữ'):(compact?'Show labels':'Hide labels')}</button>
      </div>
      <div data-compact={compact} className="symptom-grid" data-testid="symptom-grid">
        {SYMPTOMS.map((sx) => {
          const question=()=>onSpeak(`Bác có bị ${sx.vi.toLowerCase()} không ạ?`,'vi');
          const isSelected = selectedSymptoms.includes(sx.id);
          const bgX = ((sx.gridIndex % 4) * 100) / 3;
          const bgY = Math.floor(sx.gridIndex / 4) * 50;
          return (
            <div
              key={sx.id}
              className={`symptom-card-wrap ${isSelected ? 'selected' : ''}`}
            >
              <button
                type="button"
                className="symptom-card"
                data-symptom={sx.id}
                aria-label={sx[lang]} title={sx[lang]}
                aria-pressed={vi?isSelected:undefined}
                onClick={() => vi?onToggleSymptom(sx.id):question()}
              >
                <span
                  className="symptom-photo"
                  style={{ backgroundPosition: `${bgX}% ${bgY}%` }}
                  aria-hidden="true"
                />
                <span className="symptom-card-body">
                  <strong>{sx[lang]}</strong>

                </span>
              </button>
              <button
                type="button"
                className="symptom-speak-btn"
                aria-label={vi?'Nghe tiếng Anh · '+sx.vi:(isSelected?'Remove ':'Record ')+sx.en}
                aria-pressed={vi?undefined:isSelected}
                onClick={() => vi?onSpeak('I am experiencing '+sx.en.toLowerCase()+'.','en'):onToggleSymptom(sx.id)}
              >
                {vi?<Volume2 size={18}/>:isSelected?'✓':'+'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="symptom-state-actions">
        <button
          type="button"
          data-testid="sx-none"
          className="secondary-btn"
          aria-pressed={symptomStatus === 'none'}
          onClick={() => onSetSymptomStatus('none')}
        >
          {lang === 'vi'
            ? 'Không có triệu chứng khác'
            : 'No other symptoms'}
        </button>
        <button
          type="button"
          data-testid="sx-unknown"
          aria-pressed={symptomStatus === 'unknown'}
          onClick={() => onSetSymptomStatus('unknown')}
        >
          {lang === 'vi' ? 'Chưa xác định' : 'Unknown'}
        </button>
        <button
          type="button"
          aria-pressed={symptomStatus === 'unsure'}
          onClick={() => onSetSymptomStatus('unsure')}
        >
          {lang === 'vi' ? 'Không chắc' : 'Not sure'}
        </button>
        <button
          type="button"
          aria-pressed={symptomStatus === 'decline'}
          onClick={() => onSetSymptomStatus('decline')}
        >
          {lang === 'vi' ? 'Không muốn trả lời' : 'Prefer not to answer'}
        </button>
      </div>

      <p className="clinical-footnote">
        {lang === 'vi'
          ? 'Lưu ý: Hình minh họa tổng hợp chỉ hỗ trợ giao tiếp, không dùng để suy luận hay xác nhận chẩn đoán.'
          : 'Note: Synthetic illustrations support communication only and do not establish a clinical diagnosis.'}
      </p>
    </section>
  );
};
