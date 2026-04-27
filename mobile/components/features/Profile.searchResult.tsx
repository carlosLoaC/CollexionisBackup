import type { SearchResult } from '@collexionis/lib';
import { SearchResultRow } from './SearchResultRow';

export interface ProfileSearchResultProps {
  result: SearchResult;
  onSelect?: (profileId: string) => void;
}

export function ProfileSearchResult({ result, onSelect }: ProfileSearchResultProps) {
  const data = result.data as { username?: string; city?: string; countryCode?: string } | undefined;
  const subtitle = data?.username ? `@${data.username}` : result.context || 'Perfil';
  const meta = [data?.city || '', data?.countryCode || ''].filter(Boolean).join(' · ') || result.description;

  return (
    <SearchResultRow
      title={result.name}
      subtitle={subtitle}
      meta={meta}
      imageUrl={result.imageUrl}
      placeholderText="USR"
      avatar
      onPress={() => onSelect?.(result.id)}
    />
  );
}
