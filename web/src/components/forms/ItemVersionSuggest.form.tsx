'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { wikiApi } from '@collexionis/lib';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SuggestionImageUploadField } from './SuggestionImageUploadField';

interface ItemVersionSuggestFormProps {
	query: string;
	onCreateNew: (createdItemVersion: any) => Promise<void>;
	onAddToInventory?: (createdItemVersion: any) => Promise<void>;
	onCancel: () => void;
}

export function ItemVersionSuggestForm({ query, onCreateNew, onAddToInventory, onCancel }: ItemVersionSuggestFormProps) {
	const [formData, setFormData] = useState({
		itemId: '',
		versionName: query,
		versionCode: '',
		slug: '',
		description: '',
		imageUrl: '',
	});
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState('');
	const [submitMode, setSubmitMode] = useState<'suggest' | 'suggest-use'>('suggest');

	useEffect(() => {
		setFormData((prev) => ({
			...prev,
			slug: (prev.versionName || '')
				.toLowerCase()
				.trim()
				.replace(/\s+/g, '-')
				.replace(/[^\w-]/g, ''),
		}));
	}, [formData.versionName]);

	const handleChange = (field: string, value: string) => {
		setFormData((prev) => ({ ...prev, [field]: value }));
	};

	const handleSubmit = async (event?: React.SyntheticEvent, modeOverride?: 'suggest' | 'suggest-use') => {
		event?.preventDefault();
		setError('');
		const mode = modeOverride || submitMode;

		if (!formData.itemId.trim()) {
			setError('Debes indicar el ID del item.');
			return;
		}

		if (!formData.versionName.trim()) {
			setError('El nombre de la versión es requerido.');
			return;
		}

		try {
			setLoading(true);
			const createdItemVersion = await wikiApi.suggestItemVersion({
				itemId: formData.itemId.trim(),
				versionName: formData.versionName.trim(),
				versionCode: formData.versionCode.trim() || undefined,
				slug: formData.slug.trim(),
				description: formData.description.trim() || undefined,
				imageUrl: formData.imageUrl.trim() || undefined,
			});
			if (mode === 'suggest-use' && onAddToInventory) {
				await onAddToInventory(createdItemVersion);
			}
			await onCreateNew(createdItemVersion);
		} catch (err) {
			const errorMessage = err instanceof Error ? err.message : 'Error al sugerir la versión';
			setError(errorMessage);
		} finally {
			setLoading(false);
		}
	};

	return (
		<form onSubmit={(e) => handleSubmit(e)} className="space-y-4 rounded-lg border border-slate-700 bg-slate-900/60 p-6">
			<div>
				<h3 className="text-lg font-semibold text-slate-100">Sugerir nueva versión</h3>
				<p className="text-sm text-slate-400">Completa los datos mínimos para crear la sugerencia.</p>
			</div>

			{error && (
				<div className="flex items-center gap-2 rounded-lg border border-red-800 bg-red-900/20 p-3 text-sm text-red-200">
					<AlertCircle className="h-4 w-4 flex-shrink-0" />
					{error}
				</div>
			)}

			<div>
				<label className="block text-sm font-medium mb-1 text-slate-200">ID del item *</label>
				<Input
					value={formData.itemId}
					onChange={(e) => handleChange('itemId', e.target.value)}
					placeholder="UUID del item"
					required
				/>
			</div>

			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				<div>
					<label className="block text-sm font-medium mb-1 text-slate-200">Nombre de la versión *</label>
					<Input
						value={formData.versionName}
						onChange={(e) => handleChange('versionName', e.target.value)}
						placeholder="Ej: Holo Silver"
						required
					/>
				</div>
				<div>
					<label className="block text-sm font-medium mb-1 text-slate-200">Código (opcional)</label>
					<Input
						value={formData.versionCode}
						onChange={(e) => handleChange('versionCode', e.target.value)}
						placeholder="Ej: HS-01"
					/>
				</div>
			</div>

			<div>
				<label className="block text-sm font-medium mb-1 text-slate-200">Slug *</label>
				<Input
					value={formData.slug}
					onChange={(e) => handleChange('slug', e.target.value)}
					placeholder="slug-auto"
					required
				/>
			</div>

			<div>
				<label className="block text-sm font-medium mb-1 text-slate-200">Descripción (opcional)</label>
				<textarea
					value={formData.description}
					onChange={(e) => handleChange('description', e.target.value)}
					placeholder="Descripción breve"
					className="w-full px-3 py-2 rounded border border-slate-700 bg-slate-900 text-sm text-slate-100 resize-none h-24"
				/>
			</div>

			<SuggestionImageUploadField
				label="Imagen de la versión"
				value={formData.imageUrl}
				onChange={(url) => handleChange('imageUrl', url)}
				scope="wikiItemVersionSuggestionImage"
				bucket="item-version-images"
			/>

			<div className="flex items-center justify-end gap-2">
				<Button type="button" variant="destructive" onClick={onCancel}>
					Cancelar
				</Button>
				<Button type="submit" disabled={loading} variant="outline" onClick={() => setSubmitMode('suggest')}>
					{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Crear sugerencia'}
				</Button>
				{onAddToInventory && (
					<Button
						type="button"
						disabled={loading}
						variant="outline"
						onClick={() => handleSubmit(undefined, 'suggest-use')}
					>
						{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sugerir y usar'}
					</Button>
				)}
			</div>
		</form>
	);
}
