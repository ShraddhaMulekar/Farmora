import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ROUTES } from './routes';
import type { SavedAddress } from '../services/addressService';

export type RootStackParamList = {
  [ROUTES.SPLASH]: undefined;
  [ROUTES.ONBOARDING]: undefined;
  [ROUTES.LOGIN]: undefined;
  [ROUTES.SIGN_UP]: undefined;
  [ROUTES.FORGOT_PASSWORD]: undefined;
  [ROUTES.PHONE_NUMBER]: { mode?: 'link' } | undefined;
  [ROUTES.OTP_VERIFICATION]: { phoneNumber: string; mode?: 'link' };
  [ROUTES.HOME]: undefined;
  [ROUTES.PRODUCT_DETAILS]: { productId: string };
  [ROUTES.PRODUCTS]: { category?: string } | undefined;
  [ROUTES.SEARCH]: undefined;
  [ROUTES.CART]: undefined;
  [ROUTES.ADDRESS]: { mode?: 'checkout' | 'manage'; editAddress?: SavedAddress } | undefined;
  [ROUTES.SUBSCRIPTIONS]: undefined;
  [ROUTES.WALLET]: { checkoutAddressId?: string } | undefined;
  [ROUTES.ORDERS]: undefined;
  [ROUTES.ACCOUNT]: undefined;
  [ROUTES.EDIT_PROFILE]: undefined;
  [ROUTES.ADDRESSES]: undefined;
  [ROUTES.CONTACT_US]: undefined;
  [ROUTES.FAQ]: undefined;
  [ROUTES.SUPPORT]: undefined;
  [ROUTES.REFER_AND_EARN]: undefined;
  [ROUTES.MONTHLY_BILL]: undefined;
};

export type RootScreenProps<RouteName extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, RouteName>;

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
