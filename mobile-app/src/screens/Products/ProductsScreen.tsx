import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CartIcon from '../../components/CartIcon';
import ShareIcon from '../../components/ShareIcon';
import ProductCard from '../../components/ProductCard';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { getAllProducts } from '../../services/productService';
import type { Product } from '../../types/product';

const ALL_CATEGORY = 'All';

function ProductsScreen({ route, navigation }: RootScreenProps<'Products'>) {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [selectedCategory, setSelectedCategory] = useState(route.params?.category ?? ALL_CATEGORY);
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const loadProducts = async () => {
      try {
        const data = await getAllProducts();
        setProducts(data);
      } catch (loadError) {
        setError((loadError as Error).message);
      } finally {
        setIsLoading(false);
      }
    };

    loadProducts();
  }, []);

  const handleProductPress = (product: Product) => {
    navigation.navigate(ROUTES.PRODUCT_DETAILS, { productId: product.productId });
  };

  const handleSearchIconPress = () => {
    setIsSearchVisible(current => !current);
    setSearchQuery('');
  };

  const categories = [ALL_CATEGORY, ...new Set(products.map(product => product.category))];

  const categoryIcons: Record<string, string> = {};
  products.forEach(product => {
    if (!categoryIcons[product.category]) {
      categoryIcons[product.category] = product.image;
    }
  });

  const categoryFilteredProducts =
    selectedCategory === ALL_CATEGORY
      ? products
      : products.filter(product => product.category === selectedCategory);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProducts = normalizedQuery
    ? categoryFilteredProducts.filter(product => product.name.toLowerCase().includes(normalizedQuery))
    : categoryFilteredProducts;

  const heading = selectedCategory === ALL_CATEGORY ? 'All Products' : `${selectedCategory} Products`;

  const handleSharePress = async () => {
    try {
      await Share.share({ message: `Check out ${heading} on 85 East!` });
    } catch (shareError) {
      Alert.alert('Could not share', (shareError as Error).message);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.headerIconButton}>
          <Text style={styles.headerIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>All Categories</Text>
        <View style={styles.headerRightGroup}>
          <Pressable onPress={handleSearchIconPress} hitSlop={8} style={styles.headerIconButton}>
            <Text style={styles.headerIconSearch}>🔍</Text>
          </Pressable>
          <CartIcon />
        </View>
      </View>

      {isSearchVisible ? (
        <View style={styles.searchBox}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search products"
            placeholderTextColor="#9ca3af"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            autoFocus
          />
        </View>
      ) : null}

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <Text style={[styles.message, styles.centerMessage]}>{error}</Text>
      ) : (
        <View style={styles.body}>
          <FlatList
            style={styles.sidebar}
            data={categories}
            keyExtractor={category => category}
            renderItem={({ item: category }) => (
              <Pressable
                onPress={() => setSelectedCategory(category)}
                style={[
                  styles.categoryItem,
                  selectedCategory === category && styles.categoryItemActive,
                ]}
              >
                <View
                  style={[
                    styles.categoryCircle,
                    selectedCategory === category && styles.categoryCircleActive,
                  ]}
                >
                  {category === ALL_CATEGORY ? (
                    <Text style={styles.categoryCircleAllText}>All</Text>
                  ) : (
                    <Image
                      source={{ uri: categoryIcons[category] ?? '' }}
                      style={styles.categoryCircleImage}
                    />
                  )}
                </View>
                <Text
                  style={[
                    styles.categoryText,
                    selectedCategory === category && styles.categoryTextActive,
                  ]}
                >
                  {category}
                </Text>
              </Pressable>
            )}
          />

          <View style={styles.productPane}>
            <View style={styles.productPaneHeaderRow}>
              <Text style={styles.productPaneTitle}>{heading}</Text>
              <Pressable style={styles.shareButton} onPress={handleSharePress} hitSlop={8}>
                <ShareIcon size={16} color="#2563eb" />
              </Pressable>
            </View>
            <FlatList
              data={filteredProducts}
              keyExtractor={item => item.productId}
              numColumns={2}
              contentContainerStyle={styles.productListContent}
              columnWrapperStyle={styles.productRow}
              renderItem={({ item }) => (
                <ProductCard
                  product={item}
                  onPress={() => handleProductPress(item)}
                  style={styles.productCard}
                />
              )}
              ListEmptyComponent={
                <Text style={[styles.message, styles.centerMessage]}>
                  No products found.
                </Text>
              }
            />
          </View>
        </View>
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
  headerIcon: {
    fontSize: 25,
    fontWeight: '700',
    color: '#111827',
  },
  headerIconSearch:{
    fontSize: 20,
    color: '#111827'
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  searchBox: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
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
  body: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 96,
    borderRightWidth: 1,
    borderRightColor: '#e5e7eb',
  },
  categoryItem: {
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRightWidth: 3,
    borderRightColor: 'transparent',
  },
  categoryItemActive: {
    borderRightColor: '#2563eb',
  },
  categoryCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryCircleActive: {
    borderColor: '#2563eb',
  },
  categoryCircleImage: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
  },
  categoryCircleAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111827',
  },
  categoryText: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    textAlign: 'center',
  },
  categoryTextActive: {
    color: '#2563eb',
  },
  productPane: {
    paddingTop: 16,
    paddingHorizontal: 12,
    width: '80%',
  },
  productPaneHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  productPaneTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2563eb',
  },
  shareButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productListContent: {
    paddingBottom: 24,
    flexGrow: 1,
  },
  productRow: {
    gap: 12,
  },
  productCard: {
    width: '48%',
    borderRadius: 10,
    marginBottom: 24,
  },
});

export default ProductsScreen;
