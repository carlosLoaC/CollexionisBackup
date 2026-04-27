import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { storageApi, wikiApi } from '@collexionis/lib';

type ItemSuggestFormProps = {
  query: string;
  onCreateNew: (createdItem: any) => Promise<void>;
  onAddToInventory?: (createdItem: any) => Promise<void>;
  onCancel: () => void;
};

export function ItemSuggestForm({ query, onCreateNew, onAddToInventory, onCancel }: ItemSuggestFormProps) {
  const palette = useThemePalette();
  const [formData, setFormData] = useState({
    collectionId: '',
    itemNumber: '',
    name: query,
    description: '',
    imageUrl: '',
    subset: '',
    isChase: false,
    isPromo: false,
    isError: false,
  });

  const [collectionQuery, setCollectionQuery] = useState('');
  const [collectionName, setCollectionName] = useState('');
  const [collectionResults, setCollectionResults] = useState<any[]>([]);
  const [loadingCollections, setLoadingCollections] = useState(false);
  const [showCollectionDropdown, setShowCollectionDropdown] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setFormData((prev) => ({ ...prev, name: query || prev.name }));
  }, [query]);

  const handleChange = (field: keyof typeof formData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  useEffect(() => {
    if (collectionName || collectionQuery.trim().length < 2) {
      if (!collectionName) setCollectionResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLoadingCollections(true);
        const found = await wikiApi.searchCollections(collectionQuery.trim());
        setCollectionResults(
          Array.isArray(found?.similarCollections)
            ? found.similarCollections
            : Array.isArray(found?.items)
            ? found.items
            : Array.isArray(found?.results)
            ? found.results
            : []
        );
      } catch {
        setCollectionResults([]);
      } finally {
        setLoadingCollections(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [collectionQuery, collectionName]);

  const pickCollection = (entry: any) => {
    const id = String(entry?.id || '');
    const name = String(entry?.name || entry?.title || '');
    setCollectionName(name || id);
    setCollectionQuery('');
    setCollectionResults([]);
    setShowCollectionDropdown(false);
    handleChange('collectionId', id);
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
        scope: 'itemImage',
        base64: `data:${mimeType};base64,${asset.base64}`,
        bucket: 'item-images',
        mimeType,
        fileName: asset.fileName || `item-suggestion-${Date.now()}.jpg`,
        persist: false,
        makePublic: true,
      });

      const url = upload.publicUrl || upload.signedUrl;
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
    const itemNumber = Number(formData.itemNumber);

    if (!formData.collectionId.trim()) {
      setError('Debes seleccionar una colección.');
      return;
    }

    if (!Number.isFinite(itemNumber) || itemNumber <= 0) {
      setError('El número del item debe ser mayor a 0.');
      return;
    }

    try {
      setLoading(true);
      const createdItem = await wikiApi.suggestItem({
        collectionId: formData.collectionId.trim(),
        itemNumber,
        number: String(itemNumber),
        name: formData.name.trim() || undefined,
        description: formData.description.trim() || undefined,
        imageUrl: formData.imageUrl.trim() || undefined,
        subset: formData.subset.trim() || undefined,
        isChase: formData.isChase,
        isPromo: formData.isPromo,
        isError: formData.isError,
      });

      if (mode === 'suggest-use' && onAddToInventory) {
        await onAddToInventory(createdItem);
      }

      await onCreateNew(createdItem);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No fue posible sugerir el item.';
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
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Colección *</Text>
        <TextInput
          value={collectionName || collectionQuery}
          onChangeText={(value) => {
            setCollectionQuery(value);
            setCollectionName('');
            handleChange('collectionId', '');
            setShowCollectionDropdown(true);
          }}
          onFocus={() => setShowCollectionDropdown(true)}
          placeholder="Buscar colección..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
        {loadingCollections ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : null}
        {showCollectionDropdown && collectionResults.length > 0 ? (
          <View style={[styles.dropdown, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.uiListBg, 0.96) }]}>
            {collectionResults.slice(0, 8).map((entry, idx) => (
              <Pressable key={String(entry?.id || idx)} onPress={() => pickCollection(entry)} style={styles.dropdownItem}>
                <Text style={[styles.dropdownTitle, { color: palette.ivoryWhite }]}>{String(entry?.name || 'Sin nombre')}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {showCollectionDropdown && collectionQuery.trim().length >= 2 && !loadingCollections && collectionResults.length === 0 ? (
          <Text style={[styles.meta, { color: palette.textSecondary }]}>No se encontraron colecciones para "{collectionQuery.trim()}".</Text>
        ) : null}
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>ID colección seleccionado</Text>
        <TextInput
          value={formData.collectionId}
          editable={false}
          placeholder="Se completa automáticamente"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.textSecondary, borderColor: withAlpha(palette.uiListBorder, 0.75), backgroundColor: withAlpha(palette.obsidianBlack, 0.18) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Número del item *</Text>
        <TextInput
          value={formData.itemNumber}
          onChangeText={(value) => handleChange('itemNumber', value)}
          placeholder="Ej: 12"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          keyboardType="number-pad"
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Nombre</Text>
        <TextInput
          value={formData.name}
          onChangeText={(value) => handleChange('name', value)}
          placeholder="Nombre del item"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.inlineRow}>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Subset</Text>
          <TextInput
            value={formData.subset}
            onChangeText={(value) => handleChange('subset', value)}
            placeholder="Subset o serie interna"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
      </View>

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
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Marcas del item</Text>
        <View style={styles.choiceRow}>
          {[
            { key: 'isChase', label: 'Chase' },
            { key: 'isPromo', label: 'Promo' },
            { key: 'isError', label: 'Error' },
          ].map((entry) => {
            const active = formData[entry.key as 'isChase' | 'isPromo' | 'isError'];
            return (
              <Pressable
                key={entry.key}
                onPress={() => setFormData((prev) => ({ ...prev, [entry.key]: !prev[entry.key as 'isChase' | 'isPromo' | 'isError'] }))}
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
