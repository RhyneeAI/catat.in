import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface NotionLogoProps {
  size?: number;
}

/**
 * Renders a crisp vector-like Notion 3D cube emblem with serif "N"
 * without external image or SVG dependencies.
 */
export const NotionLogo: React.FC<NotionLogoProps> = ({ size = 36 }) => {
  const { mode } = useTheme();
  const isDark = mode === 'dark';

  const faceBg = isDark ? '#18181B' : '#FFFFFF';
  const inkColor = isDark ? '#F8FAFC' : '#191919';
  const thinEdge = Math.max(1.25, Math.round(size * 0.048 * 10) / 10);
  const thickEdge = Math.max(2.2, Math.round(size * 0.095 * 10) / 10);
  const radius = Math.max(5, Math.round(size * 0.22));
  const fontSize = Math.max(11, Math.round(size * 0.56));

  return (
    <View
      style={[
        styles.cube,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: faceBg,
          borderColor: inkColor,
          borderTopWidth: thinEdge,
          borderLeftWidth: thinEdge,
          borderRightWidth: thickEdge,
          borderBottomWidth: thickEdge,
        },
      ]}
    >
      <Text
        style={[
          styles.letter,
          {
            color: inkColor,
            fontSize,
            lineHeight: Math.round(fontSize * 1.08),
          },
        ]}
      >
        N
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  cube: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    fontFamily: Platform.select({
      ios: 'Georgia',
      android: 'serif',
      default: 'Georgia, serif',
    }),
    fontWeight: '800',
    includeFontPadding: false,
    textAlign: 'center',
  },
});
