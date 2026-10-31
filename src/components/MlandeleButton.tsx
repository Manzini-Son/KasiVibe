import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors } from '../theme/colors';

interface MlandeleButtonProps {
  isFollowing: boolean;
  onToggle: () => void;
  size?: 'sm' | 'md';
  style?: ViewStyle;
}

export const MlandeleButton: React.FC<MlandeleButtonProps> = ({
  isFollowing,
  onToggle,
  size = 'sm',
  style,
}) => {
  const isSm = size === 'sm';

  return (
    <TouchableOpacity
      onPress={onToggle}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={isFollowing ? 'Umlandele (Following)' : 'Mlandele (Follow)'}
      style={[
        styles.buttonBase,
        isSm ? styles.buttonSm : styles.buttonMd,
        isFollowing ? styles.buttonFollowing : styles.buttonNotFollowing,
        style,
      ]}
    >
      <Feather
        name={isFollowing ? 'check' : 'plus'}
        size={isSm ? 12 : 14}
        color={isFollowing ? Colors.textSecondary : Colors.cyanPrimary}
        style={styles.icon}
      />
      <Text
        style={[
          styles.textBase,
          isSm ? styles.textSm : styles.textMd,
          isFollowing ? styles.textFollowing : styles.textNotFollowing,
        ]}
      >
        {isFollowing ? 'Umlandele' : 'Mlandele'}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  buttonBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
  },
  buttonSm: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  buttonMd: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  buttonNotFollowing: {
    borderColor: Colors.cyanPrimary,
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
  },
  buttonFollowing: {
    borderColor: Colors.cardBorder,
    backgroundColor: '#1E232D',
  },
  icon: {
    marginRight: 4,
  },
  textBase: {
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  textSm: {
    fontSize: 11,
  },
  textMd: {
    fontSize: 13,
  },
  textNotFollowing: {
    color: Colors.cyanPrimary,
  },
  textFollowing: {
    color: Colors.textSecondary,
  },
});
