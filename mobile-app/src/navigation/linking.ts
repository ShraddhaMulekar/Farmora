import type { LinkingOptions } from '@react-navigation/native';
import { ROUTES } from './routes';
import type { RootStackParamList } from './types';

// Maps eastapp://... links (see src/utils/deepLink.ts) to a screen + params,
// so tapping a shared link opens directly to that product/category instead of
// just launching the app to its default screen. Requires the app to already
// be installed -- see the note in deepLink.ts and AndroidManifest.xml.
const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['eastapp://'],
  config: {
    screens: {
      [ROUTES.PRODUCT_DETAILS]: 'product/:productId',
      [ROUTES.PRODUCTS]: 'products/:category?',
    },
  },
};

export default linking;
