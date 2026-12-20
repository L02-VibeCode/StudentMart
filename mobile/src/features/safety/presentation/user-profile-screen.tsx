import { useEffect, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { AuthButton } from "../../auth/presentation/auth-components";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { HomeIcon } from "../../listings/presentation/home-icon";
import { PublicListingCard } from "../../listings/presentation/public-listing-card";
import type { ModerationModel } from "../../moderation/business/moderation";
import type { PublicUserProfileData } from "../../profile/data/public-user-repository";

export type PublicUserTarget = {
  id: string;
  name: string;
  initials: string;
  school: string;
  area: string;
  verified: boolean;
};

export function UserProfileScreen({
  user,
  moderation,
  loadPublicProfile,
  onOpenListing,
  onBack,
  onChatWithUser,
  onReportUser,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  user: PublicUserTarget;
  moderation: ModerationModel;
  loadPublicProfile?: (userId: string) => Promise<PublicUserProfileData>;
  onOpenListing?: (listingId: string) => void;
  onBack(): void;
  onChatWithUser(): void;
  onReportUser(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat(): void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const state = useSyncExternalStore(moderation.subscribe, moderation.getSnapshot);
  const blocked = state.blocks.some(b => b.account.id === user.id);
  const pending = !!state.pendingAccounts[user.id];
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [profile, setProfile] = useState<PublicUserProfileData | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(!!loadPublicProfile);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    moderation.clearActionError();
    if (moderation.getSnapshot().blocksStatus === "idle") {
      void moderation.loadBlocks();
    }
  }, [moderation, user.id]);

  useEffect(() => {
    if (!loadPublicProfile) return;
    let active = true;
    setProfile(null);
    setAvatarFailed(false);
    setLoadingProfile(true);
    void loadPublicProfile(user.id)
      .then(data => {
        if (active) setProfile(data);
      })
      .catch(() => {
        /* Keep initial fallback context on transient error. */
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [loadPublicProfile, user.id]);

  const displayName = profile?.displayName ?? user.name;
  const verified = profile ? profile.verified : user.verified;
  const schoolLabel = profile ? profile.schoolName : user.verified ? user.school : null;
  const areaLabel = profile?.areaName ?? user.area;
  const listings = profile?.listings ?? [];

  async function confirmBlock() {
    const ok = await moderation.blockUser(user.id);
    if (ok) setBlockModalOpen(false);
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
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Thông tin người dùng
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          {profile?.avatarUrl && !avatarFailed ? (
            <Image
              source={{ uri: profile.avatarUrl }}
              accessibilityLabel={`Ảnh đại diện của ${displayName}`}
              style={styles.avatarImage}
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.initials}>{user.initials}</Text>
            </View>
          )}
          <Text style={styles.name}>{displayName}</Text>
          {!!schoolLabel && <Text style={styles.school}>{schoolLabel}</Text>}
          <View style={styles.metaRow}>
            <View style={[styles.verifiedBadge, !verified && styles.unverifiedBadge]}>
              <Text style={[styles.verifiedText, !verified && styles.unverifiedText]}>
                {verified ? "• Đã xác thực email trường" : "• Chưa xác thực email trường"}
              </Text>
            </View>
            {!!areaLabel && (
              <View style={styles.areaRow}>
                <HomeIcon name="pin" color={colors.textMuted} size={13} />
                <Text style={styles.areaText}>{areaLabel}</Text>
              </View>
            )}
          </View>
          {!!profile?.bio && <Text style={styles.bioText}>{profile.bio}</Text>}
          {blocked && (
            <View style={styles.blockedNotice}>
              <Text style={styles.blockedNoticeText}>
                Bạn đã chặn {displayName}. Hai bạn hiện không thể nhắn tin cho nhau.
              </Text>
            </View>
          )}
        </View>

        {!!state.actionError && (
          <View style={styles.errorBox}>
            <Text accessibilityRole="alert" style={styles.errorText}>
              {state.actionError}
            </Text>
          </View>
        )}

        <View style={styles.actionsCard}>
          {!blocked && (
            <Pressable
              accessibilityRole="button"
              disabled={pending}
              onPress={onChatWithUser}
              style={({ pressed }) => [styles.actionRow, styles.rowDivider, pressed && styles.pressed]}
            >
              <HomeIcon name="chat" color={colors.primary} size={19} />
              <Text style={styles.actionLabel}>Nhắn tin với {user.name}</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          )}

          <Pressable
            accessibilityRole="button"
            disabled={pending}
            onPress={onReportUser}
            style={({ pressed }) => [styles.actionRow, styles.rowDivider, pressed && styles.pressed]}
          >
            <HomeIcon name="flag" color={colors.textSecondary} size={19} />
            <Text style={styles.actionLabel}>Báo cáo tài khoản</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={pending}
            onPress={() => {
              moderation.clearActionError();
              if (blocked) void moderation.unblockUser(user.id);
              else setBlockModalOpen(true);
            }}
            style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
          >
            <HomeIcon name="ban" color={colors.danger} size={19} />
            <Text style={[styles.actionLabel, styles.dangerLabel]}>
              {pending
                ? "Đang cập nhật…"
                : blocked
                  ? "Bỏ chặn người dùng"
                  : "Chặn người dùng"}
            </Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </View>

        <View style={styles.listingsSection}>
          <Text accessibilityRole="header" style={styles.listingsTitle}>
            Tin đang hiển thị ({listings.length})
          </Text>
          {loadingProfile ? (
            <View style={styles.listingsEmpty}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.areaText}>Đang tải tin đăng…</Text>
            </View>
          ) : listings.length === 0 ? (
            <View style={styles.listingsEmpty}>
              <Text style={styles.areaText}>Người dùng này hiện chưa có tin đăng nào đang mở.</Text>
            </View>
          ) : (
            <View style={styles.listingsGrid}>
              {listings.map(item => (
                <View key={item.id} style={styles.listingCell}>
                  <PublicListingCard
                    item={item}
                    showType
                    onOpen={listingId => onOpenListing?.(listingId)}
                  />
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={blockModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!pending) setBlockModalOpen(false);
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <HomeIcon name="ban" color={colors.primary} size={26} />
            </View>
            <Text style={styles.modalTitle}>Chặn {user.name}?</Text>
            <Text style={styles.modalSub}>
              Bạn và {user.name} sẽ không thể nhắn tin cho nhau.
            </Text>

            <View style={styles.modalBullets}>
              <View style={styles.bulletRow}>
                <HomeIcon name="bell-off" color={colors.textSecondary} size={18} />
                <Text style={styles.bulletText}>
                  {user.name} sẽ không được thông báo về việc bị chặn.
                </Text>
              </View>
              <View style={styles.bulletRow}>
                <HomeIcon name="refresh" color={colors.textSecondary} size={18} />
                <Text style={styles.bulletText}>Bạn có thể bỏ chặn bất cứ lúc nào.</Text>
              </View>
            </View>

            {!!state.actionError && (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {state.actionError}
              </Text>
            )}

            <View style={styles.modalActions}>
              <AuthButton
                label={pending ? "Đang chặn…" : "Chặn người dùng"}
                loading={pending}
                onPress={() => {
                  void confirmBlock();
                }}
              />
              <AuthButton
                variant="secondary"
                label="Hủy"
                disabled={pending}
                onPress={() => setBlockModalOpen(false)}
              />
            </View>
          </View>
        </View>
      </Modal>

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
  backArrow: { fontSize: 22, color: colors.textPrimary, fontWeight: "600" },
  headerTitle: { fontSize: 19, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  content: {
    padding: 16,
    gap: 14,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surfaceMuted,
  },
  initials: { fontSize: 24, fontWeight: "700", color: colors.primaryText },
  name: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  school: { fontSize: 14, color: colors.textSecondary, textAlign: "center" },
  bioText: { fontSize: 13.5, lineHeight: 20, color: colors.textSecondary, textAlign: "center", marginTop: 4 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "center" },
  verifiedBadge: {
    backgroundColor: colors.successBg,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  unverifiedBadge: {
    backgroundColor: colors.warningBg,
  },
  verifiedText: { color: colors.success, fontSize: 12, fontWeight: "600" },
  unverifiedText: { color: colors.warningText },
  listingsSection: { gap: 10, marginTop: 4, paddingBottom: 12 },
  listingsTitle: { fontSize: 16, fontWeight: "700", color: colors.textPrimary },
  listingsEmpty: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  listingsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  listingCell: { width: "48.2%" },
  areaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  areaText: { fontSize: 12.5, color: colors.textSecondary },
  blockedNotice: {
    marginTop: 6,
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    padding: 10,
    width: "100%",
  },
  blockedNoticeText: { color: colors.danger, fontSize: 12.5, textAlign: "center" },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: 12,
  },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  actionsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  actionRow: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
  },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  actionLabel: { flex: 1, fontSize: 14.5, fontWeight: "600", color: colors.textPrimary },
  dangerLabel: { color: colors.danger },
  chevron: { fontSize: 22, color: colors.textMuted },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: radius.xxl,
    padding: 22,
    gap: 14,
  },
  modalIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  modalSub: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  modalBullets: { gap: 10, marginVertical: 4 },
  bulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  bulletText: { flex: 1, fontSize: 13.5, lineHeight: 19, color: colors.textSecondary },
  modalActions: { gap: 10, marginTop: 4 },
});
