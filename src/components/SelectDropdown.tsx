import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { FONT_FAMILIES } from '../theme/theme';

export interface SelectDropdownOption {
  value: string;
  label: string;
  badge?: string;
  icon?: React.ComponentProps<typeof Feather>['name'];
  disabled?: boolean;
}

interface SelectDropdownProps {
  label?: string;
  placeholder: string;
  value?: string | null;
  options: SelectDropdownOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  highlightUnset?: boolean;
}

/**
 * Reusable single-line select trigger with an inline scrollable dropdown panel.
 * Renders inline rather than nesting another Modal so it works reliably inside
 * both ScrollView screens and parent Modals across iOS, Android, and Web.
 */
export const SelectDropdown: React.FC<SelectDropdownProps> = ({
  label,
  placeholder,
  value,
  options,
  onChange,
  disabled = false,
  searchable,
  searchPlaceholder = 'Search...',
  emptyText = 'No options available.',
  highlightUnset = false,
}) => {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (disabled && open) {
      setOpen(false);
    }
  }, [disabled, open]);

  useEffect(() => {
    if (!open && query) {
      setQuery('');
    }
  }, [open, query]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const showSearch = searchable ?? options.length > 5;

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter((opt) =>
      opt.label.toLowerCase().includes(trimmed)
    );
  }, [options, query]);

  const isUnsetWarn = highlightUnset && !selectedOption;

  return (
    <View style={styles.wrapper}>
      {label ? (
        <Text
          style={[styles.fieldLabel, { color: theme.colors.textSecondary }]}
        >
          {label}
        </Text>
      ) : null}

      <Pressable
        disabled={disabled}
        onPress={() => setOpen((prev) => !prev)}
        style={({ pressed }) => [
          styles.trigger,
          {
            backgroundColor: theme.colors.surface,
            borderColor: open
              ? theme.colors.primary
              : isUnsetWarn
                ? '#D97706'
                : theme.colors.border,
            opacity: disabled ? 0.65 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={styles.triggerLeft}>
          <Feather
            name={selectedOption?.icon ?? 'file-text'}
            size={14}
            color={
              selectedOption
                ? theme.colors.primaryDeep
                : isUnsetWarn
                  ? '#D97706'
                  : theme.colors.textMuted
            }
          />
          <Text
            numberOfLines={1}
            style={[
              styles.triggerText,
              {
                color: selectedOption
                  ? theme.colors.textPrimary
                  : isUnsetWarn
                    ? '#D97706'
                    : theme.colors.textMuted,
              },
            ]}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </Text>
        </View>

        <View style={styles.triggerRight}>
          {selectedOption?.badge ? (
            <View
              style={[
                styles.optionBadge,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              <Text
                style={[
                  styles.optionBadgeText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {selectedOption.badge}
              </Text>
            </View>
          ) : null}
          {!disabled ? (
            <Feather
              name={open ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={theme.colors.textMuted}
            />
          ) : null}
        </View>
      </Pressable>

      {open ? (
        <View
          style={[
            styles.dropdownPanel,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          {showSearch ? (
            <View
              style={[
                styles.searchRow,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Feather
                name="search"
                size={13}
                color={theme.colors.textMuted}
              />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.searchInput, { color: theme.colors.textPrimary }]}
              />
              {query ? (
                <Pressable onPress={() => setQuery('')} hitSlop={6}>
                  <Feather
                    name="x"
                    size={13}
                    color={theme.colors.textMuted}
                  />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {filteredOptions.length === 0 ? (
            <Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>
              {emptyText}
            </Text>
          ) : (
            <ScrollView
              nestedScrollEnabled
              style={styles.optionsScroll}
              contentContainerStyle={styles.optionsContent}
            >
              {filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <Pressable
                    key={opt.value}
                    disabled={opt.disabled}
                    onPress={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.optionRow,
                      {
                        backgroundColor: isSelected
                          ? theme.colors.primaryHighlight
                          : pressed
                            ? theme.colors.surfaceMuted
                            : 'transparent',
                        opacity: opt.disabled ? 0.5 : 1,
                      },
                    ]}
                  >
                    <View style={styles.optionLeft}>
                      <Feather
                        name={opt.icon ?? 'file-text'}
                        size={13}
                        color={
                          isSelected
                            ? theme.colors.primaryDeep
                            : theme.colors.textMuted
                        }
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.optionLabel,
                          {
                            color: isSelected
                              ? theme.colors.primaryDeep
                              : theme.colors.textPrimary,
                            fontFamily: isSelected
                              ? FONT_FAMILIES.bold
                              : FONT_FAMILIES.medium,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </View>
                    <View style={styles.optionRight}>
                      {opt.badge ? (
                        <View
                          style={[
                            styles.optionBadge,
                            { backgroundColor: theme.colors.surfaceMuted },
                          ]}
                        >
                          <Text
                            style={[
                              styles.optionBadgeText,
                              { color: theme.colors.textSecondary },
                            ]}
                          >
                            {opt.badge}
                          </Text>
                        </View>
                      ) : null}
                      {isSelected ? (
                        <Feather
                          name="check"
                          size={14}
                          color={theme.colors.primaryDeep}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  fieldLabel: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 6,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  triggerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  triggerText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.semibold,
  },
  triggerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dropdownPanel: {
    marginTop: 6,
    borderRadius: 12,
    borderWidth: 1,
    padding: 6,
    gap: 6,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
    paddingVertical: 0,
  },
  optionsScroll: {
    maxHeight: 195,
  },
  optionsContent: {
    gap: 3,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 8,
  },
  optionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionLabel: {
    flex: 1,
    fontSize: 12.5,
  },
  optionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  optionBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  optionBadgeText: {
    fontSize: 10,
    fontFamily: FONT_FAMILIES.bold,
  },
  emptyText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
    textAlign: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
});
