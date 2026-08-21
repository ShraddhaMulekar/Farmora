import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import CartIcon from '../../components/CartIcon';
import FrequencySelector, {
  computeSubmittedQuantity,
  createDefaultFrequencySelection,
  formatDeliveryDateForApi,
} from '../../components/FrequencySelector';
import type { FrequencySelectionValue } from '../../components/FrequencySelector';
import ShareIcon from '../../components/ShareIcon';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import type { RootScreenProps } from '../../navigation/types';
import { addToCart } from '../../services/cartService';
import { getProductById } from '../../services/productService';
import type { Product } from '../../types/product';
import { buildProductShareLink } from '../../utils/deepLink';
import { withTimeout } from '../../utils/withTimeout';

const STEP_TIMEOUT_MS = 15000;

function ProductDetailsScreen({ route, navigation }: RootScreenProps<'ProductDetails'>) {
  const { productId } = route.params;
  const { user } = useAuth();
  const { incrementCount } = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [cartMessage, setCartMessage] = useState<string | undefined>();
  const [selection, setSelection] = useState<FrequencySelectionValue>(createDefaultFrequencySelection());

  useEffect(() => {
    const loadProduct = async () => {
      try {
        const data = await getProductById(productId);
        setProduct(data);
      } catch (loadError) {
        setError((loadError as Error).message);
      } finally {
        setIsLoading(false);
      }
    };

    loadProduct();
  }, [productId]);

  const handleAddToCartPress = async () => {
    if (!product || !user || isAddingToCart) {
      return;
    }

    setIsAddingToCart(true);
    setCartMessage(undefined);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        STEP_TIMEOUT_MS,
        'Could not get your session token in time. Check your internet connection and try again.',
      );
      const quantity = computeSubmittedQuantity(selection);
      const deliveryDate = formatDeliveryDateForApi(selection.deliveryDate);
      const cart = await withTimeout(
        addToCart(idToken, product.productId, quantity, selection.frequency, deliveryDate, {
          customQuantities: selection.frequency === 'Custom' ? selection.customQuantities : undefined,
          intervalDays: selection.frequency === 'On Interval' ? selection.intervalDays : undefined,
        }),
        STEP_TIMEOUT_MS,
        'Adding to cart is taking too long. Check your internet connection and try again.',
      );
      const cartItem = cart.items.find(item => item.productId === product.productId);
      setCartMessage(`In your cart: ${cartItem?.quantity ?? quantity}`);
      incrementCount(quantity);
    } catch (addError) {
      setCartMessage((addError as Error).message);
    } finally {
      setIsAddingToCart(false);
    }
  };

  const handleSharePress = async () => {
    if (!product) {
      return;
    }
    try {
      await Share.share({
        message: `Check out ${product.name} on 85 East! ${buildProductShareLink(product.productId)}`,
      });
    } catch (shareError) {
      Alert.alert('Could not share', (shareError as Error).message);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.headerIconButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <View style={styles.headerRightGroup}>
          {product ? (
            <Pressable onPress={handleSharePress} hitSlop={8} style={styles.headerIconButton}>
              <ShareIcon />
            </Pressable>
          ) : null}
          <CartIcon />
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <Text style={[styles.message, styles.centerMessage]}>{error}</Text>
      ) : product ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Image source={{ uri: product.image }} style={styles.image} />
          <Text style={styles.name}>{product.name}</Text>
          <Text style={styles.meta}>
            {product.category} · {product.quantity}
          </Text>
          <Text style={styles.price}>₹{product.price}</Text>
          <Text style={styles.description}>{product.description}</Text>

          <View style={styles.frequencyBlock}>
            <FrequencySelector value={selection} onChange={setSelection} />
          </View>

          {cartMessage ? <Text style={styles.cartMessage}>{cartMessage}</Text> : null}

          <View style={styles.addToCartRow}>
            <AppButton
              title={isAddingToCart ? 'Adding...' : 'Add to Cart'}
              onPress={handleAddToCartPress}
              disabled={isAddingToCart}
            />
          </View>
        </ScrollView>
      ) : null}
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
    paddingBottom: 4,
  },
  headerIconButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backIcon: {
    fontSize: 26,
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
  content: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 32,
  },
  image: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
  },
  name: {
    marginTop: 20,
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  meta: {
    marginTop: 6,
    fontSize: 14,
    color: '#666',
  },
  price: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  description: {
    marginTop: 16,
    fontSize: 15,
    color: '#111827',
    lineHeight: 22,
  },
  frequencyBlock: {
    marginTop: 24,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  cartMessage: {
    marginTop: 4,
    marginBottom: 12,
    fontSize: 13,
    color: '#374151',
  },
  addToCartRow: {
    marginTop: 4,
  },
});

export default ProductDetailsScreen;
