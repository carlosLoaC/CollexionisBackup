import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { storageApi, wikiApi } from '@collexionis/lib';

const NUMBERING_TYPE_OPTIONS = [
  { value: 'NUMBERED', label: 'Numerado' },
  { value: 'ALPHANUMERIC', label: 'Alfanumerico' },
  { value: 'CUSTOM', label: 'Custom' },
  { value: 'NONE', label: 'Sin numeracion' },
] as const;

type ItemVersionSuggestFormProps = {
  query: string;
  onCreateNew: (createdItemVersion: any) => Promise<void>;
  onAddToInventory?: (createdItemVersion: any) => Promise<void>;
  onCancel: () => void;
};

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '')
    .replace(/-+/g, '-');

export function ItemVersionSuggestForm({ query, onCreateNew, onAddToInventory, onCancel }: ItemVersionSuggestFormProps) {
  const palette = useThemePalette();
  const [formData, setFormData] = useState({
    itemId: '',
    versionName: query,
    versionCode: '',
    slug: slugify(query || ''),
    description: '',
    imageUrl: '',
    colorVariant: '',
    finish: '',
    serialNumberRange: '',
    autographDetails: '',
    gradingService: '',
    gradeValue: '',
    numberingType: '',
    numberingRange: '',
    estimatedValue: '',
    currency: 'USD',
  });

  const [itemQuery, setItemQuery] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemResults, setItemResults] = useState<any[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [showItemDropdown, setShowItemDropdown] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setFormData((prev) => ({ ...prev, slug: slugify(prev.versionName) }));
  }, [formData.versionName]);

  const handleChange = (field: keyof typeof formData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  useEffect(() => {
    if (itemName || itemQuery.trim().length < 2) {
      if (!itemName) setItemResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLoadingItems(true);
        const found = await wikiApi.searchItems(itemQuery.trim());
        const items = Array.isArray(found?.similarItems)
          ? found.similarItems
          : Array.isArray(found?.items)
          ? found.items
          : Array.isArray(found?.results)
          ? found.results
          : [];
        setItemResults(items);
      } catch {
        setItemResults([]);
      } finally {
        setLoadingItems(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [itemQuery, itemName]);

  const pickItem = (entry: any) => {
    const id = String(entry?.id || '');
    const name = String(entry?.name || entry?.title || `Item ${id.slice(0, 8)}`);
    setItemName(name);
    setItemQuery('');
    setItemResults([]);
    setShowItemDropdown(false);
    handleChange('itemId', id);
  };

  const uploadImage = async () => {
    setError('');
    try {
      setUploadingImage(true);
      const imagePicker = await import('expo-image-picker').catch(() => null);
      if (!imagePicker) throw new Error('Selector de imagen no disponible.');

      const permission = await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error('Se requiere permiso para acceder a fotos.');

      const result = await imagePicker.launchImageLibraryAsync({
        mediaTypes: imagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) throw new Error('No se pudo leer la imagen seleccionada.');

      const mimeType = asset.mimeType || 'image/jpeg';
      const upload = await storageApi.upload({
        Scope: 'itemVersionImage',
        Base64: `data:${mimeType};base64,${asset.base64}`,
        MimeType: mimeType,
        FileName: asset.fileName || `item-version-suggestion-${Date.now()}.jpg`,
        Persist: false,
        MakePublic: true,
      });

      const url = upload.PublicUrl || upload.SignedUrl;
      if (!url) throw new Error('Storage no devolvio URL publica.');
      handleChange('imageUrl', url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible subir la imagen.');
    } finally {
      setUploadingImage(false);
    }
  };

  const submit = async (mode: 'suggest' | 'suggest-use') => {
    setError('');

    if (!formData.itemId.trim()) {
      setError('Debes seleccionar un item.');
      return;
    }

    if (!formData.versionName.trim()) {
      setError('El nombre de la versión es requerido.');
      return;
    }

    if (!formData.slug.trim()) {
      setError('El slug es requerido.');
      return;
    }

    try {
      setLoading(true);
      const createdItemVersion = await wikiApi.suggestItemVersion({
        ItemId: formData.itemId.trim(),
        VersionName: formData.versionName.trim(),
        VersionCode: formData.versionCode.trim() || undefined,
        Slug: formData.slug.trim(),
        Description: formData.description.trim() || undefined,
        ImageUrl: formData.imageUrl.trim() || undefined,
        ColorVariant: formData.colorVariant.trim() || undefined,
        Finish: formData.finish.trim() || undefined,
        SerialRange: formData.serialNumberRange.trim() || undefined,
        SerialNumberRange: formData.serialNumberRange.trim() || undefined,
        AutographDetails: formData.autographDetails.trim() || undefined,
        GradingService: formData.gradingService.trim() || undefined,
        GradeValue: formData.gradeValue.trim() || undefined,
        NumberingType: formData.numberingType || undefined,
        NumberingRange: formData.numberingRange.trim() || undefined,
        EstimatedValue: formData.estimatedValue.trim() ? Number(formData.estimatedValue) : undefined,
        Currency: formData.estimatedValue.trim() ? (formData.currency.trim() || 'USD').toUpperCase() : undefined,
      });

      if (mode === 'suggest-use' && onAddToInventory) {
        await onAddToInventory(createdItemVersion);
      }

      await onCreateNew(createdItemVersion);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No fue posible sugerir la versión.';
      setError(message);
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
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Item *</Text>
        <TextInput
          value={itemName || itemQuery}
          onChangeText={(value) => {
            setItemQuery(value);
            setItemName('');
            handleChange('itemId', '');
            setShowItemDropdown(true);
          }}
          onFocus={() => setShowItemDropdown(true)}
          placeholder="Buscar item..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
        {loadingItems ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : null}
        {showItemDropdown && itemResults.length > 0 ? (
          <View style={[styles.dropdown, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.uiListBg, 0.96) }]}>
            {itemResults.slice(0, 8).map((entry, idx) => (
              <Pressable key={String(entry?.id || idx)} onPress={() => pickItem(entry)} style={styles.dropdownItem}>
                <Text style={[styles.dropdownTitle, { color: palette.ivoryWhite }]}>{String(entry?.name || 'Sin nombre')}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {showItemDropdown && itemQuery.trim().length >= 2 && !loadingItems && itemResults.length === 0 ? (
          <Text style={[styles.meta, { color: palette.textSecondary }]}>No se encontraron items para "{itemQuery.trim()}".</Text>
        ) : null}
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>ID item seleccionado</Text>
        <TextInput
          value={formData.itemId}
          editable={false}
          placeholder="Se completa automáticamente"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.textSecondary, borderColor: withAlpha(palette.uiListBorder, 0.75), backgroundColor: withAlpha(palette.obsidianBlack, 0.18) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Nombre de versión *</Text>
        <TextInput
          value={formData.versionName}
          onChangeText={(value) => handleChange('versionName', value)}
          placeholder="Ej: Holo Gold"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Slug *</Text>
        <TextInput
          value={formData.slug}
          onChangeText={(value) => handleChange('slug', value)}
          placeholder="slug-version"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          autoCapitalize="none"
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Código</Text>
        <TextInput
          value={formData.versionCode}
          onChangeText={(value) => handleChange('versionCode', value)}
          placeholder="Ej: HS-01"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.inlineRow}>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Variante de color</Text>
          <TextInput
            value={formData.colorVariant}
            onChangeText={(value) => handleChange('colorVariant', value)}
            placeholder="Gold, Silver, Blue..."
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Acabado</Text>
          <TextInput
            value={formData.finish}
            onChangeText={(value) => handleChange('finish', value)}
            placeholder="Holo, Matte, Foil..."
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
      </View>

      <View style={styles.inlineRow}>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Rango serial</Text>
          <TextInput
            value={formData.serialNumberRange}
            onChangeText={(value) => handleChange('serialNumberRange', value)}
            placeholder="Ej: 01/99"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Tipo de numeracion</Text>
        <View style={styles.choiceRow}>
          {NUMBERING_TYPE_OPTIONS.map((entry) => {
            const active = formData.numberingType === entry.value;
            return (
              <Pressable
                key={entry.value}
                onPress={() => handleChange('numberingType', active ? '' : entry.value)}
                style={[
                  styles.choiceChip,
                  {
                    borderColor: active ? palette.accentGold : withAlpha(palette.uiListBorder, 0.9),
                    backgroundColor: active ? withAlpha(palette.accentGold, 0.18) : withAlpha(palette.obsidianBlack, 0.18),
                  },
                ]}
              >
                <Text style={[styles.choiceText, { color: active ? palette.accentGold : palette.textSecondary }]}>{entry.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {formData.numberingType ? (
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Rango de numeracion</Text>
          <TextInput
            value={formData.numberingRange}
            onChangeText={(value) => handleChange('numberingRange', value)}
            placeholder="Ej: 1-99"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
      ) : null}

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Descripción</Text>
        <TextInput
          value={formData.description}
          onChangeText={(value) => handleChange('description', value)}
          placeholder="Descripción breve"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          multiline
          style={[styles.textArea, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Valor estimado (mercado)</Text>
        <View style={styles.imageRow}>
          <TextInput
            value={formData.estimatedValue}
            onChangeText={(value) => handleChange('estimatedValue', value.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="Ej: 50.00"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, styles.imageInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
          <TextInput
            value={formData.currency}
            onChangeText={(value) => handleChange('currency', value.toUpperCase().slice(0, 3))}
            autoCapitalize="characters"
            placeholder="USD"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { width: 80, color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>URL de imagen</Text>
        <View style={styles.imageRow}>
          <TextInput
            value={formData.imageUrl}
            onChangeText={(value) => handleChange('imageUrl', value)}
            placeholder="https://..."
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            autoCapitalize="none"
            style={[styles.input, styles.imageInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
          <Pressable
            disabled={uploadingImage}
            onPress={() => void uploadImage()}
            style={[styles.uploadButton, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7), opacity: uploadingImage ? 0.65 : 1 }]}
          >
            {uploadingImage ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.uploadText, { color: palette.uiBadgeAccentText }]}>Subir</Text>}
          </Pressable>
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Detalles de autografo</Text>
        <TextInput
          value={formData.autographDetails}
          onChangeText={(value) => handleChange('autographDetails', value)}
          placeholder="Firma, tinta, ubicacion..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.inlineRow}>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Servicio de grading</Text>
          <TextInput
            value={formData.gradingService}
            onChangeText={(value) => handleChange('gradingService', value)}
            placeholder="PSA, BGS, CGC..."
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Grade</Text>
          <TextInput
            value={formData.gradeValue}
            onChangeText={(value) => handleChange('gradeValue', value)}
            placeholder="10, 9.5..."
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable onPress={onCancel} style={[styles.action, styles.cancel, { borderColor: withAlpha(palette.uiListBorder, 0.9) }]}>
          <Text style={[styles.actionText, { color: palette.textSecondary }]}>Cancelar</Text>
        </Pressable>
        <Pressable disabled={loading} onPress={() => submit('suggest')} style={[styles.action, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.65) }]}>
          {loading ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.actionText, { color: palette.uiBadgeAccentText }]}>Sugerir</Text>}
        </Pressable>
        {onAddToInventory ? (
          <Pressable disabled={loading} onPress={() => submit('suggest-use')} style={[styles.action, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.65), backgroundColor: withAlpha(palette.uiBadgeAccentText, 0.16) }]}>
            {loading ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.actionText, { color: palette.uiBadgeAccentText }]}>Sugerir y usar</Text>}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  meta: {
    fontSize: 12,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
  },
  fieldGroup: {
    gap: 6,
    zIndex: 20,
  },
  inlineRow: {
    flexDirection: 'row',
    gap: 8,
  },
  inlineField: {
    flex: 1,
    gap: 6,
  },
  choiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  choiceText: {
    fontSize: 12,
    fontWeight: '700',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 84,
    paddingHorizontal: 12,
    paddingVertical: 10,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  dropdown: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  dropdownTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  imageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  imageInput: {
    flex: 1,
  },
  uploadButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  uploadText: {
    fontSize: 12,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  action: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  cancel: {
    marginRight: 'auto',
  },
  actionText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
