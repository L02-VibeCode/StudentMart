import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import type { SearchModel, SearchType } from "../business/search-model";
import type { PublicListingCard as Card } from "../business/home-model";
import { PublicListingCard } from "./public-listing-card";
import { HomeIcon } from "./home-icon";
import { BottomNavigation } from "./bottom-navigation";

export const searchTypes: [SearchType, string][] = [
  ["ALL", "Tất cả"],
  ["SELL", "Tin bán"],
  ["BUY", "Tìm mua"],
  ["EXCHANGE", "Trao đổi"],
];

export function SearchScreen({
  model,
  onBack,
  onFilter,
  onListing,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  model: SearchModel;
  onBack(): void;
  onFilter(): void;
  onListing(id: string): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat?: () => void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const list = useRef<FlatList<Card>>(null);
  const { width, fontScale } = useWindowDimensions();
  const initialOffset = useRef(state.scrollOffset);
  const restored = useRef(false);
  const columns = width < 340 || fontScale >= 1.6 ? 1 : 2;

  useEffect(() => {
    if (model.getSnapshot().catalogStatus === "idle") void model.loadCatalog();
  }, [model]);

  const restoreScroll = () => {
    if (restored.current) return;
    restored.current = true;
    if (initialOffset.current > 0) {
      list.current?.scrollToOffset({ offset: initialOffset.current, animated: false });
    }
  };
  const resetScroll = () => list.current?.scrollToOffset({ offset: 0, animated: false });

  const category =
    state.catalog.categories.find(c => c.id === state.filters.categoryId)?.name ?? "Danh mục";
  const area = state.catalog.areas.find(c => c.id === state.filters.areaId)?.name ?? "Khu vực";
  const price =
    state.filters.min === null && state.filters.max === null
      ? "Giá"
      : `${state.filters.min?.toLocaleString("vi-VN") ?? "0"}–${state.filters.max?.toLocaleString("vi-VN") ?? "∞"}đ`;

  const header = (
    <View style={styles.header}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          style={({ pressed }) => [styles.icon, pressed && styles.pressed]}
          onPress={onBack}
        >
          <Text style={styles.arrow}>‹</Text>
        </Pressable>
        <View style={styles.search}>
          <HomeIcon name="search" color={colors.textMuted} size={17} />
          <TextInput
            style={styles.input}
            accessibilityLabel="Từ khóa tìm kiếm"
            placeholder="Tìm kiếm sản phẩm..."
            placeholderTextColor={colors.textMuted}
            value={state.input}
            maxLength={120}
            onChangeText={model.setInput}
            returnKeyType="search"
            onSubmitEditing={() => {
              resetScroll();
              model.submit();
            }}
          />
          {!!state.input && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Xóa từ khóa"
              style={styles.clear}
              onPress={() => {
                resetScroll();
                model.clearQuery();
              }}
            >
              <Text style={styles.clearText}>×</Text>
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mở bộ lọc"
          style={({ pressed }) => [styles.icon, pressed && styles.pressed]}
          onPress={onFilter}
        >
          <HomeIcon name="filter" color={colors.textPrimary} size={20} />
        </Pressable>
      </View>

      <View style={styles.titleBlock}>
        <Text accessibilityRole="header" style={styles.title}>
          Kết quả tìm kiếm
        </Text>
        <Text style={styles.muted}>
          {state.total === undefined
            ? "Tìm thấy các tin đăng phù hợp"
            : `Tìm thấy ${state.total.toLocaleString("vi-VN")} tin đăng phù hợp`}
        </Text>
      </View>

      <View style={styles.chips}>
        {searchTypes.map(([type, label]) => {
          const active = state.filters.type === type;
          return (
            <Pressable
              key={type}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                resetScroll();
                model.selectType(type);
              }}
              style={[styles.chip, active && styles.selected]}
            >
              <Text style={active ? styles.orange : styles.text}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.summary}>
        {[
          { label: category, active: !!state.filters.categoryId },
          { label: area, active: !!state.filters.areaId },
          { label: price, active: state.filters.min !== null || state.filters.max !== null },
        ].map((item, index) => (
          <Pressable
            key={index}
            accessibilityRole="button"
            accessibilityLabel={`Chỉnh bộ lọc: ${item.label}`}
            style={[styles.summaryItem, item.active && styles.summaryActive]}
            onPress={onFilter}
          >
            <Text numberOfLines={1} style={[styles.small, item.active && styles.smallActive]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {state.items.length > 0 && (state.status === "error" || state.status === "unavailable") && (
        <Text accessibilityRole="alert" style={styles.error}>
          Chưa làm mới được kết quả. Các tin đã tải được giữ lại.
        </Text>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <FlatList
          ref={list}
          key={columns}
          data={state.items}
          numColumns={columns}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.content}
          columnWrapperStyle={columns === 2 ? styles.row : undefined}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          onContentSizeChange={restoreScroll}
          onScroll={event => {
            if (restored.current) model.rememberScroll(event.nativeEvent.contentOffset.y);
          }}
          scrollEventThrottle={100}
          refreshing={state.status === "loading" && !!state.items.length}
          onRefresh={() => {
            void model.refresh();
          }}
          onEndReached={() => {
            void model.loadMore();
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            state.status === "loading" ? (
              <View style={styles.panel}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.muted}>Đang tìm tin đăng…</Text>
              </View>
            ) : (
              <View style={styles.panel}>
                <Text style={styles.heading}>
                  {state.status === "unavailable"
                    ? "Tìm kiếm chưa sẵn sàng"
                    : state.status === "error"
                      ? "Chưa tải được kết quả"
                      : "Chưa có tin phù hợp"}
                </Text>
                <Text style={styles.muted}>
                  {state.status === "unavailable"
                    ? "Nguồn tin công khai chưa sẵn sàng. Bộ lọc và từ khóa của bạn vẫn được giữ."
                    : "Thử thay đổi từ khóa, bộ lọc hoặc kiểm tra kết nối mạng."}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  style={styles.retry}
                  onPress={() => {
                    void model.refresh();
                  }}
                >
                  <Text style={styles.orange}>Thử lại</Text>
                </Pressable>
              </View>
            )
          }
          renderItem={({ item }) => (
            <View style={{ flex: 1, maxWidth: columns === 2 ? "50%" : "100%", marginBottom: 12 }}>
              <PublicListingCard item={item} onOpen={onListing} showType showTime />
            </View>
          )}
          ListFooterComponent={
            state.loadingMore ? (
              <ActivityIndicator accessibilityLabel="Đang tải thêm" color={colors.primary} />
            ) : state.pageError ? (
              <Pressable
                accessibilityRole="button"
                style={styles.retry}
                onPress={() => {
                  void model.loadMore();
                }}
              >
                <Text style={styles.orange}>Chưa tải được trang tiếp theo · Thử lại</Text>
              </Pressable>
            ) : undefined
          }
        />
        <BottomNavigation
          active="home"
          onHome={onHome}
          onCategories={onCategories}
          onCreate={onCreate}
          onChat={onChat}
          onProfile={onProfile}
          unreadChatCount={unreadChatCount}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  header: { gap: 10, paddingBottom: 12 },
  top: { flexDirection: "row", gap: 8, paddingTop: 10, alignItems: "center" },
  icon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.78 },
  arrow: { fontSize: 28, color: colors.textPrimary, lineHeight: 32, marginTop: -2 },
  search: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 12,
    minHeight: 42,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: { flex: 1, color: colors.textPrimary, paddingHorizontal: 8, paddingVertical: 8, fontSize: 14 },
  clear: { minHeight: 40, minWidth: 34, alignItems: "center", justifyContent: "center" },
  clearText: { fontSize: 20, color: colors.textMuted },
  titleBlock: { gap: 2, marginTop: 2 },
  title: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  heading: { fontSize: 16, fontWeight: "700", color: colors.textPrimary },
  text: { color: colors.textSecondary, fontSize: 13.5, fontWeight: "500" },
  muted: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
    justifyContent: "center",
  },
  selected: { backgroundColor: colors.primarySoft },
  orange: { color: colors.primary, fontSize: 13.5, fontWeight: "700" },
  summary: { flexDirection: "row", gap: 8 },
  summaryItem: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: "35%",
  },
  summaryActive: {
    borderColor: colors.primarySoftBorder,
    backgroundColor: colors.primarySoft,
  },
  small: { color: colors.textSecondary, fontSize: 12, fontWeight: "500" },
  smallActive: { color: colors.primaryText, fontWeight: "600" },
  row: { gap: 10 },
  panel: {
    padding: 18,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
    marginBottom: 12,
  },
  retry: { minHeight: 38, justifyContent: "center" },
  error: { color: colors.danger, fontSize: 13.5 },
});
