'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { wikiApi } from '@collexionis/lib';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { SuggestionImageUploadField } from './SuggestionImageUploadField';

interface ItemSuggestFormProps {
	query: string;
	onCreateNew: (createdItem: any) => Promise<void>;
	onAddToInventory?: (createdItem: any) => Promise<void>;
	onCancel: () => void;
}

export function ItemSuggestForm({ query, onCreateNew, onAddToInventory, onCancel }: ItemSuggestFormProps) {
	const [formData, setFormData] = useState({
		collectionId: '',
		itemNumber: '',
		name: query,
		description: '',
		imageUrl: '',
	});
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState('');
	const [submitMode, setSubmitMode] = useState<'suggest' | 'suggest-use'>('suggest');

	const handleChange = (field: string, value: string) => {
		setFormData((prev) => ({ ...prev, [field]: value }));
	};

	const handleSubmit = async (event?: React.SyntheticEvent, modeOverride?: 'suggest' | 'suggest-use') => {
		event?.preventDefault();
		setError('');
		const mode = modeOverride || submitMode;

		if (!formData.collectionId.trim()) {
			setError('Debes indicar el ID de la colección.');
			return;
		}

		const itemNumber = Number(formData.itemNumber);
		if (!Number.isFinite(itemNumber) || itemNumber <= 0) {
			setError('El número del item es requerido y debe ser válido.');
			return;
		}

		try {
			setLoading(true);
			const createdItem = await wikiApi.suggestItem({
				CollectionId: formData.collectionId.trim(),
				ItemNumber: itemNumber,
				Name: formData.name?.trim() || undefined,
				Description: formData.description?.trim() || undefined,
				ImageUrl: formData.imageUrl?.trim() || undefined,
			});
			if (mode === 'suggest-use' && onAddToInventory) {
				await onAddToInventory(createdItem);
			}
			await onCreateNew(createdItem);
		} catch (err) {
			const errorMessage = err instanceof Error ? err.message : 'Error al sugerir el item';
			setError(errorMessage);
		} finally {
			setLoading(false);
		}
	};

	return (
		<form onSubmit={(e) => handleSubmit(e)} className="space-y-4 rounded-lg border border-slate-700 bg-slate-900/60 p-6">
			<div>
				<h3 className="text-lg font-semibold text-slate-100">Sugerir nuevo item</h3>
				<p className="text-sm text-slate-400">Completa los datos mínimos para crear la sugerencia.</p>
			</div>

			{error && (
				<div className="flex items-center gap-2 rounded-lg border border-red-800 bg-red-900/20 p-3 text-sm text-red-200">
					<AlertCircle className="h-4 w-4 flex-shrink-0" />
					{error}
				</div>
			)}

			<div>
				<label className="block text-sm font-medium mb-1 text-slate-200">ID de la colección *</label>
				<Input
					value={formData.collectionId}
					onChange={(e) => handleChange('collectionId', e.target.value)}
					placeholder="UUID de la colección"
					required
				/>
			</div>

			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				<div>
					<label className="block text-sm font-medium mb-1 text-slate-200">Número del item *</label>
					<Input
						type="number"
						min="1"
						value={formData.itemNumber}
						onChange={(e) => handleChange('itemNumber', e.target.value)}
						placeholder="Ej: 12"
						required
					/>
				</div>
				<div>
					<label className="block text-sm font-medium mb-1 text-slate-200">Nombre (opcional)</label>
					<Input
						value={formData.name}
						onChange={(e) => handleChange('name', e.target.value)}
						placeholder="Nombre del item"
					/>
				</div>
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
				label="Imagen del item"
				value={formData.imageUrl}
				onChange={(url) => handleChange('imageUrl', url)}
				scope="wikiItemSuggestionImage"
				bucket="item-images"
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
