import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Alert,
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
import { AuthButton } from "../../auth/presentation/auth-components";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import type {
  ModerationModel,
  ReportReason,
  ReportTargetType,
} from "../../moderation/business/moderation";

export type ReportTarget = {
  targetType: ReportTargetType;
  targetId: string;
  title: string;
  meta: string;
  listingId?: string;
  listingTitle?: string;
  accountId?: string;
  accountName?: string;
};

const REASONS: [ReportReason, string][] = [
  ["SCAM", "Lừa đảo"],
  ["PROHIBITED_ITEM", "Hàng cấm"],
  ["SPAM", "Spam / trùng lặp"],
  ["OTHER", "Lý do khác"],
];

export function ReportScreen({
  model,
  initialTarget,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  model: ModerationModel;
  initialTarget: ReportTarget;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat(): void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const [targetType, setTargetType] = useState<ReportTargetType>(initialTarget.targetType);
  const [reason, setReason] = useState<ReportReason>("SCAM");
  const [details, setDetails] = useState("");

  useEffect(() => {
    model.clearReportStatus();
    return () => model.clearReportStatus();
  }, [model]);

  const canSwitchToListing = !!initialTarget.listingId;
  const canSwitchToAccount = !!initialTarget.accountId;
  const activeTargetId =
    targetType === "LISTING"
      ? initialTarget.listingId ?? initialTarget.targetId
      : initialTarget.accountId ?? initialTarget.targetId;
  const activeDisplayTitle =
    targetType === "LISTING"
      ? initialTarget.listingTitle ?? initialTarget.title
      : initialTarget.accountName ?? initialTarget.title;

  async function handleSubmit() {
    const record = await model.submitReport({
      targetType,
      targetId: activeTargetId,
      reason,
      description: details,
    });
    if (record) {
      Alert.alert(
        "Đã gửi báo cáo",
        "Báo cáo của bạn đã được máy chủ ghi nhận (trạng thái chờ xem xét). Cảm ơn bạn đã giúp cộng đồng an toàn hơn.",
        [{ text: "Đóng", onPress: onBack }],
      );
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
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
            Báo cáo vi phạm
          </Text>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.subtitle}>
            Giúp StudentMart giữ cộng đồng mua bán an toàn. Hãy cho chúng tôi biết vấn đề bạn gặp
            phải.
          </Text>

          <View style={styles.section}>
            <Text style={styles.label}>Bạn muốn báo cáo điều gì?</Text>
            <View style={styles.toggleRow}>
              {(
                [
                  ["LISTING", "Tin đăng", canSwitchToListing || targetType === "LISTING"],
                  ["ACCOUNT", "Tài khoản", canSwitchToAccount || targetType === "ACCOUNT"],
                ] as const
              ).map(([value, label, enabled]) => {
                const active = targetType === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active, disabled: !enabled || state.reportBusy }}
                    disabled={!enabled || state.reportBusy}
                    onPress={() => {
                      setTargetType(value);
                      model.clearReportStatus();
                    }}
                    style={[
                      styles.togglePill,
                      active && styles.togglePillActive,
                      !enabled && styles.toggleDisabled,
                    ]}
                  >
                    <Text style={[styles.toggleText, active && styles.toggleTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>
              {targetType === "LISTING" ? "Tin đăng bị báo cáo" : "Tài khoản bị báo cáo"}
            </Text>
            <View style={styles.targetBox}>
              <Text style={styles.targetTitle}>{activeDisplayTitle}</Text>
            </View>
            <Text style={styles.meta}>{initialTarget.meta}</Text>
          </View>

          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Lý do báo cáo</Text>
              <Text style={styles.hintRight}>Chọn một lý do</Text>
            </View>
            <View style={styles.reasonsGrid}>
              {REASONS.map(([code, label]) => {
                const active = reason === code;
                return (
                  <Pressable
                    key={code}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active, disabled: state.reportBusy }}
                    disabled={state.reportBusy}
                    onPress={() => {
                      setReason(code);
                      model.clearReportStatus();
                    }}
                    style={[styles.reasonChip, active && styles.reasonChipActive]}
                  >
                    <Text style={[styles.reasonText, active && styles.reasonTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Mô tả bổ sung</Text>
              <Text style={styles.hintRight}>
                {reason === "OTHER" ? "Bắt buộc khi chọn Lý do khác" : "Không bắt buộc"}
              </Text>
            </View>
            <TextInput
              value={details}
              onChangeText={v => {
                setDetails(v.slice(0, 1000));
                if (state.reportError) model.clearReportStatus();
              }}
              placeholder="Mô tả chi tiết vấn đề bạn gặp phải..."
              placeholderTextColor={colors.textMuted}
              multiline
              editable={!state.reportBusy}
              textAlignVertical="top"
              style={[styles.input, styles.textarea]}
            />
            <View style={styles.labelRow}>
              <Text style={styles.meta}>Không nhập thông tin cá nhân nhạy cảm.</Text>
              <Text style={styles.meta}>{details.length}/1000</Text>
            </View>
          </View>

          {!!state.reportError && (
            <View style={styles.errorBox}>
              <Text accessibilityRole="alert" style={styles.errorText}>
                {state.reportError}
              </Text>
            </View>
          )}

          <View style={{ marginTop: 4 }}>
            <AuthButton
              label={state.reportBusy ? "Đang gửi báo cáo…" : "Gửi báo cáo"}
              loading={state.reportBusy}
              disabled={state.reportBusy || (reason === "OTHER" && !details.trim())}
              onPress={() => {
                void handleSubmit();
              }}
            />
          </View>
        </ScrollView>

        <BottomNavigation
          active="profile"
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
  headerTitle: { fontSize: 19, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  content: {
    padding: 16,
    gap: 18,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingBottom: 28,
  },
  subtitle: { fontSize: 13.5, lineHeight: 20, color: colors.textSecondary },
  section: { gap: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  label: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  hintRight: { fontSize: 12, color: colors.textMuted },
  toggleRow: { flexDirection: "row", gap: 10 },
  togglePill: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  togglePillActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  toggleDisabled: { opacity: 0.45 },
  toggleText: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  toggleTextActive: { color: colors.primary, fontWeight: "700" },
  targetBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: "center",
  },
  targetTitle: { fontSize: 14.5, color: colors.textPrimary, fontWeight: "600" },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
    color: colors.textPrimary,
    minHeight: 48,
  },
  textarea: { minHeight: 112 },
  meta: { fontSize: 12, color: colors.textMuted },
  reasonsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  reasonChip: {
    width: "48%",
    flexGrow: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  reasonChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  reasonText: { fontSize: 13.5, fontWeight: "500", color: colors.textPrimary, textAlign: "center" },
  reasonTextActive: { color: colors.primary, fontWeight: "700" },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: 12,
  },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 19 },
});
