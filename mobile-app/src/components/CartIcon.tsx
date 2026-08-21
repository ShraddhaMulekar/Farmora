import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCart } from '../hooks/useCart';
import { ROUTES } from '../navigation/routes';
import type { RootStackParamList } from '../navigation/types';

function CartIcon() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { count } = useCart();

  return (
    <Pressable
      onPress={() => navigation.navigate(ROUTES.CART)}
      hitSlop={8}
      style={styles.button}
    >
      <Text style={styles.icon}>🛒</Text>
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 20,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ffffff',
  },
});

export default CartIcon;
