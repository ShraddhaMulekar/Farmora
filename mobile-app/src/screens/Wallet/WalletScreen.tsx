import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import RazorpayCheckout from 'react-native-razorpay';
import AppButton from '../../components/AppButton';
import BottomTabBar from '../../components/BottomTabBar';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import {
  EmptyCartError,
  InsufficientBalanceError as OrderInsufficientBalanceError,
  OrderAddressNotFoundError,
  placeOrder,
} from '../../services/orderService';
import type { Order } from '../../services/orderService';
import { getAllProducts } from '../../services/productService';
import {
  confirmRecharge,
  createRechargeOrder,
  getWalletBalance,
  PaymentsNotConfiguredError,
} from '../../services/walletService';
import { getCart } from '../../services/cartService';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;
const RECHARGE_TIMEOUT_MS = 20000;
const QUICK_AMOUNTS = [2000, 3000, 5000];
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

function formatCurrency(amount: number): string {
  return amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function WalletScreen({ route, navigation }: RootScreenProps<'Wallet'>) {
  const { user } = useAuth();
  const { refreshCart } = useCart();
  const checkoutAddressId = route.params?.checkoutAddressId;
  const isCheckoutMode = Boolean(checkoutAddressId);

  const [balance, setBalance] = useState<number | null>(null);
  const [cartTotal, setCartTotal] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [amountText, setAmountText] = useState('');
  const [amountError, setAmountError] = useState<string | undefined>();
  const [isProcessing, setIsProcessing] = useState(false);
  const [successOrder, setSuccessOrder] = useState<Order | undefined>();

  const load = useCallback(async () => {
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

      if (isCheckoutMode) {
        const [walletBalance, cart, products] = await withTimeout(
          Promise.all([getWalletBalance(idToken), getCart(idToken), getAllProducts()]),
          LOAD_TIMEOUT_MS,
          'Could not load your wallet and cart in time. Check your internet connection and try again.',
        );

        const priceById = new Map(products.map(product => [product.productId, product.price]));
        const total = cart.items.reduce((sum, item) => {
          const price = priceById.get(item.productId) ?? 0;
          return sum + price * item.quantity;
        }, 0);
        const roundedTotal = Math.round(total * 100) / 100;

        setBalance(walletBalance);
        setCartTotal(roundedTotal);
        if (walletBalance < roundedTotal) {
          setAmountText(roundedTotal.toFixed(2));
        }
      } else {
        const walletBalance = await withTimeout(
          getWalletBalance(idToken),
          LOAD_TIMEOUT_MS,
          'Could not load your wallet balance in time.',
        );
        setBalance(walletBalance);
      }
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user, isCheckoutMode]);

  useEffect(() => {
    load();
  }, [load]);

  const shortfall = useMemo(() => {
    if (balance === null || cartTotal === null) {
      return null;
    }
    return Math.max(0, Math.round((cartTotal - balance) * 100) / 100);
  }, [balance, cartTotal]);

  const walletCoversOrder = isCheckoutMode && shortfall === 0;

  const handleQuickAmountPress = (amount: number) => {
    setAmountError(undefined);
    const current = parseFloat(amountText) || 0;
    setAmountText(String(current + amount));
  };

  const finishOrder = async (idToken: string) => {
    if (!checkoutAddressId) {
      return;
    }
    try {
      const { order } = await withTimeout(
        placeOrder(idToken, checkoutAddressId),
        RECHARGE_TIMEOUT_MS,
        'Placing your order is taking too long. Please check your Orders tab in a moment.',
      );
      await refreshCart();
      setSuccessOrder(order);
    } catch (placeError) {
      if (placeError instanceof EmptyCartError) {
        Alert.alert('Cart is empty', placeError.message, [
          { text: 'OK', onPress: () => navigation.navigate(ROUTES.HOME) },
        ]);
        return;
      }
      if (placeError instanceof OrderAddressNotFoundError) {
        Alert.alert('Address not found', placeError.message, [
          { text: 'OK', onPress: () => navigation.navigate(ROUTES.ADDRESS) },
        ]);
        return;
      }
      if (placeError instanceof OrderInsufficientBalanceError) {
        // Should be rare (a price or balance changed in the moment between
        // recharge and placement) -- refresh what we know and let them retry.
        load();
        Alert.alert('Could not place order', placeError.message);
        return;
      }

      const message = (placeError as Error)?.message || 'Something went wrong while placing your order.';
      Alert.alert(
        'Payment received, order not placed yet',
        `Your money is safe in your wallet. ${message} Tap Retry to place the order now.`,
        [
          { text: 'Retry', onPress: () => finishOrder(idToken) },
          { text: 'Later', style: 'cancel' },
        ],
      );
    }
  };

  const handlePayFromBalancePress = async () => {
    if (!user || isProcessing || !checkoutAddressId) {
      return;
    }

    setIsProcessing(true);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        RECHARGE_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      await finishOrder(idToken);
    } catch (tokenError) {
      Alert.alert('Something went wrong', (tokenError as Error)?.message ?? 'Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRechargePress = async () => {
    if (!user || isProcessing) {
      return;
    }

    setAmountError(undefined);

    const trimmed = amountText.trim();
    if (!AMOUNT_PATTERN.test(trimmed)) {
      setAmountError('Please enter a valid amount (up to 2 decimal places).');
      return;
    }

    const amount = parseFloat(trimmed);
    if (!amount || amount <= 0) {
      setAmountError('Please enter an amount greater than ₹0.');
      return;
    }

    if (isCheckoutMode && cartTotal !== null && amount < cartTotal) {
      setAmountError(
        `Please enter at least ₹${formatCurrency(cartTotal)} to cover your order total.`,
      );
      return;
    }

    setIsProcessing(true);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        RECHARGE_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      const order = await withTimeout(
        createRechargeOrder(idToken, amount),
        RECHARGE_TIMEOUT_MS,
        'Creating the payment order is taking too long. Please try again.',
      );

      const checkoutResult = await RazorpayCheckout.open({
        key: order.razorpayKeyId,
        amount: Math.round(order.amount * 100),
        currency: order.currency,
        order_id: order.razorpayOrderId,
        name: '85 East',
        description: isCheckoutMode ? 'Order payment' : 'Wallet recharge',
      });

      const newBalance = await withTimeout(
        confirmRecharge(idToken, {
          transactionId: order.transactionId,
          razorpayOrderId: checkoutResult.razorpay_order_id ?? order.razorpayOrderId,
          razorpayPaymentId: checkoutResult.razorpay_payment_id,
          razorpaySignature: checkoutResult.razorpay_signature,
        }),
        RECHARGE_TIMEOUT_MS,
        'Confirming your payment is taking too long. If money was deducted, contact support.',
      );

      setBalance(newBalance);

      if (isCheckoutMode) {
        await finishOrder(idToken);
      } else {
        setAmountText('');
        Alert.alert('Success', 'Your wallet has been recharged.');
      }
    } catch (rechargeError) {
      if (rechargeError instanceof PaymentsNotConfiguredError) {
        Alert.alert('Payments not set up yet', rechargeError.message);
      } else {
        const message = (rechargeError as Error)?.message || 'The payment was cancelled or failed.';
        Alert.alert('Payment not completed', message);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleViewOrdersPress = () => {
    setSuccessOrder(undefined);
    navigation.navigate(ROUTES.ORDERS);
  };

  const isCartEmptyInCheckout = isCheckoutMode && cartTotal === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>{isCheckoutMode ? 'Payment' : 'Wallet'}</Text>
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <View style={styles.centerMessage}>
          <Text style={styles.message}>{error}</Text>
          <View style={styles.retryRow}>
            <AppButton title="Try Again" onPress={load} />
          </View>
        </View>
      ) : isCartEmptyInCheckout ? (
        <View style={styles.centerMessage}>
          <Text style={styles.message}>Your cart is empty, so there's nothing to pay for.</Text>
          <View style={styles.retryRow}>
            <AppButton title="Continue Shopping" onPress={() => navigation.navigate(ROUTES.HOME)} />
          </View>
        </View>
      ) : (
        <View style={styles.content}>
          <View style={styles.balanceCard}>
            <Text style={styles.balanceLabel}>Total Available Balance</Text>
            <Text style={styles.balanceValue}>₹{formatCurrency(balance ?? 0)}</Text>
          </View>

          <View style={styles.rechargeCard}>
            {isCheckoutMode && cartTotal !== null ? (
              <>
                <View style={styles.orderSummaryRow}>
                  <Text style={styles.orderSummaryLabel}>Order total</Text>
                  <Text style={styles.orderSummaryValue}>₹{formatCurrency(cartTotal)}</Text>
                </View>
                <View style={styles.divider} />
              </>
            ) : null}

            {walletCoversOrder ? (
              <>
                <Text style={styles.rechargeTitle}>Your wallet balance covers this order.</Text>
                <AppButton
                  title={isProcessing ? 'Placing order...' : `Pay ₹${formatCurrency(cartTotal ?? 0)} & Place Order`}
                  onPress={handlePayFromBalancePress}
                  disabled={isProcessing}
                />
              </>
            ) : (
              <>
                <Text style={styles.rechargeTitle}>
                  {isCheckoutMode ? 'Add money to pay for this order' : 'Recharge'}
                </Text>
                {isCheckoutMode && shortfall !== null && shortfall > 0 ? (
                  <Text style={styles.shortfallHint}>
                    You need at least ₹{formatCurrency(shortfall)} more to cover this order.
                  </Text>
                ) : null}
                <TextInput
                  style={[styles.amountInput, amountError ? styles.amountInputError : null]}
                  placeholder="Enter Amount"
                  placeholderTextColor="#9ca3af"
                  value={amountText}
                  onChangeText={text => {
                    setAmountText(text);
                    if (amountError) {
                      setAmountError(undefined);
                    }
                  }}
                  keyboardType="decimal-pad"
                  editable={!isProcessing}
                />
                {amountError ? <Text style={styles.amountErrorText}>{amountError}</Text> : null}
                {!amountError && isCheckoutMode && cartTotal !== null ? (
                  <Text style={styles.amountHint}>
                    Any extra amount beyond ₹{formatCurrency(cartTotal)} stays in your wallet for next time.
                  </Text>
                ) : null}

                {!isCheckoutMode ? (
                  <View style={styles.quickAmountRow}>
                    {QUICK_AMOUNTS.map(amount => (
                      <Pressable
                        key={amount}
                        style={styles.quickAmountChip}
                        onPress={() => handleQuickAmountPress(amount)}
                        disabled={isProcessing}
                      >
                        <Text style={styles.quickAmountText}>+ ₹{amount}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <View style={styles.spacerSmall} />
                )}

                <AppButton
                  title={
                    isProcessing
                      ? 'Processing...'
                      : isCheckoutMode
                      ? 'Add Money & Place Order'
                      : 'Continue'
                  }
                  onPress={handleRechargePress}
                  disabled={isProcessing}
                />
              </>
            )}
          </View>
        </View>
      )}

      {!isCheckoutMode ? <BottomTabBar activeTab="Wallet" /> : null}

      <Modal visible={Boolean(successOrder)} transparent animationType="fade">
        <View style={styles.successOverlay}>
          <View style={styles.successCard}>
            <Text style={styles.successIcon}>🎉</Text>
            <Text style={styles.successTitle}>Order Placed!</Text>
            <Text style={styles.successMessage}>
              Your order of ₹{formatCurrency(successOrder?.total ?? 0)} has been placed successfully.
            </Text>
            <View style={styles.successButtonRow}>
              <AppButton title="View My Orders" onPress={handleViewOrdersPress} />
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
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  centerMessage: {
    marginTop: 40,
    paddingHorizontal: 24,
  },
  message: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  retryRow: {
    marginTop: 16,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
  },
  balanceCard: {
    backgroundColor: '#2563eb',
    borderRadius: 16,
    padding: 20,
    marginBottom: -32,
  },
  balanceLabel: {
    fontSize: 14,
    color: '#dbeafe',
  },
  balanceValue: {
    marginTop: 6,
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
  },
  rechargeCard: {
    marginTop: 56,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  orderSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  orderSummaryLabel: {
    fontSize: 14,
    color: '#6b7280',
  },
  orderSummaryValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  divider: {
    height: 1,
    backgroundColor: '#e5e7eb',
    marginBottom: 14,
  },
  rechargeTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 14,
  },
  shortfallHint: {
    fontSize: 12,
    color: '#b45309',
    marginTop: -8,
    marginBottom: 12,
  },
  amountInput: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827',
    marginBottom: 8,
  },
  amountInputError: {
    borderColor: '#dc2626',
  },
  amountErrorText: {
    fontSize: 12,
    color: '#dc2626',
    marginBottom: 12,
  },
  amountHint: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 12,
  },
  spacerSmall: {
    height: 8,
  },
  quickAmountRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  quickAmountChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 20,
    paddingVertical: 8,
    alignItems: 'center',
  },
  quickAmountText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  successOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    paddingHorizontal: 32,
  },
  successCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  successIcon: {
    fontSize: 40,
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#16a34a',
    marginBottom: 6,
  },
  successMessage: {
    fontSize: 14,
    color: '#374151',
    textAlign: 'center',
    marginBottom: 20,
  },
  successButtonRow: {
    width: '100%',
  },
});

export default WalletScreen;
