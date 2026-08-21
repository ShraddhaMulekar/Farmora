import { StyleSheet, View } from 'react-native';

type PaginationDotsProps = {
  total: number;
  activeIndex: number;
};

function PaginationDots({ total, activeIndex }: PaginationDotsProps) {
  return (
    <View style={styles.container}>
      {Array.from({ length: total }).map((_, index) => (
        <View
          key={index}
          style={[styles.dot, index === activeIndex && styles.dotActive]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
    backgroundColor: '#d1d5db',
  },
  dotActive: {
    backgroundColor: '#111827',
    width: 20,
  },
});

export default PaginationDots;
