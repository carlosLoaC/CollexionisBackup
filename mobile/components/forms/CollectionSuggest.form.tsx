import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { storageApi, wikiApi } from '@collexionis/lib';

const NUMBERING_TYPE_OPTIONS = [
  { value: 'NUMBERED', label: 'Numerado' },
  { value: 'ALPHANUMERIC', label: 'Alfanumerico' },
  { value: 'CUSTOM', label: 'Custom' },
  { value: 'NONE', label: 'Sin numeracion' },
] as const;

const RARITY_OPTIONS = [
  { value: 'COMMON', label: 'Comun' },
  { value: 'UNCOMMON', label: 'Poco comun' },
  { value: 'RARE', label: 'Rara' },
  { value: 'EPIC', label: 'Epica' },
  { value: 'LEGENDARY', label: 'Legendaria' },
  { value: 'MYTHIC', label: 'Mitica' },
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

type CollectionSuggestFormProps = {
  query: string;
  actorId: string | null;
  onCreateNew: (createdCollection: any) => Promise<void>;
  onAddToInventory?: (createdCollection: any) => Promise<void>;
  onCancel: () => void;
};

const toSlug = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '')
    .replace(/-+/g, '-');

export function CollectionSuggestForm({ query, actorId, onCreateNew, onAddToInventory, onCancel }: CollectionSuggestFormProps) {
  const palette = useThemePalette();
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const cleanText = (value?: string) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  };

  const [formData, setFormData] = useState({
    name: query,
    slug: toSlug(query),
    description: '',
    collectionTypeId: '',
    publisherId: '',
    collectionTagId: '',
    year: String(currentYear),
    edition: '',
    series: '',
    officialUrl: '',
    totalItems: '',
    imageUrl: '',
    hasNumbering: true,
    numberingType: 'NUMBERED',
    hasContainer: false,
    containerType: '',
    containerCapacity: '',
    rarity: '' as '' | (typeof RARITY_OPTIONS)[number]['value'],
    releaseDate: '',
    isLimitedEdition: false,
    totalPrintRun: '',
  });

  const [typeQuery, setTypeQuery] = useState('');
  const [publisherQuery, setPublisherQuery] = useState('');
  const [tagQuery, setTagQuery] = useState('');
  const [typeName, setTypeName] = useState('');
  const [publisherName, setPublisherName] = useState('');
  const [tagName, setTagName] = useState('');
  const [typeResults, setTypeResults] = useState<any[]>([]);
  const [publisherResults, setPublisherResults] = useState<any[]>([]);
  const [tagResults, setTagResults] = useState<any[]>([]);
  const [loadingType, setLoadingType] = useState(false);
  const [loadingPublisher, setLoadingPublisher] = useState(false);
  const [loadingTag, setLoadingTag] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<'type' | 'publisher' | 'tag' | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingSuggest, setUploadingSuggest] = useState<'type' | 'publisher' | 'tag' | null>(null);

  const [openSuggestPanel, setOpenSuggestPanel] = useState<'type' | 'publisher' | 'tag' | null>(null);
  const [typeSuggest, setTypeSuggest] = useState({ description: '', iconUrl: '' });
  const [publisherSuggest, setPublisherSuggest] = useState({
    description: '',
    logoUrl: '',
    websiteUrl: '',
    countryCode: '',
  });
  const [tagSuggest, setTagSuggest] = useState({ description: '', imageUrl: '' });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (field: keyof typeof formData, value: string | boolean) => {
    setFormData((prev) => {
      if (field === 'name' && typeof value === 'string') {
        return {
          ...prev,
          name: value,
          slug: toSlug(value),
        };
      }
      return { ...prev, [field]: value as never };
    });
  };

  useEffect(() => {
    if (typeName || typeQuery.trim().length < 2) {
      if (!typeName) setTypeResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setLoadingType(true);
        const found = await wikiApi.searchCollectionTypes(typeQuery.trim());
        setTypeResults(Array.isArray(found) ? found : []);
      } catch {
        setTypeResults([]);
      } finally {
        setLoadingType(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [typeQuery, typeName]);

  useEffect(() => {
    if (publisherName || publisherQuery.trim().length < 2) {
      if (!publisherName) setPublisherResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setLoadingPublisher(true);
        const found = await wikiApi.searchPublishers(publisherQuery.trim());
        setPublisherResults(Array.isArray(found) ? found : []);
      } catch {
        setPublisherResults([]);
      } finally {
        setLoadingPublisher(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [publisherQuery, publisherName]);

  useEffect(() => {
    if (tagName || tagQuery.trim().length < 2) {
      if (!tagName) setTagResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setLoadingTag(true);
        const found = await wikiApi.searchCollectionTags(
          tagQuery.trim(),
          formData.collectionTypeId || undefined,
        );
        setTagResults(Array.isArray(found) ? found : []);
      } catch {
        setTagResults([]);
      } finally {
        setLoadingTag(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [tagQuery, tagName, formData.collectionTypeId]);

  const pickType = (entry: any) => {
    const id = String(entry?.id || '');
    const name = String(entry?.name || '');
    setTypeName(name);
    setTypeQuery('');
    setTypeResults([]);
    setActiveDropdown(null);
    handleChange('collectionTypeId', id);
    if (!id || id !== formData.collectionTypeId) {
      setTagName('');
      setTagQuery('');
      handleChange('collectionTagId', '');
    }
    setOpenSuggestPanel(null);
  };

  const pickPublisher = (entry: any) => {
    const id = String(entry?.id || '');
    const name = String(entry?.name || '');
    setPublisherName(name);
    setPublisherQuery('');
    setPublisherResults([]);
    setActiveDropdown(null);
    handleChange('publisherId', id);
    setOpenSuggestPanel(null);
  };

  const pickTag = (entry: any) => {
    const id = String(entry?.id || '');
    const name = String(entry?.name || '');
    setTagName(name);
    setTagQuery('');
    setTagResults([]);
    setActiveDropdown(null);
    handleChange('collectionTagId', id);
    setOpenSuggestPanel(null);
  };

  const suggestType = async () => {
    const name = typeQuery.trim();
    if (name.length < 2) return;
    try {
      setLoadingType(true);
      const created = await wikiApi.suggestCollectionType({
        Name: name,
        Description: cleanText(typeSuggest.description),
        IconUrl: cleanText(typeSuggest.iconUrl),
        MetadataType: 'OTHER',
      });
      pickType(created);
      setTypeSuggest({ description: '', iconUrl: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible sugerir tipo.');
    } finally {
      setLoadingType(false);
    }
  };

  const suggestPublisher = async () => {
    const name = publisherQuery.trim();
    if (name.length < 2) return;
    try {
      setLoadingPublisher(true);
      const created = await wikiApi.suggestPublisher({
        Name: name,
        Description: cleanText(publisherSuggest.description),
        LogoUrl: cleanText(publisherSuggest.logoUrl),
        WebsiteUrl: cleanText(publisherSuggest.websiteUrl),
        CountryCode: cleanText(publisherSuggest.countryCode)?.toUpperCase(),
      });
      pickPublisher(created);
      setPublisherSuggest({
        description: '',
        logoUrl: '',
        websiteUrl: '',
        countryCode: '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible sugerir publisher.');
    } finally {
      setLoadingPublisher(false);
    }
  };

  const suggestTag = async () => {
    const name = tagQuery.trim();
    if (name.length < 2) return;
    try {
      setLoadingTag(true);
      const created = await wikiApi.suggestCollectionTag({
        Name: name,
        Slug: toSlug(name),
        Description: cleanText(tagSuggest.description),
        ImageUrl: cleanText(tagSuggest.imageUrl),
        CollectionTypeId: formData.collectionTypeId || undefined,
      });
      pickTag(created);
      setTagSuggest({ description: '', imageUrl: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible sugerir tag.');
    } finally {
      setLoadingTag(false);
    }
  };

  const uploadSuggestAsset = async (kind: 'type' | 'publisher' | 'tag') => {
    setError('');
    try {
      setUploadingSuggest(kind);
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
      const scopeByKind: Record<'type' | 'publisher' | 'tag', string> = {
        type: 'wikiCollectionTypeSuggestionIcon',
        publisher: 'wikiPublisherSuggestionLogo',
        tag: 'wikiCollectionTagSuggestionImage',
      };
      const fileByKind: Record<'type' | 'publisher' | 'tag', string> = {
        type: 'collection-type',
        publisher: 'publisher',
        tag: 'collection-tag',
      };
      const upload = await storageApi.upload({
        Scope: scopeByKind[kind],
        Base64: `data:${mimeType};base64,${asset.base64}`,
        MimeType: mimeType,
        FileName: asset.fileName || `${fileByKind[kind]}-${Date.now()}.jpg`,
        Persist: false,
        MakePublic: true,
      });

      const url = upload.PublicUrl || upload.SignedUrl;
      if (!url) throw new Error('Storage no devolvió URL pública.');

      if (kind === 'type') {
        setTypeSuggest((prev) => ({ ...prev, iconUrl: url }));
      } else if (kind === 'publisher') {
        setPublisherSuggest((prev) => ({ ...prev, logoUrl: url }));
      } else {
        setTagSuggest((prev) => ({ ...prev, imageUrl: url }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible subir la imagen.');
    } finally {
      setUploadingSuggest(null);
    }
  };

  const uploadImage = async () => {
    setError('');
    try {
      setUploadingImage(true);
      const imagePicker = await import('expo-image-picker').catch(() => null);
      if (!imagePicker) {
        throw new Error('Selector de imagen no disponible.');
      }
      const permission = await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        throw new Error('Se requiere permiso para acceder a fotos.');
      }
      const result = await imagePicker.launchImageLibraryAsync({
        mediaTypes: imagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) {
        throw new Error('No se pudo leer la imagen seleccionada.');
      }
      const mimeType = asset.mimeType || 'image/jpeg';
      const upload = await storageApi.upload({
        Scope: 'collectionImage',
        Base64: `data:${mimeType};base64,${asset.base64}`,
        MimeType: mimeType,
        FileName: asset.fileName || `collection-suggestion-${Date.now()}.jpg`,
        Persist: false,
        MakePublic: true,
      });
      const url = upload.PublicUrl || upload.SignedUrl;
      if (!url) throw new Error('Storage no devolvió URL pública.');
      handleChange('imageUrl', url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible subir la imagen.');
    } finally {
      setUploadingImage(false);
    }
  };

  const submit = async (mode: 'suggest' | 'suggest-use') => {
    setError('');

    if (!actorId) {
      setError('No se detectó usuario autenticado.');
      return;
    }

    if (!formData.name.trim()) {
      setError('El nombre de la colección es requerido.');
      return;
    }

    if (!formData.collectionTypeId.trim()) {
      setError('Debes seleccionar un tipo de colección.');
      return;
    }

    if (!formData.publisherId.trim()) {
      setError('Debes seleccionar un publisher.');
      return;
    }

    try {
      setLoading(true);
      const payload = {
        Name: formData.name.trim(),
        Slug: formData.slug.trim() || toSlug(formData.name),
        Description: formData.description.trim() || undefined,
        CollectionTypeId: formData.collectionTypeId.trim(),
        PublisherId: formData.publisherId.trim(),
        CollectionTagId: formData.collectionTagId.trim() || undefined,
        Year: Number(formData.year) || currentYear,
        Edition: formData.edition.trim() || undefined,
        Series: formData.series.trim() || undefined,
        OfficialUrl: formData.officialUrl.trim() || undefined,
        TotalItems: formData.totalItems ? Number(formData.totalItems) : undefined,
        ImageUrl: formData.imageUrl.trim() || undefined,
        HasNumbering: formData.hasNumbering,
        NumberingType: formData.hasNumbering ? formData.numberingType : 'NONE',
        HasContainer: formData.hasContainer,
        ContainerType: formData.hasContainer ? formData.containerType || undefined : undefined,
        ContainerCapacity: formData.hasContainer && formData.containerCapacity ? Number(formData.containerCapacity) : undefined,
        Rarity: formData.rarity || undefined,
        ReleaseDate: formData.releaseDate.trim() || undefined,
        IsLimitedEdition: formData.isLimitedEdition,
        TotalPrintRun: formData.totalPrintRun ? Number(formData.totalPrintRun) : undefined,
      };

      const createdCollection = await wikiApi.suggestCollection(payload);

      if (mode === 'suggest-use' && onAddToInventory) {
        await onAddToInventory(createdCollection);
      }

      await onCreateNew(createdCollection);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No fue posible sugerir la colección.';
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
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Nombre *</Text>
        <TextInput
          value={formData.name}
          onChangeText={(value) => handleChange('name', value)}
          placeholder="Nombre de colección"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Tipo de colección *</Text>
        <TextInput
          value={typeName || typeQuery}
          onChangeText={(value) => {
            setTypeQuery(value);
            setTypeName('');
            handleChange('collectionTypeId', '');
            setActiveDropdown('type');
          }}
          onFocus={() => setActiveDropdown('type')}
          placeholder="Busca tipo..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
        {loadingType ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : null}
        {activeDropdown === 'type' && typeResults.length > 0 ? (
          <View style={[styles.dropdown, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.uiListBg, 0.96) }]}>
            {typeResults.slice(0, 8).map((entry, idx) => (
              <Pressable key={String(entry?.id || idx)} onPress={() => pickType(entry)} style={styles.dropdownItem}>
                <Text style={[styles.dropdownTitle, { color: palette.ivoryWhite }]}>{String(entry?.name || 'Sin nombre')}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {activeDropdown === 'type' && typeQuery.trim().length >= 2 && !loadingType && typeResults.length === 0 ? (
          <Pressable onPress={() => setOpenSuggestPanel(openSuggestPanel === 'type' ? null : 'type')} style={[styles.suggestButton, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7) }]}>
            <Text style={[styles.suggestButtonText, { color: palette.uiBadgeAccentText }]}>Completar sugerencia de tipo para "{typeQuery.trim()}"</Text>
          </Pressable>
        ) : null}
        {openSuggestPanel === 'type' ? (
          <View style={[styles.suggestPanel, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.2) }]}>
            <Text style={[styles.suggestPanelTitle, { color: palette.ivoryWhite }]}>Nuevo tipo: {typeQuery.trim()}</Text>
            <TextInput
              value={typeSuggest.description}
              onChangeText={(value) => setTypeSuggest((prev) => ({ ...prev, description: value }))}
              placeholder="Descripción del tipo"
              placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
              style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
            />
            <View style={styles.imageRow}>
              <TextInput
                value={typeSuggest.iconUrl}
                onChangeText={(value) => setTypeSuggest((prev) => ({ ...prev, iconUrl: value }))}
                placeholder="URL de icono (opcional)"
                placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
                autoCapitalize="none"
                style={[styles.input, styles.imageInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
              />
              <Pressable
                disabled={uploadingSuggest === 'type'}
                onPress={() => void uploadSuggestAsset('type')}
                style={[styles.uploadButton, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7), opacity: uploadingSuggest === 'type' ? 0.65 : 1 }]}
              >
                {uploadingSuggest === 'type' ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.uploadText, { color: palette.uiBadgeAccentText }]}>Subir</Text>}
              </Pressable>
            </View>
            <View style={styles.suggestPanelActions}>
              <Pressable onPress={() => setOpenSuggestPanel(null)} style={[styles.action, styles.cancel, { borderColor: withAlpha(palette.uiListBorder, 0.9) }]}>
                <Text style={[styles.actionText, { color: palette.textSecondary }]}>Cancelar</Text>
              </Pressable>
              <Pressable disabled={loadingType} onPress={() => void suggestType()} style={[styles.action, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.65) }]}>
                {loadingType ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.actionText, { color: palette.uiBadgeAccentText }]}>Enviar tipo</Text>}
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Publisher *</Text>
        <TextInput
          value={publisherName || publisherQuery}
          onChangeText={(value) => {
            setPublisherQuery(value);
            setPublisherName('');
            handleChange('publisherId', '');
            setActiveDropdown('publisher');
          }}
          onFocus={() => setActiveDropdown('publisher')}
          placeholder="Busca publisher..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
        {loadingPublisher ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : null}
        {activeDropdown === 'publisher' && publisherResults.length > 0 ? (
          <View style={[styles.dropdown, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.uiListBg, 0.96) }]}>
            {publisherResults.slice(0, 8).map((entry, idx) => (
              <Pressable key={String(entry?.id || idx)} onPress={() => pickPublisher(entry)} style={styles.dropdownItem}>
                <Text style={[styles.dropdownTitle, { color: palette.ivoryWhite }]}>{String(entry?.name || 'Sin nombre')}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {activeDropdown === 'publisher' && publisherQuery.trim().length >= 2 && !loadingPublisher && publisherResults.length === 0 ? (
          <Pressable onPress={() => setOpenSuggestPanel(openSuggestPanel === 'publisher' ? null : 'publisher')} style={[styles.suggestButton, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7) }]}>
            <Text style={[styles.suggestButtonText, { color: palette.uiBadgeAccentText }]}>Completar sugerencia de publisher para "{publisherQuery.trim()}"</Text>
          </Pressable>
        ) : null}
        {openSuggestPanel === 'publisher' ? (
          <View style={[styles.suggestPanel, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.2) }]}>
            <Text style={[styles.suggestPanelTitle, { color: palette.ivoryWhite }]}>Nuevo publisher: {publisherQuery.trim()}</Text>
            <TextInput
              value={publisherSuggest.description}
              onChangeText={(value) => setPublisherSuggest((prev) => ({ ...prev, description: value }))}
              placeholder="Descripción del publisher"
              placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
              style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
            />
            <View style={styles.imageRow}>
              <TextInput
                value={publisherSuggest.logoUrl}
                onChangeText={(value) => setPublisherSuggest((prev) => ({ ...prev, logoUrl: value }))}
                placeholder="URL de logo (opcional)"
                placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
                autoCapitalize="none"
                style={[styles.input, styles.imageInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
              />
              <Pressable
                disabled={uploadingSuggest === 'publisher'}
                onPress={() => void uploadSuggestAsset('publisher')}
                style={[styles.uploadButton, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7), opacity: uploadingSuggest === 'publisher' ? 0.65 : 1 }]}
              >
                {uploadingSuggest === 'publisher' ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.uploadText, { color: palette.uiBadgeAccentText }]}>Subir</Text>}
              </Pressable>
            </View>
            <View style={styles.inlineRow}>
              <View style={styles.inlineField}>
                <Text style={[styles.label, { color: palette.ivoryWhite }]}>Website</Text>
                <TextInput
                  value={publisherSuggest.websiteUrl}
                  onChangeText={(value) => setPublisherSuggest((prev) => ({ ...prev, websiteUrl: value }))}
                  placeholder="https://..."
                  placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
                  autoCapitalize="none"
                  style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
                />
              </View>
              <View style={styles.inlineField}>
                <Text style={[styles.label, { color: palette.ivoryWhite }]}>País</Text>
                <TextInput
                  value={publisherSuggest.countryCode}
                  onChangeText={(value) => setPublisherSuggest((prev) => ({ ...prev, countryCode: value.toUpperCase() }))}
                  placeholder="US"
                  placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
                  autoCapitalize="characters"
                  maxLength={2}
                  style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
                />
              </View>
            </View>
            <View style={styles.suggestPanelActions}>
              <Pressable onPress={() => setOpenSuggestPanel(null)} style={[styles.action, styles.cancel, { borderColor: withAlpha(palette.uiListBorder, 0.9) }]}>
                <Text style={[styles.actionText, { color: palette.textSecondary }]}>Cancelar</Text>
              </Pressable>
              <Pressable disabled={loadingPublisher} onPress={() => void suggestPublisher()} style={[styles.action, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.65) }]}>
                {loadingPublisher ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.actionText, { color: palette.uiBadgeAccentText }]}>Enviar publisher</Text>}
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Tag de colección (opcional)</Text>
        <TextInput
          value={tagName || tagQuery}
          onChangeText={(value) => {
            setTagQuery(value);
            setTagName('');
            handleChange('collectionTagId', '');
            setActiveDropdown('tag');
          }}
          onFocus={() => setActiveDropdown('tag')}
          placeholder="Busca tag..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
        {loadingTag ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : null}
        {activeDropdown === 'tag' && tagResults.length > 0 ? (
          <View style={[styles.dropdown, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.uiListBg, 0.96) }]}>
            {tagResults.slice(0, 8).map((entry, idx) => (
              <Pressable key={String(entry?.id || idx)} onPress={() => pickTag(entry)} style={styles.dropdownItem}>
                <Text style={[styles.dropdownTitle, { color: palette.ivoryWhite }]}>{String(entry?.name || 'Sin nombre')}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {activeDropdown === 'tag' && tagQuery.trim().length >= 2 && !loadingTag && tagResults.length === 0 ? (
          <Pressable onPress={() => setOpenSuggestPanel(openSuggestPanel === 'tag' ? null : 'tag')} style={[styles.suggestButton, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7) }]}>
            <Text style={[styles.suggestButtonText, { color: palette.uiBadgeAccentText }]}>Completar sugerencia de tag para "{tagQuery.trim()}"</Text>
          </Pressable>
        ) : null}
        {openSuggestPanel === 'tag' ? (
          <View style={[styles.suggestPanel, { borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.2) }]}>
            <Text style={[styles.suggestPanelTitle, { color: palette.ivoryWhite }]}>Nuevo tag: {tagQuery.trim()}</Text>
            <TextInput
              value={tagSuggest.description}
              onChangeText={(value) => setTagSuggest((prev) => ({ ...prev, description: value }))}
              placeholder="Descripción del tag"
              placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
              style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
            />
            <View style={styles.imageRow}>
              <TextInput
                value={tagSuggest.imageUrl}
                onChangeText={(value) => setTagSuggest((prev) => ({ ...prev, imageUrl: value }))}
                placeholder="URL de imagen (opcional)"
                placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
                autoCapitalize="none"
                style={[styles.input, styles.imageInput, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
              />
              <Pressable
                disabled={uploadingSuggest === 'tag'}
                onPress={() => void uploadSuggestAsset('tag')}
                style={[styles.uploadButton, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.7), opacity: uploadingSuggest === 'tag' ? 0.65 : 1 }]}
              >
                {uploadingSuggest === 'tag' ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.uploadText, { color: palette.uiBadgeAccentText }]}>Subir</Text>}
              </Pressable>
            </View>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>El tag se asociará al tipo seleccionado en este formulario.</Text>
            <View style={styles.suggestPanelActions}>
              <Pressable onPress={() => setOpenSuggestPanel(null)} style={[styles.action, styles.cancel, { borderColor: withAlpha(palette.uiListBorder, 0.9) }]}>
                <Text style={[styles.actionText, { color: palette.textSecondary }]}>Cancelar</Text>
              </Pressable>
              <Pressable disabled={loadingTag} onPress={() => void suggestTag()} style={[styles.action, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.65) }]}>
                {loadingTag ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.actionText, { color: palette.uiBadgeAccentText }]}>Enviar tag</Text>}
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Descripción</Text>
        <TextInput
          value={formData.description}
          onChangeText={(value) => handleChange('description', value)}
          placeholder="Descripción de colección"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          multiline
          style={[styles.textArea, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.inlineRow}>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Año</Text>
          <TextInput
            value={formData.year}
            onChangeText={(value) => handleChange('year', value)}
            keyboardType="number-pad"
            placeholder="2026"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Total items</Text>
          <TextInput
            value={formData.totalItems}
            onChangeText={(value) => handleChange('totalItems', value)}
            keyboardType="number-pad"
            placeholder="Ej: 180"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
      </View>

      <View style={styles.inlineRow}>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Edición</Text>
          <TextInput
            value={formData.edition}
            onChangeText={(value) => handleChange('edition', value)}
            placeholder="1st Edition"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
        <View style={styles.inlineField}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Serie</Text>
          <TextInput
            value={formData.series}
            onChangeText={(value) => handleChange('series', value)}
            placeholder="Series 1"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>URL oficial</Text>
        <TextInput
          value={formData.officialUrl}
          onChangeText={(value) => handleChange('officialUrl', value)}
          placeholder="https://sitio-oficial..."
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          autoCapitalize="none"
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Numeracion</Text>
        <View style={styles.choiceRow}>
          {[{ value: true, label: 'Tiene' }, { value: false, label: 'No tiene' }].map((entry) => {
            const active = formData.hasNumbering === entry.value;
            return (
              <Pressable
                key={entry.label}
                onPress={() => handleChange('hasNumbering', entry.value)}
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

      {formData.hasNumbering ? (
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Tipo de numeracion</Text>
          <View style={styles.choiceRow}>
            {NUMBERING_TYPE_OPTIONS.map((entry) => {
              const active = formData.numberingType === entry.value;
              return (
                <Pressable
                  key={entry.value}
                  onPress={() => handleChange('numberingType', entry.value)}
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
      ) : null}

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Contenedor</Text>
        <View style={styles.choiceRow}>
          {[{ value: true, label: 'Tiene contenedor' }, { value: false, label: 'Sin contenedor' }].map((entry) => {
            const active = formData.hasContainer === entry.value;
            return (
              <Pressable
                key={entry.label}
                onPress={() => handleChange('hasContainer', entry.value)}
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

      {formData.hasContainer ? (
        <>
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: palette.ivoryWhite }]}>Tipo de contenedor</Text>
            <View style={styles.choiceRow}>
              {CONTAINER_TYPE_OPTIONS.map((entry) => {
                const active = formData.containerType === entry.value;
                return (
                  <Pressable
                    key={entry.value}
                    onPress={() => handleChange('containerType', entry.value)}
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

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: palette.ivoryWhite }]}>Capacidad del contenedor</Text>
            <TextInput
              value={formData.containerCapacity}
              onChangeText={(value) => handleChange('containerCapacity', value)}
              keyboardType="number-pad"
              placeholder="Ej: 180"
              placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
              style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
            />
          </View>
        </>
      ) : null}

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Rareza</Text>
        <View style={styles.choiceRow}>
          {RARITY_OPTIONS.map((entry) => {
            const active = formData.rarity === entry.value;
            return (
              <Pressable
                key={entry.value}
                onPress={() => handleChange('rarity', active ? '' : entry.value)}
                style={[
                  styles.choiceChip,
                  {
                    borderColor: active ? palette.accentGold : withAlpha(palette.uiListBorder, 0.9),
                    backgroundColor: active ? withAlpha(palette.accentGold, 0.18) : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.choiceText, { color: active ? palette.accentGold : palette.textSecondary }]}>{entry.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: palette.ivoryWhite }]}>Fecha de lanzamiento</Text>
        <TextInput
          value={formData.releaseDate}
          onChangeText={(value) => handleChange('releaseDate', value)}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
          autoCapitalize="none"
          style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <View style={styles.choiceRow}>
          {[
            { value: true, label: 'Edicion limitada' },
            { value: false, label: 'Tiraje regular' },
          ].map((entry) => {
            const active = formData.isLimitedEdition === entry.value;
            return (
              <Pressable
                key={String(entry.value)}
                onPress={() => handleChange('isLimitedEdition', entry.value)}
                style={[
                  styles.choiceChip,
                  {
                    borderColor: active ? palette.accentGold : withAlpha(palette.uiListBorder, 0.9),
                    backgroundColor: active ? withAlpha(palette.accentGold, 0.18) : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.choiceText, { color: active ? palette.accentGold : palette.textSecondary }]}>{entry.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {formData.isLimitedEdition ? (
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: palette.ivoryWhite }]}>Tiraje total</Text>
          <TextInput
            value={formData.totalPrintRun}
            onChangeText={(value) => handleChange('totalPrintRun', value)}
            keyboardType="number-pad"
            placeholder="Ej: 5000"
            placeholderTextColor={withAlpha(palette.textSecondary, 0.8)}
            style={[styles.input, { color: palette.ivoryWhite, borderColor: withAlpha(palette.uiListBorder, 0.9), backgroundColor: withAlpha(palette.obsidianBlack, 0.25) }]}
          />
        </View>
      ) : null}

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
        {!!formData.imageUrl ? (
          <Text style={[styles.meta, { color: palette.textSecondary }]}>Imagen cargada y URL asignada automaticamente.</Text>
        ) : null}
      </View>

      <View style={styles.actions}>
        <Pressable onPress={onCancel} style={[styles.action, styles.cancel, { borderColor: withAlpha(palette.uiListBorder, 0.9) }]}>
          <Text style={[styles.actionText, { color: palette.textSecondary }]}>Cancelar</Text>
        </Pressable>
        <Pressable disabled={loading} onPress={() => submit('suggest')} style={[styles.action, { borderColor: withAlpha(palette.uiBadgeAccentText, 0.65) }]}>
          {loading ? <ActivityIndicator size="small" color={palette.uiBadgeAccentText} /> : <Text style={[styles.actionText, { color: palette.uiBadgeAccentText }]}>Sugerir</Text>}
        </Pressable>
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
  suggestButton: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignSelf: 'flex-start',
  },
  suggestButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  suggestPanel: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  suggestPanelTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  suggestPanelActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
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
