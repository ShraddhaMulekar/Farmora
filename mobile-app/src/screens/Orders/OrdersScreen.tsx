import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BottomTabBar from '../../components/BottomTabBar';
import { useAuth } from '../../hooks/useAuth';
import type { RootScreenProps } from '../../navigation/types';
import { getOrders } from '../../services/orderService';
import type { Order } from '../../services/orderService';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;

function formatCurrency(amount: number): string {
  return amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

function OrdersScreen(_props: RootScreenProps<'Orders'>) {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();

  const loadOrders = useCallback(async () => {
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
      const result = await withTimeout(
        getOrders(idToken),
        LOAD_TIMEOUT_MS,
        'Could not load your orders in time. Check your internet connection and try again.',
      );
      setOrders(result);
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Orders</Text>
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <Text style={[styles.message, styles.centerMessage]}>{error}</Text>
      ) : orders.length === 0 ? (
        <View style={styles.content}>
          <Text style={styles.message}>You haven't placed any orders yet.</Text>
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={item => item.orderId}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={styles.orderCard}>
              <View style={styles.orderCardHeader}>
                <Text style={styles.orderDate}>{formatDate(item.createdAt)}</Text>
                <Text style={styles.orderStatus}>{item.status}</Text>
              </View>
              {item.items.map(line => (
                <View key={line.productId} style={styles.orderLine}>
                  <Text style={styles.orderLineName} numberOfLines={1}>
                    {line.name} × {line.quantity}
                  </Text>
                  <Text style={styles.orderLinePrice}>₹{formatCurrency(line.price * line.quantity)}</Text>
                </View>
              ))}
              <View style={styles.orderDivider} />
              <View style={styles.orderTotalRow}>
                <Text style={styles.orderTotalLabel}>Total Paid</Text>
                <Text style={styles.orderTotalValue}>₹{formatCurrency(item.total)}</Text>
              </View>
              <Text style={styles.orderAddress} numberOfLines={2}>
                Delivered to: {item.address.formattedAddress}
              </Text>
            </View>
          )}
        />
      )}

      <BottomTabBar activeTab="Orders" />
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
    paddingHorizontal: 24,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  orderCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  orderDate: {
    fontSize: 12,
    color: '#6b7280',
  },
  orderStatus: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16a34a',
    textTransform: 'capitalize',
  },
  orderLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  orderLineName: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
    marginRight: 8,
  },
  orderLinePrice: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  orderDivider: {
    height: 1,
    backgroundColor: '#f3f4f6',
    marginVertical: 8,
  },
  orderTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  orderTotalLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  orderTotalValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  orderAddress: {
    fontSize: 12,
    color: '#9ca3af',
  },
});

export default OrdersScreen;
