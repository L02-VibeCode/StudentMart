import { useEffect, useState, useSyncExternalStore } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { featuredCategories } from "../business/home-model";
import {
  emptySearchFilters,
  filterFields,
  validateFilterFields,
  type FilterFields,
  type SearchFilters,
  type SearchModel,
} from "../business/search-model";
import { CatalogSelector } from "./catalog-selector";
import { searchTypes } from "./search-screen";

export function FilterScreen({
  model,
  onBack,
  onApply,
}: {
  model: SearchModel;
  onBack(): void;
  onApply(filters: SearchFilters): void;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const [fields, setFields] = useState<FilterFields>(() => filterFields(state.filters));
  const [allCategories, setAllCategories] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const visibleCategories = (() => {
    if (allCategories) return state.catalog.categories;
    const top = featuredCategories(state.catalog.categories);
    if (fields.categoryId && !top.some(c => c.id === fields.categoryId)) {
      const selected = state.catalog.categories.find(c => c.id === fields.categoryId);
      if (selected) return [...top, selected];
    }
    return top;
  })();

  useEffect(() => {
    if (model.getSnapshot().catalogStatus === "idle") void model.loadCatalog();
  }, [model]);

  const set = <K extends keyof FilterFields>(key: K, value: FilterFields[K]) => {
    setFields(current => ({
      ...current,
      [key]: value,
      ...(key === "type" && value !== "SELL" ? { min: "", max: "" } : {}),
    }));
    setErrors({});
  };

  const apply = () => {
    if (state.catalogStatus !== "ready") {
      setErrors({ catalog: "Chưa tải được danh mục và khu vực. Hãy thử lại." });
      return;
    }
    const result = validateFilterFields(fields, state.catalog);
    setErrors(result.errors);
    if (result.filters) onApply(result.filters);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại, không áp dụng thay đổi"
            onPress={onBack}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Text style={styles.arrow}>←</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            Bộ lọc
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setFields(filterFields(emptySearchFilters()));
              setErrors({});
            }}
            style={styles.reset}
          >
            <Text style={styles.orange}>Đặt lại</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.section}>
            <Text style={styles.heading}>Loại tin đăng</Text>
            <View style={styles.chips}>
              {searchTypes.map(([type, label]) => {
                const active = fields.type === type;
                return (
                  <Pressable
                    key={type}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => set("type", type)}
                    style={[styles.chip, active && styles.selected]}
                  >
                    <Text style={active ? styles.orange : styles.text}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.heading}>Danh mục</Text>
              {state.catalog.categories.length > 6 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: allCategories }}
                  onPress={() => setAllCategories(!allCategories)}
                  style={styles.toggleBtn}
                >
                  <Text style={styles.orange}>{allCategories ? "Thu gọn" : "Xem tất cả"}</Text>
                </Pressable>
              )}
            </View>
            <View style={styles.chips}>
              {[{ id: "", name: "Tất cả" }, ...visibleCategories].map(category => {
                const active = (fields.categoryId ?? "") === category.id;
                return (
                  <Pressable
                    key={category.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => set("categoryId", category.id || null)}
                    style={[styles.chip, active && styles.selected]}
                  >
                    <Text style={active ? styles.orange : styles.text}>{category.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            {!!errors.categoryId && (
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {errors.categoryId}
              </Text>
            )}
          </View>

          <View style={styles.section}>
            <CatalogSelector
              label="Khu vực"
              items={[{ id: "", name: "Tất cả khu vực" }, ...state.catalog.areas]}
              value={fields.areaId ?? ""}
              status={state.catalogStatus}
              onSelect={id => set("areaId", id || null)}
              onRetry={() => {
                void model.loadCatalog();
              }}
              error={errors.areaId}
            />
            {(state.catalogStatus === "error" ||
              state.catalogStatus === "idle" ||
              state.catalogStatus === "loading") && (
              <Text style={styles.muted}>
                {state.catalogStatus === "error"
                  ? "Chưa tải được bộ lọc. Nội dung bạn chọn vẫn được giữ."
                  : "Đang tải danh mục và khu vực…"}
              </Text>
            )}
            {state.catalogStatus === "error" && (
              <Pressable
                accessibilityRole="button"
                style={styles.retry}
                onPress={() => {
                  void model.loadCatalog();
                }}
              >
                <Text style={styles.orange}>Tải lại danh mục và khu vực</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.heading}>Khoảng giá</Text>
            {fields.type !== "SELL" && (
              <Text style={styles.muted}>
                Khoảng giá chỉ áp dụng cho tin bán. Chọn loại “Tin bán” để lọc theo giá.
              </Text>
            )}
            <View style={styles.priceRow}>
              {(
                [
                  ["min", "Giá / ngân sách tối thiểu", "0 đ"],
                  ["max", "Giá / ngân sách tối đa", "Không giới hạn"],
                ] as const
              ).map(([key, label, placeholder]) => (
                <View key={key} style={styles.priceField}>
                  <Text style={styles.small}>{label}</Text>
                  <TextInput
                    accessibilityLabel={label}
                    editable={fields.type === "SELL"}
                    keyboardType="number-pad"
                    value={fields[key]}
                    placeholder={placeholder}
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, fields.type !== "SELL" && styles.disabled]}
                    onChangeText={value => set(key, value)}
                  />
                  {!!errors[key] && (
                    <Text accessibilityLiveRegion="polite" style={styles.error}>
                      {errors[key]}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          </View>

          {!!errors.catalog && (
            <Text accessibilityRole="alert" style={styles.error}>
              {errors.catalog}
            </Text>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: state.catalogStatus === "loading" }}
            disabled={state.catalogStatus === "loading"}
            onPress={apply}
            style={({ pressed }) => [
              styles.apply,
              state.catalogStatus === "loading" && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.applyText}>Áp dụng bộ lọc</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 8,
    minHeight: 54,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  back: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  arrow: { fontSize: 22, color: colors.textPrimary, fontWeight: "600" },
  title: { flex: 1, textAlign: "center", fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  reset: { minWidth: 64, height: 40, justifyContent: "center", alignItems: "flex-end" },
  content: {
    padding: 20,
    gap: 22,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingBottom: 32,
  },
  section: { gap: 10 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  toggleBtn: { minHeight: 34, justifyContent: "center", paddingHorizontal: 4 },
  heading: { color: colors.textPrimary, fontSize: 16, fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: colors.surface,
    minHeight: 38,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
  },
  selected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primarySoftBorder,
  },
  text: { color: colors.textPrimary, fontSize: 13.5, fontWeight: "500" },
  orange: { color: colors.primary, fontSize: 13.5, fontWeight: "700" },
  muted: { color: colors.textSecondary, fontSize: 12.5, lineHeight: 19 },
  small: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  priceRow: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  priceField: { flex: 1, minWidth: 130, gap: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    fontSize: 14,
  },
  error: { color: colors.danger, fontSize: 12.5, lineHeight: 18 },
  retry: { minHeight: 38, justifyContent: "center" },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  apply: {
    minHeight: 48,
    width: "100%",
    maxWidth: 320,
    alignSelf: "center",
    backgroundColor: colors.primary,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  applyText: { color: colors.textOnPrimary, fontSize: 15.5, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.82 },
});
