import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import { useAuth } from '../../hooks/useAuth';
import type { RootScreenProps } from '../../navigation/types';
import { createTicket, getTickets } from '../../services/ticketService';
import type { Ticket } from '../../services/ticketService';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;
const CREATE_TIMEOUT_MS = 15000;

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

function SupportScreen({ navigation }: RootScreenProps<'Support'>) {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | undefined>();

  const loadTickets = useCallback(async () => {
    if (!user) {
      return;
    }
    setIsLoading(true);
    setError(undefined);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        LOAD_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      const result = await withTimeout(
        getTickets(idToken),
        LOAD_TIMEOUT_MS,
        'Could not load your tickets in time. Check your internet connection and try again.',
      );
      setTickets(result);
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadTickets();
    }, [loadTickets]),
  );

  const handleSubmitTicket = async () => {
    if (!user || isSubmitting || !subject.trim() || !message.trim()) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError(undefined);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        CREATE_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      const result = await withTimeout(
        createTicket(idToken, subject.trim(), message.trim()),
        CREATE_TIMEOUT_MS,
        'Submitting your ticket is taking too long. Check your internet connection and try again.',
      );
      setTickets(result);
      setSubject('');
      setMessage('');
      setIsFormVisible(false);
    } catch (createError) {
      setSubmitError((createError as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.headerIconButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Support</Text>
        <Pressable onPress={() => setIsFormVisible(current => !current)} hitSlop={8}>
          <Text style={styles.newTicketLink}>{isFormVisible ? 'Cancel' : '+ New'}</Text>
        </Pressable>
      </View>

      {isFormVisible ? (
        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Subject"
            placeholderTextColor="#9ca3af"
            value={subject}
            onChangeText={setSubject}
          />
          <TextInput
            style={[styles.input, styles.messageInput]}
            placeholder="Describe your issue"
            placeholderTextColor="#9ca3af"
            value={message}
            onChangeText={setMessage}
            multiline
          />
          {submitError ? <Text style={styles.submitErrorText}>{submitError}</Text> : null}
          <AppButton
            title={isSubmitting ? 'Submitting...' : 'Submit Ticket'}
            onPress={handleSubmitTicket}
            disabled={isSubmitting || !subject.trim() || !message.trim()}
          />
        </View>
      ) : null}

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <Text style={[styles.message, styles.centerMessage]}>{error}</Text>
      ) : tickets.length === 0 ? (
        <View style={styles.content}>
          <Text style={styles.message}>
            No support tickets yet. Tap "+ New" above to raise one.
          </Text>
        </View>
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={item => item.ticketId}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={styles.ticketCard}>
              <View style={styles.ticketHeader}>
                <Text style={styles.ticketSubject} numberOfLines={1}>
                  {item.subject}
                </Text>
                <View style={[styles.statusBadge, item.status === 'closed' && styles.statusBadgeClosed]}>
                  <Text style={[styles.statusText, item.status === 'closed' && styles.statusTextClosed]}>
                    {item.status}
                  </Text>
                </View>
              </View>
              <Text style={styles.ticketMessage} numberOfLines={3}>
                {item.message}
              </Text>
              <Text style={styles.ticketDate}>Raised on {formatDate(item.createdAt)}</Text>
            </View>
          )}
        />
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
  newTicketLink: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563eb',
  },
  form: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
  },
  messageInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submitErrorText: {
    fontSize: 13,
    color: '#dc2626',
  },
  centerMessage: {
    marginTop: 40,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  message: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  ticketCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  ticketHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  ticketSubject: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginRight: 8,
  },
  statusBadge: {
    backgroundColor: '#dbeafe',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeClosed: {
    backgroundColor: '#f3f4f6',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1d4ed8',
    textTransform: 'capitalize',
  },
  statusTextClosed: {
    color: '#6b7280',
  },
  ticketMessage: {
    fontSize: 13,
    color: '#374151',
    marginBottom: 8,
  },
  ticketDate: {
    fontSize: 11,
    color: '#9ca3af',
  },
});

export default SupportScreen;
