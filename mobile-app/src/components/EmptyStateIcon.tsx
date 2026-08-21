import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type EmptyStateIconProps = {
  icon?: string;
  children?: ReactNode;
  size?: number;
};

function EmptyStateIcon({ icon, children, size = 64 }: EmptyStateIconProps) {
  const badgeSize = Math.round(size * 0.42);

  return (
    <View style={{ width: size, height: size }}>
      {children ?? <Text style={{ fontSize: size, lineHeight: size }}>{icon}</Text>}
      <View
        style={[
          styles.badge,
          {
            width: badgeSize,
            height: badgeSize,
            borderRadius: badgeSize / 2,
            top: -badgeSize * 0.12,
            right: -badgeSize * 0.12,
          },
        ]}
      >
        <Text style={[styles.badgeText, { fontSize: badgeSize * 0.55 }]}>✕</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    backgroundColor: '#ef4444',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#ffffff',
    fontWeight: '700',
  },
});

export default EmptyStateIcon;
