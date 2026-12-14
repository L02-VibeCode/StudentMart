import { useSyncExternalStore } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { HomeIcon } from "../../listings/presentation/home-icon";
import type { MockSafetyStore } from "../data/mock-safety-store";

export function BlockedUsersScreen({
  store,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  store: MockSafetyStore;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat(): void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const { blocked } = useSyncExternalStore(store.subscribe, store.getSnapshot);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={onBack}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Text style={styles.backArrow}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Danh sách tài khoản đã chặn
        </Text>
      </View>

      <FlatList
        data={blocked}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.content}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <View style={styles.emptyCircle}>
              <HomeIcon name="ban" color={colors.primary} size={26} />
            </View>
            <Text style={styles.emptyTitle}>Chưa có tài khoản nào bị chặn</Text>
            <Text style={styles.emptySub}>
              Các tài khoản bạn chặn sẽ xuất hiện tại đây. Bạn có thể bỏ chặn bất cứ lúc nào.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.avatar}>
              <Text style={styles.initials}>{item.initials}</Text>
            </View>
            <View style={styles.info}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>
                {item.school} · Chặn {item.blockedAt}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => store.unblockUser(item.id)}
              style={({ pressed }) => [styles.unblockBtn, pressed && styles.pressed]}
            >
              <Text style={styles.unblockText}>Bỏ chặn</Text>
            </Pressable>
          </View>
        )}
      />

      <BottomNavigation
        active="profile"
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
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  backBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  backArrow: { fontSize: 28, color: colors.textPrimary, lineHeight: 32, marginTop: -2 },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  content: { padding: 16, gap: 10, flexGrow: 1, maxWidth: 520, width: "100%", alignSelf: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontSize: 14, fontWeight: "700", color: colors.textSecondary },
  info: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  meta: { fontSize: 12, color: colors.textSecondary },
  unblockBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  unblockText: { fontSize: 13, fontWeight: "600", color: colors.textPrimary },
  emptyCard: {
    marginTop: 40,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  emptyCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.textPrimary },
  emptySub: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, textAlign: "center" },
});
