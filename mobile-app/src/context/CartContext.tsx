import { createContext, ReactNode, useCallback, useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { getCart } from '../services/cartService';
import { withTimeout } from '../utils/withTimeout';

const CART_TIMEOUT_MS = 15000;

export type CartContextValue = {
  count: number;
  isLoading: boolean;
  refreshCart: () => Promise<void>;
  incrementCount: (amount: number) => void;
};

export const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [count, setCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const refreshCart = useCallback(async () => {
    if (!user) {
      setCount(0);
      return;
    }

    setIsLoading(true);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        CART_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      const cart = await withTimeout(
        getCart(idToken),
        CART_TIMEOUT_MS,
        'Could not load your cart in time.',
      );
      const total = cart.items.reduce((sum, item) => sum + item.quantity, 0);
      setCount(total);
    } catch {
      // The badge is a convenience, not a source of truth for checkout -- keep the
      // last known count rather than surfacing an error for a background refresh.
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  const incrementCount = useCallback((amount: number) => {
    setCount(current => current + amount);
  }, []);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  return (
    <CartContext.Provider value={{ count, isLoading, refreshCart, incrementCount }}>
      {children}
    </CartContext.Provider>
  );
}
