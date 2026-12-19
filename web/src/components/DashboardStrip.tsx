import type { ClinicalSession, Language, SimulationAttemptLog } from '../types/clinical';

/** Steps of a complete bilingual pain history — drives the progress ring. */
export function sessionProgress(session: ClinicalSession) {
  const steps = [
    { done: session.markers.length > 0, vi: 'Vị trí đau', en: 'Pain site' },
    { done: session.pain.severity.status !== 'unknown', vi: 'Mức độ đau', en: 'Severity' },
    { done: session.symptoms.length > 0 || session.symptomStatus !== 'unknown', vi: 'Triệu chứng', en: 'Symptoms' },
    { done: Object.keys(session.answers).length >= 3, vi: 'Hỏi bệnh (≥3)', en: 'Interview (≥3)' },
    { done: session.summaryConfirmed, vi: 'Xác nhận tóm tắt', en: 'Summary confirmed' },
  ];
  const done = steps.filter((s) => s.done).length;
  return { steps, done, pct: Math.round((done / steps.length) * 100) };
}

export function ProgressRing({ pct, size = 64 }: { pct: number; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg className="progress-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-track" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        className="ring-value"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct / 100)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="52%" dominantBaseline="middle" textAnchor="middle">
        {pct}%
      </text>
    </svg>
  );
}

function painTone(v: number | null): string {
  if (v === null) return 'idle';
  if (v === 0) return 'ok';
  if (v <= 3) return 'mild';
  if (v <= 6) return 'mod';
  return 'severe';
}

export function DashboardStrip({
  session,
  lang,
  attempts,
}: {
  session: ClinicalSession;
  lang: Language;
  attempts: SimulationAttemptLog[];
}) {
  const vi = lang === 'vi';
  const sev = session.pain.severity;
  const nrs = sev.status === 'value' ? sev.value : null;
  const best = attempts.reduce<number | null>((b, a) => {
    const p = a.maxScore ? Math.round((a.score / a.maxScore) * 100) : 0;
    return b === null || p > b ? p : b;
  }, null);
  const prog = sessionProgress(session);

  const cards = [
    {
      key: 'nrs',
      tone: painTone(nrs),
      label: vi ? 'Mức đau (NRS)' : 'Pain score (NRS)',
      value: nrs === null ? '—' : `${nrs}/10`,
      hint:
        nrs === null
          ? sev.status === 'unsure'
            ? vi ? 'Chưa chắc' : 'Unsure'
            : sev.status === 'decline'
              ? vi ? 'Từ chối trả lời' : 'Declined'
              : vi ? 'Chưa đánh giá' : 'Not rated'
          : nrs === 0
            ? vi ? 'Không đau' : 'No pain'
            : nrs <= 3
              ? vi ? 'Đau nhẹ' : 'Mild'
              : nrs <= 6
                ? vi ? 'Đau vừa' : 'Moderate'
                : vi ? 'Đau nặng' : 'Severe',
      meter: nrs === null ? 0 : nrs * 10,
    },
    {
      key: 'sites',
      tone: session.markers.length ? 'info' : 'idle',
      label: vi ? 'Vị trí đau' : 'Pain sites',
      value: String(session.markers.length),
      hint: session.radiationPaths.length
        ? vi ? `${session.radiationPaths.length} hướng lan` : `${session.radiationPaths.length} radiation path(s)`
        : vi ? 'Chạm cơ thể 3D' : 'Tap the 3D body',
    },
    {
      key: 'sym',
      tone: session.symptoms.length ? 'info' : 'idle',
      label: vi ? 'Triệu chứng' : 'Symptoms',
      value: String(session.symptoms.length),
      hint: session.symptomStatus === 'none' ? (vi ? 'Không có' : 'None') : vi ? 'đã chọn' : 'selected',
    },
    {
      key: 'qa',
      tone: Object.keys(session.answers).length ? 'info' : 'idle',
      label: vi ? 'Câu đã hỏi' : 'Questions answered',
      value: String(Object.keys(session.answers).length),
      hint: vi ? 'trên 108 câu' : 'of 108 phrases',
    },
    {
      key: 'sim',
      tone: best === null ? 'idle' : best >= 80 ? 'ok' : best >= 50 ? 'mild' : 'mod',
      label: vi ? 'Mô phỏng' : 'Simulation',
      value: best === null ? '—' : `${best}%`,
      hint: attempts.length ? (vi ? `${attempts.length} lượt · điểm cao nhất` : `${attempts.length} attempt(s) · best`) : vi ? 'Chưa làm' : 'No attempts',
    },
  ];

  return (
    <section className="dash" aria-label={vi ? 'Tổng quan phiên' : 'Session overview'}>
      <div className="dash-progress">
        <ProgressRing pct={prog.pct} />
        <div>
          <p className="dash-eyebrow">{vi ? 'Tiến độ bệnh sử' : 'History progress'}</p>
          <strong>
            {prog.done}/{prog.steps.length} {vi ? 'bước' : 'steps'}
          </strong>
          <ul className="dash-steps">
            {prog.steps.map((s) => (
              <li key={s.en} data-done={s.done}>
                {vi ? s.vi : s.en}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="dash-kpis">
        {cards.map((c) => (
          <div key={c.key} className="kpi" data-tone={c.tone}>
            <span className="kpi-label">{c.label}</span>
            <span className="kpi-value">{c.value}</span>
            <span className="kpi-hint">{c.hint}</span>
            {'meter' in c && (
              <span className="kpi-meter" aria-hidden="true">
                <i style={{ width: `${c.meter}%` }} />
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
