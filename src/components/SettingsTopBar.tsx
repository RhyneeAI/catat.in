import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { ScalePressable } from './ScalePressable';
import { useTheme } from '../context/ThemeContext';
import { FONT_FAMILIES } from '../theme/theme';

interface SettingsTopBarProps {
  title: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
}

/**
 * Shared top navigation bar for Profile & Settings sub-screens.
 */
export const SettingsTopBar: React.FC<SettingsTopBarProps> = ({
  title,
  onBack,
  rightSlot,
}) => {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.topBar,
        {
          backgroundColor: theme.colors.surface,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      <ScalePressable onPress={onBack} style={styles.backBtn}>
        <Feather
          name="chevron-left"
          size={24}
          color={theme.colors.textPrimary}
        />
      </ScalePressable>
      <Text
        numberOfLines={1}
        style={[styles.topBarTitle, { color: theme.colors.textPrimary }]}
      >
        {title}
      </Text>
      <View style={styles.rightWrap}>{rightSlot ?? null}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  topBar: {
    height: 58,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  backBtn: {
    padding: 4,
    minWidth: 36,
    alignItems: 'flex-start',
  },
  topBarTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontFamily: FONT_FAMILIES.bold,
  },
  rightWrap: {
    minWidth: 36,
    alignItems: 'flex-end',
  },
});
