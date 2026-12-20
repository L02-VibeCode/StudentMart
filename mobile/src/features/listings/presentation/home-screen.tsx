import { BottomNavigation } from "./bottom-navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  Alert,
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
import {
  featuredCategories,
  type HomeCategory,
  type HomeListingType,
  type HomeModel,
  type HomeSearchIntent,
  type PublicListingCard as Card,
} from "../business/home-model";
import { PublicListingCard } from "./public-listing-card";
import { HomeIcon, type HomeIconName } from "./home-icon";


const types: [HomeListingType, string][] = [
  ["SELL", "Tin bán"],
  ["BUY", "Tìm mua"],
  ["EXCHANGE", "Trao đổi"],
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

export function HomeScreen({
  model,
  onSearch,
  onFilter,
  onListing,
  onCategories,
  onCreate,
  onProfile,
  onChat,
  onNotifications,
  unreadNotifications = 0,
  unreadChatCount = 0,
  message = "",
}: {
  model: HomeModel;
  onSearch(intent: HomeSearchIntent): void;
  onFilter?: () => void;
  onListing(id: string): void;
  onCategories?: () => void;
  onCreate(): void;
  onProfile(): void;
  onChat?: () => void;
  onNotifications?: () => void;
  unreadNotifications?: number;
  unreadChatCount?: number;
  message?: string;
  showCategories?: boolean;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const [allCategories, setAllCategories] = useState(false);
  const list = useRef<FlatList<Card>>(null);
  const { width, fontScale } = useWindowDimensions();
  const columns = width < 340 || fontScale >= 1.6 ? 1 : 2;

  useEffect(() => {
    if (model.getSnapshot().catalogStatus === "idle") void model.loadCategories();
    if (model.getSnapshot().feedStatus === "idle") void model.load();
  }, [model]);

  const search = (category?: HomeCategory) =>
    onSearch({
      query: state.query.trim(),
      type: "ALL",
      ...(category ? { categoryId: category.id, categoryName: category.name } : {}),
    });

  const categories = allCategories ? state.categories : featuredCategories(state.categories);

  const header = (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <Text accessibilityRole="header" style={styles.brand}>
          StudentMart
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Thông báo"
          onPress={
            onNotifications ??
            (() =>
              Alert.alert(
                "Thông báo chưa sẵn sàng",
                "Chức năng thông báo sẽ sớm được cập nhật.",
              ))
          }
          style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
        >
          <HomeIcon name="bell" color={colors.textPrimary} size={20} />
          {unreadNotifications > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>
                {unreadNotifications > 9 ? "9+" : unreadNotifications}
              </Text>
            </View>
          )}
        </Pressable>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.search}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tìm kiếm tin đăng"
            onPress={() => search()}
            style={styles.searchIcon}
          >
            <HomeIcon name="search" color={colors.textMuted} size={18} />
          </Pressable>
          <TextInput
            accessibilityLabel="Tìm kiếm sản phẩm"
            placeholder="Tìm kiếm sản phẩm..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            value={state.query}
            onChangeText={model.setQuery}
            maxLength={120}
            returnKeyType="search"
            onSubmitEditing={() => search()}
          />
        </View>
        {onFilter && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mở bộ lọc sản phẩm"
            onPress={onFilter}
            style={({ pressed }) => [styles.filterBtn, pressed && styles.pressed]}
          >
            <HomeIcon name="filter" color={colors.textPrimary} size={20} />
          </Pressable>
        )}
      </View>

      <View style={styles.types}>
        {types.map(([type, label]) => {
          const active = state.type === type;
          return (
            <Pressable
              key={type}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => model.selectType(type)}
              style={[styles.type, active && styles.typeActive]}
            >
              <Text style={[styles.typeText, active && styles.typeActiveText]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {!!message && (
        <View style={styles.errorBanner}>
          <Text accessibilityRole="alert" style={styles.error}>
            {message}
          </Text>
        </View>
      )}

      <View style={styles.sectionRow}>
        <Text accessibilityRole="header" style={styles.heading}>
          Danh mục
        </Text>
        {state.categories.length > 6 && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: allCategories }}
            onPress={() => setAllCategories(!allCategories)}
            style={styles.smallButton}
          >
            <Text style={styles.link}>{allCategories ? "Thu gọn" : "Xem tất cả"}</Text>
          </Pressable>
        )}
      </View>

      {state.catalogStatus === "loading" ? (
        <ActivityIndicator accessibilityLabel="Đang tải danh mục" color={colors.primary} />
      ) : state.catalogStatus === "error" ? (
        <View style={styles.panel}>
          <Text style={styles.body}>Chưa tải được danh mục.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void model.loadCategories();
            }}
            style={styles.retry}
          >
            <Text style={styles.link}>Thử lại danh mục</Text>
          </Pressable>
        </View>
      ) : !categories.length ? (
        <Text style={styles.body}>Chưa có danh mục được cung cấp.</Text>
      ) : (
        <View style={styles.categoryGrid}>
          {categories.map(category => (
            <Pressable
              key={category.id}
              accessibilityRole="button"
              accessibilityLabel={`Xem tin thuộc danh mục ${category.name}`}
              onPress={() => search(category)}
              style={({ pressed }) => [styles.category, pressed && styles.pressed]}
            >
              <HomeIcon name={categoryIcon(category.code)} color={colors.primary} size={22} />
              <Text numberOfLines={2} style={styles.categoryText}>
                {category.name}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <Text accessibilityRole="header" style={styles.heading}>
        Tin đăng mới nhất
      </Text>

      {state.feedStatus === "error" && state.items.length > 0 && (
        <View style={styles.panel}>
          <Text accessibilityRole="alert" style={styles.body}>
            Chưa tải lại được tin. Các tin đã tải vẫn được giữ.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void model.refresh();
            }}
            style={styles.retry}
          >
            <Text style={styles.link}>Thử tải lại</Text>
          </Pressable>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <FlatList
          ref={list}
          key={columns}
          data={state.items}
          numColumns={columns}
          keyExtractor={item => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          columnWrapperStyle={columns === 2 ? styles.row : undefined}
          ListHeaderComponent={header}
          refreshing={state.feedStatus === "loading" && state.items.length > 0}
          onRefresh={() => {
            void model.loadCategories();
            void model.refresh();
          }}
          onEndReached={() => {
            void model.loadMore();
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            state.feedStatus === "loading" ? (
              <View style={styles.panel}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.body}>Đang tải tin đăng…</Text>
              </View>
            ) : (
              <View style={styles.panel}>
                <Text accessibilityLiveRegion="polite" style={styles.panelTitle}>
                  {state.feedStatus === "unavailable"
                    ? "Tin đăng mới chưa sẵn sàng"
                    : state.feedStatus === "error"
                      ? "Chưa tải được tin đăng"
                      : "Chưa có tin phù hợp"}
                </Text>
                <Text style={styles.body}>
                  {state.feedStatus === "unavailable"
                    ? "Danh sách tin công khai chưa được cung cấp trong phiên bản này. Bạn vẫn có thể đăng tin và quản lý tin của mình."
                    : state.feedStatus === "error"
                      ? "Kiểm tra kết nối mạng rồi thử lại."
                      : "Thử chọn loại tin hoặc danh mục khác."}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void model.refresh();
                  }}
                  style={styles.retry}
                >
                  <Text style={styles.link}>Thử tải lại</Text>
                </Pressable>
              </View>
            )
          }
          renderItem={({ item }) => (
            <View style={{ flex: 1, maxWidth: columns === 2 ? "50%" : "100%", marginBottom: 12 }}>
              <PublicListingCard item={item} onOpen={onListing} />
            </View>
          )}
          ListFooterComponent={
            state.loadingMore ? (
              <ActivityIndicator accessibilityLabel="Đang tải thêm tin" color={colors.primary} />
            ) : state.pageError ? (
              <View style={styles.panel}>
                <Text style={styles.body}>
                  Chưa tải được trang tiếp theo. Các tin đã tải vẫn được giữ.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void model.loadMore();
                  }}
                  style={styles.retry}
                >
                  <Text style={styles.link}>Thử tải thêm</Text>
                </Pressable>
              </View>
            ) : undefined
          }
        />
        <BottomNavigation
          active="home"
          onHome={() => {
            setAllCategories(false);
            list.current?.scrollToOffset({ offset: 0, animated: true });
          }}
          onCategories={() => {
            if (onCategories) {
              onCategories();
            } else {
              setAllCategories(!allCategories);
              list.current?.scrollToOffset({ offset: 0, animated: true });
            }
          }}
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
  header: { gap: 14, paddingBottom: 12 },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 52,
    paddingTop: 4,
  },
  brand: {
    color: colors.primary,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  bell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    borderWidth: 1.5,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  bellBadgeText: {
    color: colors.textOnPrimary,
    fontSize: 9.5,
    fontWeight: "700",
  },
  pressed: { opacity: 0.78 },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  search: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    minHeight: 46,
  },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  searchIcon: {
    minWidth: 42,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
    paddingVertical: 10,
    paddingRight: 12,
  },
  types: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  type: {
    minHeight: 38,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.pill,
    justifyContent: "center",
  },
  typeActive: { backgroundColor: colors.primarySoft },
  typeText: { fontSize: 14, color: colors.textSecondary, fontWeight: "500" },
  typeActiveText: { color: colors.primary, fontWeight: "700" },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  heading: { fontSize: 17, color: colors.textPrimary, fontWeight: "700" },
  smallButton: { minHeight: 36, justifyContent: "center", paddingHorizontal: 6 },
  link: { fontSize: 13.5, color: colors.primary, fontWeight: "600" },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  category: {
    width: "31.2%",
    flexGrow: 1,
    maxWidth: "32.5%",
    minHeight: 84,
    paddingHorizontal: 8,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  categoryText: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
    color: colors.textPrimary,
    fontWeight: "500",
  },
  row: { gap: 10 },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 10,
    marginBottom: 12,
  },
  panelTitle: {
    fontSize: 15.5,
    lineHeight: 22,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  body: { fontSize: 13.5, lineHeight: 20, color: colors.textSecondary },
  retry: { minHeight: 38, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 4 },
  errorBanner: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  error: { color: colors.danger, fontSize: 13.5, lineHeight: 20 },
});
