import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { theme } from '../theme';

export const ShimmerLoader = () => {
  const opacityAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacityAnim, {
          toValue: 0.8,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0.3,
          duration: 600,
          useNativeDriver: true,
        }),
      ])
    );
    
    animation.start();

    return () => animation.stop();
  }, [opacityAnim]);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.bar, styles.barLong, { opacity: opacityAnim }]} />
      <Animated.View style={[styles.bar, styles.barShort, { opacity: opacityAnim }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
    backgroundColor: theme.colors.neutral.header,
    borderRadius: theme.borderRadius.card,
  },
  bar: {
    height: 12,
    backgroundColor: theme.colors.primary.default,
    borderRadius: theme.borderRadius.pill,
  },
  barLong: {
    width: '90%',
  },
  barShort: {
    width: '60%',
  }
});
