import { useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { AuthButton } from "../../auth/presentation/auth-components";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { HomeIcon, type HomeIconName } from "../../listings/presentation/home-icon";
import { profileDetails, profileInitials } from "../business/profile";
import type { ProfileModel } from "../business/profile-model";
import { useProfileViewModel } from "./use-profile-view-model";

type Props = {
  model: ProfileModel;
  onEndSession: () => Promise<void>;
  onBrowse: () => void;
  onCategories: () => void;
  onCreate: () => void;
  onChat?: () => void;
  onProfile: () => void;
  onEdit: () => void;
  onVerify: () => void;
  onMyListings: () => void;
  onChangePassword?: () => void;
  onNotificationSettings?: () => void;
  onBlockedUsers?: () => void;
  unreadChatCount?: number;
  blockedCount?: number;
  demoVerified?: boolean;
};

function Avatar({ name, url }: { name: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <Image
      source={{ uri: url }}
      accessibilityLabel={`Ảnh đại diện của ${name}`}
      style={styles.avatar}
      onError={() => setFailed(true)}
    />
  ) : (
    <View style={[styles.avatar, styles.avatarFallback]} accessibilityLabel="Ảnh đại diện mặc định">
      <Text style={styles.initials}>{profileInitials(name)}</Text>
    </View>
  );
}

function SettingRow({
  icon,
  label,
  status,
  onPress,
  last = false,
}: {
  icon: HomeIconName;
  label: string;
  status?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.settingRow, !last && styles.rowDivider, pressed && styles.pressed]}
    >
      <View style={styles.rowIcon}>
        <HomeIcon name={icon} color={colors.textSecondary} size={18} />
      </View>
      <Text style={styles.rowLabel}>{label}</Text>
      {!!status && <Text style={styles.rowStatus}>{status}</Text>}
      <Text accessibilityElementsHidden importantForAccessibility="no" style={styles.chevron}>
        ›
      </Text>
    </Pressable>
  );
}

export function AccountScreen({
  model,
  onEndSession,
  onBrowse,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  onEdit,
  onVerify,
  onMyListings,
  onChangePassword,
  onNotificationSettings,
  onBlockedUsers,
  unreadChatCount = 0,
  blockedCount = 0,
  demoVerified = false,
}: Props) {
  const { state, retry } = useProfileViewModel(model);

  function confirm() {
    Alert.alert(
      "Đăng xuất?",
      "Thông tin đăng nhập và dữ liệu riêng sẽ được dọn trên thiết bị này. Dữ liệu tài khoản trên máy chủ được giữ nguyên.",
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Đăng xuất",
          style: "destructive",
          onPress: () => {
            void onEndSession();
          },
        },
      ],
    );
  }

  const account = state.account;
  const details = account ? profileDetails(account) : null;
  const isVerified = !!(details?.verified || demoVerified);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              Cá nhân
            </Text>
            <Text style={styles.brand}>StudentMart</Text>
          </View>

          {(state.status === "loading" || state.status === "idle") && (
            <View style={styles.panel} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.muted}>Đang tải hồ sơ của bạn…</Text>
            </View>
          )}

          {state.status === "error" && (
            <View style={styles.panel} accessibilityLiveRegion="polite">
              <Text style={styles.body}>{state.message}</Text>
              <AuthButton label="Thử lại" onPress={retry} />
            </View>
          )}

          {account && details && (
            <>
              <View style={styles.profileCard}>
                <View style={styles.identityRow}>
                  <Avatar
                    key={account.avatarUrl ?? "default"}
                    name={account.displayName}
                    url={account.avatarUrl}
                  />
                  <View style={styles.identityText}>
                    <Text style={styles.name} accessibilityRole="header">
                      {account.displayName}
                    </Text>
                    {account.schoolVerification.status === "VERIFIED" &&
                      !!account.schoolVerification.school?.name && (
                        <Text style={styles.school}>{account.schoolVerification.school.name}</Text>
                      )}
                  </View>
                </View>

                <View style={styles.badgeAreaRow}>
                  <View style={[styles.badge, isVerified ? styles.verified : styles.unverified]}>
                    <Text
                      style={[
                        styles.badgeText,
                        isVerified ? styles.verifiedText : styles.unverifiedText,
                      ]}
                    >
                      {isVerified ? "• Đã xác thực email trường" : "• Chưa xác thực email trường"}
                    </Text>
                  </View>
                  <View style={styles.location}>
                    <HomeIcon name="pin" color={colors.textMuted} size={13} />
                    <Text style={styles.locationText}>{details.area}</Text>
                  </View>
                </View>

                {(!!account.phoneNumber?.trim() || !!account.address?.trim()) && (
                  <View style={styles.contactInfo}>
                    {!!account.phoneNumber?.trim() && (
                      <Text style={styles.contactRow}>SĐT: {account.phoneNumber}</Text>
                    )}
                    {!!account.address?.trim() && (
                      <Text style={styles.contactRow}>Địa chỉ: {account.address}</Text>
                    )}
                  </View>
                )}

                <AuthButton label="Chỉnh sửa hồ sơ" onPress={onEdit} />
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Tài khoản & cài đặt</Text>
                <View style={styles.settingsCard}>
                  <SettingRow icon="list" label="Tin của tôi" onPress={onMyListings} />
                  <SettingRow
                    icon="mail"
                    label="Xác thực email"
                    status={isVerified ? "Đã xác thực" : "Chưa xác thực"}
                    onPress={onVerify}
                  />
                  {onChangePassword ? (
                    <SettingRow
                      icon="eye"
                      label="Đổi mật khẩu"
                      onPress={onChangePassword}
                    />
                  ) : null}
                  <SettingRow
                    icon="bell"
                    label="Cài đặt thông báo"
                    onPress={onNotificationSettings}
                  />
                  <SettingRow
                    icon="ban"
                    label="Danh sách tài khoản đã chặn"
                    status={blockedCount > 0 ? `${blockedCount}` : undefined}
                    onPress={onBlockedUsers}
                    last
                  />
                </View>
              </View>

              {!!account.bio?.trim() && (
                <View style={styles.bioCard}>
                  <Text style={styles.sectionLabel}>Giới thiệu</Text>
                  <Text style={styles.body}>{details.bio}</Text>
                </View>
              )}
            </>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={confirm}
            style={({ pressed }) => [styles.logout, pressed && styles.pressed]}
          >
            <Text style={styles.logoutText}>Đăng xuất</Text>
          </Pressable>
        </View>
      </ScrollView>
      <BottomNavigation
        active="profile"
        onHome={onBrowse}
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
  page: { flexGrow: 1, alignItems: "center", paddingHorizontal: 16, paddingTop: 6, paddingBottom: 24 },
  content: { width: "100%", maxWidth: 480, gap: 14 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
  },
  title: { fontSize: 22, fontWeight: "700", color: colors.textPrimary },
  brand: { fontSize: 16, fontWeight: "800", color: colors.primary },
  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  identityRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  identityText: { flex: 1, gap: 2 },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  avatarFallback: {
    backgroundColor: colors.primarySoft,
    justifyContent: "center",
    alignItems: "center",
  },
  initials: { color: colors.primaryText, fontSize: 22, fontWeight: "700" },
  name: { fontSize: 19, lineHeight: 25, fontWeight: "700", color: colors.textPrimary },
  school: { color: colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: "500" },
  schoolMeta: { color: colors.textMuted, fontSize: 12 },
  badgeAreaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  badge: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  verified: { backgroundColor: colors.successBg },
  verifiedText: { color: colors.success },
  unverified: { backgroundColor: colors.primarySoft },
  unverifiedText: { color: colors.primaryText },
  badgeText: { fontSize: 12, fontWeight: "600" },
  location: { flexDirection: "row", alignItems: "center", gap: 4 },
  locationText: { color: colors.textSecondary, fontSize: 12.5 },
  contactInfo: { gap: 4, paddingTop: 2 },
  contactRow: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  section: { gap: 8 },
  sectionTitle: {
    fontSize: 13.5,
    color: colors.textSecondary,
    fontWeight: "600",
    paddingHorizontal: 2,
  },
  settingsCard: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  settingRow: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  rowIcon: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  rowLabel: { flex: 1, color: colors.textPrimary, fontSize: 14.5, fontWeight: "500" },
  rowStatus: { color: colors.textMuted, fontSize: 12 },
  chevron: { color: colors.textMuted, fontSize: 22, lineHeight: 24 },
  bioCard: {
    padding: 14,
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionLabel: { color: colors.textSecondary, fontSize: 12.5, fontWeight: "600" },
  body: { color: colors.textPrimary, fontSize: 14, lineHeight: 21 },
  muted: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  logout: {
    minHeight: 46,
    width: "100%",
    maxWidth: 320,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  logoutText: { color: colors.textPrimary, fontWeight: "600", fontSize: 14.5 },
  panel: {
    backgroundColor: colors.surface,
    padding: 20,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 14,
  },
  pressed: { opacity: 0.72 },
});
