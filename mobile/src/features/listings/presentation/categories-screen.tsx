import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { filterCatalog } from "../business/catalog-search";
import { featuredCategories, type HomeCategory } from "../business/home-model";
import type { SearchFilters, SearchModel, SearchType } from "../business/search-model";
import { BottomNavigation } from "./bottom-navigation";
import { HomeIcon, type HomeIconName } from "./home-icon";
import { searchTypes } from "./search-screen";

const PRICE_PRESETS: { id: string; label: string; min: number | null; max: number | null }[] = [
  { id: "all", label: "Tất cả giá", min: null, max: null },
  { id: "under100", label: "Dưới 100k", min: 0, max: 100000 },
  { id: "100to500", label: "100k – 500k", min: 100000, max: 500000 },
  { id: "over500", label: "Trên 500k", min: 500000, max: null },
];

const categoryIcon = (code: string): HomeIconName =>
  code.includes("BOOK") || code.includes("TEXTBOOK")
    ? "book"
    : code.includes("PHONE") || code.includes("TECH") || code.includes("COMPUTER") || code.includes("ELECTRONIC")
      ? "phone"
      : code.includes("APPLIANCE") || code.includes("HOUSE") || code.includes("KITCHEN")
        ? "appliance"
        : code.includes("FURNITURE")
          ? "furniture"
          : code.includes("CLOTHING") || code.includes("FASHION")
            ? "shirt"
            : code.includes("OTHER")
              ? "grid"
              : "appliance";

export function CategoriesScreen({
  searchModel,
  onBrowseFiltered,
  onOpenAdvancedFilter,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  searchModel: SearchModel;
  onBrowseFiltered(filters: SearchFilters): void;
  onOpenAdvancedFilter(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat?: () => void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const state = useSyncExternalStore(searchModel.subscribe, searchModel.getSnapshot);
  const [selectedType, setSelectedType] = useState<SearchType>("ALL");
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [pricePresetId, setPricePresetId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (searchModel.getSnapshot().catalogStatus === "idle") {
      void searchModel.loadCatalog();
    }
  }, [searchModel]);

  const activePrice = PRICE_PRESETS.find(p => p.id === pricePresetId) ?? PRICE_PRESETS[0];

  function openWithCategory(category?: HomeCategory) {
    const filters: SearchFilters = {
      type: selectedType,
      categoryId: category ? category.id : null,
      areaId: selectedAreaId,
      min: selectedType === "SELL" ? activePrice.min : null,
      max: selectedType === "SELL" ? activePrice.max : null,
    };
    onBrowseFiltered(filters);
  }

  const filteredCategories: HomeCategory[] = query.trim()
    ? (filterCatalog(state.catalog.categories, query) as HomeCategory[])
    : showAll
      ? state.catalog.categories
      : featuredCategories(state.catalog.categories);

  const hasActiveFilter =
    selectedType !== "ALL" || selectedAreaId !== null || pricePresetId !== "all";

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text accessibilityRole="header" style={styles.headerTitle}>
            Danh mục & Bộ lọc
          </Text>
          <Text style={styles.headerSub}>Chọn bộ lọc nhanh rồi nhấn vào danh mục</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mở bộ lọc nâng cao"
          onPress={onOpenAdvancedFilter}
          style={({ pressed }) => [styles.filterBtn, pressed && styles.pressed]}
        >
          <HomeIcon name="filter" color={colors.primary} size={18} />
          <Text style={styles.filterBtnText}>Bộ lọc</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.filterCard}>
          <View style={styles.filterHeaderRow}>
            <Text style={styles.cardTitle}>Bộ lọc sản phẩm</Text>
            {hasActiveFilter && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSelectedType("ALL");
                  setSelectedAreaId(null);
                  setPricePresetId("all");
                }}
              >
                <Text style={styles.resetText}>Đặt lại</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Loại tin</Text>
            <View style={styles.chipsWrap}>
              {searchTypes.map(([type, label]) => {
                const active = selectedType === type;
                return (
                  <Pressable
                    key={type}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setSelectedType(type);
                      if (type !== "SELL") setPricePresetId("all");
                    }}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {selectedType === "SELL" && (
            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Khoảng giá</Text>
              <View style={styles.chipsWrap}>
                {PRICE_PRESETS.map(preset => {
                  const active = pricePresetId === preset.id;
                  return (
                    <Pressable
                      key={preset.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                      onPress={() => setPricePresetId(preset.id)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {state.catalog.areas.length > 0 && (
            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Khu vực</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.areaRow}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: selectedAreaId === null }}
                  onPress={() => setSelectedAreaId(null)}
                  style={[styles.chip, selectedAreaId === null && styles.chipActive]}
                >
                  <Text style={[styles.chipText, selectedAreaId === null && styles.chipTextActive]}>
                    Tất cả khu vực
                  </Text>
                </Pressable>
                {state.catalog.areas.map(area => {
                  const active = selectedAreaId === area.id;
                  return (
                    <Pressable
                      key={area.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                      onPress={() => setSelectedAreaId(area.id)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {area.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={() => openWithCategory()}
            style={({ pressed }) => [styles.applyBtn, pressed && styles.pressed]}
          >
            <Text style={styles.applyBtnText}>Xem sản phẩm theo bộ lọc</Text>
          </Pressable>
        </View>

        <View style={styles.searchWrap}>
          <HomeIcon name="search" color={colors.textMuted} size={17} />
          <TextInput
            accessibilityLabel="Tìm nhanh danh mục"
            placeholder="Tìm nhanh danh mục..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            style={styles.searchInput}
          />
          {!!query && (
            <Pressable accessibilityRole="button" onPress={() => setQuery("")} style={styles.clearBtn}>
              <Text style={styles.clearText}>×</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {query.trim() ? "Danh mục phù hợp" : "Khám phá theo danh mục"}
          </Text>
          {!query.trim() && state.catalog.categories.length > 6 && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showAll }}
              onPress={() => setShowAll(!showAll)}
            >
              <Text style={styles.toggleText}>{showAll ? "Thu gọn" : "Xem tất cả"}</Text>
            </Pressable>
          )}
        </View>

        {state.catalogStatus === "loading" || state.catalogStatus === "idle" ? (
          <View style={styles.panel}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.muted}>Đang tải danh mục…</Text>
          </View>
        ) : state.catalogStatus === "error" ? (
          <View style={styles.panel}>
            <Text style={styles.muted}>Chưa tải được danh mục.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void searchModel.loadCatalog();
              }}
            >
              <Text style={styles.toggleText}>Thử tải lại</Text>
            </Pressable>
          </View>
        ) : filteredCategories.length === 0 ? (
          <View style={styles.panel}>
            <Text style={styles.muted}>Không tìm thấy danh mục phù hợp.</Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {filteredCategories.map(category => (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                accessibilityLabel={`Xem sản phẩm thuộc ${category.name}`}
                onPress={() => openWithCategory(category)}
                style={({ pressed }) => [styles.catCard, pressed && styles.pressed]}
              >
                <View style={styles.catIconBox}>
                  <HomeIcon name={categoryIcon(category.code)} color={colors.primary} size={22} />
                </View>
                <Text numberOfLines={2} style={styles.catName}>
                  {category.name}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <BottomNavigation
        active="categories"
        onHome={onHome}
        onCategories={onCategories}
        onCreate={onCreate}
        onChat={onChat}
        onProfile={onProfile}
        unreadChatCount={unreadChatCount}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  headerLeft: { flex: 1, gap: 2 },
  headerTitle: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  headerSub: { fontSize: 12, color: colors.textSecondary },
  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primarySoftBorder,
  },
  filterBtnText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  pressed: { opacity: 0.78 },
  content: {
    padding: 16,
    gap: 14,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingBottom: 28,
  },
  filterCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  filterHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  resetText: { fontSize: 13, fontWeight: "600", color: colors.primary },
  filterGroup: { gap: 6 },
  filterLabel: { fontSize: 12.5, fontWeight: "600", color: colors.textSecondary },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  areaRow: { gap: 6, paddingRight: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primarySoftBorder,
  },
  chipText: { fontSize: 12.5, fontWeight: "500", color: colors.textSecondary },
  chipTextActive: { color: colors.primary, fontWeight: "700" },
  applyBtn: {
    minHeight: 44,
    width: "100%",
    maxWidth: 300,
    alignSelf: "center",
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 2,
  },
  applyBtnText: { color: colors.textOnPrimary, fontSize: 14, fontWeight: "700" },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.textPrimary, paddingVertical: 8 },
  clearBtn: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  clearText: { fontSize: 20, color: colors.textMuted },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.textPrimary },
  toggleText: { fontSize: 13.5, fontWeight: "700", color: colors.primary },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  catCard: {
    width: "48.2%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  catName: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  muted: { fontSize: 13.5, color: colors.textSecondary },
});
