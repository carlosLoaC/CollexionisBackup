import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { WikiRecentTemplateEntry } from '@collexionis/lib';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useRef } from 'react';
import {
    Animated,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

type Origin = { x: number; y: number } | null;

type WikiInspectorProps = {
  visible: boolean;
  origin: Origin;
  entry: WikiRecentTemplateEntry | null;
  onClose: () => void;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function formatTimestamp(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text) return '—';
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return formatDateTime(text);
}

function formatRawPreview(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value.trim() || '—';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return '[no serializable]';
  }
}

function safeValue(value: unknown): string {
  const text = String(value ?? '').trim();
  return text || '—';
}

function formatDateTime(value?: string) {
  if (!value) return 'sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'sin fecha';
  return date.toLocaleString('es-ES', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function WikiInspector({ visible, origin, entry, onClose }: WikiInspectorProps) {
  const palette = useThemePalette();

  const scale = useRef(new Animated.Value(0.92)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    translateX.setValue(0);
    translateY.setValue(origin ? 18 : 24);
    scale.setValue(1);
    opacity.setValue(0);

    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 140, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration: 210, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [visible, origin, opacity, scale, translateX, translateY]);

  if (!entry) return null;

  const mediaUrl = String(entry.imageUrl || '').trim();
  const entityLabel =
    entry.entityType === 'collection'
      ? 'Colección'
      : entry.entityType === 'item'
        ? 'Item'
        : 'Versión';

  const raw = asRecord(entry.raw);
  const suggestedBy = raw?.suggestedBy || raw?.SuggestedBy || raw?.proposedBy || raw?.ProposedBy;
  const eventTimeline = [
    { label: 'Creado', value: entry.createdAt },
    { label: 'Actualizado', value: raw?.updatedAt || raw?.UpdatedAt },
    { label: 'En revisión', value: raw?.reviewedAt || raw?.ReviewedAt },
    { label: 'Aprobado', value: raw?.approvedAt || raw?.ApprovedAt },
    { label: 'Publicado', value: raw?.publishedAt || raw?.PublishedAt },
    { label: 'Merge', value: raw?.mergedAt || raw?.MergedAt },
  ].filter((event) => String(event.value ?? '').trim().length > 0);

  const rawEntries = raw
    ? Object.entries(raw)
        .sort(([a], [b]) => a.localeCompare(b))
        .filter(([key]) => !['imageUrl', 'name'].includes(key))
    : [];

  const rawPreview = formatRawPreview(entry.raw);

  return (
    <Modal visible={visible} transparent onRequestClose={onClose} animationType="fade">
      <View style={styles.overlay} pointerEvents="box-none">
        <TouchableOpacity
          style={[styles.backdrop, { backgroundColor: withAlpha(palette.background, 0.74) }]}
          activeOpacity={1}
          onPress={onClose}
        />

        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: palette.collectorSurface,
              borderColor: withAlpha(palette.collectorBorderSoft, 0.6),
              opacity,
              transform: [{ translateX }, { translateY }, { scale }],
            },
          ]}
        >
          <View style={styles.headerMedia}>
            {mediaUrl ? (
              <Image source={{ uri: mediaUrl }} style={styles.headerImage} resizeMode="cover" />
            ) : (
              <View style={[styles.headerImage, { backgroundColor: withAlpha(palette.obsidianBlack, 0.9) }]} />
            )}
            <LinearGradient
              colors={['transparent', withAlpha(palette.collectorSurface, 0.95)]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFillObject}
            />

            <TouchableOpacity
              style={[styles.closeBtn, { backgroundColor: withAlpha(palette.obsidianBlack, 0.48), borderColor: withAlpha(palette.collectorBorderSoft, 0.44) }]}
              onPress={onClose}
            >
              <Ionicons name="close" size={16} color={palette.collectorTextMeta} />
            </TouchableOpacity>

            <View style={styles.headerCopy}>
              <Text style={[styles.eyebrow, { color: palette.pastelGold }]}>WIKI DETAIL</Text>
              <Text style={[styles.title, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]} numberOfLines={2}>
                {safeValue(entry.name || entry.itemName)}
              </Text>
              <Text style={[styles.subtitle, { color: palette.collectorTextMeta }]} numberOfLines={2}>
                {entityLabel} · {safeValue(entry.collectionName || entry.publisherName)}
              </Text>
            </View>
          </View>

          <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.rowGrid}>
              <View style={styles.pill}>
                <Text style={[styles.pillLabel, { color: palette.collectorTextMeta }]}>Tipo</Text>
                <Text style={[styles.pillValue, { color: palette.collectorTextHeading }]}>{entityLabel}</Text>
              </View>
              <View style={styles.pill}>
                <Text style={[styles.pillLabel, { color: palette.collectorTextMeta }]}>Fecha</Text>
                <Text style={[styles.pillValue, { color: palette.collectorTextHeading }]}>{formatDateTime(entry.createdAt)}</Text>
              </View>
            </View>

            <View style={styles.infoBlock}>
              <Text style={[styles.infoLabel, { color: palette.collectorTextMeta }]}>Resumen narrativo</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Se incorporó una entrada de wiki para {entityLabel.toLowerCase()} con título {safeValue(entry.name || entry.itemName)}.</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>El registro quedó asociado a la colección {safeValue(entry.collectionName)} y publisher {safeValue(entry.publisherName)}.</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Este inspector expone todo el snapshot disponible para auditar qué se creó y con qué metadatos.</Text>
            </View>

            <View style={styles.infoBlock}>
              <Text style={[styles.infoLabel, { color: palette.collectorTextMeta }]}>Contexto de catálogo</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Colección: {safeValue(entry.collectionName)}</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Publisher: {safeValue(entry.publisherName)}</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Año: {safeValue(entry.year)}</Text>
            </View>

            <View style={styles.infoBlock}>
              <Text style={[styles.infoLabel, { color: palette.collectorTextMeta }]}>Línea de tiempo disponible</Text>
              {eventTimeline.length > 0 ? (
                eventTimeline.map((event) => (
                  <Text key={event.label} style={[styles.infoValue, { color: palette.collectorTextBody }]}>- {event.label}: {formatTimestamp(event.value)}</Text>
                ))
              ) : (
                <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>No hay más hitos temporales en el payload.</Text>
              )}
            </View>

            <View style={styles.infoBlock}>
              <Text style={[styles.infoLabel, { color: palette.collectorTextMeta }]}>Detalle técnico</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>ID: {safeValue(entry.id)}</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Entidad: {safeValue(entry.entityType)}</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Número: {safeValue(entry.number)}</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Versión: {safeValue(entry.versionCode)}</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Total items: {safeValue(entry.totalItems)}</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Sugerido por: {safeValue(suggestedBy)}</Text>
            </View>

            <View style={styles.infoBlock}>
              <Text style={[styles.infoLabel, { color: palette.collectorTextMeta }]}>Proveniencia</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Fecha de creación: {formatDateTime(entry.createdAt)}</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Item base: {safeValue(entry.itemName)}</Text>
              <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>Imagen URL: {safeValue(entry.imageUrl)}</Text>
            </View>

            <View style={styles.infoBlock}>
              <Text style={[styles.infoLabel, { color: palette.collectorTextMeta }]}>Campos detectados en payload</Text>
              {rawEntries.length > 0 ? (
                rawEntries.map(([key, value]) => (
                  <Text key={key} style={[styles.infoValue, { color: palette.collectorTextBody }]}>
                    {key}: {safeValue(typeof value === 'object' ? formatRawPreview(value) : value)}
                  </Text>
                ))
              ) : (
                <Text style={[styles.infoValue, { color: palette.collectorTextBody }]}>No hay campos extra en raw para este registro.</Text>
              )}
            </View>

            <View style={styles.infoBlock}>
              <Text style={[styles.infoLabel, { color: palette.collectorTextMeta }]}>Snapshot técnico completo</Text>
              <Text
                style={[
                  styles.infoValue,
                  styles.mono,
                  { color: palette.collectorTextBody },
                ]}
              >
                {rawPreview}
              </Text>
            </View>

          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  card: {
    width: '94%',
    height: '86%',
    maxHeight: '86%',
    borderWidth: 1,
    borderRadius: 18,
    overflow: 'hidden',
  },
  headerMedia: {
    height: 212,
    position: 'relative',
    justifyContent: 'flex-end',
  },
  headerImage: {
    ...StyleSheet.absoluteFillObject,
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 3,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  bodyScroll: {
    flex: 1,
  },
  body: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  rowGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  pill: {
    flex: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.04)',
    gap: 4,
  },
  pillLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  pillValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  infoBlock: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.03)',
    gap: 6,
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  infoValue: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  mono: {
    fontFamily: 'monospace',
    fontSize: 12,
    lineHeight: 18,
  },
});
