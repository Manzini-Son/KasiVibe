import React from 'react';
import { StyleProp, StyleSheet, TextInput, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors } from '../theme/colors';

interface SearchBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  containerStyle?: StyleProp<ViewStyle>;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  searchQuery,
  onSearchChange,
  containerStyle,
}) => (
  <View style={[styles.container, containerStyle]}>
    <Feather name="search" size={16} color={Colors.textSecondary} />
    <TextInput
      accessibilityLabel="Search posts, creators, or hashtags"
      placeholder="Search posts, creators, or hashtags..."
      placeholderTextColor={Colors.textMuted}
      style={styles.input}
      value={searchQuery}
      onChangeText={onSearchChange}
      autoCapitalize="none"
      returnKeyType="search"
    />
    {!!searchQuery && (
      <TouchableOpacity
        onPress={() => onSearchChange('')}
        accessibilityRole="button"
        accessibilityLabel="Clear search"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Feather name="x" size={14} color={Colors.textSecondary} />
      </TouchableOpacity>
    )}
  </View>
);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161922',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#262D3D',
    paddingHorizontal: 13,
    minHeight: 40,
    marginHorizontal: 14,
    marginVertical: 8,
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    marginLeft: 9,
    paddingVertical: 7,
  },
});
