import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '../../components/AppButton';
import PencilIcon from '../../components/PencilIcon';
import TrashIcon from '../../components/TrashIcon';
import { useAuth } from '../../hooks/useAuth';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { deleteAddress, getAddresses } from '../../services/addressService';
import type { SavedAddress } from '../../services/addressService';
import { withTimeout } from '../../utils/withTimeout';

const LOAD_TIMEOUT_MS = 15000;
const ACTION_TIMEOUT_MS = 15000;

function AddressesScreen({ navigation }: RootScreenProps<'Addresses'>) {
  const { user } = useAuth();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [deletingId, setDeletingId] = useState<string | undefined>();
  const [pendingDelete, setPendingDelete] = useState<SavedAddress | undefined>();

  const loadAddresses = useCallback(async () => {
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
        getAddresses(idToken),
        LOAD_TIMEOUT_MS,
        'Could not load your addresses in time. Check your internet connection and try again.',
      );
      setAddresses(result);
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadAddresses();
    }, [loadAddresses]),
  );

  const handleConfirmDelete = async () => {
    if (!user || !pendingDelete) {
      return;
    }

    setDeletingId(pendingDelete.addressId);
    try {
      const idToken = await withTimeout(
        user.getIdToken(),
        ACTION_TIMEOUT_MS,
        'Could not get your session token in time.',
      );
      await withTimeout(
        deleteAddress(idToken, pendingDelete.addressId),
        ACTION_TIMEOUT_MS,
        'Could not remove this address in time.',
      );
      setAddresses(current => current.filter(item => item.addressId !== pendingDelete.addressId));
    } catch (deleteError) {
      setError((deleteError as Error).message);
    } finally {
      setDeletingId(undefined);
      setPendingDelete(undefined);
    }
  };

  const handleAddPress = () => {
    navigation.navigate(ROUTES.ADDRESS, { mode: 'manage' });
  };

  const handleEditPress = (address: SavedAddress) => {
    navigation.navigate(ROUTES.ADDRESS, { mode: 'manage', editAddress: address });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.headerIconButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>My Addresses</Text>
        <View style={styles.headerIconButton} />
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.centerMessage} />
      ) : error ? (
        <Text style={[styles.message, styles.centerMessage]}>{error}</Text>
      ) : addresses.length === 0 ? (
        <View style={styles.content}>
          <Text style={styles.message}>You haven't saved any addresses yet.</Text>
        </View>
      ) : (
        <FlatList
          data={addresses}
          keyExtractor={item => item.addressId}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const societyLine = [item.apartment, item.towerBlock].filter(Boolean).join(', ');
            const houseLine = [item.floor, item.houseNumber, societyLine].filter(Boolean).join(', ');
            const streetLine = [item.street, item.landmark].filter(Boolean).join(', ');
            const localityLine = [streetLine, item.city, item.state].filter(Boolean).join(', ');

            return (
              <View style={styles.addressCard}>
                <View style={styles.addressInfo}>
                  <Text style={styles.addressName} numberOfLines={1}>
                    {item.contactName}
                  </Text>
                  <Text style={styles.addressLine} numberOfLines={1}>
                    {houseLine}
                  </Text>
                  <Text style={styles.addressLine} numberOfLines={2}>
                    {localityLine}
                  </Text>
                  <Text style={styles.addressMeta} numberOfLines={1}>
                    {item.contactNumber}
                  </Text>
                </View>
                <View style={styles.actionsColumn}>
                  <Pressable style={styles.editButton} onPress={() => handleEditPress(item)} hitSlop={8}>
                    <PencilIcon size={16} color="#2563eb" />
                  </Pressable>
                  <Pressable
                    style={styles.deleteButton}
                    onPress={() => setPendingDelete(item)}
                    disabled={deletingId === item.addressId}
                    hitSlop={8}
                  >
                    {deletingId === item.addressId ? (
                      <ActivityIndicator size="small" color="#dc2626" />
                    ) : (
                      <TrashIcon size={16} color="#dc2626" />
                    )}
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      <View style={styles.footer}>
        <AppButton title="Add New Address" onPress={handleAddPress} />
      </View>

      <Modal visible={Boolean(pendingDelete)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Remove Address</Text>
            <Text style={styles.modalMessage}>Are you sure you want to remove this address?</Text>
            <View style={styles.modalActionsRow}>
              <Pressable onPress={() => setPendingDelete(undefined)} hitSlop={8}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleConfirmDelete} hitSlop={8}>
                <Text style={styles.modalDeleteText}>Remove</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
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
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  addressInfo: {
    flex: 1,
    marginRight: 12,
  },
  addressName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  addressLine: {
    fontSize: 13,
    color: '#111827',
    marginBottom: 3,
  },
  addressMeta: {
    marginTop: 4,
    fontSize: 12,
    color: '#6b7280',
  },
  actionsColumn: {
    alignItems: 'center',
    gap: 12,
  },
  editButton: {
    padding: 4,
  },
  deleteButton: {
    padding: 4,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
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

export default AddressesScreen;
