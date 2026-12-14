import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import type { AvatarModel } from "../business/avatar-model";
import { AuthButton, AuthField } from "../../auth/presentation/auth-components";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { HomeIcon } from "../../listings/presentation/home-icon";
import type { ProfileEditModel } from "../business/profile-edit-model";

type Props = {
  model: ProfileEditModel;
  avatar: AvatarModel;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat?: () => void;
  onProfile(): void;
  onProfileSaved?: (result: { avatarUpdated: boolean; profileUpdated: boolean }) => void;
  unreadChatCount?: number;
};

export function ProfileEditScreen({
  model,
  avatar,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  onProfileSaved,
  unreadChatCount = 0,
}: Props) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const image = useSyncExternalStore(avatar.subscribe, avatar.getSnapshot);
  const [openCatalog, setOpenCatalog] = useState<"schools" | "areas" | null>(null);

  function leaveTo(destination: () => void) {
    if (state.busy || image.busy) return;
    if (model.dirty() || image.pending) {
      Alert.alert("Bỏ thay đổi chưa lưu?", "Nội dung chưa lưu sẽ bị bỏ.", [
        { text: "Tiếp tục sửa", style: "cancel" },
        { text: "Bỏ thay đổi", style: "destructive", onPress: destination },
      ]);
    } else destination();
  }

  useEffect(() => {
    avatar.reset();
    void model.load();
    return () => {
      model.reset();
      avatar.reset();
    };
  }, [model, avatar]);

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      leaveTo(onBack);
      return true;
    });
    return () => back.remove();
  });

  const errors = model.errors();
  const saving = state.busy || image.busy;
  const hasChanges = model.dirty() || !!image.pending;

  async function handleSave() {
    if (saving || !hasChanges) return;
    if (model.dirty() && Object.keys(errors).length > 0) return;
    let avatarUpdated = false;
    let profileUpdated = false;
    if (image.pending) {
      avatarUpdated = await avatar.upload();
    }
    if (model.dirty()) {
      profileUpdated = await model.save();
    }
    if (avatarUpdated || profileUpdated) {
      onProfileSaved?.({ avatarUpdated, profileUpdated });
    }
  }

  function toggleCatalog(kind: "schools" | "areas") {
    if (openCatalog === kind) {
      setOpenCatalog(null);
      return;
    }
    setOpenCatalog(kind);
    void model.loadCatalog(kind);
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
            accessibilityLabel="Quay lại hồ sơ"
            onPress={() => leaveTo(onBack)}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          >
            <Text style={styles.backMark}>‹</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            Chỉnh sửa hồ sơ
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.page}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.content}>
            <View style={styles.avatarCard}>
              <View style={styles.avatarPreview}>
                {image.pending ? (
                  <Image
                    source={{ uri: image.pending.uri }}
                    accessibilityLabel="Ảnh đại diện mới đã chọn"
                    style={styles.avatar}
                  />
                ) : image.avatarUrl ? (
                  <Image
                    source={{ uri: image.avatarUrl }}
                    accessibilityLabel="Ảnh đại diện hiện tại"
                    style={styles.avatar}
                  />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback]}>
                    <HomeIcon name="person" color={colors.primaryText} size={28} />
                  </View>
                )}
              </View>
              <View style={styles.avatarActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => {
                    void avatar.choose();
                  }}
                >
                  <Text style={styles.changePhotoLink}>Thay ảnh đại diện</Text>
                </Pressable>
                <Text style={image.pending ? styles.pendingHint : styles.helper}>
                  {image.pending
                    ? "Đã chọn ảnh mới. Bấm “Lưu thay đổi” để cập nhật ảnh đại diện."
                    : "Chọn ảnh để mọi người dễ nhận ra bạn."}
                </Text>
                {!!image.avatarUrl && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={saving}
                    onPress={() =>
                      Alert.alert(
                        "Xóa ảnh đại diện?",
                        "Thông tin tài khoản khác vẫn được giữ nguyên.",
                        [
                          { text: "Hủy", style: "cancel" },
                          {
                            text: "Xóa ảnh",
                            style: "destructive",
                            onPress: () => {
                              void avatar.remove();
                            },
                          },
                        ],
                      )
                    }
                  >
                    <Text style={styles.removeAvatarText}>Xóa ảnh hiện tại</Text>
                  </Pressable>
                )}
              </View>
            </View>

            {!!image.message && (
              <Text accessibilityLiveRegion="polite" style={styles.message}>
                {image.message}
              </Text>
            )}

            {state.status === "loading" || state.status === "idle" ? (
              <View style={styles.messageCard}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.helper}>Đang tải hồ sơ…</Text>
              </View>
            ) : state.status === "error" ? (
              <View style={styles.messageCard}>
                <Text style={styles.errorText}>{state.message}</Text>
                <AuthButton
                  label="Thử lại"
                  onPress={() => {
                    void model.load();
                  }}
                />
              </View>
            ) : (
              <>
                <View style={styles.formCard}>
                  <AuthField
                    label="Tên hiển thị"
                    value={state.draft.displayName}
                    error={errors.displayName}
                    editable={!state.busy}
                    returnKeyType="next"
                    onChangeText={value => model.change("displayName", value)}
                  />
                  <AuthField
                    label="Giới thiệu"
                    placeholder="Viết vài dòng ngắn giới thiệu về bạn..."
                    value={state.draft.bio}
                    error={errors.bio}
                    multiline
                    editable={!state.busy}
                    textAlignVertical="top"
                    onChangeText={value => model.change("bio", value)}
                  />
                </View>

                {(
                  [
                    [
                      "schools",
                      "declaredSchoolId",
                      "Trường (tự khai)",
                      "Thông tin tự khai, không phải thông tin đã xác thực.",
                    ],
                    [
                      "areas",
                      "areaId",
                      "Khu vực",
                      "Chọn thủ công, chỉ hiển thị khu vực chung.",
                    ],
                  ] as const
                ).map(([list, field, label, helper]) => {
                  const selected = state.draft[field];
                  const catalog = state.catalogs[list];
                  const isOpen = openCatalog === list;
                  const selectedName =
                    selected === null
                      ? "Chưa chọn"
                      : catalog.items.find(item => item.id === selected)?.name ??
                        (field === "declaredSchoolId"
                          ? state.original?.declaredSchool?.name
                          : state.original?.area?.name) ??
                        "Chưa chọn";
                  return (
                    <View key={field} style={styles.formCard}>
                      <View style={styles.selectHeader}>
                        <Text style={styles.fieldLabel}>{label}</Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ expanded: isOpen, disabled: state.busy }}
                          disabled={state.busy}
                          onPress={() => toggleCatalog(list)}
                          style={({ pressed }) => [
                            styles.selectButton,
                            isOpen && styles.selectButtonOpen,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text style={styles.selectedValue}>{selectedName}</Text>
                          <Text style={styles.selectChevron}>{isOpen ? "⌃" : "⌄"}</Text>
                        </Pressable>
                        <Text style={styles.helper}>{helper}</Text>
                      </View>
                      {isOpen && (
                        <View style={styles.dropdown} accessibilityRole="radiogroup">
                          {catalog.status === "loading" && (
                            <View style={styles.catalogFeedback}>
                              <ActivityIndicator size="small" color={colors.primary} />
                              <Text style={styles.helper}>Đang tải danh sách…</Text>
                            </View>
                          )}
                          {catalog.status === "error" && (
                            <View style={styles.catalogFeedback}>
                              <Text style={styles.errorText}>
                                Chưa tải được danh sách. Kiểm tra kết nối rồi thử lại.
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  void model.loadCatalog(list);
                                }}
                                style={styles.retryCatalog}
                              >
                                <Text style={styles.clearSelectionText}>Thử lại</Text>
                              </Pressable>
                            </View>
                          )}
                          {catalog.status === "ready" && catalog.items.length === 0 && (
                            <Text style={styles.emptyCatalog}>
                              {list === "schools"
                                ? "Danh mục trường hiện chưa có dữ liệu."
                                : "Danh mục khu vực hiện chưa có dữ liệu."}
                            </Text>
                          )}
                          {catalog.items.map((item, index) => {
                            const active = selected === item.id;
                            return (
                              <Pressable
                                key={item.id}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: active, disabled: state.busy }}
                                disabled={state.busy}
                                onPress={() => {
                                  model.change(field, item.id);
                                  setOpenCatalog(null);
                                }}
                                style={({ pressed }) => [
                                  styles.option,
                                  index > 0 && styles.optionDivider,
                                  active && styles.optionActive,
                                  pressed && styles.pressed,
                                ]}
                              >
                                <View style={[styles.radio, active && styles.radioActive]}>
                                  {active && <View style={styles.radioDot} />}
                                </View>
                                <Text style={[styles.optionText, active && styles.optionTextActive]}>
                                  {item.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                          {!!selected && (
                            <Pressable
                              accessibilityRole="button"
                              disabled={state.busy}
                              onPress={() => {
                                model.change(field, null);
                                setOpenCatalog(null);
                              }}
                              style={styles.clearSelection}
                            >
                              <Text style={styles.clearSelectionText}>
                                Bỏ chọn {label.toLowerCase()}
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}

                <View style={styles.privacyCard}>
                  <HomeIcon name="alert" color={colors.primary} size={17} />
                  <Text style={styles.privacyText}>
                    Không công khai email trường, số điện thoại hay địa chỉ riêng của bạn.
                  </Text>
                </View>

                {!!state.message && (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={state.message.includes("Chưa") ? styles.errorText : styles.successText}
                  >
                    {state.message}
                  </Text>
                )}

                <AuthButton
                  label="Lưu thay đổi"
                  loading={saving}
                  disabled={!hasChanges || (model.dirty() && Object.keys(errors).length > 0)}
                  onPress={() => {
                    void handleSave();
                  }}
                />
              </>
            )}
          </View>
        </ScrollView>
        <BottomNavigation
          active="profile"
          onHome={() => leaveTo(onHome)}
          onCategories={() => leaveTo(onCategories)}
          onCreate={() => leaveTo(onCreate)}
          onChat={onChat ? () => leaveTo(onChat) : undefined}
          onProfile={() => leaveTo(onProfile)}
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
  backButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  backMark: { color: colors.textPrimary, fontSize: 28, lineHeight: 32, marginTop: -2 },
  title: { color: colors.textPrimary, fontSize: 19, fontWeight: "700" },
  page: { flexGrow: 1, alignItems: "center", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24 },
  content: { width: "100%", maxWidth: 480, gap: 14 },
  avatarCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarPreview: { width: 64, height: 64 },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  avatarFallback: {
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarActions: { flex: 1, gap: 4 },
  changePhotoLink: { color: colors.primary, fontSize: 15, fontWeight: "700" },
  removeAvatarText: { color: colors.danger, fontSize: 12.5, fontWeight: "600", marginTop: 2 },
  fieldLabel: { color: colors.textPrimary, fontSize: 14, fontWeight: "600" },
  helper: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  pendingHint: { color: colors.primaryText, fontSize: 12, lineHeight: 17, fontWeight: "600" },
  pendingCard: { gap: 10, padding: 14, backgroundColor: colors.primarySoft, borderRadius: radius.lg },
  pendingText: { color: colors.warningText, fontSize: 13, lineHeight: 19 },
  message: { color: colors.textPrimary, fontSize: 13.5, lineHeight: 20 },
  messageCard: {
    padding: 16,
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    alignItems: "center",
  },
  errorText: { color: colors.danger, fontSize: 13.5, lineHeight: 20 },
  successText: { color: colors.success, fontSize: 13.5, lineHeight: 20 },
  formCard: {
    padding: 14,
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectHeader: { gap: 7 },
  selectButton: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  selectButtonOpen: { borderColor: colors.primary },
  selectedValue: { flex: 1, color: colors.textPrimary, fontSize: 14.5 },
  selectChevron: { color: colors.textSecondary, fontSize: 17 },
  dropdown: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    backgroundColor: colors.surface,
  },
  catalogFeedback: { gap: 8, paddingVertical: 12 },
  retryCatalog: { alignSelf: "flex-start", minHeight: 36, justifyContent: "center" },
  emptyCatalog: {
    padding: 11,
    color: colors.textSecondary,
    fontSize: 12,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
  },
  option: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4 },
  optionDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  optionActive: { backgroundColor: colors.primarySoft },
  optionText: { flex: 1, color: colors.textPrimary, fontSize: 14 },
  optionTextActive: { color: colors.primaryText, fontWeight: "600" },
  radio: {
    width: 18,
    height: 18,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  radioActive: { borderColor: colors.primary },
  radioDot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.primary },
  clearSelection: { alignSelf: "flex-start", minHeight: 38, justifyContent: "center" },
  clearSelectionText: { color: colors.primary, fontSize: 13, fontWeight: "600" },
  privacyCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 13,
    backgroundColor: colors.warningBg,
    borderRadius: radius.md,
  },
  privacyText: { flex: 1, color: colors.warningText, fontSize: 12.5, lineHeight: 18 },
  pressed: { opacity: 0.72 },
});
