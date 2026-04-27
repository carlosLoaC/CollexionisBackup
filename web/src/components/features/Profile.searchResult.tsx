'use client';

import { SearchResult } from '@collexionis/lib';

interface ProfileSearchResultProps {
	result: SearchResult;
	onSelect?: (result: SearchResult) => void;
}

export function ProfileSearchResult({ result, onSelect }: ProfileSearchResultProps) {
	const data = result.data;
	const profileMeta = [
		data && data.type === 'profile' && data.username ? `@${data.username}` : null,
		data && data.type === 'profile'
			? [data.city, data.countryCode].filter(Boolean).join(', ') || null
			: null,
	].filter(Boolean);

	return (
		<button
			type="button"
			onClick={() => onSelect?.(result)}
			className="w-full rounded-lg border border-border p-3 text-left transition-all hover:bg-accent hover:shadow-md"
		>
			<p className="text-sm font-semibold line-clamp-1">{result.name}</p>
			<p className="text-xs text-muted-foreground line-clamp-1">Perfil</p>
			{profileMeta.length > 0 && (
				<p className="mt-1 text-xs text-muted-foreground/70 line-clamp-2">{profileMeta.join(' - ')}</p>
			)}
		</button>
	);
}
