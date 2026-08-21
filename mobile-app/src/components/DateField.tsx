import { useState } from 'react';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';

export function formatDisplayDate(date: Date): string {
  const day = date.getDate();
  const suffix =
    day % 10 === 1 && day !== 11
      ? 'st'
      : day % 10 === 2 && day !== 12
        ? 'nd'
        : day % 10 === 3 && day !== 13
          ? 'rd'
          : 'th';
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  return `${day}${suffix} ${month} ${date.getFullYear()}`;
}

type DateFieldProps = {
  label: string;
  date: Date;
  minimumDate?: Date;
  onChange: (date: Date) => void;
  style?: ViewStyle;
};

function DateField({ label, date, minimumDate, onChange, style }: DateFieldProps) {
  const [isPickerVisible, setIsPickerVisible] = useState(false);

  const handleChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setIsPickerVisible(false);
    if (event.type === 'set' && selectedDate) {
      onChange(selectedDate);
    }
  };

  return (
    <View style={style}>
      <Text style={styles.label}>{label}</Text>
      <Pressable style={styles.dateBox} onPress={() => setIsPickerVisible(true)}>
        <Text style={styles.dateIcon}>📅</Text>
        <Text style={styles.dateText}>{formatDisplayDate(date)}</Text>
      </Pressable>
      {isPickerVisible ? (
        <DateTimePicker
          value={date}
          mode="date"
          display="calendar"
          minimumDate={minimumDate}
          onChange={handleChange}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 8,
  },
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 6,
  },
  dateIcon: {
    fontSize: 14,
  },
  dateText: {
    fontSize: 13,
    color: '#111827',
  },
});

export default DateField;
