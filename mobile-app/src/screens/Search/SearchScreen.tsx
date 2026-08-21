import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ProductCard from '../../components/ProductCard';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { getAllProducts } from '../../services/productService';
import type { Product } from '../../types/product';

function SearchScreen({ navigation }: RootScreenProps<'Search'>) {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [query, setQuery] = useState('');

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

  const categories = [...new Set(products.map(product => product.category))];

  const categoryIcons: Record<string, string> = {};
  products.forEach(product => {
    if (!categoryIcons[product.category]) {
      categoryIcons[product.category] = product.image;
    }
  });

  const normalizedQuery = query.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;
  const results = isSearching
    ? products.filter(product => product.name.toLowerCase().includes(normalizedQuery))
    : [];

  const handleProductPress = (product: Product) => {
    navigation.navigate(ROUTES.PRODUCT_DETAILS, { productId: product.productId });
  };

  const handleCategoryPress = (category: string) => {
    navigation.navigate(ROUTES.PRODUCTS, { category });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <View style={styles.searchBox}>
          <Text style={styles.searchBoxIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search for products"
            placeholderTextColor="#9ca3af"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            autoFocus
          />
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <Text style={[styles.message, styles.centerMessage]}>{error}</Text>
      ) : isSearching ? (
        <FlatList
          data={results}
          keyExtractor={item => item.productId}
          numColumns={2}
          contentContainerStyle={styles.resultsContent}
          columnWrapperStyle={styles.resultsRow}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={() => handleProductPress(item)}
              style={styles.resultCard}
            />
          )}
          ListEmptyComponent={
            <Text style={[styles.message, styles.centerMessage]}>No products found.</Text>
          }
        />
      ) : (
        <View style={styles.suggestions}>
          <Text style={styles.sectionTitle}>Popular searches</Text>
          <View style={styles.pillRow}>
            {categories.map(category => (
              <Pressable
                key={category}
                style={styles.pill}
                onPress={() => setQuery(category)}
              >
                <Text style={styles.pillText}>{category}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.sectionTitle}>Popular categories</Text>
          <FlatList
            data={categories}
            keyExtractor={category => category}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryRow}
            renderItem={({ item: category }) => (
              <Pressable style={styles.categoryItem} onPress={() => handleCategoryPress(category)}>
                <Image source={{ uri: categoryIcons[category] ?? '' }} style={styles.categoryImage} />
                <Text style={styles.categoryLabel}>{category}</Text>
              </Pressable>
            )}
          />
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
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 8,
  },
  backButton: {
    width: 32,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchBoxIcon: {
    fontSize: 15,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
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
  suggestions: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 24,
  },
  pill: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  categoryRow: {
    gap: 16,
    paddingBottom: 12,
  },
  categoryItem: {
    alignItems: 'center',
    width: 80,
  },
  categoryImage: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
  },
  categoryLabel: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
  },
  resultsContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    flexGrow: 1,
  },
  resultsRow: {
    gap: 12,
  },
  resultCard: {
    flex: 1,
    marginBottom: 24,
  },
});

export default SearchScreen;
