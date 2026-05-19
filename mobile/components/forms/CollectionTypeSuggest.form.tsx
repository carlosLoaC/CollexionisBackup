import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { wikiApi } from '@/utils/api-wrapper';
import { pickAndUploadImage } from '@/utils/pick-and-upload-image';

const METADATA_TYPE_OPTIONS = [
  { value: 'TRADING_CARDS', label: 'Cartas / TCG' },
  { value: 'COINS', label: 'Monedas' },
  { value: 'STAMPS', label: 'Estampillas' },
  { value: 'BOOKS', label: 'Libros' },
  { value: 'COMICS', label: 'Comics' },
  { value: 'FIGURES', label: 'Figuras' },
  { value: 'TOYS', label: 'Juguetes' },
  { value: 'VINYL_RECORDS', label: 'Vinilos' },
  { value: 'VIDEO_GAMES', label: 'Videojuegos' },
  { value: 'MEMORABILIA', label: 'Memorabilia' },
  { value: 'ART', label: 'Arte' },
  { value: 'ANTIQUES', label: 'Antiguedades' },
  { value: 'OTHER', label: 'Otro' },
] as const;

const NUMBERING_TYPE_OPTIONS = [
  { value: 'NUMBERED', label: 'Numerado' },
  { value: 'ALPHANUMERIC', label: 'Alfanumerico' },
  { value: 'CUSTOM', label: 'Custom' },
  { value: 'NONE', label: 'Sin numeracion' },
] as const;

const CONTAINER_TYPE_OPTIONS = [
  { value: 'ALBUM', label: 'Album' },
  { value: 'BINDER', label: 'Binder' },
  { value: 'BOX', label: 'Caja' },
  { value: 'CASE', label: 'Estuche' },
  { value: 'FOLDER', label: 'Carpeta' },
  { value: 'FRAME', label: 'Marco' },
  { value: 'NONE', label: 'Otro' },
] as const;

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
    metadataType: 'OTHER' as (typeof METADATA_TYPE_OPTIONS)[number]['value'],
    supportsContainer: false,
    defaultContainerType: '' as '' | (typeof CONTAINER_TYPE_OPTIONS)[number]['value'],
    defaultNumberingType: '' as '' | (typeof NUMBERING_TYPE_OPTIONS)[number]['value'],
  });
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = <K extends keyof typeof formData>(field: K, value: (typeof formData)[K]) =>
    setFormData((prev) => ({ ...prev, [field]: value }));

  const uploadIcon = async () => {
    try {
      setUploading(true);
      const url = await pickAndUploadImage({ scope: 'wikiCollectionTypeSuggestionIcon', fileNamePrefix: 'collection-type' });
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
        Name: formData.name.trim(),
        Description: formData.description.trim() || undefined,
        IconUrl: formData.iconUrl.trim() || undefined,
        MetadataType: formData.metadataType,
        SupportsContainer: formData.supportsContainer,
        DefaultContainerType:
          formData.supportsContainer && formData.defaultContainerType
            ? formData.defaultContainerType
            : undefined,
        DefaultNumberingType: formData.defaultNumberingType || undefined,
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
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Categoria de coleccionable *</Text>
        <Text style={[styles.helper, { color: palette.textSecondary }]}>
          Determina los atributos especificos disponibles para items y versiones.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {METADATA_TYPE_OPTIONS.map((opt) => {
            const active = opt.value === formData.metadataType;
            return (
              <Pressable
                key={opt.value}
                onPress={() => handleChange('metadataType', opt.value)}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? palette.uiBadgeAccentText : withAlpha(palette.uiListBorder, 0.85),
                    backgroundColor: active ? withAlpha(palette.uiBadgeAccentText, 0.18) : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? palette.uiBadgeAccentText : palette.textSecondary }]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Numeracion por defecto</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {NUMBERING_TYPE_OPTIONS.map((opt) => {
            const active = opt.value === formData.defaultNumberingType;
            return (
              <Pressable
                key={opt.value}
                onPress={() => handleChange('defaultNumberingType', active ? '' : opt.value)}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? palette.uiBadgeAccentText : withAlpha(palette.uiListBorder, 0.85),
                    backgroundColor: active ? withAlpha(palette.uiBadgeAccentText, 0.18) : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? palette.uiBadgeAccentText : palette.textSecondary }]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.fieldGroup}>
        <View style={styles.inlineRow}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Soporta contenedor</Text>
          <Pressable
            onPress={() => handleChange('supportsContainer', !formData.supportsContainer)}
            style={[
              styles.toggle,
              {
                borderColor: withAlpha(palette.uiListBorder, 0.9),
                backgroundColor: formData.supportsContainer ? withAlpha(palette.uiBadgeAccentText, 0.25) : 'transparent',
              },
            ]}
          >
            <Text style={[styles.chipText, { color: formData.supportsContainer ? palette.uiBadgeAccentText : palette.textSecondary }]}>
              {formData.supportsContainer ? 'Si' : 'No'}
            </Text>
          </Pressable>
        </View>
        {formData.supportsContainer ? (
          <View style={{ marginTop: 6 }}>
            <Text style={[styles.helper, { color: palette.textSecondary }]}>Contenedor por defecto</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {CONTAINER_TYPE_OPTIONS.map((opt) => {
                const active = opt.value === formData.defaultContainerType;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => handleChange('defaultContainerType', active ? '' : opt.value)}
                    style={[
                      styles.chip,
                      {
                        borderColor: active ? palette.uiBadgeAccentText : withAlpha(palette.uiListBorder, 0.85),
                        backgroundColor: active ? withAlpha(palette.uiBadgeAccentText, 0.18) : 'transparent',
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? palette.uiBadgeAccentText : palette.textSecondary }]}>{opt.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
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
  helper: { fontSize: 11 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  textArea: { borderWidth: 1, borderRadius: 12, minHeight: 84, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top', fontSize: 14 },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  imageInput: { flex: 1 },
  uploadButton: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  uploadText: { fontSize: 12, fontWeight: '700' },
  chipsRow: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  chip: { borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  chipText: { fontSize: 12, fontWeight: '600' },
  inlineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toggle: { borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  action: { borderWidth: 1, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 12 },
  cancel: { marginRight: 'auto' },
  actionText: { fontSize: 12, fontWeight: '700' },
});
