import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthButton } from "../../auth/presentation/auth-components";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { HomeIcon } from "../../listings/presentation/home-icon";
import type { PrivateAccount } from "../../auth/business/auth";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import { SchoolVerificationForm } from "./school-verification-form";

type Props = {
  origin?: string;
  auth?: AuthCoordinator;
  account?: PrivateAccount;
  verified: boolean;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onProfile(): void;
};

export function SchoolVerificationScreen({ origin, auth, account, verified, onBack, onHome, onCategories, onCreate, onProfile }: Props) {
  return <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại hồ sơ" onPress={onBack} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
            <Text style={styles.backMark}>‹</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>Xác thực email trường</Text>
        </View>
        <View style={styles.hero}>
          <View style={[styles.iconCircle, verified && styles.iconVerified]}>
            <HomeIcon name="mail" color={verified ? "#246341" : "#B64800"} size={28} />
          </View>
          <Text style={styles.statusTitle}>{verified ? "Email trường đã xác thực" : "Xác thực email trường"}</Text>
          <Text style={styles.description}>
            {verified
              ? "Tài khoản của bạn đã có trạng thái xác thực từ máy chủ."
              : "Chọn trường và nhận mã OTP qua email trường để xác thực tài khoản."}
          </Text>
          <View style={[styles.statusBadge, verified ? styles.badgeVerified : styles.badgePending]}>
            <Text style={[styles.statusBadgeText, verified ? styles.badgeVerifiedText : styles.badgePendingText]}>
              {verified ? "✓  Đã xác thực email trường" : "•  Chưa xác thực email trường"}
            </Text>
          </View>
        </View>
        <View style={styles.infoCard}>
          <View style={styles.infoIcon}><HomeIcon name="book" color="#8E3906" size={18} /></View>
          <Text style={styles.infoText}>Xác thực email trường là tùy chọn. Nhãn chỉ xác nhận quyền truy cập email tại thời điểm xác thực; không bảo đảm danh tính, độ tin cậy hay chất lượng sản phẩm.</Text>
        </View>
        {!verified && <Text style={styles.availabilityNote}>Bạn vẫn có thể sử dụng các chức năng được phép khi chưa xác thực. Email đăng nhập không được tự động xem là email trường.</Text>}
        {origin && auth && account ? <SchoolVerificationForm origin={origin} auth={auth} account={account} onBack={onBack} /> : <AuthButton label="Quay về hồ sơ" onPress={onBack} />}
      </View>
    </ScrollView>
    <BottomNavigation active="profile" onHome={onHome} onCategories={onCategories} onCreate={onCreate} onProfile={onProfile} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F5F5F5" },
  page: { flexGrow: 1, alignItems: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  content: { width: "100%", maxWidth: 480, gap: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  backButton: { width: 44, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  backMark: { color: "#363636", fontSize: 34, lineHeight: 38 },
  title: { flex: 1, color: "#252525", fontSize: 20, fontWeight: "700" },
  hero: { alignItems: "center", gap: 14, padding: 22, backgroundColor: "#FFFFFF", borderRadius: 16 },
  iconCircle: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: "#FFF1E3" },
  iconVerified: { backgroundColor: "#E8F5EE" },
  statusTitle: { color: "#252525", fontSize: 20, lineHeight: 27, fontWeight: "700", textAlign: "center" },
  description: { color: "#616161", fontSize: 14, lineHeight: 21, textAlign: "center" },
  statusBadge: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8 },
  badgeVerified: { backgroundColor: "#E8F5EE" },
  badgePending: { backgroundColor: "#FFF1E3" },
  statusBadgeText: { fontSize: 13, fontWeight: "700" },
  badgeVerifiedText: { color: "#246341" },
  badgePendingText: { color: "#8E3906" },
  infoCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14, backgroundColor: "#FFF1E3", borderRadius: 12 },
  infoIcon: { paddingTop: 1 },
  infoText: { flex: 1, color: "#66330E", fontSize: 13, lineHeight: 20 },
  availabilityNote: { color: "#616161", fontSize: 13, lineHeight: 20, paddingHorizontal: 2 },
  pressed: { opacity: 0.72 },
});
