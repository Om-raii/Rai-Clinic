import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { theme } from '../theme';

const BARS_COUNT = 5;
const MIN_HEIGHT = 15;
const MAX_HEIGHT = 50;

export const VoiceWaveform = () => {
  const [heights, setHeights] = useState(Array(BARS_COUNT).fill(MIN_HEIGHT));

  useEffect(() => {
    // Declarative timer for shifting bar heights
    const interval = setInterval(() => {
      setHeights(prev => 
        prev.map(() => Math.floor(Math.random() * (MAX_HEIGHT - MIN_HEIGHT + 1)) + MIN_HEIGHT)
      );
    }, 150);

    return () => clearInterval(interval);
  }, []);

  return (
    <View style={styles.layerContainer}>
      <View style={styles.waveformContainer}>
        {heights.map((height, index) => (
          <View 
            key={index} 
            style={[
              styles.bar, 
              { height }
            ]} 
          />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  layerContainer: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.neutral.header,
    borderRadius: theme.borderRadius.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center', // Vertically center bars so they grow outwards
    justifyContent: 'center',
    height: MAX_HEIGHT, // Fixed container height to prevent layout shifts during animation
    gap: 6,
  },
  bar: {
    width: 6,
    backgroundColor: theme.colors.primary.light, // Cyan accents for audio
    borderRadius: theme.borderRadius.pill,
  }
});
