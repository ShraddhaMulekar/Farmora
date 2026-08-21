import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import FrequencyModal from './FrequencyModal';
import {
  computeSubmittedQuantity,
  formatDeliveryDateForApi,
  type FrequencyOption,
  type FrequencySelectionValue,
} from './FrequencySelector';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { addToCart } from '../services/cartService';
import type { Product } from '../types/product';
import { withTimeout } from '../utils/withTimeout';

const ADD_TO_CART_TIMEOUT_MS = 15000;

const CART_BUTTON_LABELS: Record<FrequencyOption, string> = {
  Daily: 'Daily',
  Custom: 'Custom',
  'On Interval': 'On Interval',
  'Buy Once': 'Once',
};

type ProductCardProps = {
  product: Product;
  onPress: () => void;
  style?: ViewStyle;
};

function ProductCard({ product, onPress, style }: ProductCardProps) {
  const { user } = useAuth();
  const { incrementCount } = useCart();
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cartLabel, setCartLabel] = useState<string | null>(null);

  const handleConfirm = async (selection: FrequencySelectionValue) => {
    if (!user || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        ADD_TO_CART_TIMEOUT_MS,
        'Could not get your session token in time. Check your internet connection and try again.',
      );
      const quantity = computeSubmittedQuantity(selection);
      const deliveryDate = formatDeliveryDateForApi(selection.deliveryDate);
      await withTimeout(
        addToCart(idToken, product.productId, quantity, selection.frequency, deliveryDate, {
          customQuantities: selection.frequency === 'Custom' ? selection.customQuantities : undefined,
          intervalDays: selection.frequency === 'On Interval' ? selection.intervalDays : undefined,
        }),
        ADD_TO_CART_TIMEOUT_MS,
        'Adding to cart is taking too long. Check your internet connection and try again.',
      );
      setCartLabel(CART_BUTTON_LABELS[selection.frequency]);
      incrementCount(quantity);
      setIsModalVisible(false);
    } catch (error) {
      Alert.alert('Could not add to cart', (error as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Pressable
      style={({ pressed }) => [styles.card, style, pressed && styles.cardPressed]}
      onPress={onPress}
    >
      <View style={styles.imageWrapper}>
        <Image source={{ uri: product.image }} style={styles.image} />
        <Pressable
          style={styles.addButton}
          onPress={() => setIsModalVisible(true)}
          disabled={isSubmitting}
          hitSlop={4}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#2563eb" />
          ) : (
            <Text style={[styles.addButtonText, cartLabel !== null && styles.addButtonTextActive]}>
              {cartLabel !== null ? '−' : '+'}
            </Text>
          )}
        </Pressable>
      </View>
      <Text style={styles.name} numberOfLines={1}>
        {product.name}
      </Text>
      <View style={styles.priceRow}>
        <Text style={styles.price}>₹{product.price}</Text>
        <Text style={styles.quantityText}>{product.quantity}</Text>
      </View>

      <FrequencyModal
        visible={isModalVisible}
        product={product}
        isSubmitting={isSubmitting}
        alreadyInCart={cartLabel !== null}
        onClose={() => setIsModalVisible(false)}
        onConfirm={handleConfirm}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 160,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 10,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardPressed: {
    opacity: 0.85,
  },
  imageWrapper: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  addButton: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#ffffff',
    borderWidth: 1.3,
    borderColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2563eb',
  },
  addButtonTextActive: {
    color: '#15803d',
  },
  name: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  priceRow: {
    marginTop: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 45,
  },
  price: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  quantityText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6b7280',
  },
});

export default ProductCard;
