'use client';

import { SearchResult } from '@collexionis/lib';

interface ClanSearchResultProps {
	result: SearchResult;
	onSelect?: (result: SearchResult) => void;
}

export function ClanSearchResult({ result, onSelect }: ClanSearchResultProps) {
	const data = result.data;
	const clanMeta = [
		data && data.type === 'clan' && typeof data.memberCount === 'number'
			? `${data.memberCount} miembros`
			: null,
		data && data.type === 'clan' ? data.visibility : null,
		data && data.type === 'clan' ? data.status : null,
	].filter(Boolean);

	return (
		<button
			type="button"
			onClick={() => onSelect?.(result)}
			className="w-full rounded-lg border border-border p-3 text-left transition-all hover:bg-accent hover:shadow-md"
		>
			<p className="text-sm font-semibold line-clamp-1">{result.name}</p>
			<p className="text-xs text-muted-foreground line-clamp-1">Clan</p>
			{clanMeta.length > 0 && (
				<p className="mt-1 text-xs text-muted-foreground/70 line-clamp-2">{clanMeta.join(' - ')}</p>
			)}
		</button>
	);
}
