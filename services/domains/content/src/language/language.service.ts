import { Injectable } from '@nestjs/common';

interface TranslationTree {
  [key: string]: string | TranslationTree;
}

@Injectable()
export class LanguageService {
  private readonly supported = ['es', 'en', 'pt'];

  private readonly dictionaries: Record<string, Record<string, TranslationTree>> = {
    es: {
      common: {
        app: { title: 'Collexionis' },
        actions: { save: 'Guardar', cancel: 'Cancelar' },
      },
      market: {
        title: 'Mercado',
        filters: { city: 'Ciudad', region: 'Region', country: 'Pais' },
      },
    },
    en: {
      common: {
        app: { title: 'Collexionis' },
        actions: { save: 'Save', cancel: 'Cancel' },
      },
      market: {
        title: 'Marketplace',
        filters: { city: 'City', region: 'Region', country: 'Country' },
      },
    },
    pt: {
      common: {
        app: { title: 'Collexionis' },
        actions: { save: 'Salvar', cancel: 'Cancelar' },
      },
      market: {
        title: 'Mercado',
        filters: { city: 'Cidade', region: 'Regiao', country: 'Pais' },
      },
    },
  };

  private lastSyncedAt = new Date().toISOString();

  listSupported() {
    return {
      supported: this.supported,
      lastSyncedAt: this.lastSyncedAt,
    };
  }

  getNamespace(language: string, namespace: string) {
    const normalized = this.normalizeLanguage(language);
    const pack = this.dictionaries[normalized]?.[namespace] ?? {};
    return {
      language: normalized,
      namespace,
      lastSyncedAt: this.lastSyncedAt,
      data: pack,
    };
  }

  getBootstrapDictionary(language: string) {
    const normalized = this.normalizeLanguage(language);
    return {
      language: normalized,
      namespaces: this.dictionaries[normalized] ?? {},
      lastSyncedAt: this.lastSyncedAt,
    };
  }

  markSynced() {
    this.lastSyncedAt = new Date().toISOString();
  }

  private normalizeLanguage(language: string) {
    const lower = String(language || 'es').toLowerCase();
    if (this.supported.includes(lower)) return lower;
    const short = lower.split('-')[0];
    return this.supported.includes(short) ? short : 'es';
  }
}
