import { Pressable, StyleSheet, Text } from 'react-native';

type AppButtonProps = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'text' | 'outline' | 'accent';
};

function AppButton({ title, onPress, disabled, variant = 'primary' }: AppButtonProps) {
  const variantStyle =
    variant === 'primary'
      ? styles.primary
      : variant === 'outline'
        ? styles.outline
        : variant === 'accent'
          ? styles.accent
          : styles.text;
  const labelStyle =
    variant === 'primary'
      ? styles.primaryLabel
      : variant === 'outline'
        ? styles.outlineLabel
        : variant === 'accent'
          ? styles.accentLabel
          : styles.textLabel;

  return (
    <Pressable onPress={onPress} disabled={disabled} style={[variantStyle, disabled && styles.disabled]}>
      <Text style={labelStyle}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  primary: {
    backgroundColor: '#111827',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryLabel: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  outline: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  outlineLabel: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '600',
  },
  accent: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  accentLabel: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  text: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  textLabel: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '500',
  },
  disabled: {
    opacity: 0.5,
  },
});

export default AppButton;
