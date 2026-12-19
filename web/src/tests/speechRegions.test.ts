import { describe, expect, it } from 'vitest';
import { extractBodyRegions, isBackRegion } from '../utils/speechRegions';

describe('spoken location → 3D region', () => {
  it('maps sided abdominal and back regions', () => {
    expect(extractBodyRegions('Dạ tôi đau bụng dưới bên phải').pain).toEqual(['r_lower_abd']);
    expect(extractBodyRegions('đau hông lưng trái').pain).toEqual(['l_flank']);
    expect(extractBodyRegions('đau ngực trái').pain).toEqual(['l_chest']);
    expect(extractBodyRegions('tức ngực').pain).toEqual(['chest']);
    expect(extractBodyRegions('đau quanh rốn').pain).toEqual(['umbilical']);
    expect(extractBodyRegions('đau thượng vị').pain).toEqual(['epigastrium']);
  });

  it('separates the pain site from radiation', () => {
    const r = extractBodyRegions('đau hông lưng phải lan xuống bẹn');
    expect(r.pain).toEqual(['r_flank']);
    expect(r.radiation.length).toBeGreaterThan(0);
    const c = extractBodyRegions('đau ngực lan ra tay trái');
    expect(c.pain).toEqual(['chest']);
    expect(c.radiation).toEqual(['l_arm']);
  });

  it('handles limbs with and without side', () => {
    expect(extractBodyRegions('đau đầu gối phải').pain).toEqual(['r_knee']);
    expect(extractBodyRegions('đau đầu gối').pain.sort()).toEqual(['l_knee', 'r_knee']);
    expect(extractBodyRegions('đau vai trái').pain).toEqual(['l_shoulder']);
  });

  it('does not fire on look-alike words without diacritics', () => {
    expect(extractBodyRegions('đau vài giờ rồi, chán ăn').pain).toEqual([]);
    expect(extractBodyRegions('bên phải thì không sao, gọi bác sĩ giúp').pain).toEqual([]);
    expect(extractBodyRegions('đau có lan không').pain).toEqual([]);
  });

  it('knows which regions need a back view', () => {
    expect(isBackRegion('r_flank')).toBe(true);
    expect(isBackRegion('chest')).toBe(false);
  });
});
