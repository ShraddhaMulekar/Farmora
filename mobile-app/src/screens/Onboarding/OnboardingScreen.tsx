import { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import OnboardingSlide from '../../components/OnboardingSlide';
import PaginationDots from '../../components/PaginationDots';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { onboardingSlides } from './onboardingData';

function OnboardingScreen({ navigation }: RootScreenProps<'Onboarding'>) {
  const { width } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<FlatList>(null);
  const isLastSlide = activeIndex === onboardingSlides.length - 1;

  const goToLogin = useCallback(() => {
    navigation.replace(ROUTES.LOGIN);
  }, [navigation]);

  const handleNext = useCallback(() => {
    if (isLastSlide) {
      goToLogin();
      return;
    }
    listRef.current?.scrollToIndex({ index: activeIndex + 1 });
  }, [activeIndex, goToLogin, isLastSlide]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const index = Math.round(event.nativeEvent.contentOffset.x / width);
      setActiveIndex(index);
    },
    [width],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.skipRow}>
        <Pressable onPress={goToLogin} hitSlop={12}>
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={onboardingSlides}
        keyExtractor={slide => slide.id}
        renderItem={({ item }) => <OnboardingSlide slide={item} />}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={styles.list}
      />

      <PaginationDots total={onboardingSlides.length} activeIndex={activeIndex} />

      <View style={styles.footer}>
        <Pressable style={styles.primaryButton} onPress={handleNext}>
          <Text style={styles.primaryButtonText}>
            {isLastSlide ? 'Get Started' : 'Next'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  skipRow: {
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  skipText: {
    fontSize: 16,
    color: '#666',
  },
  list: {
    flex: 1,
  },
  footer: {
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  primaryButton: {
    backgroundColor: '#111827',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default OnboardingScreen;
