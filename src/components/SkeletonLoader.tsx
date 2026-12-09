import React, { useEffect } from 'react';
import { DimensionValue, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../context/ThemeContext';
import { LayoutMode } from '../types/models';

interface SkeletonBoxProps {
  width: DimensionValue;
  height: number;
  borderRadius?: number;
  marginBottom?: number;
}

export const SkeletonBox: React.FC<SkeletonBoxProps> = ({
  width,
  height,
  borderRadius = 10,
  marginBottom = 0,
}) => {
  const { theme } = useTheme();
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.9, { duration: 750 }), -1, true);
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          marginBottom,
          backgroundColor: theme.colors.chipBackground,
        },
        animatedStyle,
      ]}
    />
  );
};

export const HomeNotesSkeleton: React.FC<{ layoutMode: LayoutMode }> = ({
  layoutMode,
}) => {
  const { theme } = useTheme();
  const cards = [0, 1, 2, 3];

  return (
    <View style={styles.container}>
      <SkeletonBox width="100%" height={48} borderRadius={24} marginBottom={12} />
      <View style={styles.chipsRow}>
        <SkeletonBox width={68} height={30} borderRadius={16} />
        <SkeletonBox width={78} height={30} borderRadius={16} />
        <SkeletonBox width={72} height={30} borderRadius={16} />
        <SkeletonBox width={94} height={30} borderRadius={16} />
      </View>
      <SkeletonBox width={90} height={14} borderRadius={6} marginBottom={10} />
      <View style={layoutMode === 'grid' ? styles.gridWrap : styles.listWrap}>
        {cards.map((idx) => (
          <View
            key={idx}
            style={[
              styles.skeletonCard,
              layoutMode === 'grid' ? styles.cardGrid : styles.cardList,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <SkeletonBox width="75%" height={16} borderRadius={6} marginBottom={8} />
            <SkeletonBox width={58} height={18} borderRadius={6} marginBottom={12} />
            <SkeletonBox width="100%" height={12} borderRadius={6} marginBottom={6} />
            <SkeletonBox width="85%" height={12} borderRadius={6} marginBottom={6} />
            <SkeletonBox width="60%" height={12} borderRadius={6} marginBottom={12} />
            <SkeletonBox width={70} height={10} borderRadius={5} />
          </View>
        ))}
      </View>
    </View>
  );
};

export const TrashNotesSkeleton: React.FC<{ layoutMode?: LayoutMode }> = ({
  layoutMode = 'list',
}) => {
  const { theme } = useTheme();
  const cards = layoutMode === 'grid' ? [0, 1, 2, 3] : [0, 1, 2];
  return (
    <View style={styles.container}>
      <SkeletonBox width={150} height={16} borderRadius={6} marginBottom={12} />
      <SkeletonBox width="100%" height={52} borderRadius={14} marginBottom={16} />
      <View style={layoutMode === 'grid' ? styles.gridWrap : styles.listWrap}>
        {cards.map((idx) => (
          <View
            key={idx}
            style={[
              styles.skeletonCard,
              layoutMode === 'grid' ? styles.cardGrid : styles.cardList,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.chipsRow}>
              <SkeletonBox width={60} height={20} borderRadius={6} />
              <SkeletonBox width={layoutMode === 'grid' ? 70 : 92} height={20} borderRadius={6} />
            </View>
            <SkeletonBox width="70%" height={16} borderRadius={6} marginBottom={8} />
            <SkeletonBox width="100%" height={12} borderRadius={6} marginBottom={6} />
            <SkeletonBox width="80%" height={12} borderRadius={6} marginBottom={14} />
            <SkeletonBox width="100%" height={28} borderRadius={10} />
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingTop: 4,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  listWrap: {
    flexDirection: 'column',
    gap: 12,
  },
  skeletonCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  cardGrid: {
    width: '48.5%',
  },
  cardList: {
    width: '100%',
  },
});
