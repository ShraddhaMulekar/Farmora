import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import { useAuth } from '../../hooks/useAuth';
import type { RootScreenProps } from '../../navigation/types';
import { getMyProfile } from '../../services/userService';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;

function ReferAndEarnScreen({ navigation }: RootScreenProps<'ReferAndEarn'>) {
  const { user } = useAuth();
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadReferralCode = async () => {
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
        setReferralCode(profile.referral_code);
      } catch {
        // Leave referralCode null -- the share button below covers this case.
      } finally {
        setIsLoading(false);
      }
    };

    loadReferralCode();
  }, [user]);

  const handleSharePress = async () => {
    if (!referralCode) {
      return;
    }
    try {
      await Share.share({
        message: `Join 85 East and get fresh groceries delivered! Use my referral code ${referralCode} when you sign up.`,
      });
    } catch (shareError) {
      Alert.alert('Could not share', (shareError as Error).message);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.headerIconButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Refer & Earn</Text>
        <View style={styles.headerIconButton} />
      </View>

      <View style={styles.content}>
        <Text style={styles.heading}>Invite friends, share fresh</Text>
        <Text style={styles.subheading}>
          Share your referral code with friends and family. Once your referral rewards program is live,
          you'll both be credited automatically when they place their first order.
        </Text>

        {isLoading ? (
          <ActivityIndicator style={styles.codeLoading} />
        ) : referralCode ? (
          <View style={styles.codeBox}>
            <Text style={styles.codeLabel}>Your referral code</Text>
            <Text style={styles.codeValue}>{referralCode}</Text>
          </View>
        ) : (
          <Text style={styles.message}>Could not load your referral code right now.</Text>
        )}

        <View style={styles.shareButtonRow}>
          <AppButton title="Share Referral Code" onPress={handleSharePress} disabled={!referralCode} />
        </View>
      </View>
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
  backIcon: {
    fontSize: 26,
    fontWeight: '700',
    color: '#111827',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  subheading: {
    fontSize: 14,
    color: '#6b7280',
    lineHeight: 20,
    marginBottom: 24,
  },
  codeLoading: {
    marginBottom: 24,
  },
  codeBox: {
    borderWidth: 1,
    borderColor: '#2563eb',
    borderStyle: 'dashed',
    borderRadius: 14,
    paddingVertical: 20,
    alignItems: 'center',
    marginBottom: 24,
  },
  codeLabel: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 6,
  },
  codeValue: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#2563eb',
  },
  message: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
  },
  shareButtonRow: {
    marginTop: 4,
  },
});

export default ReferAndEarnScreen;
