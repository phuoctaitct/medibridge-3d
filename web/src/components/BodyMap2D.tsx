import React from 'react';
import { BODY_REGIONS, FEMALE_UPPER_OFFSET_IDS } from '../data/anatomy';
import type { BodySex, Language } from '../types/clinical';

interface BodyMap2DProps {
  sex: BodySex;
  view: 'front' | 'back';
  lang: Language;
  selectedRegionIds: Set<string>;
  onSelectRegion: (regionId: string, source: '2d_fallback') => void;
  fallbackReason?: string | null;
}

export const BodyMap2D: React.FC<BodyMap2DProps> = ({
  sex,
  view,
  lang,
  selectedRegionIds,
  onSelectRegion,
  fallbackReason,
}) => {
  const col = (sex === 'female' ? 2 : 0) + (view === 'back' ? 1 : 0);
  const bgPos = `${(col * 100) / 3}% 0`;

  const visibleRegions = BODY_REGIONS.filter((r) => (view === 'front' ? r.front : r.back));

  return (
    <div className="body-2d-stage" data-testid="body-map-2d">
      {fallbackReason && (
        <div className="fallback-banner" role="alert" data-testid="fallback-status">
          <strong>3D model not loaded</strong> — {fallbackReason}
        </div>
      )}
      <div className="orientation-bar">
        <span data-testid="orientation-left">{view === 'front' ? 'P / R' : 'T / L'}</span>
        <span className="orientation-caption">
          {lang === 'vi'
            ? view === 'front'
              ? 'Mặt trước (trái/phải theo bệnh nhân)'
              : 'Mặt sau (trái/phải theo bệnh nhân)'
            : view === 'front'
              ? 'Anterior (patient perspective)'
              : 'Posterior (patient perspective)'}
        </span>
        <span data-testid="orientation-right">{view === 'front' ? 'T / L' : 'P / R'}</span>
      </div>

      <div className="figure-2d">
        <div
          className="body-image-2d"
          style={{ backgroundPosition: bgPos }}
          role="img"
          aria-label={
            lang === 'vi'
              ? `Bản đồ cơ thể 2D (${sex === 'male' ? 'Nam' : 'Nữ'} - ${view === 'front' ? 'Mặt trước' : 'Mặt sau'})`
              : `2D Body Map (${sex} - ${view})`
          }
        />
        <div className="hotspots-layer">
          {visibleRegions.map((region) => {
            const coords = view === 'front' ? region.front! : region.back!;
            let [x, y] = coords;
            if (sex === 'female' && FEMALE_UPPER_OFFSET_IDS.has(region.id)) {
              y += region.id === 'head' ? 2.4 : 2.1;
            }
            const isSelected = selectedRegionIds.has(region.id);
            return (
              <button
                key={region.id}
                type="button"
                className={`hotspot-2d ${isSelected ? 'selected' : ''}`}
                style={{ left: `${x}%`, top: `${y}%` }}
                data-region={region.id}
                data-short={region[lang]}
                aria-label={region[lang]}
                aria-pressed={isSelected}
                title={region[lang]}
                onClick={() => onSelectRegion(region.id, '2d_fallback')}
              >
                {isSelected ? '✓' : ''}
              </button>
            );
          })}
        </div>
      </div>

      <small className="model-note">
        {lang === 'vi'
          ? 'Bản đồ dự phòng 2D sử dụng assets/body-map.png (tọa độ căn xấp xỉ, cần rà soát chuyên môn).'
          : '2D fallback using local assets/body-map.png (approximate hotspots; requires clinical review).'}
      </small>
    </div>
  );
};
