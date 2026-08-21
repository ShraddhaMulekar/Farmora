import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { RootScreenProps } from '../../navigation/types';

const SUPPORT_PHONE = '+91 90000 00000';
const SUPPORT_EMAIL = 'support@85east.in';

function ContactUsScreen({ navigation }: RootScreenProps<'ContactUs'>) {
  const handleCallPress = () => {
    Linking.openURL(`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`);
  };

  const handleEmailPress = () => {
    Linking.openURL(`mailto:${SUPPORT_EMAIL}`);
  };

  const handleWhatsAppPress = () => {
    Linking.openURL(`https://wa.me/${SUPPORT_PHONE.replace(/[\s+]/g, '')}`);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.headerIconButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Contact Us</Text>
        <View style={styles.headerIconButton} />
      </View>

      <View style={styles.content}>
        <Text style={styles.intro}>We're happy to help. Reach us any of these ways:</Text>

        <Pressable style={styles.row} onPress={handleCallPress}>
          <Text style={styles.rowIcon}>📞</Text>
          <View style={styles.rowInfo}>
            <Text style={styles.rowLabel}>Call Us</Text>
            <Text style={styles.rowValue}>{SUPPORT_PHONE}</Text>
          </View>
        </Pressable>

        <Pressable style={styles.row} onPress={handleWhatsAppPress}>
          <Text style={styles.rowIcon}>💬</Text>
          <View style={styles.rowInfo}>
            <Text style={styles.rowLabel}>WhatsApp</Text>
            <Text style={styles.rowValue}>{SUPPORT_PHONE}</Text>
          </View>
        </Pressable>

        <Pressable style={styles.row} onPress={handleEmailPress}>
          <Text style={styles.rowIcon}>✉️</Text>
          <View style={styles.rowInfo}>
            <Text style={styles.rowLabel}>Email Us</Text>
            <Text style={styles.rowValue}>{SUPPORT_EMAIL}</Text>
          </View>
        </Pressable>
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
    paddingTop: 8,
  },
  intro: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  rowIcon: {
    fontSize: 22,
    marginRight: 16,
  },
  rowInfo: {
    flex: 1,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  rowValue: {
    marginTop: 2,
    fontSize: 13,
    color: '#2563eb',
  },
});

export default ContactUsScreen;
