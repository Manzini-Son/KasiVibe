import React, { useMemo } from 'react';
import {
  FlatList,
  Image,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { UserProfile } from '../types';

const RESULT_ROW_HEIGHT = 58;

interface SearchBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  profiles?: UserProfile[];
  currentUserId?: string;
  onOpenProfile?: (profile: UserProfile) => void;
  containerStyle?: StyleProp<ViewStyle>;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  searchQuery,
  onSearchChange,
  profiles = [],
  currentUserId,
  onOpenProfile,
  containerStyle,
}) => {
  const matchingProfiles = useMemo(() => {
    const query = searchQuery.trim().replace(/^[@#]/, '').toLocaleLowerCase();
    return query
      ? profiles.filter(
          (profile) =>
            profile.id !== currentUserId &&
            (profile.displayName.toLocaleLowerCase().includes(query) ||
              profile.handle.toLocaleLowerCase().includes(query))
        )
      : [];
  }, [profiles, searchQuery, currentUserId]);
  const showProfileResults = matchingProfiles.length > 0 && !!onOpenProfile;

  return (
    <View style={[styles.wrapper, containerStyle]}>
      <View style={styles.container}>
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
      {showProfileResults && (
        <FlatList
          accessibilityLabel="Matching profiles"
          style={styles.results}
          contentContainerStyle={styles.resultsContent}
          data={matchingProfiles}
          keyExtractor={(profile) => profile.id}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          showsVerticalScrollIndicator
          initialNumToRender={5}
          getItemLayout={(_, index) => ({
            length: RESULT_ROW_HEIGHT,
            offset: RESULT_ROW_HEIGHT * index,
            index,
          })}
          renderItem={({ item: profile }) => (
            <TouchableOpacity
              style={styles.resultRow}
              onPress={() => {
                onOpenProfile(profile);
                onSearchChange('');
              }}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`${profile.displayName}${profile.handle ? `, @${profile.handle}` : ''}`}
            >
              {profile.avatarUrl ? (
                <Image source={{ uri: profile.avatarUrl }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarPlaceholder]}>
                  <Feather name="user" size={18} color={Colors.cyanPrimary} />
                </View>
              )}
              <View style={styles.profileText}>
                <Text style={styles.displayName} numberOfLines={1}>
                  {profile.displayName}
                </Text>
                {!!profile.handle && (
                  <Text style={styles.handle} numberOfLines={1}>
                    @{profile.handle}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    zIndex: 20,
    marginHorizontal: 14,
    marginVertical: 8,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161922',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#262D3D',
    paddingHorizontal: 13,
    minHeight: 40,
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    marginLeft: 9,
    paddingVertical: 7,
  },
  results: {
    position: 'absolute',
    top: 46,
    left: 0,
    right: 0,
    maxHeight: 298,
    backgroundColor: '#12151D',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#262D3D',
    zIndex: 30,
    elevation: 12,
  },
  resultsContent: {
    paddingVertical: 4,
  },
  resultRow: {
    height: RESULT_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 11,
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
  },
  avatarPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E232F',
  },
  profileText: {
    flex: 1,
  },
  displayName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  handle: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
});
