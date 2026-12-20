import { useEffect, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { HomeIcon } from "../../listings/presentation/home-icon";
import type { ModerationModel } from "../../moderation/business/moderation";

function initialsOf(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(p => p[0]?.toUpperCase() ?? "")
      .join("") || "SM"
  );
}

export function BlockedUsersScreen({
  model,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  model: ModerationModel;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat(): void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);

  useEffect(() => {
    void model.loadBlocks();
  }, [model]);

  function confirmUnblock(accountId: string, name: string) {
    Alert.alert(
      `Bỏ chặn ${name}?`,
      `Sau khi bỏ chặn, bạn và ${name} có thể nhắn tin lại theo quy định hiện tại.`,
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Bỏ chặn",
          onPress: () => {
            void model.unblockUser(accountId);
          },
        },
      ],
    );
  }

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

      {!!state.actionError && (
        <View style={styles.errorBanner}>
          <Text accessibilityRole="alert" style={styles.errorText}>
            {state.actionError}
          </Text>
        </View>
      )}

      <FlatList
        data={state.blocks}
        keyExtractor={item => item.account.id}
        contentContainerStyle={styles.content}
        refreshing={state.refreshing}
        onRefresh={() => {
          void model.refreshBlocks();
        }}
        onEndReached={() => {
          void model.loadMoreBlocks();
        }}
        onEndReachedThreshold={0.35}
        ListEmptyComponent={
          state.blocksStatus === "loading" || state.blocksStatus === "idle" ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.emptySub}>Đang tải danh sách tài khoản đã chặn…</Text>
            </View>
          ) : state.blocksStatus === "error" ? (
            <View style={styles.emptyCard}>
              <Text accessibilityRole="alert" style={styles.emptyTitle}>
                Chưa tải được danh sách
              </Text>
              <Text style={styles.emptySub}>{state.blocksError}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void model.loadBlocks();
                }}
                style={styles.retryBtn}
              >
                <Text style={styles.retryText}>Thử lại</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <View style={styles.emptyCircle}>
                <HomeIcon name="ban" color={colors.primary} size={26} />
              </View>
              <Text style={styles.emptyTitle}>Chưa có tài khoản nào bị chặn</Text>
              <Text style={styles.emptySub}>
                Các tài khoản bạn chặn sẽ xuất hiện tại đây. Bạn có thể bỏ chặn bất cứ lúc nào.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const busy = !!state.pendingAccounts[item.account.id];
          return (
            <View style={styles.row}>
              {item.account.avatarUrl ? (
                <Image source={{ uri: item.account.avatarUrl }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatar}>
                  <Text style={styles.initials}>{initialsOf(item.account.displayName)}</Text>
                </View>
              )}
              <View style={styles.info}>
                <Text style={styles.name}>{item.account.displayName}</Text>
                <Text style={styles.meta}>
                  Chặn lúc {new Date(item.blockedAt).toLocaleDateString("vi-VN")}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => confirmUnblock(item.account.id, item.account.displayName)}
                style={({ pressed }) => [
                  styles.unblockBtn,
                  busy && styles.disabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.unblockText}>{busy ? "Đang xử lý…" : "Bỏ chặn"}</Text>
              </Pressable>
            </View>
          );
        }}
        ListFooterComponent={
          state.loadingMore ? (
            <View style={styles.footer}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : state.pageError ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void model.loadMoreBlocks();
              }}
              style={styles.footer}
            >
              <Text style={styles.retryText}>{state.pageError} · Thử lại</Text>
            </Pressable>
          ) : undefined
        }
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
  disabled: { opacity: 0.55 },
  errorBanner: {
    marginHorizontal: 16,
    marginTop: 10,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errorText: { color: colors.danger, fontSize: 13 },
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
  avatarImage: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceMuted },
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
  retryBtn: { paddingVertical: 8, paddingHorizontal: 14 },
  retryText: { color: colors.primary, fontSize: 13.5, fontWeight: "700" },
  footer: { paddingVertical: 16, alignItems: "center" },
});
