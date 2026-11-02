import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { CountryItem, filterCountries } from '../data/countries';

interface AutocompleteDropdownProps {
  label?: string;
  value: string;
  placeholder?: string;
  onChangeText: (text: string) => void;
  onSelectCountry?: (country: CountryItem) => void;
}

export const AutocompleteDropdown: React.FC<AutocompleteDropdownProps> = ({
  label = 'Country',
  value,
  placeholder = 'Type to search country (e.g. South Africa)...',
  onChangeText,
  onSelectCountry,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  // Suggestions filtered alphabetically based on current input
  const suggestions = useMemo(() => {
    return filterCountries(value);
  }, [value]);

  const handleSelect = (country: CountryItem) => {
    onChangeText(country.name);
    if (onSelectCountry) {
      onSelectCountry(country);
    }
    setIsOpen(false);
  };

  const handleClear = () => {
    onChangeText('');
    setIsOpen(true);
  };

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      {/* Input Field Container */}
      <View style={[styles.inputBox, isOpen && styles.inputBoxActive]}>
        <Ionicons name="globe-outline" size={16} color={Colors.cyanPrimary} style={styles.leftIcon} />

        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={Colors.textMuted}
          value={value}
          onChangeText={(text) => {
            onChangeText(text);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          autoCapitalize="words"
        />

        {value.length > 0 && (
          <TouchableOpacity onPress={handleClear} style={styles.clearBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Feather name="x" size={14} color={Colors.textSecondary} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={() => setIsOpen(!isOpen)}
          style={styles.toggleBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Feather
            name={isOpen ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={Colors.cyanPrimary}
          />
        </TouchableOpacity>
      </View>

      {/* Dropdown Suggestions Window */}
      {isOpen && (
        <View style={styles.dropdownWindow}>
          <View style={styles.dropdownHeader}>
            <Text style={styles.dropdownHeaderText}>
              {value.trim()
                ? `Alphabetical matches for &quot;${value}&quot; (${suggestions.length})`
                : 'All Countries (Alphabetical)'}
            </Text>
            <TouchableOpacity onPress={() => setIsOpen(false)} style={styles.closeDropdownBtn}>
              <Text style={styles.closeDropdownText}>Done</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.suggestionList}
            contentContainerStyle={styles.suggestionListContent}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled={true}
            showsVerticalScrollIndicator={true}
          >
            {suggestions.length === 0 ? (
              <View style={styles.noMatch}>
                <Text style={styles.noMatchText}>No countries starting with &quot;{value}&quot;</Text>
                <TouchableOpacity
                  style={styles.useCustomBtn}
                  onPress={() => setIsOpen(false)}
                >
                  <Text style={styles.useCustomText}>Use &quot;{value}&quot; as custom location</Text>
                </TouchableOpacity>
              </View>
            ) : (
              suggestions.slice(0, 40).map((item) => {
                const isSelected = value.toLowerCase() === item.name.toLowerCase();
                const cleanQuery = value.trim().toLowerCase();
                const startsWith = item.name.toLowerCase().startsWith(cleanQuery);

                return (
                  <TouchableOpacity
                    key={item.code}
                    style={[styles.suggestionItem, isSelected && styles.suggestionItemSelected]}
                    onPress={() => handleSelect(item)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.itemRow}>
                      <Text style={styles.flagEmoji}>{item.flag}</Text>
                      <View style={styles.nameBlock}>
                        {cleanQuery && startsWith ? (
                          <Text style={styles.countryName}>
                            <Text style={styles.highlightText}>
                              {item.name.slice(0, cleanQuery.length)}
                            </Text>
                            {item.name.slice(cleanQuery.length)}
                          </Text>
                        ) : (
                          <Text style={[styles.countryName, isSelected && styles.countryNameSelected]}>
                            {item.name}
                          </Text>
                        )}
                        <Text style={styles.countryCode}>{item.code}</Text>
                      </View>
                    </View>

                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={18} color={Colors.cyanPrimary} />
                    ) : (
                      <Feather name="arrow-up-left" size={14} color={Colors.textMuted} />
                    )}
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 16,
    width: '100%',
    position: 'relative',
    zIndex: 50,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F1218',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#242A37',
    paddingHorizontal: 12,
    height: 46,
  },
  inputBoxActive: {
    borderColor: Colors.cyanPrimary,
    backgroundColor: '#121722',
  },
  leftIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    height: '100%',
    outlineWidth: 0,
  },
  clearBtn: {
    padding: 4,
    marginRight: 4,
  },
  toggleBtn: {
    padding: 4,
  },
  dropdownWindow: {
    marginTop: 6,
    backgroundColor: '#131722',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
    maxHeight: 220,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
    zIndex: 100,
    overflow: 'hidden',
  },
  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#0D1017',
    borderBottomWidth: 1,
    borderBottomColor: '#1E2433',
  },
  dropdownHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.cyanPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  closeDropdownBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  closeDropdownText: {
    fontSize: 11,
    color: Colors.cyanPrimary,
    fontWeight: '700',
  },
  suggestionList: {
    maxHeight: 180,
  },
  suggestionListContent: {
    paddingVertical: 4,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  suggestionItemSelected: {
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  flagEmoji: {
    fontSize: 18,
    marginRight: 10,
  },
  nameBlock: {
    flex: 1,
  },
  countryName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  countryNameSelected: {
    color: Colors.cyanPrimary,
    fontWeight: '700',
  },
  highlightText: {
    color: Colors.cyanPrimary,
    fontWeight: '800',
  },
  countryCode: {
    color: Colors.textMuted,
    fontSize: 10,
    marginTop: 1,
  },
  noMatch: {
    padding: 16,
    alignItems: 'center',
  },
  noMatchText: {
    color: Colors.textMuted,
    fontSize: 13,
    marginBottom: 8,
  },
  useCustomBtn: {
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
  },
  useCustomText: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
});
