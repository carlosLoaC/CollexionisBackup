import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { wikiApi } from '@/utils/api-wrapper';
import { pickAndUploadImage } from '@/utils/pick-and-upload-image';

type Props = {
  query: string;
  onCreateNew: (created: any) => Promise<void> | void;
  onCancel: () => void;
};

const toSlug = (value: string) =>
  value.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^\w-]/g, '').replace(/-+/g, '-');

export function CollectionTagSuggestForm({ query, onCreateNew, onCancel }: Props) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    name: query,
    slug: toSlug(query),
    description: '',
    imageUrl: '',
    collectionTypeId: '',
    parentTagId: '',
  });
  const [typeQuery, setTypeQuery] = useState('');
  const [typeName, setTypeName] = useState('');
  const [typeResults, setTypeResults] = useState<any[]>([]);
  const [loadingType, setLoadingType] = useState(false);
  const [parentQuery, setParentQuery] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentResults, setParentResults] = useState<any[]>([]);
  const [loadingParent, setLoadingParent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (typeName || typeQuery.trim().length < 2) {
      if (!typeName) setTypeResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setLoadingType(true);
        const results = await wikiApi.searchCollectionTypes(typeQuery.trim());
        setTypeResults(Array.isArray(results) ? results : []);
      } finally {
        setLoadingType(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [typeQuery, typeName]);

  useEffect(() => {
    if (parentName || parentQuery.trim().length < 2) {
      if (!parentName) setParentResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setLoadingParent(true);
        const results = await wikiApi.searchCollectionTags(parentQuery.trim(), formData.collectionTypeId || undefined);
        setParentResults(Array.isArray(results) ? results : []);
      } finally {
        setLoadingParent(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [parentQuery, parentName, formData.collectionTypeId]);

  const handleChange = (field: keyof typeof formData, value: string) =>
    setFormData((prev) => (field === 'name'
      ? { ...prev, name: value, slug: toSlug(value) }
      : { ...prev, [field]: value }));

  const pickType = (entry: any) => {
    setTypeName(String(entry?.name || ''));
    setTypeQuery('');
    setTypeResults([]);
    handleChange('collectionTypeId', String(entry?.id || ''));
    // Reset parent when type changes (parent must share same type)
    setParentName('');
    setParentQuery('');
    handleChange('parentTagId', '');
  };

  const pickParent = (entry: any) => {
    setParentName(String(entry?.name || ''));
    setParentQuery('');
    setParentResults([]);
    handleChange('parentTagId', String(entry?.id || ''));
  };

  const uploadImage = async () => {
    try {
      setUploading(true);
      const url = await pickAndUploadImage({ scope: 'wikiCollectionTagSuggestionImage', fileNamePrefix: 'collection-tag' });
      if (url) handleChange('imageUrl', url);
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
      const created = await wikiApi.suggestCollectionTag({
        Name: formData.name.trim(),
        Slug: formData.slug.trim() || toSlug(formData.name),
        Description: formData.description.trim() || undefined,
        ImageUrl: formData.imageUrl.trim() || undefined,
        CollectionTypeId: formData.collectionTypeId.trim() || undefined,
        ParentTagId: formData.parentTagId.trim() || undefined,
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
          placeholder="Nombre del tag"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Tipo de colección (opcional)</Text>
        <TextInput
          value={typeName || typeQuery}
          onChangeText={(value) => {
            setTypeQuery(value);
            setTypeName('');
            handleChange('collectionTypeId', '');
          }}
          placeholder="Busca tipo..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
        {loadingType ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : null}
        {typeResults.length > 0 ? (
          <View style={[styles.dropdown, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.uiListBg, 0.96) }]}>
            {typeResults.slice(0, 8).map((entry, idx) => (
              <Pressable key={String(entry?.id || idx)} onPress={() => pickType(entry)} style={styles.dropdownItem}>
                <Text style={[styles.dropdownTitle, { color: palette.ivoryWhite }]}>{String(entry?.name || 'Sin nombre')}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Tag padre (opcional)</Text>
        <Text style={[styles.helper, { color: palette.textSecondary }]}>Define jerarquia: ej. Panini &rarr; FIFA World Cup &rarr; Qatar 2022.</Text>
        <TextInput
          value={parentName || parentQuery}
          onChangeText={(value) => {
            setParentQuery(value);
            setParentName('');
            handleChange('parentTagId', '');
          }}
          placeholder="Busca tag padre..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
        {loadingParent ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : null}
        {parentResults.length > 0 ? (
          <View style={[styles.dropdown, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.uiListBg, 0.96) }]}>
            {parentResults.slice(0, 8).map((entry, idx) => (
              <Pressable key={String(entry?.id || idx)} onPress={() => pickParent(entry)} style={styles.dropdownItem}>
                <Text style={[styles.dropdownTitle, { color: palette.ivoryWhite }]}>{String(entry?.name || 'Sin nombre')}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Descripción</Text>
        <TextInput
          value={formData.description}
          onChangeText={(value) => handleChange('description', value)}
          placeholder="Breve descripción"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          multiline
          style={[styles.textArea, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Imagen</Text>
        <View style={styles.imageRow}>
          <TextInput
            value={formData.imageUrl}
            onChangeText={(value) => handleChange('imageUrl', value)}
            placeholder="https://..."
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            autoCapitalize="none"
            style={[styles.input, styles.imageInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
          <Pressable disabled={uploading} onPress={() => void uploadImage()} style={[styles.uploadButton, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7), opacity: uploading ? 0.65 : 1 }]}>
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
  dropdown: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  dropdownItem: { paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.12)' },
  dropdownTitle: { fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  action: { borderWidth: 1, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 12 },
  cancel: { marginRight: 'auto' },
  actionText: { fontSize: 12, fontWeight: '700' },
});
