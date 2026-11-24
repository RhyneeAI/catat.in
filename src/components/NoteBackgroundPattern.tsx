import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { resolveNotePattern } from '../theme/theme';

interface NoteBackgroundPatternProps {
  colorTint?: string;
  compact?: boolean;
}

export const NoteBackgroundPattern: React.FC<NoteBackgroundPatternProps> = ({
  colorTint,
  compact = false,
}) => {
  const { mode } = useTheme();
  const pattern = resolveNotePattern(colorTint);

  if (!pattern) {
    return null;
  }

  const accent = mode === 'dark' ? pattern.accentDark : pattern.accentLight;
  const secondary =
    mode === 'dark' ? pattern.secondaryDark : pattern.secondaryLight;

  if (pattern.kind === 'mosaic') {
    const rows = compact ? 4 : 10;
    const cols = compact ? 4 : 6;
    return (
      <View pointerEvents="none" style={styles.overlay}>
        {Array.from({ length: rows }).map((_, r) => (
          <View key={r} style={styles.mosaicRow}>
            {Array.from({ length: cols }).map((__, c) => {
              const mod = (r + c) % 3;
              const bg =
                mod === 0 ? accent : mod === 1 ? secondary : 'transparent';
              return (
                <View
                  key={c}
                  style={[
                    styles.mosaicTile,
                    {
                      backgroundColor: bg,
                      borderColor: secondary,
                    },
                  ]}
                />
              );
            })}
          </View>
        ))}
      </View>
    );
  }

  if (pattern.kind === 'dots') {
    const rows = compact ? 5 : 14;
    const cols = compact ? 6 : 10;
    return (
      <View pointerEvents="none" style={styles.dotsContainer}>
        {Array.from({ length: rows }).map((_, r) => (
          <View key={r} style={styles.dotsRow}>
            {Array.from({ length: cols }).map((__, c) => (
              <View
                key={c}
                style={[styles.dot, { backgroundColor: accent }]}
              />
            ))}
          </View>
        ))}
      </View>
    );
  }

  // Grid paper texture
  const hLines = compact ? 5 : 16;
  const vLines = compact ? 5 : 10;
  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={styles.gridVerticalWrap}>
        {Array.from({ length: vLines }).map((_, idx) => (
          <View
            key={idx}
            style={[styles.gridVLine, { backgroundColor: accent }]}
          />
        ))}
      </View>
      <View style={styles.gridHorizontalWrap}>
        {Array.from({ length: hLines }).map((_, idx) => (
          <View
            key={idx}
            style={[styles.gridHLine, { backgroundColor: accent }]}
          />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  mosaicRow: {
    flex: 1,
    flexDirection: 'row',
  },
  mosaicTile: {
    flex: 1,
    borderWidth: 0.5,
  },
  dotsContainer: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 10,
    bottom: 10,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },
  gridVerticalWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
  },
  gridVLine: {
    width: 1,
    height: '100%',
  },
  gridHorizontalWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'space-evenly',
  },
  gridHLine: {
    height: 1,
    width: '100%',
  },
});
