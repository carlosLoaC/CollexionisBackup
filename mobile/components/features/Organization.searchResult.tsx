import type { SearchResult } from '@collexionis/lib';
import { SearchResultRow } from './SearchResultRow';

export interface OrganizationSearchResultProps {
  result: SearchResult;
  onSelect?: (organizationId: string) => void;
}

export function OrganizationSearchResult({ result, onSelect }: OrganizationSearchResultProps) {
  const data = result.data as {
    source?: string;
    organizationType?: string;
    status?: string;
    totalCollections?: number | null;
    totalItems?: number | null;
  } | undefined;
  const subtitle = data?.source === 'publisher' ? 'Editorial' : result.context || 'Organizacion';
  const metrics = [
    Number.isFinite(Number(data?.totalCollections)) ? `${Number(data?.totalCollections)} colecciones` : '',
    Number.isFinite(Number(data?.totalItems)) ? `${Number(data?.totalItems)} items` : '',
  ].filter(Boolean);
  const tags = [data?.organizationType || '', data?.status || ''].filter(Boolean);
  const meta = [...metrics, ...tags].join(' · ') || result.description;

  return (
    <SearchResultRow
      title={result.name}
      subtitle={subtitle}
      meta={meta}
      imageUrl={result.imageUrl}
      placeholderText="ORG"
      onPress={() => onSelect?.(result.id)}
    />
  );
}
