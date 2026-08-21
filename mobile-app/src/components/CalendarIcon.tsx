import { StyleSheet, Text, View } from 'react-native';

type CalendarIconProps = {
  size?: number;
  active?: boolean;
};

// A plain View/Text calendar glyph showing today's real date, computed from
// the device clock. Some Android emoji fonts render 📅 with a date baked in
// at font-cache time instead of the live date, which goes stale -- this
// avoids that entirely by never relying on the emoji glyph.
function CalendarIcon({ size = 22, active = true }: CalendarIconProps) {
  const now = new Date();
  const month = now.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const day = now.getDate();

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: size * 0.16,
          opacity: active ? 1 : 0.5,
        },
      ]}
    >
      <View style={[styles.band, { paddingVertical: size * 0.06 }]}>
        <Text style={[styles.bandText, { fontSize: size * 0.26 }]}>{month}</Text>
      </View>
      <View style={styles.body}>
        <Text style={[styles.dayText, { fontSize: size * 0.42 }]}>{day}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#ffffff',
  },
  band: {
    backgroundColor: '#ef4444',
    alignItems: 'center',
  },
  bandText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    color: '#111827',
    fontWeight: '700',
  },
});

export default CalendarIcon;
