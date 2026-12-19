# MediBridge 3D — System Architecture & Clinical Safety Design

## 1. Overview
**MediBridge 3D** is an offline-first, bilingual (Vietnamese–English) clinical communication training application designed for international medical students at Can Tho University of Medicine and Pharmacy (CTUMP).

- **Static Starter (preserved):** Root folder (`index.html`, `app.js`, `data.js`, `style.css`, `tests/`) remains intact and testable.
- **React + TypeScript + Three.js Production Prototype:** `web/` built with Vite, React 18, TypeScript (strict), Three.js, React Three Fiber (`@react-three/fiber`), Drei (`@react-three/drei`), and `vite-plugin-pwa`.

## 2. Core Modules (`web/src/`)
| Module | Responsibility |
| --- | --- |
| `components/Anatomy3DViewer.tsx` | Loads real GLB meshes (`male.glb`, `female.glb`, `muscles.glb`, `skeleton.glb`, `organs.glb`) via `GLTFLoader`; handles 360° `OrbitControls`, preset views, zoom limits, drag-vs-click separation (`< 6px`), local-coordinate raycast markers, 3D radiation arcs, dynamic patient-perspective `P/R` & `T/L` HUD, and `webglcontextlost` recovery. |
| `components/BodyMap2D.tsx` | Guaranteed 2D fallback using local `assets/body-map.png` (4 views: male/female front/back) and 36 calibrated hotspots; automatically activated with explicit `"3D model not loaded"` notice if WebGL/GLB fails. |
| `components/PainWorkspace.tsx` | Coordinates 3D/2D model state, sex toggle, anatomical layers, skin opacity, marker notes, radiation drawing, NRS 0–10 (distinguishing `0 · No pain` from `Unknown` / `Not sure` / `Declined`), pain qualities, onset, duration, progression, aggravating/relieving factors, and informant attribution. |
| `components/SymptomPanel.tsx` | Displays the 12 local symptom illustrations (`assets/symptoms.png`, 4×3 grid) with Vietnamese TTS prompt buttons and explicit None/Unknown/Unsure/Declined controls. |
| `components/InterviewPanel.tsx` | Hosts 108 structured bilingual clinical phrases across 10 medical history domains (all transparently tagged `DRAFT`), category/search filters, 5-way patient response buttons, and the bidirectional Speech/Translation Verification workflow. |
| `components/SimulationPanel.tsx` | Provides 4 synthetic CTUMP virtual patient cases with live rubric evaluation and an in-memory synthetic training analytics dashboard (strictly zero real patient data). |
| `components/SummarySidebar.tsx` | Renders live bilingual VI/EN summary, non-diagnostic escalation safety notice (high NRS ≥ 8/10 or chest pain/dyspnea), mandatory patient confirmation gate before copy/JSON export. |
| `utils/clinicalSafety.ts` | Deterministic clinical fidelity auditor (`auditBilingualFidelity`) verifying preservation of negations, right/left laterality, numbers/doses/units, and unknown/declined markers; plus non-diagnostic escalation guardrail (`evaluateEscalationNotice`). |
| `services/speechAdapter.ts` | Local Web Speech TTS preferring `vi-VN` and `en-IN` voices; server-adapter stub for `/api/translate` & STT that stays cleanly disabled and labeled unavailable when `VITE_API_BASE_URL` is unset. |

## 3. 3D Coordinate & Laterality Contract
All 3D models (`male.glb`, `female.glb`, `organs.glb`, `skeleton.glb`, `muscles.glb`) share a unified metric coordinate frame:
- `+Y`: Superior (feet at `y = 0.0 m`)
- `+Z`: Anterior (patient facing default front camera)
- `-X`: **Patient's Right (`r_*`)**
- `+X`: **Patient's Left (`l_*`)**

Each of the 36 clinical regions is an independent named mesh (`region__<id>`) with `userData.regionId` and `userData.laterality`, so raycast hits remain invariant under any 360° camera rotation.

## 4. Security, Privacy & Offline PWA Controls
- **Zero PII by design:** No name, CCCD/national ID, phone number, DOB, or MRN fields exist in the MVP.
- **In-memory sessions only:** Session data lives strictly in React state; `New session` wipes all entries and cancels TTS.
- **PWA caching boundary (`vite.config.ts`):** Workbox precaches only static assets (`js`, `css`, `html`, `png`, `glb`, `json`). Any `/api/*` route is forced to `NetworkOnly` so clinical/session traffic is never cached.
- **No client-side secrets:** `.env.example` keeps all AI/STT/DB credentials server-only; inputs enforce max-length caps (`140–500 chars`); microphone requires explicit user consent and stays disabled without a backend STT endpoint.
- **Future clinical backend roadmap (not deployed until institutional approval):** PostgreSQL/Supabase Auth with Row-Level Security (RLS), TLS + at-rest encryption, short session TTL, explicit consent logs, role-based access (`student`, `faculty`, `reviewer`, `admin`), immutable audit trails, and institutional IRB/security sign-off.

## 5. Lifelike Conversation, Voice & Visual Upgrade (Dec 2026)
| Module | Responsibility |
| --- | --- |
| `utils/patientBrain.ts` | Offline virtual-patient engine. ~35 bilingual question intents (VI + EN, diacritic-insensitive), 4 personas speaking Mekong-Delta Vietnamese, facts revealed only when asked, memory of repeated questions ("Như bác nói hồi nãy…"), emotional state (pain / anxiety / trust) that reacts to empathy, jargon, stacked questions and unescalated red flags, proactive patient questions, next-question prediction and a communication score. Pure `respond()` function, unit-tested in `tests/patientBrain.test.ts`. |
| `components/Patient.tsx` | "Virtual consult room": live patient photo (breathing / speaking animation, mood badge), simulated vitals monitor with ECG sweep and alarms, chat transcript with EN subtitles, typing delay, suggestion chips, opt-in microphone (consent notice: browser STT sends audio to the vendor cloud), coverage checklist and rapport score. |
| `services/speechAdapter.ts` | Human-like TTS: ranks voices (neural "Online (Natural)" > Google > local), distinct doctor/patient voices by sex (pitch split when only one VI voice exists), Vietnamese number/unit normalisation ("7/10" → "bảy trên mười"), breath-group prosody with pauses, jitter and emotion profiles (pain, severe, anxious, warm, calm). Natural voices: open the app in Microsoft Edge (HoaiMy / NamMinh). |
| `components/Anatomy3DViewer.tsx` | Pulsing pain "heat" markers coloured and paced by NRS, rim spotlight, soft 2K shadows, holographic turntable + fading floor grid, skin sheen/IOR tuning, camera fly-in on first load. |
| `styles/theme-pro.css` | Visual layer: self-hosted Be Vietnam Pro (SIL OFL, `/public/fonts`, offline), glass sticky header, segmented tabs, layered card shadows, accessible focus rings, reduced-motion support. |
## 6. Voice Encounter, AI Differential & Report (Dec 2026)

- `src/utils/clinicalReasoner.ts` — offline, explainable reasoning: ~60 findings (regex on diacritic-free speech, clause-level negation), 18 pain-presenting conditions with evidence weights, temperature-calibrated softmax with a ≥5 % "other cause" floor, demographic modifiers (ectopic excluded for males), and an information-value question planner (red-flag bonus; pregnancy question first for women 12–55 with lower abdominal pain; dyspnoea/radiation first for chest pain). Extracts name / age / sex (sex inferred from "Thị"/"Văn" if not stated) and NRS (digits or spoken Vietnamese numbers).
- `src/services/recorder.ts` — MediaRecorder (Opus/WebM or MP4) + level meter; audio stays on the device.
- `src/components/EncounterPanel.tsx` — tab "5. Khám & Báo cáo (AI)": consent → hands-free loop (TTS question → STT answer with silence end-pointing → analysis → next question), typing / Yes-No fallback, live differential with evidence, best-next-questions, editable patient details with source badges.
- `src/utils/encounterReport.ts` — standalone A4 HTML report (CTUMP logo, administration, HPI narrative, ± findings, differential table, work-up, suggested questions, timed transcript, embedded audio, signatures); also Print/PDF, audio and JSON export.
- Tests: `src/tests/clinicalReasoner.test.ts`.

### 6.1 Voice → 3D pointing & sensitive capture (Dec 2026, update)
- **Continuous listening session** (`speechAdapter.createListeningSession`): one continuous recognizer with interim results; keeps every final *and* interim fragment; waits up to 9–12 s for speech to start, then ends the turn only after a configurable silence (1.6 / 2.5 / 4 s; +0.9 s for open questions); auto-restarts when the browser ends recognition by itself; "Nói xong ✓" ends the turn immediately without losing the last words.
- **Recording sensitivity** (`recorder.startRecorder(opts)`): mic → GainNode (×0.8–4, live slider) → DynamicsCompressor → MediaRecorder (64 kbps); microphone picker (`listMicrophones`), optional noise suppression (off for soft/distant voices). STT itself uses the OS default microphone.
- **Speech → 3D regions** (`utils/speechRegions.ts`): diacritic-free synonym rules for all 36 regions with laterality; splits pain site vs. radiation ("lan/xuyên/ra…"); guards look-alikes (đầu gối ≠ đau đầu, vài giờ ≠ vai, hông lưng ≠ họng/“hông” = không). Unsided radiation follows the side of the pain site. Negated clauses are ignored.
- `EncounterState.regions/radiation` feed the embedded `Anatomy3DViewer` in the encounter tab: camera turns front/back and zooms to the body zone, callout "📍 Người bệnh chỉ…", live pointing while the patient is still talking, question-driven focus, and tap-to-point (answers the location question). Regions are synced (add-only) to the main 3D body and included in the report.
### 6.2 Forms of address, body-map voice input & standard report (Dec 2026, update)
- **Xưng hô** (`clinicalReasoner.addressOf/selfOf/fill`, placeholders `{X}/{x}` = patient, `{T}/{t}` = clinician): ≤15 "em"/"tôi"; 16–35 "anh|chị"/"em"; 36–50 "chú|cô"/"cháu"; >50 "bác"/"con". Applied to every spoken question, acknowledgement, re-ask and closing line.
- **Body map input** (`components/BodyVoicePanel.tsx` in `PainWorkspace`): two modes — 🎙 *Ghi âm giọng nói* (consent → recorder + continuous STT; the 3D/2D body turns to each place as it is heard; `parsePainFromSpeech` → sites, same-side spread, NRS "x điểm"; clips kept in App memory with audio + transcript) and 👆 *Chọn bằng chữ* (all 36 regions grouped by body system, toggle + camera focus).
- **Report tab** (`components/ReportPanel.tsx`, `utils/medicalRecordReport.ts`): standalone "BỆNH ÁN HỎI BỆNH – TIẾP XÚC NGƯỜI BỆNH" built from session + latest encounter snapshot + body-map clips. Sections A (hành chính) and B I–X (lý do, bệnh sử with OPQRST table and front/back pain diagram, tiền sử, lược qua các cơ quan, khám lâm sàng with vital signs, tóm tắt, chẩn đoán sơ bộ/phân biệt with ICD-10, cận lâm sàng, xử trí – tiên lượng, nội dung cần khai thác), signatures, supervisor comment, appendices (timed transcript, audio). Layout: A4, Times New Roman 13 pt, margins 20/15/20/30 mm (NĐ 30/2020/NĐ-CP). Live preview iframe; export HTML (audio embedded) or Print/PDF. The encounter tab now links here instead of its own report.
### 6.3 Buổi khám có hướng dẫn (dùng chung giữa tab Cơ thể 3D và tab Khám AI)
- `src/hooks/useConsultation.ts` chứa động cơ buổi khám: trạng thái, ghi âm, nhận dạng giọng nói, đọc giọng nói, chỉ hình 3D và dữ liệu cho báo cáo. Một phiên duy nhất được tạo trong `App.tsx` và truyền cho `PainWorkspace/BodyVoicePanel` và `EncounterPanel`.
- Thứ tự buổi khám: **chào hỏi** (câu chào riêng) → **thông tin** (họ tên, tuổi, giới) → **triệu chứng** (lý do khám) → **chỉ trên hình 3D** (`nextQuestion` luôn hỏi bước `location`; nếu người bệnh đã nói vị trí thì hỏi xác nhận "như trên hình phải không") → **hỏi tiếp** (câu hỏi thích ứng) → **kết thúc**.
- Ngôn ngữ của người bệnh (`patientLang`, vi/en): bác sĩ đọc `q.en` hoặc `q.vi` và nhận dạng giọng nói theo ngôn ngữ đó. Nhật ký luôn hiện cả hai ngôn ngữ. `parseYesNo` và `speechRegions` đã hiểu tiếng Anh.
- Trong lúc đang khám, chạm vào hình 3D, bản đồ 2D hoặc tên vùng đều gọi `consult.pointOnBody`: chạm như vậy là trả lời câu hỏi vị trí, và hình 3D xoay theo `consult.focus.nonce`.
- An toàn: mỗi lần bắt đầu hoặc làm mới, `genRef` tăng lên, nên các lệnh hẹn giờ của buổi khám cũ bị bỏ qua. `speakDoctor` có bộ hẹn giờ dự phòng: nếu giọng đọc bị ngắt, buổi khám vẫn tự chạy tiếp. Danh sách micro chỉ được đọc khi đã mở hộp thoại đồng ý.
