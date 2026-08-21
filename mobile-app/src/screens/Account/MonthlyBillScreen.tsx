import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../hooks/useAuth';
import type { RootScreenProps } from '../../navigation/types';
import { getOrders } from '../../services/orderService';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;

type MonthlyBill = {
  key: string;
  label: string;
  total: number;
  orderCount: number;
};

function formatCurrency(amount: number): string {
  return amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function MonthlyBillScreen({ navigation }: RootScreenProps<'MonthlyBill'>) {
  const { user } = useAuth();
  const [bills, setBills] = useState<MonthlyBill[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();

  const loadBills = useCallback(async () => {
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
      const orders = await withTimeout(
        getOrders(idToken),
        LOAD_TIMEOUT_MS,
        'Could not load your orders in time. Check your internet connection and try again.',
      );

      const byMonth = new Map<string, MonthlyBill>();
      orders.forEach(order => {
        const date = new Date(order.createdAt);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        const label = date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
        const existing = byMonth.get(key);
        if (existing) {
          existing.total += order.total;
          existing.orderCount += 1;
        } else {
          byMonth.set(key, { key, label, total: order.total, orderCount: 1 });
        }
      });

      setBills(Array.from(byMonth.values()).sort((a, b) => b.key.localeCompare(a.key)));
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadBills();
    }, [loadBills]),
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.headerIconButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Monthly Bill</Text>
        <View style={styles.headerIconButton} />
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <Text style={[styles.message, styles.centerMessage]}>{error}</Text>
      ) : bills.length === 0 ? (
        <View style={styles.content}>
          <Text style={styles.message}>No billing history yet.</Text>
        </View>
      ) : (
        <FlatList
          data={bills}
          keyExtractor={item => item.key}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={styles.billCard}>
              <View style={styles.billInfo}>
                <Text style={styles.billMonth}>{item.label}</Text>
                <Text style={styles.billOrderCount}>
                  {item.orderCount} order{item.orderCount === 1 ? '' : 's'}
                </Text>
              </View>
              <Text style={styles.billTotal}>₹{formatCurrency(item.total)}</Text>
            </View>
          )}
        />
      )}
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
  headerIconButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 26,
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
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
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
  billCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  billInfo: {
    flex: 1,
  },
  billMonth: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  billOrderCount: {
    marginTop: 3,
    fontSize: 12,
    color: '#6b7280',
  },
  billTotal: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
});

export default MonthlyBillScreen;
