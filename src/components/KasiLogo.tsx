import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '../theme/colors';

export const KasiLogo: React.FC = () => {
  return (
    <View style={styles.container}>
      {/* 3 People Community Icon */}
      <View style={styles.iconContainer}>
        {/* Top Person */}
        <View style={styles.topPerson}>
          <View style={styles.headDot} />
          <View style={styles.bodyArc} />
        </View>

        {/* Bottom Left & Right People with Connection */}
        <View style={styles.bottomRow}>
          <View style={styles.sidePerson}>
            <View style={styles.headDot} />
            <View style={styles.bodyArc} />
          </View>
          <View style={styles.sidePerson}>
            <View style={styles.headDot} />
            <View style={styles.bodyArc} />
          </View>
        </View>
      </View>

      {/* Wordmark */}
      <View style={styles.wordmarkContainer}>
        <Text style={styles.wordmark}>KasiConnect</Text>
        {/* Orange Smile Curve Underneath */}
        <View style={styles.smileCurve} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
    height: 18,
  },
  topPerson: {
    alignItems: 'center',
    marginBottom: -2,
  },
  bottomRow: {
    flexDirection: 'row',
    width: 24,
    justifyContent: 'space-between',
  },
  sidePerson: {
    alignItems: 'center',
  },
  headDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: Colors.accentOrange,
  },
  bodyArc: {
    width: 9,
    height: 4,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderColor: Colors.accentOrange,
    marginTop: 1,
  },
  wordmarkContainer: {
    alignItems: 'center',
    position: 'relative',
  },
  wordmark: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.cyanPrimary,
    letterSpacing: -0.3,
  },
  smileCurve: {
    position: 'absolute',
    bottom: -3,
    width: 44,
    height: 6,
    borderBottomWidth: 2,
    borderColor: Colors.accentOrange,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
});
