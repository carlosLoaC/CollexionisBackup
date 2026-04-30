/**
 * useTranslateContent — On-demand translation for user-generated content.
 *
 * This is the Layer 2 of the i18n architecture:
 * - Layer 1: Static app chrome (buttons, labels, errors) → i18next + translations.ts
 * - Layer 2: UGC (posts, chat, stories) → this hook, via backend translation service
 *
 * The backend caches translated text in the database so repeated requests are free.
 * Falls back to the original text silently on any error.
 */

import { getApiBase, httpClient } from '@collexionis/lib';
import { useCallback, useState } from 'react';

import { useI18n } from '@/contexts/I18nContext';

interface TranslateContentRequest {
  text: string;
  sourceLang?: string;
  targetLang: string;
}

interface TranslateContentResponse {
  translated: string;
  sourceLang: string;
  targetLang: string;
  fromCache: boolean;
}

/**
 * Module-level cache: avoids duplicate in-flight requests and re-fetching
 * already-translated content within a session.
 *
 * Key: `${sourceLang ?? 'auto'}:${targetLang}:${text}`
 * Using the full text as key keeps it simple for beta; a hash can replace it later.
 */
const translationCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();

function buildCacheKey(text: string, sourceLang: string | undefined, targetLang: string): string {
  return `${sourceLang ?? 'auto'}:${targetLang}:${text}`;
}

async function fetchTranslation(
  text: string,
  sourceLang: string | undefined,
  targetLang: string,
): Promise<string> {
  const cacheKey = buildCacheKey(text, sourceLang, targetLang);

  const cached = translationCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  const inflight = inflightRequests.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const base = getApiBase('content', 'translate');
  const body: TranslateContentRequest = { text, targetLang };
  if (sourceLang) body.sourceLang = sourceLang;

  const request = httpClient
    .post<TranslateContentResponse>(base, body)
    .then((res) => {
      translationCache.set(cacheKey, res.translated);
      return res.translated;
    })
    .catch(() => {
      // Graceful degradation: return original text on any error
      return text;
    })
    .finally(() => {
      inflightRequests.delete(cacheKey);
    });

  inflightRequests.set(cacheKey, request);
  return request;
}

export interface UseTranslateContentResult {
  /** Translated text, or the original while loading / on error */
  displayText: string;
  /** True while the translation request is in-flight */
  isTranslating: boolean;
  /** Manually trigger translation (useful for "Translate" tap actions) */
  translate: () => void;
}

/**
 * @param text          The user-generated text to translate.
 * @param sourceLang    BCP-47 language code of the source text, e.g. 'es'.
 *                      Omit to let the backend auto-detect.
 * @param autoTranslate If true (default false), translates immediately on mount.
 *                      Set to true for feed items; false for opt-in "Translate" button.
 */
export function useTranslateContent(
  text: string,
  sourceLang?: string,
  autoTranslate = false,
): UseTranslateContentResult {
  const { locale: targetLang } = useI18n();
  const [displayText, setDisplayText] = useState<string>(text);
  const [isTranslating, setIsTranslating] = useState(false);

  const translate = useCallback(() => {
    // Skip if source and target are the same language (including regional variants)
    const sourceRoot = (sourceLang ?? '').split('-')[0].toLowerCase();
    const targetRoot = targetLang.split('-')[0].toLowerCase();
    if (sourceRoot && sourceRoot === targetRoot) {
      return;
    }

    if (!text.trim()) {
      return;
    }

    setIsTranslating(true);
    fetchTranslation(text, sourceLang, targetLang)
      .then(setDisplayText)
      .finally(() => setIsTranslating(false));
  }, [text, sourceLang, targetLang]);

  // Auto-translate on mount if requested — relies on module-level cache so
  // repeated renders of the same text are effectively free after first fetch.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const [hasAutoTriggered] = useState(() => {
    if (autoTranslate) {
      const cached = translationCache.get(buildCacheKey(text, sourceLang, targetLang));
      if (cached !== undefined) {
        setDisplayText(cached);
      } else {
        // Trigger async — effect is intentionally deferred to avoid blocking render
        Promise.resolve().then(translate);
      }
    }
    return true;
  });
  void hasAutoTriggered;

  return { displayText, isTranslating, translate };
}
