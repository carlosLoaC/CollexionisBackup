import type { SearchResult } from '@collexionis/lib';
import { SearchResultRow } from './SearchResultRow';

export interface ClanSearchResultProps {
  result: SearchResult;
  onSelect?: (clanId: string) => void;
}

export function ClanSearchResult({ result, onSelect }: ClanSearchResultProps) {
  const data = result.data as { organizationType?: string; status?: string } | undefined;
  const meta = [data?.organizationType || '', data?.status || ''].filter(Boolean).join(' · ') || result.description;

  return (
    <SearchResultRow
      title={result.name}
      subtitle={result.context || 'Clan'}
      meta={meta}
      imageUrl={result.imageUrl}
      placeholderText="CLN"
      onPress={() => onSelect?.(result.id)}
    />
  );
}
