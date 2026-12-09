import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';

interface DismissibleModalBackdropProps {
  onDismiss: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Wraps modal dialog content with a full-bleed backdrop layer that closes
 * the modal when tapping empty space outside the card without blocking inner touches.
 */
export const DismissibleModalBackdrop: React.FC<
  DismissibleModalBackdropProps
> = ({ onDismiss, disabled = false, style, children }) => (
  <View style={[styles.defaultBackdrop, style]}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Close modal"
      disabled={disabled}
      onPress={onDismiss}
      style={StyleSheet.absoluteFill}
    />
    {children}
  </View>
);

const styles = StyleSheet.create({
  defaultBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
});
