import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AccountScreen from '../screens/Account/AccountScreen';
import AddressesScreen from '../screens/Account/AddressesScreen';
import AddressScreen from '../screens/Address/AddressScreen';
import CartScreen from '../screens/Cart/CartScreen';
import ContactUsScreen from '../screens/Account/ContactUsScreen';
import EditProfileScreen from '../screens/Account/EditProfileScreen';
import FAQScreen from '../screens/Account/FAQScreen';
import ForgotPasswordScreen from '../screens/ForgotPassword/ForgotPasswordScreen';
import HomeScreen from '../screens/Home/HomeScreen';
import LoginScreen from '../screens/Login/LoginScreen';
import MonthlyBillScreen from '../screens/Account/MonthlyBillScreen';
import OnboardingScreen from '../screens/Onboarding/OnboardingScreen';
import OrdersScreen from '../screens/Orders/OrdersScreen';
import OtpVerificationScreen from '../screens/OtpVerification/OtpVerificationScreen';
import PhoneNumberScreen from '../screens/PhoneNumber/PhoneNumberScreen';
import ProductDetailsScreen from '../screens/ProductDetails/ProductDetailsScreen';
import ProductsScreen from '../screens/Products/ProductsScreen';
import ReferAndEarnScreen from '../screens/Account/ReferAndEarnScreen';
import SearchScreen from '../screens/Search/SearchScreen';
import SignUpScreen from '../screens/SignUp/SignUpScreen';
import SplashScreen from '../screens/Splash/SplashScreen';
import SubscriptionsScreen from '../screens/Subscriptions/SubscriptionsScreen';
import SupportScreen from '../screens/Account/SupportScreen';
import WalletScreen from '../screens/Wallet/WalletScreen';
import { ROUTES } from './routes';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

function RootNavigator() {
  return (
    <Stack.Navigator
      initialRouteName={ROUTES.SPLASH}
      screenOptions={{ headerShown: false }}
    >
      <Stack.Screen name={ROUTES.SPLASH} component={SplashScreen} />
      <Stack.Screen name={ROUTES.ONBOARDING} component={OnboardingScreen} />
      <Stack.Screen name={ROUTES.LOGIN} component={LoginScreen} />
      <Stack.Screen name={ROUTES.SIGN_UP} component={SignUpScreen} />
      <Stack.Screen name={ROUTES.FORGOT_PASSWORD} component={ForgotPasswordScreen} />
      <Stack.Screen name={ROUTES.PHONE_NUMBER} component={PhoneNumberScreen} />
      <Stack.Screen name={ROUTES.OTP_VERIFICATION} component={OtpVerificationScreen} />
      <Stack.Screen name={ROUTES.HOME} component={HomeScreen} />
      <Stack.Screen name={ROUTES.PRODUCT_DETAILS} component={ProductDetailsScreen} />
      <Stack.Screen name={ROUTES.PRODUCTS} component={ProductsScreen} />
      <Stack.Screen name={ROUTES.SEARCH} component={SearchScreen} />
      <Stack.Screen name={ROUTES.CART} component={CartScreen} />
      <Stack.Screen name={ROUTES.ADDRESS} component={AddressScreen} />
      <Stack.Screen name={ROUTES.SUBSCRIPTIONS} component={SubscriptionsScreen} />
      <Stack.Screen name={ROUTES.WALLET} component={WalletScreen} />
      <Stack.Screen name={ROUTES.ORDERS} component={OrdersScreen} />
      <Stack.Screen name={ROUTES.ACCOUNT} component={AccountScreen} />
      <Stack.Screen name={ROUTES.EDIT_PROFILE} component={EditProfileScreen} />
      <Stack.Screen name={ROUTES.ADDRESSES} component={AddressesScreen} />
      <Stack.Screen name={ROUTES.CONTACT_US} component={ContactUsScreen} />
      <Stack.Screen name={ROUTES.FAQ} component={FAQScreen} />
      <Stack.Screen name={ROUTES.SUPPORT} component={SupportScreen} />
      <Stack.Screen name={ROUTES.REFER_AND_EARN} component={ReferAndEarnScreen} />
      <Stack.Screen name={ROUTES.MONTHLY_BILL} component={MonthlyBillScreen} />
    </Stack.Navigator>
  );
}

export default RootNavigator;
