import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CalendarIcon from './CalendarIcon';
import { ROUTES } from '../navigation/routes';
import type { RootStackParamList } from '../navigation/types';

export type BottomTabKey = 'Home' | 'Subscriptions' | 'Wallet' | 'Orders' | 'Account';

type TabConfig = {
  key: BottomTabKey;
  label: string;
  icon?: string;
  route: keyof RootStackParamList;
};

const TABS: TabConfig[] = [
  { key: 'Home', label: 'Home', icon: '🏠', route: ROUTES.HOME },
  { key: 'Subscriptions', label: 'Subscriptions', route: ROUTES.SUBSCRIPTIONS },
  { key: 'Wallet', label: 'Wallet', icon: '💳', route: ROUTES.WALLET },
  { key: 'Orders', label: 'Orders', icon: '📋', route: ROUTES.ORDERS },
  { key: 'Account', label: 'Account', icon: '👤', route: ROUTES.ACCOUNT },
];

type BottomTabBarProps = {
  activeTab: BottomTabKey;
};

function BottomTabBar({ activeTab }: BottomTabBarProps) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const handleTabPress = (tab: TabConfig) => {
    if (tab.key === activeTab) {
      return;
    }
    navigation.navigate(tab.route);
  };

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <View style={styles.container}>
        {TABS.map(tab => {
          const isActive = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              style={styles.tab}
              onPress={() => handleTabPress(tab)}
              hitSlop={4}
            >
              {tab.key === 'Subscriptions' ? (
                <View style={styles.calendarIconWrap}>
                  <CalendarIcon size={20} active={isActive} />
                </View>
              ) : (
                <Text style={[styles.icon, isActive && styles.iconActive]}>{tab.icon}</Text>
              )}
              <Text style={[styles.label, isActive && styles.labelActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  container: {
    flexDirection: 'row',
    paddingTop: 8,
    paddingBottom: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  icon: {
    fontSize: 20,
    opacity: 0.5,
  },
  calendarIconWrap: {
    height: 20,
    justifyContent: 'center',
  },
  iconActive: {
    opacity: 1,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6b7280',
  },
  labelActive: {
    color: '#2563eb',
  },
});

export default BottomTabBar;
