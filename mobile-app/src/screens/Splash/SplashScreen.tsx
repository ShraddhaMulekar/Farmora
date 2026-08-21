import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';

function SplashScreen({ navigation }: RootScreenProps<'Splash'>) {
  const { user, initializing } = useAuth();

  useEffect(() => {
    if (initializing) {
      return;
    }

    navigation.replace(user ? ROUTES.HOME : ROUTES.ONBOARDING);
  }, [initializing, user, navigation]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>85 East</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111827',
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: '#ffffff',
  },
});

export default SplashScreen;
