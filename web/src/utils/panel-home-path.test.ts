import { describe, expect, it } from 'vitest';

import { resolvePanelHomePath } from './panel-home-path';

describe('resolvePanelHomePath', () => {
  it('uses role segment from pathname when present', () => {
    expect(resolvePanelHomePath({ pathname: '/Collector/MyItems', role: 'SELLER' })).toBe('/Collector');
    expect(resolvePanelHomePath({ pathname: '/Seller/Offers', role: 'COLLECTOR' })).toBe('/Seller');
    expect(resolvePanelHomePath({ pathname: '/Commerce/Items' })).toBe('/Commerce');
    expect(resolvePanelHomePath({ pathname: '/Company/Dashboard' })).toBe('/Company');
    expect(resolvePanelHomePath({ pathname: '/System/Users' })).toBe('/System');
  });

  it('supports legacy /beta/[Role] paths', () => {
    expect(resolvePanelHomePath({ pathname: '/beta/Collector/MyItems', role: 'SELLER' })).toBe('/Collector');
    expect(resolvePanelHomePath({ pathname: '/beta/Seller/Offers', role: 'COLLECTOR' })).toBe('/Seller');
  });

  it('falls back to role when pathname has no role segment', () => {
    expect(resolvePanelHomePath({ pathname: '/', role: 'COLLECTOR' })).toBe('/Collector');
    expect(resolvePanelHomePath({ pathname: '/', role: 'SELLER' })).toBe('/Seller');
    expect(resolvePanelHomePath({ pathname: '/', role: 'COMMERCE' })).toBe('/Commerce');
    expect(resolvePanelHomePath({ pathname: '/', role: 'COMPANY' })).toBe('/Company');
    expect(resolvePanelHomePath({ pathname: '/', role: 'SYSTEM' })).toBe('/System');
  });

  it('falls back to type when role is missing', () => {
    expect(resolvePanelHomePath({ pathname: '/profile', type: 'SELLER' })).toBe('/Seller');
  });

  it('defaults to collector when role/type/path are missing or invalid', () => {
    expect(resolvePanelHomePath({ pathname: '/' })).toBe('/Collector');
    expect(resolvePanelHomePath({ pathname: '/other/path', role: 'UNKNOWN' })).toBe('/Collector');
  });
});
