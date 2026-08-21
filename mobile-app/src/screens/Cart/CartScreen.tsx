import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import EmptyStateIcon from '../../components/EmptyStateIcon';
import TrashIcon from '../../components/TrashIcon';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { getCart, removeCartItem, updateCartItemQuantity } from '../../services/cartService';
import { getAllProducts } from '../../services/productService';
import type { Product } from '../../types/product';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;
const ACTION_TIMEOUT_MS = 15000;

type CartLine = {
  product: Product;
  quantity: number;
  frequency: string;
  deliveryDate: string | null;
};

type PendingDelete = { productId: string; productName: string };
type PendingSectionDelete = { title: string; productIds: string[] };

function CartScreen({ navigation }: RootScreenProps<'Cart'>) {
  const { user } = useAuth();
  const { refreshCart } = useCart();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [updatingProductId, setUpdatingProductId] = useState<string | undefined>();
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | undefined>();
  const [pendingSectionDelete, setPendingSectionDelete] = useState<PendingSectionDelete | undefined>();
  const [isDeletingSection, setIsDeletingSection] = useState(false);

  const loadCart = useCallback(async () => {
    if (!user) {
      return;
    }

    setIsLoading(true);
    setError(undefined);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        LOAD_TIMEOUT_MS,
        'Could not get your session token in time. Check your internet connection and try again.',
      );
      const [cart, products] = await Promise.all([
        withTimeout(
          getCart(idToken),
          LOAD_TIMEOUT_MS,
          'Could not load your cart in time. Check your internet connection and try again.',
        ),
        getAllProducts(),
      ]);

      const productsById = new Map(products.map(product => [product.productId, product]));
      const cartLines = cart.items
        .map(item => {
          const product = productsById.get(item.productId);
          return product
            ? {
                product,
                quantity: item.quantity,
                frequency: item.frequency,
                deliveryDate: item.deliveryDate,
              }
            : null;
        })
        .filter((line): line is CartLine => line !== null);

      setLines(cartLines);
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  const handleChangeQuantity = async (productId: string, nextQuantity: number) => {
    if (!user || updatingProductId) {
      return;
    }

    if (nextQuantity < 1) {
      const line = lines.find(item => item.product.productId === productId);
      if (line) {
        setPendingDelete({ productId, productName: line.product.name });
      }
      return;
    }

    setUpdatingProductId(productId);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        ACTION_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      await withTimeout(
        updateCartItemQuantity(idToken, productId, nextQuantity),
        ACTION_TIMEOUT_MS,
        'Could not update this item in time.',
      );
      setLines(current =>
        current.map(line =>
          line.product.productId === productId ? { ...line, quantity: nextQuantity } : line,
        ),
      );
      refreshCart();
    } catch (updateError) {
      setError((updateError as Error).message);
    } finally {
      setUpdatingProductId(undefined);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !pendingDelete) {
      return;
    }

    const { productId } = pendingDelete;
    setUpdatingProductId(productId);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        ACTION_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      await withTimeout(
        removeCartItem(idToken, productId),
        ACTION_TIMEOUT_MS,
        'Could not remove this item in time.',
      );
      setLines(current => current.filter(line => line.product.productId !== productId));
      refreshCart();
    } catch (removeError) {
      setError((removeError as Error).message);
    } finally {
      setUpdatingProductId(undefined);
      setPendingDelete(undefined);
    }
  };

  const handleConfirmSectionDelete = async () => {
    if (!user || !pendingSectionDelete) {
      return;
    }

    const { productIds } = pendingSectionDelete;
    setIsDeletingSection(true);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        ACTION_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      for (const productId of productIds) {
        await withTimeout(
          removeCartItem(idToken, productId),
          ACTION_TIMEOUT_MS,
          'Could not remove these items in time.',
        );
      }
      setLines(current => current.filter(line => !productIds.includes(line.product.productId)));
      refreshCart();
    } catch (removeError) {
      setError((removeError as Error).message);
    } finally {
      setIsDeletingSection(false);
      setPendingSectionDelete(undefined);
    }
  };

  const handleStartShoppingPress = () => {
    navigation.navigate(ROUTES.PRODUCTS);
  };

  const handleCheckoutPress = () => {
    navigation.navigate(ROUTES.ADDRESS);
  };

  const subscriptionLines = lines.filter(line => line.frequency !== 'Buy Once');
  const buyOnceLines = lines.filter(line => line.frequency === 'Buy Once');
  const sections = [
    ...(subscriptionLines.length > 0 ? [{ title: 'Subscription', data: subscriptionLines }] : []),
    ...(buyOnceLines.length > 0 ? [{ title: 'Buy Once', data: buyOnceLines }] : []),
  ];

  const oneTimeAmount = lines
    .filter(line => line.frequency === 'Buy Once')
    .reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const subscriptionAmount = lines
    .filter(line => line.frequency !== 'Buy Once')
    .reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const totalAmount = oneTimeAmount + subscriptionAmount;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Checkout</Text>
        <View style={styles.backButton} />
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <Text style={[styles.message, styles.centerMessage]}>{error}</Text>
      ) : lines.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconWrap}>
            <EmptyStateIcon icon="🛒" size={72} />
          </View>
          <Text style={styles.emptyTitle}>Your Cart is empty</Text>
          <View style={styles.startShoppingRow}>
            <AppButton title="Start Shopping" onPress={handleStartShoppingPress} />
          </View>
        </View>
      ) : (
        <>
          <SectionList
            sections={sections}
            keyExtractor={line => line.product.productId}
            contentContainerStyle={styles.listContent}
            renderSectionHeader={({ section }) => (
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionHeader}>{section.title}</Text>
                <Pressable
                  style={styles.sectionDeleteButton}
                  onPress={() =>
                    setPendingSectionDelete({
                      title: section.title,
                      productIds: section.data.map(line => line.product.productId),
                    })
                  }
                  hitSlop={8}
                >
                  <Text style={styles.sectionDeleteButtonText}>−</Text>
                </Pressable>
              </View>
            )}
            renderItem={({ item }) => {
              const isUpdating = updatingProductId === item.product.productId;
              return (
                <View style={styles.line}>
                  <Image source={{ uri: item.product.image }} style={styles.lineImage} />
                  <View style={styles.lineInfo}>
                    <Text style={styles.lineName} numberOfLines={2}>
                      {item.product.name}
                    </Text>
                    <Text style={styles.lineMeta}>{item.product.quantity}</Text>
                    <Text style={styles.lineMeta}>₹{item.product.price.toFixed(2)}</Text>
                    <Text style={styles.lineFrequency}>{item.frequency}</Text>
                    {/* {item.deliveryDate ? (
                      <Text style={styles.lineDate}>{item.deliveryDate}</Text>
                    ) : null} */}
                  </View>
                  <View style={styles.lineRight}>
                    <View style={styles.stepperRow}>
                      <Pressable
                        style={styles.stepperButton}
                        onPress={() => handleChangeQuantity(item.product.productId, item.quantity - 1)}
                        disabled={isUpdating}
                      >
                        <Text style={styles.stepperButtonText}>−</Text>
                      </Pressable>
                      <Text style={styles.stepperValue}>{item.quantity}</Text>
                      <Pressable
                        style={styles.stepperButton}
                        onPress={() => handleChangeQuantity(item.product.productId, item.quantity + 1)}
                        disabled={isUpdating}
                      >
                        <Text style={styles.stepperButtonText}>+</Text>
                      </Pressable>
                    </View>
                    <Text style={styles.linePrice}>₹{item.product.price * item.quantity}</Text>
                    <Pressable
                      style={styles.deleteButton}
                      onPress={() =>
                        setPendingDelete({
                          productId: item.product.productId,
                          productName: item.product.name,
                        })
                      }
                      disabled={isUpdating}
                      hitSlop={8}
                    >
                      <TrashIcon size={16} color="#dc2626" />
                    </Pressable>
                  </View>
                </View>
              );
            }}
          />
          <View style={styles.footer}>
            {subscriptionAmount > 0 ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Subscription amount</Text>
                <Text style={styles.summaryValue}>₹{subscriptionAmount}</Text>
              </View>
            ) : null}
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>One time order amount</Text>
              <Text style={styles.summaryValue}>₹{oneTimeAmount}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.totalLabel}>Total Amount</Text>
              <Text style={styles.totalValue}>₹{totalAmount}</Text>
            </View>
            <AppButton title="Add Address & Checkout" onPress={handleCheckoutPress} />
          </View>
        </>
      )}

      <Modal visible={Boolean(pendingDelete)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Confirm Delete</Text>
            <Text style={styles.modalMessage}>
              Are you sure you want to remove {pendingDelete?.productName} from your cart?
            </Text>
            <View style={styles.modalActionsRow}>
              <Pressable onPress={() => setPendingDelete(undefined)} hitSlop={8}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleConfirmDelete} hitSlop={8}>
                <Text style={styles.modalDeleteText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(pendingSectionDelete)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Remove {pendingSectionDelete?.title}</Text>
            <Text style={styles.modalMessage}>
              Are you sure you want to remove all {pendingSectionDelete?.title} items from your cart?
            </Text>
            <View style={styles.modalActionsRow}>
              <Pressable onPress={() => setPendingSectionDelete(undefined)} hitSlop={8}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleConfirmSectionDelete} hitSlop={8} disabled={isDeletingSection}>
                <Text style={styles.modalDeleteText}>{isDeletingSection ? 'Removing...' : 'Delete'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
  },
  backButton: {
    width: 32,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  centerMessage: {
    marginTop: 40,
  },
  message: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyIconWrap: {
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 20,
  },
  startShoppingRow: {
    minWidth: 200,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  sectionDeleteButton: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionDeleteButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#dc2626',
    lineHeight: 16,
  },
  listContent: {
    paddingBottom: 16,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  lineImage: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#f3f4f6',
  },
  lineInfo: {
    flex: 1,
    marginLeft: 12,
  },
  lineName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  lineMeta: {
    marginTop: 4,
    fontSize: 12,
    color: '#6b7280',
  },
  lineFrequency: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
    color: '#2563eb',
  },
  lineDate: {
    marginTop: 2,
    fontSize: 11,
    color: '#9ca3af',
  },
  lineRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperButton: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2563eb',
  },
  stepperValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
    minWidth: 16,
    textAlign: 'center',
  },
  linePrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  deleteButton: {
    marginTop: 2,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 13,
    color: '#6b7280',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  totalValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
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
});

export default CartScreen;
