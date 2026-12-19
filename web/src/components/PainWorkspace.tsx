import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Compass,
  Eye,
  Layers,
  Plus,
  RotateCcw,
  RotateCw,
  Share2,
  Trash2,
  Volume2,
  ZoomIn,
  ZoomOut,
} from './Icons';
import { BODY_REGIONS, REGION_MAP, formatLaterality } from '../data/anatomy';
import {
  AGGRAVATING_FACTORS,
  INFORMANT_OPTIONS,
  PAIN_DURATIONS,
  PAIN_ONSETS,
  PAIN_PROGRESSIONS,
  PAIN_QUALITIES,
  RELIEVING_FACTORS,
} from '../data/painOptions';
import type {
  AnatomyLayer,
  BodySex,
  BodyView,
  ClinicalSession,
  InformantRole,
  Language,
  SeverityState,
} from '../types/clinical';
import { Anatomy3DViewer, FocusZone, RaycastHitPayload, SurfaceStyle } from './Anatomy3DViewer';
import { BodyMap2D } from './BodyMap2D';
import { BodyVoicePanel } from './BodyVoicePanel';
import type { Consultation } from '../hooks/useConsultation';
import { focusZoneOf, isBackRegion } from '../utils/speechRegions';

interface PainWorkspaceProps {
  session: ClinicalSession;
  lang: Language;
  onChangeSex: (sex: BodySex) => void;
  onAddOrToggleMarker: (hit: RaycastHitPayload, source: '3d_raycast' | '2d_fallback' | 'list_select', forceAdd?: boolean) => void;
  onRemoveMarker: (markerId: string) => void;
  onUpdateMarkerNote: (markerId: string, note: string) => void;
  onAddRadiation: (fromRegionId: string, toRegionId: string, fromPt?: [number, number, number], toPt?: [number, number, number]) => void;
  onRemoveRadiation: (id: string) => void;
  onUpdateSeverity: (severity: SeverityState) => void;
  onUpdatePainField: (field: 'quality' | 'onset' | 'duration' | 'progression' | 'radiationText', value: string) => void;
  onTogglePainFactor: (field: 'aggravating' | 'relieving', factorId: string) => void;
  onChangeInformant: (role: InformantRole) => void;
  onSpeakPrompt: (text: string, targetLang: Language) => void;
  /** the shared voice consultation (greeting → details → complaint → point on 3D → follow-up) */
  consult?: Consultation;
  onOpenEncounter?: () => void;
  onOpenReport?: () => void;
}

export const PainWorkspace: React.FC<PainWorkspaceProps> = ({
  session,
  lang,
  onChangeSex,
  onAddOrToggleMarker,
  onRemoveMarker,
  onUpdateMarkerNote,
  onAddRadiation,
  onRemoveRadiation,
  onUpdateSeverity,
  onUpdatePainField,
  onTogglePainFactor,
  onChangeInformant,
  onSpeakPrompt,
  consult,
  onOpenEncounter,
  onOpenReport,
}) => {
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>('3d');
  const [surfaceStyle, setSurfaceStyle] = useState<SurfaceStyle>('muscle');
  const [view2D, setView2D] = useState<'front' | 'back'>('front');
  const [cameraPreset, setCameraPreset] = useState<BodyView | 'reset'>('front');
  const [focusZone, setFocusZone] = useState<FocusZone>('full');
  const [presetNonce, setPresetNonce] = useState(0);
  const [focusNonce, setFocusNonce] = useState(0);
  const [zoomStep, setZoomStep] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showBilingualPins, setShowBilingualPins] = useState(false);

  const [activeLayers, setActiveLayers] = useState<Record<AnatomyLayer, boolean>>({
    skin: true,
    muscles: false,
    skeleton: false,
    organs: false,
  });
  const [layerStatuses, setLayerStatuses] = useState<
    Record<AnatomyLayer, 'idle' | 'loading' | 'loaded' | 'error'>
  >({
    skin: 'loading',
    muscles: 'idle',
    skeleton: 'idle',
    organs: 'idle',
  });
  const [skinOpacity, setSkinOpacity] = useState<number>(1.0);
  const [modelStatus, setModelStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [modelError, setModelError] = useState<string | null>(null);

  const [radiationMode, setRadiationMode] = useState(false);
  const [radiationStart, setRadiationStart] = useState<{
    regionId: string;
    point?: [number, number, number];
  } | null>(null);
  const [dropdownRegion, setDropdownRegion] = useState('');
  const [showAdvanced3DTools, setShowAdvanced3DTools] = useState(false);
  const [showAdvancedPainFields, setShowAdvancedPainFields] = useState(false);

  const selectedRegionIds = useMemo(
    () => new Set(session.markers.map((m) => m.regionId)),
    [session.markers]
  );

  const triggerPreset = (preset: BodyView | 'reset') => {
    setCameraPreset(preset);
    setFocusZone('full');
    setPresetNonce((n) => n + 1);
    if (preset === 'front' || preset === 'back') {
      setView2D(preset);
    }
  };

  const triggerFocusZone = (zone: FocusZone) => {
    setFocusZone(zone);
    setFocusNonce((n) => n + 1);
    setRenderMode('3d');
  };

  const handleLoadStatus = useCallback((status: 'loading' | 'loaded' | 'error', err?: string) => {
    setModelStatus(status);
    setLayerStatuses((prev) => ({ ...prev, skin: status }));
    if (status === 'error') {
      setModelError(err ?? '3D WebGL/GLB unavailable');
      setRenderMode('2d');
    } else if (status === 'loaded') {
      setModelError(null);
    }
  }, []);

  const handleLayerStatus = useCallback(
    (layer: AnatomyLayer, status: 'idle' | 'loading' | 'loaded' | 'error') => {
      setLayerStatuses((prev) => ({ ...prev, [layer]: status }));
    },
    []
  );

  const toggleLayer = (layer: AnatomyLayer) => {
    setActiveLayers((prev) => {
      const next = { ...prev, [layer]: !prev[layer] };
      // Keep at least skin or one layer visible
      if (!next.skin && !next.muscles && !next.skeleton && !next.organs) {
        next.skin = true;
      }
      const anyInternal = next.muscles || next.skeleton || next.organs;
      if (anyInternal && skinOpacity > 0.45) {
        setSkinOpacity(0.32);
      } else if (!anyInternal) {
        setSkinOpacity(1.0);
      }
      return next;
    });
  };

  /** While a voice consultation runs, pointing answers the doctor (no extra spoken prompt). */
  function consultPoint(regionId: string): boolean {
    if (!consult?.running) return false;
    const removing = consult.st.regions.includes(regionId);
    consult.pointOnBody(regionId);
    if (removing) {
      const m = session.markers.find((x) => x.regionId === regionId);
      if (m) onRemoveMarker(m.id);
    }
    return true;
  }

  const handle3DHit = useCallback(
    (hit: RaycastHitPayload) => {
      if (radiationMode) {
        if (!radiationStart) {
          setRadiationStart({ regionId: hit.regionId, point: hit.point });
        } else if (radiationStart.regionId !== hit.regionId) {
          onAddRadiation(radiationStart.regionId, hit.regionId, radiationStart.point, hit.point);
          setRadiationStart(null);
          setRadiationMode(false);
        }
        return;
      }
      if (consultPoint(hit.regionId)) return;
      onAddOrToggleMarker(hit, '3d_raycast');
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [radiationMode, radiationStart, onAddRadiation, onAddOrToggleMarker, consult]
  );

  const handle2DOrListSelect = (regionId: string, source: '2d_fallback' | 'list_select', forceAdd = false) => {
    const region = REGION_MAP[regionId];
    if (!region) return;
    if (radiationMode) {
      if (!radiationStart) {
        setRadiationStart({ regionId });
      } else if (radiationStart.regionId !== regionId) {
        onAddRadiation(radiationStart.regionId, regionId);
        setRadiationStart(null);
        setRadiationMode(false);
      }
      return;
    }
    if (consultPoint(regionId)) return;
    onAddOrToggleMarker(
      {
        meshId: `region__${region.id}`,
        regionId: region.id,
        laterality: region.laterality,
        point: [0, 1.0, 0.12],
        normal: [0, 0, 1],
      },
      source,
      forceAdd
    );
  };

  /** Turn the 3D body (or the 2D map) toward the regions being talked about. */
  const focusRegions = (ids: string[]) => {
    if (!ids.length) return;
    const back = isBackRegion(ids[0]);
    setView2D(back ? 'back' : 'front');
    const zone = focusZoneOf(ids[0]);
    if (zone === 'full') {
      setCameraPreset(back ? 'back' : 'front');
      setFocusZone('full');
      setPresetNonce((n) => n + 1);
    } else {
      setFocusZone(zone);
      setFocusNonce((n) => n + 1);
    }
  };

  // the body turns toward whatever the consultation is talking about
  useEffect(() => {
    if (consult?.focus?.ids.length) focusRegions(consult.focus.ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consult?.focus?.nonce]);

  const sev = session.pain.severity;
  const sevNumeric = sev.status === 'value' ? sev.value : 0;

  return (
    <section className="panel" aria-labelledby="painHeading">
      <div className="section-head">
        <div>
          <h2 id="painHeading">
            {lang === 'vi' ? 'Bạn đau ở đâu?' : 'Where does it hurt?'}
          </h2>
          <p>
            {lang === 'vi'
              ? 'Xoay cơ thể 3D 360° và chạm vào một hoặc nhiều vùng đau. Phải/Trái luôn tính theo cơ thể người bệnh.'
              : 'Rotate the 3D body 360° and tap one or more pain regions. Right/Left are always from the patient’s anatomical perspective.'}
          </p>
        </div>
        <button
          type="button"
          className="audio-btn"
          aria-label={lang === 'vi' ? 'Nghe câu hỏi vị trí đau' : 'Play pain location question'}
          onClick={() =>
            lang==='vi' ? onSpeakPrompt('Let me show you where it hurts.','en') : onSpeakPrompt('Bác đau ở đâu? Bác có thể chạm vào vị trí đau trên hình cơ thể.','vi')
          }
        >
          <Volume2 size={20} />
        </button>
      </div>

      {/* Clean Single-Row Primary Toolbar (Advanced camera/focus tools neatly tucked away) */}
      <div className="body-toolbar">
        <div className="seg-group compact" role="group" aria-label="Body model sex">
          <button
            type="button"
            data-sex="male"
            aria-pressed={session.sex === 'male'}
            onClick={() => onChangeSex('male')}
          >
            {lang === 'vi' ? 'Nam' : 'Male'}
          </button>
          <button
            type="button"
            data-sex="female"
            aria-pressed={session.sex === 'female'}
            onClick={() => onChangeSex('female')}
          >
            {lang === 'vi' ? 'Nữ' : 'Female'}
          </button>
        </div>

        <div className="seg-group compact" role="group" aria-label="3D surface and display mode">
          <button
            type="button"
            data-surface="muscle"
            aria-pressed={renderMode === '3d' && surfaceStyle === 'muscle'}
            onClick={() => {
              setSurfaceStyle('muscle');
              setRenderMode('3d');
            }}
          >
            {lang === 'vi' ? 'Cơ 3D' : '3D Muscle'}
          </button>
          <button
            type="button"
            data-surface="skin"
            aria-pressed={renderMode === '3d' && surfaceStyle === 'skin'}
            onClick={() => {
              setSurfaceStyle('skin');
              setRenderMode('3d');
            }}
          >
            {lang === 'vi' ? 'Da 3D' : '3D Skin'}
          </button>
          <button
            type="button"
            data-testid="mode-3d"
            className="sr-only"
            aria-pressed={renderMode === '3d'}
            onClick={() => {
              setModelError(null);
              setRenderMode('3d');
            }}
          >
            3D
          </button>
          <button
            type="button"
            data-testid="mode-2d"
            aria-pressed={renderMode === '2d'}
            onClick={() => setRenderMode('2d')}
          >
            <Eye size={14} /> 2D
          </button>
        </div>

        <div className="seg-group compact" role="group" aria-label="Primary orientation">
          <button
            type="button"
            data-view="front"
            aria-pressed={renderMode === '2d' ? view2D === 'front' : cameraPreset === 'front'}
            onClick={() => triggerPreset('front')}
          >
            {lang === 'vi' ? 'Trước' : 'Front'}
          </button>
          <button
            type="button"
            data-view="back"
            aria-pressed={renderMode === '2d' ? view2D === 'back' : cameraPreset === 'back'}
            onClick={() => triggerPreset('back')}
          >
            {lang === 'vi' ? 'Sau' : 'Back'}
          </button>
        </div>

        {renderMode === '3d' && (
          <div className="layer-bar" role="group" aria-label="Anatomical layers">
            {(
              [
                ['skeleton', 'Xương', 'Skeleton'],
                ['organs', 'Nội tạng', 'Organs'],
                ['muscles', 'Cơ sâu', 'Deep Muscles'],
              ] as Array<[AnatomyLayer, string, string]>
            ).map(([id, vi, en]) => (
              <button
                key={id}
                type="button"
                className="layer-chip"
                data-layer={id}
                aria-pressed={activeLayers[id]}
                disabled={layerStatuses[id] === 'error'}
                onClick={() => toggleLayer(id)}
              >
                {lang === 'vi' ? vi : en}
                {layerStatuses[id] === 'loading' ? ' …' : ''}
              </button>
            ))}
          </div>
        )}

        {renderMode === '3d' && (
          <button
            type="button"
            className={`layer-chip ${showAdvanced3DTools ? 'active' : ''}`}
            data-testid="toggle-3d-tools"
            aria-expanded={showAdvanced3DTools}
            onClick={() => setShowAdvanced3DTools((v) => !v)}
          >
            <Compass size={14} />{' '}
            {lang === 'vi'
              ? `Góc nhìn & Nhãn ${showAdvanced3DTools ? '▲' : '▾'}`
              : `Camera & Pins ${showAdvanced3DTools ? '▲' : '▾'}`}
          </button>
        )}
      </div>

      {/* Collapsible Secondary 3D Controls (Focus Zones, Side Views, Zoom, 360°, Radiation, Pins) */}
      {renderMode === '3d' && showAdvanced3DTools && (
        <div className="viewer-subbar" data-testid="advanced-3d-tools">
          <div className="seg-group compact" role="group" aria-label="Extra camera presets">
            <button
              type="button"
              data-view="right"
              aria-pressed={cameraPreset === 'right'}
              onClick={() => triggerPreset('right')}
            >
              {lang === 'vi' ? 'Phải BN' : "Patient's R"}
            </button>
            <button
              type="button"
              data-view="left"
              aria-pressed={cameraPreset === 'left'}
              onClick={() => triggerPreset('left')}
            >
              {lang === 'vi' ? 'Trái BN' : "Patient's L"}
            </button>
            <button type="button" aria-label="Reset view" onClick={() => triggerPreset('reset')}>
              <RotateCcw size={14} />
            </button>
            <button type="button" aria-label="Zoom in" onClick={() => setZoomStep((z) => z + 1)}>
              <ZoomIn size={14} />
            </button>
            <button type="button" aria-label="Zoom out" onClick={() => setZoomStep((z) => z - 1)}>
              <ZoomOut size={14} />
            </button>
            <button type="button" aria-pressed={autoRotate} onClick={() => setAutoRotate((r) => !r)}>
              <RotateCw size={14} /> 360°
            </button>
            <button
              type="button"
              className={`toggle-action ${radiationMode ? 'active' : ''}`}
              aria-pressed={radiationMode}
              onClick={() => {
                setRadiationMode((m) => !m);
                setRadiationStart(null);
              }}
            >
              <Share2 size={14} /> {lang === 'vi' ? 'Vẽ hướng lan' : 'Pain spread'}
            </button>
          </div>

          <div className="focus-zone-bar" role="group" aria-label="Clinical anatomical close-up focus">
            <span className="layer-label">
              <Layers size={13} /> {lang === 'vi' ? 'Soi cận:' : 'Focus:'}
            </span>
            {(
              [
                ['full', 'Toàn thân', 'Full'],
                ['head', 'Đầu & Cổ', 'Head'],
                ['chest', 'Ngực', 'Chest'],
                ['abdomen', 'Bụng', 'Abdomen'],
                ['back', 'Lưng', 'Back'],
                ['legs', 'Gối & Chân', 'Legs'],
              ] as Array<[FocusZone, string, string]>
            ).map(([z, vi, en]) => (
              <button
                key={z}
                type="button"
                className="focus-chip"
                data-focus={z}
                aria-pressed={focusZone === z}
                onClick={() => triggerFocusZone(z)}
              >
                {lang === 'vi' ? vi : en}
              </button>
            ))}
            <button
              type="button"
              className="focus-chip pin-toggle"
              data-testid="toggle-3d-pins"
              aria-pressed={showBilingualPins}
              onClick={() => setShowBilingualPins((p) => !p)}
            >
              🏷️ {lang === 'vi' ? 'Nhãn Việt–Anh 3D' : 'Bilingual 3D Pins'}
            </button>
            {(activeLayers.muscles || activeLayers.skeleton || activeLayers.organs) && (
              <label className="opacity-slider">
                <span>{lang === 'vi' ? 'Độ mờ da' : 'Skin'}</span>
                <input
                  type="range"
                  min={0.12}
                  max={0.95}
                  step={0.05}
                  value={skinOpacity}
                  onChange={(e) => setSkinOpacity(Number(e.target.value))}
                />
              </label>
            )}
          </div>
        </div>
      )}

      <div className="body-grid">
        {/* Left Stage: Real 3D GLB Canvas or 2D Image Fallback */}
        <div className="stage-column">
          {renderMode === '3d' ? (
            <div className="stage-3d-wrapper">
              {modelStatus === 'loading' && (
                <div className="loading-overlay" role="status">
                  {lang === 'vi'
                    ? 'Đang tải mô hình 3D cơ thể người (GLB)...'
                    : 'Loading realistic 3D human GLB mesh...'}
                </div>
              )}
              <Anatomy3DViewer
                sex={session.sex}
                surfaceStyle={surfaceStyle}
                lang={lang}
                activeLayers={activeLayers}
                skinOpacity={skinOpacity}
                showBilingualPins={showBilingualPins}
                markers={session.markers}
                radiationPaths={session.radiationPaths}
                radiationMode={radiationMode}
                radiationStartRegion={radiationStart?.regionId ?? null}
                cameraPreset={cameraPreset}
                focusZone={focusZone}
                presetNonce={presetNonce}
                focusNonce={focusNonce}
                zoomStep={zoomStep}
                autoRotate={autoRotate}
                painLevel={session.pain.severity.status === 'value' ? session.pain.severity.value : null}
                onSelectHit={handle3DHit}
                onLoadStatusChange={handleLoadStatus}
                onLayerStatusChange={handleLayerStatus}
              />
              <div className="model-attribution">
                <span className={`status-badge ${modelStatus}`}>
                  {modelStatus === 'loaded'
                    ? lang === 'vi'
                      ? '3D GLB đã tải (MakeHuman CC0 + BodyParts3D CC BY-SA 2.1 JP)'
                      : '3D GLB Loaded (MakeHuman CC0 + BodyParts3D CC BY-SA 2.1 JP)'
                    : modelStatus === 'loading'
                      ? lang === 'vi'
                        ? 'Đang tải GLB...'
                        : 'Loading GLB...'
                      : '3D model not loaded'}
                </span>
                <small>
                  {lang === 'vi'
                    ? 'Mô hình giải phẫu đào tạo (DRAFT — cần giảng viên y khoa kiểm định độ chính xác định vị).'
                    : 'Educational anatomy mesh (DRAFT — requires clinical faculty landmark verification).'}
                </small>
              </div>
            </div>
          ) : (
            <BodyMap2D
              sex={session.sex}
              view={view2D}
              lang={lang}
              selectedRegionIds={selectedRegionIds}
              onSelectRegion={(rid) => handle2DOrListSelect(rid, '2d_fallback')}
              fallbackReason={modelError}
            />
          )}
        </div>

        {/* Right Controls: Selected Markers, NRS 0-10, Pain Characteristics */}
        <div className="controls-column">
          {consult && <BodyVoicePanel
            c={consult}
            lang={lang}
            selectedRegionIds={selectedRegionIds}
            onToggleRegion={(rid) => handle2DOrListSelect(rid, 'list_select')}
            onFocus={focusRegions}
            onOpenEncounter={onOpenEncounter}
            onOpenReport={onOpenReport}
          />}
          <div className="control-block">
            <h3>
              {lang === 'vi' ? 'Vùng đã chọn' : 'Selected regions'} ({session.markers.length})
            </h3>
            {session.markers.length === 0 ? (
              <p className="muted-sm">
                {lang === 'vi'
                  ? 'Chưa chọn vùng nào — chạm vào mô hình 3D hoặc chọn từ danh sách.'
                  : 'None selected — tap the 3D model or choose from the list.'}
              </p>
            ) : (
              <div className="marker-list">
                {session.markers.map((m) => {
                  const reg = REGION_MAP[m.regionId];
                  return (
                    <div key={m.id} className="marker-item" data-testid={`marker-${m.regionId}`}>
                      <div className="marker-head">
                        <div>
                          <strong>{reg ? reg[lang] : m.regionId}</strong>
                          <span className="laterality-tag">
                            {formatLaterality(m.laterality, lang)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="icon-danger"
                          aria-label={`Remove ${reg?.en ?? m.regionId}`}
                          onClick={() => onRemoveMarker(m.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <input
                        type="text"
                        className="marker-note-input"
                        maxLength={140}
                        placeholder={
                          lang === 'vi'
                            ? 'Ghi chú vị trí (tùy chọn, không nhập tên BN)...'
                            : 'Optional local note (no PII)...'
                        }
                        value={m.note ?? ''}
                        onChange={(e) => onUpdateMarkerNote(m.id, e.target.value)}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {session.radiationPaths.length > 0 && (
              <div className="radiation-list">
                <span className="sub-label">
                  {lang === 'vi' ? 'Hướng lan đau (do BN chỉ):' : 'Patient-indicated spread:'}
                </span>
                {session.radiationPaths.map((rad) => (
                  <div key={rad.id} className="rad-chip">
                    <span>
                      {REGION_MAP[rad.fromRegionId]?.[lang]} → {REGION_MAP[rad.toRegionId]?.[lang]}
                    </span>
                    <button
                      type="button"
                      className="icon-danger"
                      aria-label="Remove radiation path"
                      onClick={() => onRemoveRadiation(rad.id)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="add-region-row">
              <label htmlFor="regionSelect" className="sr-only">
                {lang === 'vi' ? 'Chọn vùng từ danh sách' : 'Select region from list'}
              </label>
              <select
                id="regionSelect"
                value={dropdownRegion}
                onChange={(e) => setDropdownRegion(e.target.value)}
              >
                <option value="">
                  {lang === 'vi' ? '-- Hoặc chọn vùng từ danh sách --' : '-- Or select region from list --'}
                </option>
                {BODY_REGIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r[lang]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="secondary-btn"
                disabled={!dropdownRegion}
                onClick={() => {
                  if (dropdownRegion) {
                    handle2DOrListSelect(dropdownRegion, 'list_select', true);
                    setDropdownRegion('');
                  }
                }}
              >
                <Plus size={16} /> {lang === 'vi' ? 'Thêm' : 'Add'}
              </button>
            </div>
          </div>

          {/* NRS 0-10 Severity */}
          <div className="control-block">
            <div className="label-between">
              <label htmlFor="severityRange">
                <Activity size={15} /> {lang === 'vi' ? 'Mức độ đau NRS (0–10)' : 'Pain severity NRS (0–10)'}
              </label>
              <strong
                className={`sev-badge ${sev.status === 'value' && sev.value >= 8 ? 'high' : ''}`}
                data-testid="severity-display"
              >
                {sev.status === 'value'
                  ? `${sev.value}/10`
                  : sev.status === 'unsure'
                    ? lang === 'vi'
                      ? 'Không chắc'
                      : 'Not sure'
                    : sev.status === 'decline'
                      ? lang === 'vi'
                        ? 'Từ chối'
                        : 'Declined'
                      : '—'}
              </strong>
            </div>

            <input
              id="severityRange"
              type="range"
              min={0}
              max={10}
              step={1}
              value={sevNumeric}
              onChange={(e) => onUpdateSeverity({ status: 'value', value: Number(e.target.value) })}
            />
            <div className="scale-labels">
              <span>{lang === 'vi' ? '0 · Không đau' : '0 · No pain'}</span>
              <span>{lang === 'vi' ? '5 · Vừa' : '5 · Moderate'}</span>
              <span>{lang === 'vi' ? '10 · Dữ dội nhất' : '10 · Worst imaginable'}</span>
            </div>

            <div className="quick-state-row">
              <button
                type="button"
                data-testid="sev-zero"
                aria-pressed={sev.status === 'value' && sev.value === 0}
                onClick={() => onUpdateSeverity({ status: 'value', value: 0 })}
              >
                0 · {lang === 'vi' ? 'Không đau' : 'No pain'}
              </button>
              <button
                type="button"
                data-testid="sev-unknown"
                aria-pressed={sev.status === 'unknown'}
                onClick={() => onUpdateSeverity({ status: 'unknown' })}
              >
                {lang === 'vi' ? 'Chưa xác định' : 'Unknown'}
              </button>
              <button
                type="button"
                aria-pressed={sev.status === 'unsure'}
                onClick={() => onUpdateSeverity({ status: 'unsure' })}
              >
                {lang === 'vi' ? 'Không chắc' : 'Not sure'}
              </button>
              <button
                type="button"
                aria-pressed={sev.status === 'decline'}
                onClick={() => onUpdateSeverity({ status: 'decline' })}
              >
                {lang === 'vi' ? 'Không muốn trả lời' : 'Prefer not to answer'}
              </button>
            </div>
          </div>

          {/* Core Clinical Pain Details (Advanced OPQRST tucked into 1-click expandable drawer) */}
          <div className="control-block">
            <div className="form-grid-2">
              <div>
                <label htmlFor="painQuality">{lang === 'vi' ? 'Tính chất đau' : 'Pain quality'}</label>
                <select
                  id="painQuality"
                  value={session.pain.quality}
                  onChange={(e) => onUpdatePainField('quality', e.target.value)}
                >
                  {PAIN_QUALITIES.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="painOnset">{lang === 'vi' ? 'Thời điểm khởi phát' : 'Onset'}</label>
                <select
                  id="painOnset"
                  value={session.pain.onset}
                  onChange={(e) => onUpdatePainField('onset', e.target.value)}
                >
                  {PAIN_ONSETS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o[lang]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              className="link-btn"
              style={{ marginTop: 8 }}
              aria-expanded={showAdvancedPainFields}
              onClick={() => setShowAdvancedPainFields((v) => !v)}
            >
              {lang === 'vi'
                ? `Chi tiết nâng cao (Thời lượng, Diễn tiến, Yếu tố tăng/giảm) ${showAdvancedPainFields ? '▲' : '▾'}`
                : `More pain details (Duration, Course, Factors) ${showAdvancedPainFields ? '▲' : '▾'}`}
            </button>

            {showAdvancedPainFields && (
              <div className="advanced-pain-drawer">
                <div className="form-grid-2">
                  <div>
                    <label htmlFor="painDuration">{lang === 'vi' ? 'Thời lượng mỗi cơn' : 'Duration'}</label>
                    <select
                      id="painDuration"
                      value={session.pain.duration}
                      onChange={(e) => onUpdatePainField('duration', e.target.value)}
                    >
                      {PAIN_DURATIONS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d[lang]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="painProgression">{lang === 'vi' ? 'Diễn tiến' : 'Progression'}</label>
                    <select
                      id="painProgression"
                      value={session.pain.progression}
                      onChange={(e) => onUpdatePainField('progression', e.target.value)}
                    >
                      {PAIN_PROGRESSIONS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p[lang]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <span className="sub-label" style={{ marginTop: 10 }}>
                  {lang === 'vi' ? 'Yếu tố làm tăng đau' : 'Aggravating factors'}
                </span>
                <div className="chip-cloud">
                  {AGGRAVATING_FACTORS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="factor-chip"
                      aria-pressed={session.pain.aggravating.includes(f.id)}
                      onClick={() => onTogglePainFactor('aggravating', f.id)}
                    >
                      {f[lang]}
                    </button>
                  ))}
                </div>

                <span className="sub-label" style={{ marginTop: 10 }}>
                  {lang === 'vi' ? 'Yếu tố làm giảm đau' : 'Relieving factors'}
                </span>
                <div className="chip-cloud">
                  {RELIEVING_FACTORS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="factor-chip"
                      aria-pressed={session.pain.relieving.includes(f.id)}
                      onClick={() => onTogglePainFactor('relieving', f.id)}
                    >
                      {f[lang]}
                    </button>
                  ))}
                </div>

                <label htmlFor="informantSelect" style={{ marginTop: 10, display: 'block' }}>
                  {lang === 'vi' ? 'Người cung cấp thông tin' : 'Information source (Informant)'}
                </label>
                <select
                  id="informantSelect"
                  value={session.pain.informant}
                  onChange={(e) => onChangeInformant(e.target.value as InformantRole)}
                >
                  {INFORMANT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt[lang]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
