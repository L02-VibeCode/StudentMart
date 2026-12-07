import { useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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
  onProfile: () => void;
  onEdit: () => void;
  onVerify: () => void;
  onMyListings: () => void;
};

function Avatar({ name, url }: { name: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  return url && !failed
    ? <Image source={{ uri: url }} accessibilityLabel={`Ảnh đại diện của ${name}`} style={styles.avatar} onError={() => setFailed(true)} />
    : <View style={[styles.avatar, styles.avatarFallback]} accessibilityLabel="Ảnh đại diện mặc định"><Text style={styles.initials}>{profileInitials(name)}</Text></View>;
}

function SettingRow({ icon, label, status, onPress, disabled = false, last = false }: {
  icon: HomeIconName;
  label: string;
  status?: string;
  onPress?: () => void;
  disabled?: boolean;
  last?: boolean;
}) {
  return <Pressable
    accessibilityRole={disabled ? undefined : "button"}
    accessibilityState={{ disabled }}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => [styles.settingRow, !last && styles.rowDivider, pressed && styles.pressed, disabled && styles.unavailableRow]}
  >
    <View style={styles.rowIcon}><HomeIcon name={icon} color={disabled ? "#8A8A8A" : "#B64800"} size={19} /></View>
    <Text style={styles.rowLabel}>{label}</Text>
    {!!status && <Text style={[styles.rowStatus, !disabled && styles.rowStatusActive]}>{status}</Text>}
    {!disabled && <Text accessibilityElementsHidden importantForAccessibility="no" style={styles.chevron}>›</Text>}
  </Pressable>;
}

export function AccountScreen({ model, onEndSession, onBrowse, onCategories, onCreate, onProfile, onEdit, onVerify, onMyListings }: Props) {
  const { state, retry } = useProfileViewModel(model);
  function confirm() {
    Alert.alert("Đăng xuất?", "Thông tin đăng nhập và dữ liệu riêng sẽ được dọn trên thiết bị này. Dữ liệu tài khoản trên máy chủ được giữ nguyên.", [
      { text: "Hủy", style: "cancel" }, { text: "Đăng xuất", style: "destructive", onPress: () => { void onEndSession(); } },
    ]);
  }
  const account = state.account;
  const details = account ? profileDetails(account) : null;
  return <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.content}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Cá nhân</Text>
          <Text style={styles.brand}>StudentMart</Text>
        </View>
        {(state.status === "loading" || state.status === "idle") && <View style={styles.panel} accessibilityLiveRegion="polite">
          <ActivityIndicator color="#AD4709" />
          <Text style={styles.muted}>Đang tải hồ sơ của bạn…</Text>
        </View>}
        {state.status === "error" && <View style={styles.panel} accessibilityLiveRegion="polite">
          <Text style={styles.body}>{state.message}</Text>
          <AuthButton label="Thử lại" onPress={retry} />
        </View>}
        {account && details && <>
          <View style={styles.identityCard}>
            <Avatar key={account.avatarUrl ?? "default"} name={account.displayName} url={account.avatarUrl} />
            <View style={styles.identityText}>
              <Text style={styles.name} accessibilityRole="header">{account.displayName}</Text>
              <Text style={styles.school}>{details.school}</Text>
              <Text style={styles.muted}>Trường tự khai</Text>
              <View style={styles.location}><HomeIcon name="home" color="#686868" size={14} /><Text style={styles.muted}>{details.area}</Text></View>
            </View>
          </View>
          <View style={styles.verificationCard}>
            <View style={[styles.badge, details.verified ? styles.verified : styles.unverified]}>
              <Text style={[styles.badgeMark, details.verified ? styles.verifiedText : styles.unverifiedText]}>{details.verified ? "✓" : "!"}</Text>
              <Text style={[styles.badgeText, details.verified ? styles.verifiedText : styles.unverifiedText]}>
                {details.verified ? "Đã xác thực email trường" : "Chưa xác thực email trường"}
              </Text>
            </View>
            <Text style={styles.verificationNote}>Nhãn xác nhận quyền truy cập email trường tại thời điểm xác thực; không bảo đảm danh tính, uy tín hay chất lượng hàng.</Text>
          </View>
          <View style={styles.bioCard}>
            <Text style={styles.sectionLabel}>Giới thiệu</Text>
            <Text style={[styles.body, !account.bio?.trim() && styles.muted]}>{details.bio}</Text>
          </View>
          <AuthButton label="Chỉnh sửa hồ sơ" onPress={onEdit} />
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Tài khoản & cài đặt</Text>
            <View style={styles.settingsCard}>
              <SettingRow icon="book" label="Tin của tôi" onPress={onMyListings} />
              <SettingRow icon="bell" label="Cài đặt thông báo" status="Chưa sẵn sàng" disabled />
              <SettingRow icon="person" label="Danh sách tài khoản đã chặn" status="Chưa sẵn sàng" disabled />
              <SettingRow icon="mail" label="Xác thực email trường" status={details.verified ? "Đã xác thực" : "Chưa xác thực"} onPress={onVerify} last />
            </View>
          </View>
          <View style={styles.accountCard}>
            <Text style={styles.sectionLabel}>Email đăng nhập</Text>
            <Text selectable style={styles.body}>{account.email}</Text>
          </View>
        </>}
        <Pressable accessibilityRole="button" onPress={confirm} style={({ pressed }) => [styles.logout, pressed && styles.pressed]}>
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </Pressable>
      </View>
    </ScrollView>
    <BottomNavigation active="profile" onHome={onBrowse} onCategories={onCategories} onCreate={onCreate} onProfile={onProfile} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F5F5F5" },
  page: { flexGrow: 1, alignItems: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  content: { width: "100%", maxWidth: 480, gap: 14 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 8 },
  title: { fontSize: 26, fontWeight: "700", color: "#252525" },
  brand: { fontSize: 16, fontWeight: "700", color: "#AD4709" },
  identityCard: { flexDirection: "row", alignItems: "center", gap: 16, padding: 18, backgroundColor: "#FFFFFF", borderRadius: 16 },
  identityText: { flex: 1, gap: 4 },
  avatar: { width: 76, height: 76, borderRadius: 38 },
  avatarFallback: { backgroundColor: "#FCE4D0", justifyContent: "center", alignItems: "center" },
  initials: { color: "#8E3906", fontSize: 25, fontWeight: "700" },
  name: { fontSize: 21, lineHeight: 28, fontWeight: "700", color: "#252525" },
  school: { color: "#363636", fontSize: 15, lineHeight: 21, fontWeight: "600" },
  body: { color: "#363636", fontSize: 15, lineHeight: 22 },
  muted: { color: "#616161", fontSize: 13, lineHeight: 19 },
  location: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  verificationCard: { padding: 14, gap: 10, backgroundColor: "#FFFFFF", borderRadius: 14 },
  badge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 18, paddingHorizontal: 11, paddingVertical: 7 },
  badgeMark: { fontSize: 13, fontWeight: "800" },
  badgeText: { fontSize: 13, fontWeight: "700" },
  verified: { backgroundColor: "#E8F5EE" },
  verifiedText: { color: "#246341" },
  unverified: { backgroundColor: "#FFF1E3" },
  unverifiedText: { color: "#8E3906" },
  verificationNote: { color: "#616161", fontSize: 12, lineHeight: 18 },
  bioCard: { padding: 14, gap: 6, backgroundColor: "#FFFFFF", borderRadius: 14 },
  sectionLabel: { color: "#616161", fontSize: 13, fontWeight: "600" },
  section: { gap: 8 },
  sectionTitle: { fontSize: 15, color: "#616161", fontWeight: "600", paddingHorizontal: 2 },
  settingsCard: { borderRadius: 14, backgroundColor: "#FFFFFF", overflow: "hidden" },
  settingRow: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 13, paddingVertical: 10 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E1E1E1" },
  rowIcon: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  rowLabel: { flex: 1, color: "#292929", fontSize: 14, fontWeight: "500" },
  rowStatus: { color: "#777777", fontSize: 11, textAlign: "right" },
  rowStatusActive: { color: "#8E3906", fontWeight: "600" },
  chevron: { color: "#777777", fontSize: 23, lineHeight: 25, marginLeft: 1 },
  unavailableRow: { opacity: 0.8 },
  accountCard: { padding: 14, gap: 6, backgroundColor: "#FFFFFF", borderRadius: 14 },
  logout: { minHeight: 50, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: "#E2E2E2" },
  logoutText: { color: "#363636", fontWeight: "700", fontSize: 15 },
  panel: { backgroundColor: "#FFFFFF", padding: 24, borderRadius: 14, gap: 18 },
  pressed: { opacity: 0.72 },
});
