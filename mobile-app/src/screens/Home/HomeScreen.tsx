import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import AppTextInput from '../../components/AppTextInput';
import BottomTabBar from '../../components/BottomTabBar';
import PaginationDots from '../../components/PaginationDots';
import ProductCard from '../../components/ProductCard';
import { useAuth } from '../../hooks/useAuth';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { getAddresses } from '../../services/addressService';
import type { SavedAddress } from '../../services/addressService';
import { getHomeData } from '../../services/homeService';
import { getAllProducts } from '../../services/productService';
import { getMyProfile } from '../../services/userService';
import type { HomeData } from '../../types/home';
import type { Product } from '../../types/product';

const ALL_CATEGORY = 'All';

function HomeScreen({ navigation }: RootScreenProps<'Home'>) {
  const { width } = useWindowDimensions();
  const bannerCardWidth = width - 48;
  const { user, signOut } = useAuth();
  const [homeData, setHomeData] = useState<HomeData | null>(null);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORY);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const [greetingName, setGreetingName] = useState<string | undefined>(user?.displayName ?? undefined);
  const [primaryAddress, setPrimaryAddress] = useState<SavedAddress | undefined>();
  const [isAddressLoading, setIsAddressLoading] = useState(true);

  const loadHomeData = useCallback(async () => {
    setIsLoading(true);
    setError(undefined);
    try {
      const [home, products] = await Promise.all([getHomeData(), getAllProducts()]);
      setHomeData(home);
      setAllProducts(products);
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHomeData();
  }, [loadHomeData]);

  useFocusEffect(
    useCallback(() => {
      if (!user) {
        return;
      }
      let cancelled = false;

      (async () => {
        setIsAddressLoading(true);
        try {
          const idToken = await user.getIdToken();
          const [profile, addresses] = await Promise.all([
            getMyProfile(idToken).catch(() => null),
            getAddresses(idToken).catch(() => []),
          ]);
          if (cancelled) {
            return;
          }
          if (profile?.display_name) {
            setGreetingName(profile.display_name);
          }
          setPrimaryAddress(addresses[0]);
        } finally {
          if (!cancelled) {
            setIsAddressLoading(false);
          }
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [user]),
  );

  const handleLogoutPress = async () => {
    await signOut();
    navigation.replace(ROUTES.LOGIN);
  };

  const handleAddAddressPress = () => {
    navigation.navigate(ROUTES.ADDRESS, { mode: 'manage' });
  };

  const handleAddressBarPress = () => {
    if (primaryAddress) {
      navigation.navigate(ROUTES.ADDRESSES);
    } else {
      handleAddAddressPress();
    }
  };

  const handleProductPress = (product: Product) => {
    navigation.navigate(ROUTES.PRODUCT_DETAILS, { productId: product.productId });
  };

  const handleSeeAllPress = () => {
    navigation.navigate(ROUTES.PRODUCTS);
  };

  const handleBannerScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const index = Math.round(event.nativeEvent.contentOffset.x / bannerCardWidth);
      setActiveBannerIndex(index);
    },
    [bannerCardWidth],
  );

  const categories = homeData?.categories ?? [];

  const categoryIcons: Record<string, string> = {};
  allProducts.forEach(product => {
    if (!categoryIcons[product.category]) {
      categoryIcons[product.category] = product.image;
    }
  });

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const categoryFilteredProducts =
    !homeData || selectedCategory === ALL_CATEGORY
      ? homeData?.featuredProducts ?? []
      : homeData.featuredProducts.filter(product => product.category === selectedCategory);

  const displayedProducts = isSearching
    ? allProducts.filter(product => product.name.toLowerCase().includes(normalizedQuery))
    : categoryFilteredProducts;

  const emptyMessage = isSearching
    ? 'No products found.'
    : selectedCategory === ALL_CATEGORY
      ? 'No featured products available.'
      : `No ${selectedCategory.toLowerCase()} products available.`;

  const resolvedGreetingName = greetingName ?? (user?.email ? user.email.split('@')[0] : 'there');
  const partialAddress = primaryAddress
    ? [primaryAddress.apartment, primaryAddress.street].filter(Boolean).join(', ') ||
      primaryAddress.formattedAddress
    : undefined;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.greeting}>Hi, {resolvedGreetingName}</Text>
        {/* <AppButton title="Log out" onPress={handleLogoutPress} variant="text" /> */}

        {isAddressLoading ? null : partialAddress ? (
          <Pressable onPress={handleAddressBarPress} style={styles.addressRow} hitSlop={4}>
            <Text style={styles.addressIcon}>📍</Text>
            <Text style={styles.addressText} numberOfLines={1}>
              {partialAddress}
            </Text>
            <Text style={styles.addressChevron}>›</Text>
          </Pressable>
        ) : (
          <Pressable onPress={handleAddAddressPress} style={styles.addAddressRow} hitSlop={4}>
            <Text style={styles.addAddressIcon}>📍</Text>
            <Text style={styles.addAddressText}>Add a delivery address</Text>
            <Text style={styles.addAddressRequired}>Required</Text>
          </Pressable>
        )}
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <View style={[styles.centerMessage, styles.errorContainer]}>
          <Text style={styles.errorText}>{error}</Text>
          <View style={styles.retryButtonRow}>
            <AppButton title="Try Again" onPress={loadHomeData} variant="outline" />
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.section, styles.sidePadding]}>
            <AppTextInput
              label="Search"
              placeholder="Search all products"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>

          <View style={[styles.section, styles.sidePadding]}>
            {homeData && homeData.banners.length > 0 ? (
              <>
                <FlatList
                  data={homeData.banners}
                  keyExtractor={(_, index) => `banner-${index}`}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onScroll={handleBannerScroll}
                  scrollEventThrottle={16}
                  renderItem={({ item }) => (
                    <View style={[styles.bannerCard, { width: bannerCardWidth }]}>
                      <Image
                        source={{ uri: item.image ?? '' }}
                        style={styles.bannerImage}
                        resizeMode="cover"
                      />
                      {item.title ? (
                        <View style={styles.bannerTitleChip}>
                          <Text style={styles.bannerTitleText}>{item.title}</Text>
                        </View>
                      ) : null}
                      <View style={styles.bannerFooter}>
                        <Text style={styles.bannerFooterText}>{item.title ?? 'Discover more'}</Text>
                        <Text style={styles.bannerFooterArrow}>→</Text>
                      </View>
                    </View>
                  )}
                />
                <PaginationDots total={homeData.banners.length} activeIndex={activeBannerIndex} />
              </>
            ) : (
              <Text style={styles.message}>No banners available.</Text>
            )}
          </View>

          {isSearching ? (
            <View style={[styles.section, styles.sidePadding]}>
              <Text style={styles.sectionTitle}>{`Search Results for "${searchQuery.trim()}"`}</Text>
              {displayedProducts.length === 0 ? (
                <Text style={styles.message}>{emptyMessage}</Text>
              ) : (
                <FlatList
                  data={displayedProducts}
                  keyExtractor={item => item.productId}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.productListContent}
                  renderItem={({ item }) => (
                    <ProductCard
                      product={item}
                      onPress={() => handleProductPress(item)}
                      style={styles.productCard}
                    />
                  )}
                />
              )}
            </View>
          ) : (
            <View style={[styles.section, styles.sidePadding]}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>All Categories</Text>
                <Pressable onPress={handleSeeAllPress} hitSlop={8}>
                  <Text style={styles.seeAllLink}>See All →</Text>
                </Pressable>
              </View>

              <FlatList
                data={categories}
                keyExtractor={category => category}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoryIconRow}
                renderItem={({ item: category }) => (
                  <Pressable
                    onPress={() => setSelectedCategory(category)}
                    style={styles.categoryIconItem}
                  >
                    <View
                      style={[
                        styles.categoryCircle,
                        selectedCategory === category && styles.categoryCircleActive,
                      ]}
                    >
                      <Image
                        source={{ uri: categoryIcons[category] ?? '' }}
                        style={styles.categoryCircleImage}
                      />
                    </View>
                    <Text
                      style={[
                        styles.categoryIconLabel,
                        selectedCategory === category && styles.categoryIconLabelActive,
                      ]}
                    >
                      {category}
                    </Text>
                  </Pressable>
                )}
              />

              {displayedProducts.length === 0 ? (
                <Text style={styles.message}>{emptyMessage}</Text>
              ) : (
                <FlatList
                  data={displayedProducts}
                  keyExtractor={item => item.productId}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.productListContent}
                  renderItem={({ item }) => (
                    <ProductCard
                      product={item}
                      onPress={() => handleProductPress(item)}
                      style={styles.productCard}
                    />
                  )}
                />
              )}
            </View>
          )}

          <View style={[styles.section, styles.sidePadding]}>
            <Text style={styles.sectionTitle}>Offers</Text>
            {!homeData || homeData.offers.length === 0 ? (
              <Text style={styles.message}>No offers available.</Text>
            ) : (
              <FlatList
                data={homeData.offers}
                keyExtractor={(_, index) => `offer-${index}`}
                horizontal
                showsHorizontalScrollIndicator={false}
                renderItem={({ item }) => (
                  <View style={styles.offerCard}>
                    <Text style={styles.offerTitle}>{item.title ?? 'Offer'}</Text>
                    {item.description ? (
                      <Text style={styles.offerDescription}>{item.description}</Text>
                    ) : null}
                  </View>
                )}
              />
            )}
          </View>
        </ScrollView>
      )}

      <BottomTabBar activeTab="Home" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 8,
  },
  greeting: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  addressIcon: {
    fontSize: 13,
    marginRight: 4,
  },
  addressText: {
    flex: 1,
    fontSize: 13,
    color: '#6b7280',
  },
  addressChevron: {
    fontSize: 16,
    color: '#9ca3af',
    marginLeft: 4,
  },
  addAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fca5a5',
    backgroundColor: '#fef2f2',
  },
  addAddressIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  addAddressText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#b91c1c',
  },
  addAddressRequired: {
    fontSize: 11,
    fontWeight: '700',
    color: '#b91c1c',
    textTransform: 'uppercase',
  },
  sidePadding: {
    paddingHorizontal: 24,
  },
  content: {
    paddingBottom: 32,
  },
  section: {
    marginTop: 20,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  seeAllLink: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563eb',
  },
  centerMessage: {
    marginTop: 40,
  },
  errorContainer: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  retryButtonRow: {
    marginTop: 16,
    minWidth: 160,
  },
  message: {
    fontSize: 14,
    color: '#666',
  },
  errorText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  bannerCard: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  },
  bannerImage: {
    width: '100%',
    height: 200,
  },
  bannerTitleChip: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bannerTitleText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  bannerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#dbeafe',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bannerFooterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e3a8a',
  },
  bannerFooterArrow: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e3a8a',
  },
  categoryIconRow: {
    gap: 20,
    paddingBottom: 4,
  },
  categoryIconItem: {
    alignItems: 'center',
    width: 72,
  },
  categoryCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 2,
    backgroundColor: '#f3f4f6',
  },
  categoryCircleActive: {
    borderColor: '#2563eb',
  },
  categoryCircleImage: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
  },
  categoryIconLabel: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    textAlign: 'center',
  },
  categoryIconLabelActive: {
    color: '#2563eb',
  },
  productListContent: {
    marginTop: 20,
    paddingBottom: 8,
    gap: 16,
  },
  productCard: {
    width: 140,
  },
  offerCard: {
    width: 200,
    marginRight: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#f9fafb',
  },
  offerTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  offerDescription: {
    marginTop: 4,
    fontSize: 13,
    color: '#666',
  },
});

export default HomeScreen;
