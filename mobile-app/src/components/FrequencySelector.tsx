import { Pressable, StyleSheet, Text, View } from 'react-native';
import DateField from './DateField';

export type FrequencyOption = 'Daily' | 'Custom' | 'On Interval' | 'Buy Once';

export type Weekday = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export const WEEKDAYS: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const INTERVAL_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 30];

const FREQUENCY_OPTIONS: FrequencyOption[] = ['Daily', 'Custom', 'On Interval', 'Buy Once'];

export type FrequencySelectionValue = {
  frequency: FrequencyOption;
  quantity: number;
  deliveryDate: Date;
  customQuantities: Record<Weekday, number>;
  intervalDays: number;
};

function startOfToday(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function defaultCustomQuantities(): Record<Weekday, number> {
  return WEEKDAYS.reduce((acc, day) => ({ ...acc, [day]: 1 }), {} as Record<Weekday, number>);
}

export function createDefaultFrequencySelection(): FrequencySelectionValue {
  return {
    frequency: 'Buy Once',
    quantity: 1,
    deliveryDate: startOfToday(),
    customQuantities: defaultCustomQuantities(),
    intervalDays: INTERVAL_OPTIONS[0],
  };
}

export function computeSubmittedQuantity(selection: FrequencySelectionValue): number {
  if (selection.frequency === 'Custom') {
    return WEEKDAYS.reduce((sum, day) => sum + selection.customQuantities[day], 0);
  }
  return selection.quantity;
}

export function formatDeliveryDateForApi(date: Date): string {
  return date.toISOString().slice(0, 10);
}

type FrequencySelectorProps = {
  value: FrequencySelectionValue;
  onChange: (value: FrequencySelectionValue) => void;
  excludeOptions?: FrequencyOption[];
};

function FrequencySelector({ value, onChange, excludeOptions }: FrequencySelectorProps) {
  const { frequency, quantity, deliveryDate, customQuantities, intervalDays } = value;
  const minimumDate = startOfToday();
  const options = excludeOptions
    ? FREQUENCY_OPTIONS.filter(option => !excludeOptions.includes(option))
    : FREQUENCY_OPTIONS;

  const setFrequency = (next: FrequencyOption) => onChange({ ...value, frequency: next });
  const setQuantity = (next: number) => onChange({ ...value, quantity: Math.max(1, next) });
  const setDeliveryDate = (next: Date) => onChange({ ...value, deliveryDate: next });
  const setIntervalDays = (next: number) => onChange({ ...value, intervalDays: next });
  const setCustomQuantity = (day: Weekday, next: number) =>
    onChange({ ...value, customQuantities: { ...customQuantities, [day]: Math.max(0, next) } });

  return (
    <View>
      <Text style={styles.question}>How often do you want to receive this item?</Text>
      <View style={styles.optionsRow}>
        {options.map(option => (
          <Pressable
            key={option}
            onPress={() => setFrequency(option)}
            style={[styles.optionChip, frequency === option && styles.optionChipActive]}
          >
            <Text style={[styles.optionText, frequency === option && styles.optionTextActive]}>
              {option}
            </Text>
          </Pressable>
        ))}
      </View>

      {frequency === 'Custom' ? (
        <>
          <Text style={styles.blockLabel}>Quantity</Text>
          <View style={styles.weekdayRow}>
            {WEEKDAYS.map(day => (
              <View key={day} style={styles.weekdayColumn}>
                <Pressable
                  style={styles.weekdayStepButton}
                  onPress={() => setCustomQuantity(day, customQuantities[day] + 1)}
                >
                  <Text style={styles.weekdayStepButtonText}>+</Text>
                </Pressable>
                <View style={styles.weekdayValueBox}>
                  <Text style={styles.weekdayValueText}>{customQuantities[day]}</Text>
                  <Text style={styles.weekdayLabelText}>{day}</Text>
                </View>
                <Pressable
                  style={styles.weekdayStepButton}
                  onPress={() => setCustomQuantity(day, customQuantities[day] - 1)}
                >
                  <Text style={styles.weekdayStepButtonText}>−</Text>
                </Pressable>
              </View>
            ))}
          </View>
          <DateField
            label="Delivery Start Date"
            date={deliveryDate}
            minimumDate={minimumDate}
            onChange={setDeliveryDate}
            style={styles.fullWidthField}
          />
        </>
      ) : frequency === 'On Interval' ? (
        <>
          <Text style={styles.blockLabel}>Repeat Once In</Text>
          <View style={styles.intervalRow}>
            {INTERVAL_OPTIONS.map(option => (
              <Pressable
                key={option}
                onPress={() => setIntervalDays(option)}
                style={[styles.intervalChip, intervalDays === option && styles.intervalChipActive]}
              >
                <Text
                  style={[styles.intervalText, intervalDays === option && styles.intervalTextActive]}
                >
                  {option} Days
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.detailsRow}>
            <DateField
              label="Delivery Start Date"
              date={deliveryDate}
              minimumDate={minimumDate}
              onChange={setDeliveryDate}
              style={styles.detailBlock}
            />
            <View style={styles.detailBlock}>
              <Text style={styles.blockLabel}>Quantity</Text>
              <View style={styles.stepperRow}>
                <Pressable style={styles.stepperButton} onPress={() => setQuantity(quantity - 1)}>
                  <Text style={styles.stepperButtonText}>−</Text>
                </Pressable>
                <Text style={styles.stepperValue}>{quantity}</Text>
                <Pressable style={styles.stepperButton} onPress={() => setQuantity(quantity + 1)}>
                  <Text style={styles.stepperButtonText}>+</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </>
      ) : (
        <View style={styles.detailsRow}>
          <DateField
            label="Delivery Date"
            date={deliveryDate}
            minimumDate={minimumDate}
            onChange={setDeliveryDate}
            style={styles.detailBlock}
          />
          <View style={styles.detailBlock}>
            <Text style={styles.blockLabel}>Quantity</Text>
            <View style={styles.stepperRow}>
              <Pressable style={styles.stepperButton} onPress={() => setQuantity(quantity - 1)}>
                <Text style={styles.stepperButtonText}>−</Text>
              </Pressable>
              <Text style={styles.stepperValue}>{quantity}</Text>
              <Pressable style={styles.stepperButton} onPress={() => setQuantity(quantity + 1)}>
                <Text style={styles.stepperButtonText}>+</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* <Text style={styles.noteText}>
        Order by <Text style={styles.noteTextBold}>9 PM</Text> for delivery{' '}
        <Text style={styles.noteTextBold}>next day</Text> by{' '}
        <Text style={styles.noteTextBold}>07:00 AM</Text>
      </Text> */}
    </View>
  );
}

const styles = StyleSheet.create({
  question: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  optionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  optionChip: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  optionChipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  optionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  optionTextActive: {
    color: '#ffffff',
  },
  blockLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 8,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  weekdayColumn: {
    alignItems: 'center',
    flex: 1,
  },
  weekdayStepButton: {
    width: '92%',
    paddingVertical: 6,
    alignItems: 'center',
    backgroundColor: '#dbeafe',
    borderWidth: 1,
    borderColor: '#93c5fd',
  },
  weekdayStepButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  weekdayValueBox: {
    width: '92%',
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#93c5fd',
  },
  weekdayValueText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  weekdayLabelText: {
    marginTop: 2,
    fontSize: 10,
    color: '#6b7280',
  },
  intervalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  intervalChip: {
    borderWidth: 1,
    borderColor: '#2563eb',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  intervalChipActive: {
    backgroundColor: '#2563eb',
  },
  intervalText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2563eb',
  },
  intervalTextActive: {
    color: '#ffffff',
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  detailBlock: {
    flex: 1,
  },
  fullWidthField: {
    marginBottom: 16,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 12,
  },
  stepperButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
  },
  stepperValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    minWidth: 20,
    textAlign: 'center',
  },
  noteText: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 16,
  },
  noteTextBold: {
    fontWeight: '700',
    color: '#111827',
  },
});

export default FrequencySelector;
