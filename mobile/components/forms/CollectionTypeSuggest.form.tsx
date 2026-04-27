import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { wikiApi } from '@/utils/api-wrapper';
import { pickAndUploadImage } from '@/utils/pick-and-upload-image';

type Props = {
  query: string;
  onCreateNew: (created: any) => Promise<void> | void;
  onCancel: () => void;
};

export function CollectionTypeSuggestForm({ query, onCreateNew, onCancel }: Props) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    name: query,
    description: '',
    iconUrl: '',
  });
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (field: keyof typeof formData, value: string) =>
    setFormData((prev) => ({ ...prev, [field]: value }));

  const uploadIcon = async () => {
    try {
      setUploading(true);
      const url = await pickAndUploadImage({ bucket: 'collection-images', scope: 'wikiCollectionTypeSuggestionIcon', fileNamePrefix: 'collection-type' });
      if (url) handleChange('iconUrl', url);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.form.collectionSuggest.uploadFailed'));
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    setError('');
    if (!formData.name.trim()) {
      setError(t('errors.form.collectionSuggest.nameRequired'));
      return;
    }
    try {
      setLoading(true);
      const created = await wikiApi.suggestCollectionType({
        name: formData.name.trim(),
        description: formData.description.trim() || undefined,
        iconUrl: formData.iconUrl.trim() || undefined,
      });
      await onCreateNew(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.form.collectionSuggest.submitFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.card, { borderColor: withAlpha(palette.uiListBorder, 0.92), backgroundColor: withAlpha(palette.uiListBg, 0.85) }]}>
      {error ? (
        <View style={[styles.errorBox, { borderColor: withAlpha(palette.destructive, 0.5), backgroundColor: withAlpha(palette.destructive, 0.12) }]}>
          <Text style={[styles.errorText, { color: palette.pastelGold }]}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Nombre *</Text>
        <TextInput
          value={formData.name}
          onChangeText={(value) => handleChange('name', value)}
          placeholder="Ej: Cartas, Stickers, Monedas..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Descripción</Text>
        <TextInput
          value={formData.description}
          onChangeText={(value) => handleChange('description', value)}
          placeholder="¿Qué caracteriza a este tipo de colección?"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          multiline
          style={[styles.textArea, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Icono</Text>
        <View style={styles.imageRow}>
          <TextInput
            value={formData.iconUrl}
            onChangeText={(value) => handleChange('iconUrl', value)}
            placeholder="https://..."
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            autoCapitalize="none"
            style={[styles.input, styles.imageInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
          <Pressable disabled={uploading} onPress={() => void uploadIcon()} style={[styles.uploadButton, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7), opacity: uploading ? 0.65 : 1 }]}>
            {uploading ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.uploadText, { color: palette.uiBadgeAccentText }]}>Subir</Text>}
          </Pressable>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable onPress={onCancel} style={[styles.action, styles.cancel, { borderColor: withAlpha(palette.uiListBorder, 0.9) }]}>
          <Text style={[styles.actionText, { color: palette.textSecondary }]}>Cancelar</Text>
        </Pressable>
        <Pressable disabled={loading} onPress={() => void submit()} style={[styles.action, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7) }]}>
          {loading ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.actionText, { color: palette.uiBadgeAccentText }]}>Sugerir</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  errorBox: { borderWidth: 1, borderRadius: 10, padding: 10 },
  errorText: { fontSize: 12, fontWeight: '600' },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  textArea: { borderWidth: 1, borderRadius: 12, minHeight: 84, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top', fontSize: 14 },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  imageInput: { flex: 1 },
  uploadButton: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  uploadText: { fontSize: 12, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  action: { borderWidth: 1, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 12 },
  cancel: { marginRight: 'auto' },
  actionText: { fontSize: 12, fontWeight: '700' },
});
