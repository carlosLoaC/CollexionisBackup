import { CollectionSuggestForm } from '@/components/forms/CollectionSuggest.form';
import { ItemSuggestForm } from '@/components/forms/ItemSuggest.form';
import { ItemVersionSuggestForm } from '@/components/forms/ItemVersionSuggest.form';
import { useSearch } from '@/contexts/SearchContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { inventoryApi } from '@collexionis/lib';
import { TabScreen } from '@/components/ui/TabScreen';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SuggestScreen() {
	const router = useRouter();
	const palette = useThemePalette();
	const { user, actorId } = useAuth();
	const resolvedActorId = actorId || user?.actorId || null;
	const { query, suggestType, setSuggestType } = useSearch();
	const { contentTopInset, menuHeight } = useTabLayer();

	const close = () => {
		router.push('/(tabs)/Search');
	};

	const addCollectionToInventory = async (createdCollection: any) => {
		if (!resolvedActorId) throw new Error('No se detectó usuario autenticado.');
		await inventoryApi.addCollectionToInventory({ collectionId: createdCollection.id });
		emitInventoryRefresh('collections');
	};

	const addItemToInventory = async (createdItem: any) => {
		if (!resolvedActorId) throw new Error('No se detectó usuario autenticado.');
		await inventoryApi.addItemToInventory({ itemId: createdItem.id });
		emitInventoryRefresh('items');
		emitInventoryRefresh('collections');
		emitInventoryRefresh('wishlist');
	};

	const addItemVersionToInventory = async (createdItemVersion: any) => {
		if (!resolvedActorId) throw new Error('No se detectó usuario autenticado.');
		const itemId = String(createdItemVersion?.itemId || '').trim();
		if (!itemId) throw new Error('No se pudo resolver el item base de la version creada.');
		await inventoryApi.addItemToInventory({ itemId });
		emitInventoryRefresh('items');
		emitInventoryRefresh('collections');
		emitInventoryRefresh('wishlist');
	};

	const handleCreated = async () => {
		close();
	};

	return (
		<TabScreen respectLayerSpacing={false}>
			<View style={styles.container}>
				<SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
					<View style={{ height: contentTopInset }} />
					<ScrollView contentContainerStyle={[styles.content, { paddingBottom: menuHeight + 120 }]}>
						<View style={styles.selectorRow}>
							{[
								{ key: 'collection', label: 'Coleccion' },
								{ key: 'item', label: 'Item' },
								{ key: 'itemVersion', label: 'Version' },
							].map((entry) => {
								const active = suggestType === entry.key;
								return (
									<Pressable
										key={entry.key}
										onPress={() => setSuggestType(entry.key as any)}
										style={[
											styles.selectorButton,
											{
												borderColor: active ? palette.accentGold : palette.uiListBorder,
												backgroundColor: active ? palette.accentGold : `${palette.uiListBg}99`,
											},
										]}
									>
										<ThemedText style={[styles.selectorText, { color: active ? palette.accentForeground : palette.textSecondary }]}>
											{entry.label}
										</ThemedText>
									</Pressable>
								);
							})}
						</View>

						{suggestType === 'collection' ? (
							<CollectionSuggestForm
								query={query || ''}
								actorId={resolvedActorId}
								onCreateNew={handleCreated}
								onAddToInventory={addCollectionToInventory}
								onCancel={close}
							/>
						) : null}

						{suggestType === 'item' ? (
							<ItemSuggestForm
								query={query || ''}
								onCreateNew={handleCreated}
								onAddToInventory={addItemToInventory}
								onCancel={close}
							/>
						) : null}

						{suggestType === 'itemVersion' ? (
							<ItemVersionSuggestForm
								query={query || ''}
								onCreateNew={handleCreated}
								onAddToInventory={addItemVersionToInventory}
								onCancel={close}
							/>
						) : null}
					</ScrollView>
				</SafeAreaView>
			</View>
		</TabScreen>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: 'transparent',
	},
	safeArea: { flex: 1 },
	content: {
		paddingHorizontal: 16,
		gap: 12,
	},
	selectorRow: {
		flexDirection: 'row',
		gap: 8,
		flexWrap: 'wrap',
		justifyContent: 'center',
	},
	selectorButton: {
		borderWidth: 1,
		borderRadius: 10,
		paddingVertical: 10,
		paddingHorizontal: 12,
		alignItems: 'center',
		minWidth: 108,
	},
	selectorText: {
		fontSize: 12,
		fontWeight: '700',
	},
});
