import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import BottomTabBar from '../../components/BottomTabBar';
import CalendarIcon from '../../components/CalendarIcon';
import EmptyStateIcon from '../../components/EmptyStateIcon';
import FrequencySelector, {
  computeSubmittedQuantity,
  createDefaultFrequencySelection,
  formatDeliveryDateForApi,
  WEEKDAYS,
} from '../../components/FrequencySelector';
import type { FrequencyOption, FrequencySelectionValue, Weekday } from '../../components/FrequencySelector';
import PencilIcon from '../../components/PencilIcon';
import TrashIcon from '../../components/TrashIcon';
import { useAuth } from '../../hooks/useAuth';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { getCart, removeCartItem, setCartItemPaused, updateCartItem } from '../../services/cartService';
import type { CartItem } from '../../services/cartService';
import { getAllProducts } from '../../services/productService';
import type { Product } from '../../types/product';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;
const ACTION_TIMEOUT_MS = 15000;

function buildSelectionFromItem(item: CartItem): FrequencySelectionValue {
  const base = createDefaultFrequencySelection();
  const customQuantities = item.customQuantities
    ? WEEKDAYS.reduce(
        (acc, day) => ({ ...acc, [day]: item.customQuantities?.[day] ?? 0 }),
        {} as Record<Weekday, number>,
      )
    : base.customQuantities;

  return {
    frequency: (item.frequency as FrequencyOption) || base.frequency,
    quantity: item.quantity,
    deliveryDate: item.deliveryDate ? new Date(item.deliveryDate) : base.deliveryDate,
    customQuantities,
    intervalDays: item.intervalDays ?? base.intervalDays,
  };
}

type SubscriptionLine = {
  item: CartItem;
  product: Product;
};

function frequencySummary(item: CartItem): string {
  if (item.frequency === 'Custom') {
    const total = item.customQuantities
      ? Object.values(item.customQuantities).reduce((sum, value) => sum + value, 0)
      : item.quantity;
    return `Custom · ${total} per week`;
  }
  if (item.frequency === 'On Interval') {
    return `Every ${item.intervalDays} days · Qty ${item.quantity}`;
  }
  return `${item.frequency} · Qty ${item.quantity}`;
}

function formatDate(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  try {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

function SubscriptionsScreen({ navigation }: RootScreenProps<'Subscriptions'>) {
  const { user } = useAuth();
  const [lines, setLines] = useState<SubscriptionLine[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [updatingId, setUpdatingId] = useState<string | undefined>();
  const [pendingCancel, setPendingCancel] = useState<SubscriptionLine | undefined>();
  const [togglingId, setTogglingId] = useState<string | undefined>();
  const [modifyLine, setModifyLine] = useState<SubscriptionLine | undefined>();
  const [modifySelection, setModifySelection] = useState<FrequencySelectionValue>(
    createDefaultFrequencySelection(),
  );
  const [isSavingModify, setIsSavingModify] = useState(false);
  const [modifyError, setModifyError] = useState<string | undefined>();

  const loadSubscriptions = useCallback(async () => {
    if (!user) {
      return;
    }

    setIsLoading(true);
    setError(undefined);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        LOAD_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      const [cart, products] = await Promise.all([
        withTimeout(
          getCart(idToken),
          LOAD_TIMEOUT_MS,
          'Could not load your subscriptions in time. Check your internet connection and try again.',
        ),
        getAllProducts(),
      ]);

      const productsById = new Map(products.map(product => [product.productId, product]));
      const subscriptionLines = cart.items
        .filter(item => item.frequency !== 'Buy Once')
        .map(item => {
          const product = productsById.get(item.productId);
          return product ? { item, product } : null;
        })
        .filter((line): line is SubscriptionLine => line !== null);

      setLines(subscriptionLines);
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadSubscriptions();
    }, [loadSubscriptions]),
  );

  const handleConfirmCancel = async () => {
    if (!user || !pendingCancel) {
      return;
    }

    const { item } = pendingCancel;
    setUpdatingId(item.productId);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        ACTION_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      await withTimeout(
        removeCartItem(idToken, item.productId),
        ACTION_TIMEOUT_MS,
        'Could not cancel this subscription in time.',
      );
      setLines(current => current.filter(line => line.item.productId !== item.productId));
    } catch (cancelError) {
      setError((cancelError as Error).message);
    } finally {
      setUpdatingId(undefined);
      setPendingCancel(undefined);
    }
  };

  const handleTogglePaused = async (line: SubscriptionLine) => {
    if (!user || togglingId) {
      return;
    }

    const { item } = line;
    const nextPaused = !item.isPaused;
    setTogglingId(item.productId);
    setLines(current =>
      current.map(current_line =>
        current_line.item.productId === item.productId
          ? { ...current_line, item: { ...current_line.item, isPaused: nextPaused } }
          : current_line,
      ),
    );
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        ACTION_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      await withTimeout(
        setCartItemPaused(idToken, item.productId, nextPaused),
        ACTION_TIMEOUT_MS,
        'Could not update this subscription in time.',
      );
    } catch (toggleError) {
      setLines(current =>
        current.map(current_line =>
          current_line.item.productId === item.productId
            ? { ...current_line, item: { ...current_line.item, isPaused: item.isPaused } }
            : current_line,
        ),
      );
      setError((toggleError as Error).message);
    } finally {
      setTogglingId(undefined);
    }
  };

  const handleModifyPress = (line: SubscriptionLine) => {
    setModifyError(undefined);
    setModifySelection(buildSelectionFromItem(line.item));
    setModifyLine(line);
  };

  const handleSaveModify = async () => {
    if (!user || !modifyLine || isSavingModify) {
      return;
    }

    setIsSavingModify(true);
    setModifyError(undefined);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        ACTION_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      const quantity = computeSubmittedQuantity(modifySelection);
      const cart = await withTimeout(
        updateCartItem(idToken, modifyLine.item.productId, {
          quantity,
          frequency: modifySelection.frequency,
          deliveryDate: formatDeliveryDateForApi(modifySelection.deliveryDate),
          customQuantities: modifySelection.frequency === 'Custom' ? modifySelection.customQuantities : undefined,
          intervalDays: modifySelection.frequency === 'On Interval' ? modifySelection.intervalDays : undefined,
        }),
        ACTION_TIMEOUT_MS,
        'Could not update this subscription in time.',
      );
      const updatedItem = cart.items.find(cartItem => cartItem.productId === modifyLine.item.productId);
      if (updatedItem) {
        setLines(current =>
          current.map(line => (line.item.productId === updatedItem.productId ? { ...line, item: updatedItem } : line)),
        );
      }
      setModifyLine(undefined);
    } catch (saveError) {
      setModifyError((saveError as Error).message);
    } finally {
      setIsSavingModify(false);
    }
  };

  const handleAddPress = () => {
    navigation.navigate(ROUTES.PRODUCTS);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Subscriptions</Text>
        <Pressable style={styles.addButton} onPress={handleAddPress} hitSlop={8}>
          <Text style={styles.addButtonText}>+ New</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <Text style={[styles.message, styles.centerMessage]}>{error}</Text>
      ) : lines.length === 0 ? (
        <View style={styles.content}>
          <View style={styles.emptyIconWrap}>
            <EmptyStateIcon size={72}>
              <CalendarIcon size={72} />
            </EmptyStateIcon>
          </View>
          <Text style={styles.emptyTitle}>You don't have any subscriptions yet</Text>
          <View style={styles.startShoppingRow}>
            <AppButton title="Start Shopping" onPress={handleAddPress} />
          </View>
        </View>
      ) : (
        <FlatList
          data={lines}
          keyExtractor={line => line.item.productId}
          contentContainerStyle={styles.listContent}
          renderItem={({ item: line }) => {
            const isUpdating = updatingId === line.item.productId;
            const isToggling = togglingId === line.item.productId;
            const isPaused = Boolean(line.item.isPaused);
            const deliveryDateLabel = formatDate(line.item.deliveryDate);
            return (
              <View style={[styles.card, isPaused && styles.cardPaused]}>
                <View style={styles.cardRow}>
                  <Image source={{ uri: line.product.image }} style={styles.productImage} />
                  <View style={styles.cardInfo}>
                    <Text style={styles.productName} numberOfLines={1}>
                      {line.product.name}
                    </Text>
                    <Text style={styles.cardMeta}>{frequencySummary(line.item)}</Text>
                    {deliveryDateLabel ? (
                      <Text style={styles.cardMeta}>Start Date: {deliveryDateLabel}</Text>
                    ) : null}
                    <Text style={[styles.statusText, isPaused && styles.statusTextPaused]}>
                      {isPaused ? 'Paused' : 'Active'}
                    </Text>
                  </View>
                  <View style={styles.cardRightColumn}>
                    <Text style={styles.cardPrice}>
                      ₹{(line.product.price * line.item.quantity).toFixed(2)}
                    </Text>
                    {isToggling ? (
                      <ActivityIndicator size="small" color="#2563eb" style={styles.toggleSpinner} />
                    ) : (
                      <Switch
                        value={!isPaused}
                        onValueChange={() => handleTogglePaused(line)}
                        trackColor={{ false: '#d1d5db', true: '#bbf7d0' }}
                        thumbColor={isPaused ? '#9ca3af' : '#16a34a'}
                      />
                    )}
                  </View>
                </View>
                <View style={styles.actionsRow}>
                  <Pressable
                    style={styles.modifyButton}
                    onPress={() => handleModifyPress(line)}
                    disabled={isUpdating}
                    hitSlop={8}
                  >
                    <PencilIcon size={14} color="#2563eb" />
                    <Text style={styles.modifyButtonText}>Modify</Text>
                  </Pressable>
                  <Pressable
                    style={styles.cancelButton}
                    onPress={() => setPendingCancel(line)}
                    disabled={isUpdating}
                    hitSlop={8}
                  >
                    {isUpdating ? (
                      <ActivityIndicator size="small" color="#dc2626" />
                    ) : (
                      <>
                        <TrashIcon size={14} color="#dc2626" />
                        <Text style={styles.cancelButtonText}>Cancel</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      <Modal visible={Boolean(pendingCancel)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cancel Subscription</Text>
            <Text style={styles.modalMessage}>
              Are you sure you want to cancel your {pendingCancel?.product.name} subscription?
            </Text>
            <View style={styles.modalActionsRow}>
              <Pressable onPress={() => setPendingCancel(undefined)} hitSlop={8}>
                <Text style={styles.modalCancelText}>Keep it</Text>
              </Pressable>
              <Pressable onPress={handleConfirmCancel} hitSlop={8}>
                <Text style={styles.modalDeleteText}>Cancel Subscription</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(modifyLine)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modifyModalCard}>
            <Text style={styles.modalTitle}>Modify {modifyLine?.product.name}</Text>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modifyScrollContent}>
              <FrequencySelector
                value={modifySelection}
                onChange={setModifySelection}
                excludeOptions={['Buy Once']}
              />
              {modifyError ? <Text style={styles.modifyErrorText}>{modifyError}</Text> : null}
            </ScrollView>
            <View style={styles.modalActionsRow}>
              <Pressable onPress={() => setModifyLine(undefined)} hitSlop={8} disabled={isSavingModify}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleSaveModify} hitSlop={8} disabled={isSavingModify}>
                <Text style={styles.modalSaveText}>{isSavingModify ? 'Saving...' : 'Save Changes'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <BottomTabBar activeTab="Subscriptions" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  addButton: {
    backgroundColor: '#2563eb',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  addButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  centerMessage: {
    marginTop: 40,
  },
  message: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  emptyIconWrap: {
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 20,
  },
  startShoppingRow: {
    minWidth: 200,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  cardPaused: {
    opacity: 0.6,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  productImage: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#f3f4f6',
  },
  cardInfo: {
    flex: 1,
    marginLeft: 12,
  },
  productName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  cardMeta: {
    marginTop: 3,
    fontSize: 12,
    color: '#6b7280',
  },
  statusText: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '700',
    color: '#16a34a',
    textTransform: 'uppercase',
  },
  statusTextPaused: {
    color: '#9ca3af',
  },
  cardRightColumn: {
    alignItems: 'flex-end',
    gap: 8,
  },
  cardPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  toggleSpinner: {
    marginTop: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  modifyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modifyButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2563eb',
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cancelButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#dc2626',
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    paddingHorizontal: 32,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modifyModalCard: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modifyScrollContent: {
    paddingBottom: 8,
  },
  modifyErrorText: {
    fontSize: 13,
    color: '#dc2626',
    marginTop: 8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
  },
  modalMessage: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
  },
  modalActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 24,
    marginTop: 20,
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#16a34a',
  },
  modalDeleteText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#dc2626',
  },
  modalSaveText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563eb',
  },
});

export default SubscriptionsScreen;
