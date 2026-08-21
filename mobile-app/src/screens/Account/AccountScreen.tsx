import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BottomTabBar from '../../components/BottomTabBar';
import { useAuth } from '../../hooks/useAuth';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { deleteMyAccount, getMyProfile } from '../../services/userService';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;
const DELETE_TIMEOUT_MS = 15000;

function stripCountryCode(phoneNumber: string): string {
  return phoneNumber.startsWith('+91') ? phoneNumber.slice(3) : phoneNumber;
}

type MenuItem = {
  key: string;
  icon: string;
  label: string;
  onPress: () => void;
  destructive?: boolean;
};

function AccountScreen({ navigation }: RootScreenProps<'Account'>) {
  const { user, signOut } = useAuth();
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isDeleteVisible, setIsDeleteVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | undefined>();

  const loadProfile = useCallback(async () => {
    if (!user) {
      return;
    }
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        LOAD_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      const profile = await getMyProfile(idToken);
      setDisplayName(profile.display_name ?? user.displayName);
      setPhoneNumber(profile.phone_number ?? (user.phoneNumber ? stripCountryCode(user.phoneNumber) : null));
      setPhotoBase64(profile.photo_base64);
    } catch {
      // No profile yet, or a transient load error -- fall back to whatever
      // sign-up already captured, rather than the header's blank placeholders.
      setDisplayName(user.displayName);
      setPhoneNumber(user.phoneNumber ? stripCountryCode(user.phoneNumber) : null);
    } finally {
      setIsLoadingProfile(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, [loadProfile]),
  );

  const handleEditProfilePress = () => {
    navigation.navigate(ROUTES.EDIT_PROFILE);
  };

  const handleLogoutPress = async () => {
    await signOut();
    navigation.replace(ROUTES.LOGIN);
  };

  const handleConfirmDeleteAccount = async () => {
    if (!user || isDeleting) {
      return;
    }
    setIsDeleting(true);
    setDeleteError(undefined);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        DELETE_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      await withTimeout(
        deleteMyAccount(idToken),
        DELETE_TIMEOUT_MS,
        'Deleting your account is taking too long. Check your internet connection and try again.',
      );
      await signOut();
      navigation.replace(ROUTES.LOGIN);
    } catch (error) {
      setDeleteError((error as Error).message);
    } finally {
      setIsDeleting(false);
    }
  };

  const menuItems: MenuItem[] = [
    {
      key: 'profile',
      icon: '👤',
      label: 'Profile',
      onPress: handleEditProfilePress,
    },
    {
      key: 'address',
      icon: '📍',
      label: 'Address',
      onPress: () => navigation.navigate(ROUTES.ADDRESSES),
    },
    {
      key: 'orders',
      icon: '🧾',
      label: 'My Orders',
      onPress: () => navigation.navigate(ROUTES.ORDERS),
    },
    {
      key: 'cart',
      icon: '🛒',
      label: 'My Cart',
      onPress: () => navigation.navigate(ROUTES.CART),
    },
    {
      key: 'monthlyBill',
      icon: '📊',
      label: 'Monthly Bill',
      onPress: () => navigation.navigate(ROUTES.MONTHLY_BILL),
    },
    {
      key: 'contact',
      icon: '📞',
      label: 'Contact Us',
      onPress: () => navigation.navigate(ROUTES.CONTACT_US),
    },
    {
      key: 'faqs',
      icon: '❓',
      label: 'FAQs',
      onPress: () => navigation.navigate(ROUTES.FAQ),
    },
    {
      key: 'support',
      icon: '💬',
      label: 'App Chat and Ticket Tracking',
      onPress: () => navigation.navigate(ROUTES.SUPPORT),
    },
    {
      key: 'refer',
      icon: '🎁',
      label: 'Refer & Earn',
      onPress: () => navigation.navigate(ROUTES.REFER_AND_EARN),
    },
    {
      key: 'delete',
      icon: '🗑',
      label: 'Delete My Account',
      onPress: () => setIsDeleteVisible(true),
      destructive: true,
    },
    {
      key: 'logout',
      icon: '🚪',
      label: 'Logout',
      onPress: handleLogoutPress,
    },
  ];

  const name = displayName?.trim() || 'Guest';
  const hasPhoneNumber = Boolean(phoneNumber?.trim());

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={styles.heroHeader}>
          <View style={styles.heroTopRow}>
            <View style={styles.avatarCircle}>
              {photoBase64 ? (
                <Image source={{ uri: `data:image/jpeg;base64,${photoBase64}` }} style={styles.avatarImage} />
              ) : (
                <Text style={styles.avatarIcon}>👤</Text>
              )}
            </View>
            <View style={styles.heroInfo}>
              <Text style={styles.heroName}>{name}</Text>
              {isLoadingProfile ? (
                <ActivityIndicator size="small" color="#ffffff" style={styles.heroPhoneLoading} />
              ) : hasPhoneNumber ? (
                <Text style={styles.heroPhone}>{phoneNumber}</Text>
              ) : (
                <Pressable onPress={handleEditProfilePress} hitSlop={4}>
                  <Text style={styles.heroPhoneRequired}>Mobile Number Required</Text>
                </Pressable>
              )}
            </View>
            {/* <Pressable onPress={handleEditProfilePress} hitSlop={8}>
              <Text style={styles.editProfileLink}>EDIT{'\n'}PROFILE</Text>
            </Pressable> */}
          </View>
        </View>

        <View style={styles.menuList}>
          {menuItems.map(item => (
            <Pressable key={item.key} style={styles.menuRow} onPress={item.onPress}>
              <Text style={styles.menuIcon}>{item.icon}</Text>
              <Text style={[styles.menuLabel, item.destructive && styles.menuLabelDestructive]}>
                {item.label}
              </Text>
              <Text style={styles.menuChevron}>›</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Modal visible={isDeleteVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete My Account</Text>
            <Text style={styles.modalMessage}>
              This permanently deletes your profile, saved addresses, cart, and subscriptions. This
              cannot be undone.
            </Text>
            {deleteError ? <Text style={styles.modalErrorText}>{deleteError}</Text> : null}
            <View style={styles.modalActionsRow}>
              <Pressable onPress={() => setIsDeleteVisible(false)} hitSlop={8} disabled={isDeleting}>
                <Text style={styles.modalCancelText}>Keep My Account</Text>
              </Pressable>
              <Pressable onPress={handleConfirmDeleteAccount} hitSlop={8} disabled={isDeleting}>
                <Text style={styles.modalDeleteText}>
                  {isDeleting ? 'Deleting...' : 'Delete Account'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <BottomTabBar activeTab="Account" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  heroHeader: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 50,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarIcon: {
    fontSize: 26,
  },
  heroInfo: {
    flex: 1,
    marginLeft: 14,
  },
  heroName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
  },
  heroPhone: {
    marginTop: 4,
    fontSize: 14,
    color: '#e0e7ff',
  },
  heroPhoneLoading: {
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  heroPhoneRequired: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '700',
    color: '#fef08a',
    textDecorationLine: 'underline',
  },
  editProfileLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'right',
    lineHeight: 16,
  },
  menuList: {
    paddingHorizontal: 20,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  menuIcon: {
    fontSize: 18,
    width: 32,
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    color: '#111827',
  },
  menuLabelDestructive: {
    color: '#dc2626',
  },
  menuChevron: {
    fontSize: 20,
    color: '#9ca3af',
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    paddingHorizontal: 32,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
  },
  modalMessage: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
  },
  modalErrorText: {
    marginTop: 10,
    fontSize: 13,
    color: '#dc2626',
  },
  modalActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 24,
    marginTop: 20,
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#16a34a',
  },
  modalDeleteText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#dc2626',
  },
});

export default AccountScreen;
