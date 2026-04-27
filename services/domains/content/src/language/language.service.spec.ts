import { LanguageService } from './language.service';

describe('LanguageService', () => {
  let service: LanguageService;

  beforeEach(() => {
    service = new LanguageService();
  });

  // ─── listSupported ───────────────────────────────────────────────────────

  describe('listSupported', () => {
    it('returns the three supported languages and a timestamp', () => {
      const result = service.listSupported();
      expect(result.supported).toEqual(expect.arrayContaining(['es', 'en', 'pt']));
      expect(result.supported).toHaveLength(3);
      expect(new Date(result.lastSyncedAt).getTime()).not.toBeNaN();
    });
  });

  // ─── getNamespace ────────────────────────────────────────────────────────

  describe('getNamespace', () => {
    it('returns known namespace for valid language', () => {
      const result = service.getNamespace('es', 'common');
      expect(result.language).toBe('es');
      expect(result.namespace).toBe('common');
      expect(result.data).toHaveProperty('actions');
    });

    it('returns empty data for unknown namespace', () => {
      const result = service.getNamespace('es', 'nonexistent');
      expect(result.data).toEqual({});
    });

    it('normalises language codes to lowercase', () => {
      const result = service.getNamespace('ES', 'common');
      expect(result.language).toBe('es');
    });

    it('strips locale subtag (en-US → en)', () => {
      const result = service.getNamespace('en-US', 'common');
      expect(result.language).toBe('en');
    });

    it('falls back to es for unsupported language', () => {
      const result = service.getNamespace('zh', 'common');
      expect(result.language).toBe('es');
    });
  });

  // ─── getBootstrapDictionary ──────────────────────────────────────────────

  describe('getBootstrapDictionary', () => {
    it('returns all namespaces for a supported language', () => {
      const result = service.getBootstrapDictionary('en');
      expect(result.language).toBe('en');
      expect(result.namespaces).toHaveProperty('common');
      expect(result.namespaces).toHaveProperty('market');
    });

    it('falls back to es for unknown language', () => {
      const result = service.getBootstrapDictionary('xx');
      expect(result.language).toBe('es');
      expect(result.namespaces).toHaveProperty('common');
    });
  });

  // ─── markSynced ──────────────────────────────────────────────────────────

  describe('markSynced', () => {
    it('advances lastSyncedAt after call', async () => {
      const before = service.listSupported().lastSyncedAt;
      await new Promise((r) => setTimeout(r, 5));
      service.markSynced();
      const after = service.listSupported().lastSyncedAt;
      expect(new Date(after).getTime()).toBeGreaterThanOrEqual(new Date(before).getTime());
    });
  });
});
