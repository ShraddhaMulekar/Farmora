import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import AppButton from './AppButton';
import FrequencySelector, { createDefaultFrequencySelection } from './FrequencySelector';
import type { FrequencySelectionValue } from './FrequencySelector';
import type { Product } from '../types/product';

type FrequencyModalProps = {
  visible: boolean;
  product: Product;
  isSubmitting: boolean;
  alreadyInCart: boolean;
  onClose: () => void;
  onConfirm: (selection: FrequencySelectionValue) => void;
};

function FrequencyModal({
  visible,
  product,
  isSubmitting,
  alreadyInCart,
  onClose,
  onConfirm,
}: FrequencyModalProps) {
  const [selection, setSelection] = useState<FrequencySelectionValue>(createDefaultFrequencySelection());

  useEffect(() => {
    if (visible) {
      setSelection(createDefaultFrequencySelection());
    }
  }, [visible]);

  const buttonLabel = alreadyInCart
    ? isSubmitting
      ? 'Updating...'
      : 'Update Cart'
    : isSubmitting
      ? 'Adding...'
      : 'Add to Cart';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          {alreadyInCart ? (
            <View style={styles.inCartBadge}>
              <Text style={styles.inCartBadgeText}>Item in Cart</Text>
            </View>
          ) : null}

          <View style={styles.productRow}>
            <Image source={{ uri: product.image }} style={styles.productImage} />
            <View style={styles.productInfo}>
              <Text style={styles.productName} numberOfLines={2}>
                {product.name}
              </Text>
              <Text style={styles.productMeta}>{product.quantity}</Text>
              <Text style={styles.productPrice}>₹{product.price}</Text>
            </View>
          </View>

          <FrequencySelector value={selection} onChange={setSelection} />

          <AppButton title={buttonLabel} onPress={() => onConfirm(selection)} disabled={isSubmitting} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
  },
  inCartBadge: {
    alignSelf: 'flex-end',
    backgroundColor: '#dcfce7',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  inCartBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#15803d',
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  productImage: {
    width: 64,
    height: 64,
    borderRadius: 10,
    backgroundColor: '#f3f4f6',
  },
  productInfo: {
    marginLeft: 14,
    flex: 1,
  },
  productName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  productMeta: {
    marginTop: 2,
    fontSize: 13,
    color: '#6b7280',
  },
  productPrice: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
});

export default FrequencyModal;
