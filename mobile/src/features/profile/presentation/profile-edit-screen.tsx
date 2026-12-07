import { useEffect, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, BackHandler, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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
  onProfile(): void;
};

export function ProfileEditScreen({ model, avatar, onBack, onHome, onCategories, onCreate, onProfile }: Props) {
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
    return () => { model.reset(); avatar.reset(); };
  }, [model, avatar]);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => { leaveTo(onBack); return true; });
    return () => back.remove();
  });
  const errors = model.errors();
  const saving = state.busy || image.busy;
  function toggleCatalog(kind: "schools" | "areas") {
    if (openCatalog === kind) {
      setOpenCatalog(null);
      return;
    }
    setOpenCatalog(kind);
    void model.loadCatalog(kind);
  }
  return <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.content}>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Quay lại hồ sơ" onPress={() => leaveTo(onBack)} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
              <Text style={styles.backMark}>‹</Text>
            </Pressable>
            <View style={styles.headerText}>
              <Text accessibilityRole="header" style={styles.title}>Chỉnh sửa hồ sơ</Text>
              <Text style={styles.subtitle}>Cập nhật thông tin hiển thị trên hồ sơ của bạn.</Text>
            </View>
          </View>
          <View style={styles.avatarCard}>
            <View style={styles.avatarPreview}>
              {image.pending
                ? <Image source={{ uri: image.pending.uri }} accessibilityLabel="Ảnh đại diện mới đã chọn" style={styles.avatar} />
                : image.avatarUrl
                  ? <Image source={{ uri: image.avatarUrl }} accessibilityLabel="Ảnh đại diện hiện tại" style={styles.avatar} />
                  : <View style={[styles.avatar, styles.avatarFallback]}><HomeIcon name="person" color="#8E3906" size={30} /></View>}
            </View>
            <View style={styles.avatarActions}>
              <Text style={styles.fieldLabel}>Ảnh đại diện</Text>
              <Text style={styles.helper}>Chọn ảnh rõ mặt để mọi người dễ nhận ra bạn.</Text>
              <AuthButton label="Chọn ảnh từ thư viện" disabled={saving} onPress={() => { void avatar.choose(); }} />
            </View>
          </View>
          {image.pending && <View style={styles.pendingCard}>
            <Text style={styles.pendingText}>Ảnh mới chưa được lưu. Tải ảnh lên để cập nhật riêng ảnh đại diện.</Text>
            <AuthButton label="Tải ảnh đã chọn lên" loading={image.busy} disabled={state.busy} onPress={() => { void avatar.upload(); }} />
          </View>}
          {!!image.avatarUrl && <Pressable accessibilityRole="button" disabled={saving} onPress={() => Alert.alert("Xóa ảnh đại diện?", "Thông tin tài khoản khác vẫn được giữ nguyên.", [
            { text: "Hủy", style: "cancel" },
            { text: "Xóa ảnh", style: "destructive", onPress: () => { void avatar.remove(); } },
          ])} style={({ pressed }) => [styles.removeAvatar, pressed && styles.pressed]}>
            <Text style={styles.removeAvatarText}>Xóa ảnh đại diện</Text>
          </Pressable>}
          {!!image.message && <Text accessibilityLiveRegion="polite" style={styles.message}>{image.message}</Text>}

          {state.status === "loading" || state.status === "idle" ? <View style={styles.messageCard}><Text style={styles.helper}>Đang tải hồ sơ…</Text></View>
            : state.status === "error" ? <View style={styles.messageCard}>
              <Text style={styles.errorText}>{state.message}</Text>
              <AuthButton label="Thử lại" onPress={() => { void model.load(); }} />
            </View> : <>
              <View style={styles.formCard}>
                <AuthField label="Tên hiển thị" value={state.draft.displayName} error={errors.displayName} editable={!state.busy} returnKeyType="next"
                  onChangeText={value => model.change("displayName", value)} />
                <AuthField label="Giới thiệu" value={state.draft.bio} error={errors.bio} multiline editable={!state.busy}
                  textAlignVertical="top" onChangeText={value => model.change("bio", value)} />
              </View>
              {([["schools", "declaredSchoolId", "Trường (tự khai)"], ["areas", "areaId", "Khu vực"]] as const).map(([list, field, label]) => {
                const selected = state.draft[field];
                const catalog = state.catalogs[list];
                const isOpen = openCatalog === list;
                const selectedName = selected === null ? "Chưa chọn" : catalog.items.find(item => item.id === selected)?.name
                  ?? (field === "declaredSchoolId" ? state.original?.declaredSchool?.name : state.original?.area?.name) ?? "Chưa chọn";
                return <View key={field} style={styles.formCard}>
                  <View style={styles.selectHeader}>
                    <View style={styles.selectCopy}>
                      <Text style={styles.fieldLabel}>{label}</Text>
                      <Text style={styles.helper}>Thông tin do bạn tự chọn, không phải thông tin đã xác thực.</Text>
                    </View>
                    <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen, disabled: state.busy }}
                      disabled={state.busy} onPress={() => toggleCatalog(list)}
                      style={({ pressed }) => [styles.selectButton, isOpen && styles.selectButtonOpen, pressed && styles.pressed]}>
                      <Text style={styles.selectedValue}>{selectedName}</Text>
                      <Text style={styles.selectChevron}>{isOpen ? "⌃" : "⌄"}</Text>
                    </Pressable>
                  </View>
                  {isOpen && <View style={styles.dropdown} accessibilityRole="radiogroup">
                    {catalog.status === "loading" && <View style={styles.catalogFeedback}>
                      <ActivityIndicator size="small" color="#B64800" />
                      <Text style={styles.helper}>Đang tải danh sách…</Text>
                    </View>}
                    {catalog.status === "error" && <View style={styles.catalogFeedback}>
                      <Text style={styles.errorText}>Chưa tải được danh sách. Kiểm tra kết nối rồi thử lại.</Text>
                      <Pressable accessibilityRole="button" onPress={() => { void model.loadCatalog(list); }} style={styles.retryCatalog}>
                        <Text style={styles.clearSelectionText}>Thử lại</Text>
                      </Pressable>
                    </View>}
                    {catalog.status === "ready" && catalog.items.length === 0 && <Text style={styles.emptyCatalog}>
                      {list === "schools" ? "Danh mục trường hiện chưa có dữ liệu." : "Danh mục khu vực hiện chưa có dữ liệu."}
                    </Text>}
                    {catalog.items.map((item, index) => {
                      const active = selected === item.id;
                      return <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ selected: active, disabled: state.busy }}
                        disabled={state.busy} onPress={() => { model.change(field, item.id); setOpenCatalog(null); }}
                        style={({ pressed }) => [styles.option, index > 0 && styles.optionDivider, active && styles.optionActive, pressed && styles.pressed]}>
                        <View style={[styles.radio, active && styles.radioActive]}>{active && <View style={styles.radioDot} />}</View>
                        <Text style={[styles.optionText, active && styles.optionTextActive]}>{item.name}</Text>
                      </Pressable>;
                    })}
                    {!!selected && <Pressable accessibilityRole="button" disabled={state.busy} onPress={() => { model.change(field, null); setOpenCatalog(null); }} style={styles.clearSelection}>
                      <Text style={styles.clearSelectionText}>Bỏ chọn {label.toLowerCase()}</Text>
                    </Pressable>}
                  </View>}
                </View>;
              })}
              <View style={styles.privacyCard}>
                <View style={styles.privacyIcon}><HomeIcon name="book" color="#8E3906" size={17} /></View>
                <Text style={styles.privacyText}>Trường và khu vực là thông tin tự khai. Chỉ nhãn xác thực email trường mới thể hiện quyền truy cập email đã được xác nhận.</Text>
              </View>
              {!!state.message && <Text accessibilityLiveRegion="polite" style={state.message.includes("Chưa") ? styles.errorText : styles.successText}>{state.message}</Text>}
              <AuthButton label="Lưu thay đổi" loading={state.busy} disabled={image.busy || !model.dirty() || Object.keys(errors).length > 0} onPress={() => { void model.save(); }} />
            </>}
        </View>
      </ScrollView>
      <BottomNavigation active="profile" onHome={() => leaveTo(onHome)} onCategories={() => leaveTo(onCategories)}
        onCreate={() => leaveTo(onCreate)} onProfile={() => leaveTo(onProfile)} />
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F5F5F5" },
  flex: { flex: 1 },
  page: { flexGrow: 1, alignItems: "center", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 22 },
  content: { width: "100%", maxWidth: 480, gap: 14 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  backButton: { width: 44, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  backMark: { color: "#363636", fontSize: 34, lineHeight: 38 },
  headerText: { flex: 1, gap: 2 },
  title: { color: "#252525", fontSize: 21, lineHeight: 28, fontWeight: "700" },
  subtitle: { color: "#616161", fontSize: 13, lineHeight: 19 },
  avatarCard: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, backgroundColor: "#FFFFFF", borderRadius: 16 },
  avatarPreview: { width: 76, height: 76 },
  avatar: { width: 76, height: 76, borderRadius: 38 },
  avatarFallback: { backgroundColor: "#FCE4D0", alignItems: "center", justifyContent: "center" },
  avatarActions: { flex: 1, gap: 6 },
  fieldLabel: { color: "#252525", fontSize: 15, fontWeight: "600", lineHeight: 22 },
  helper: { color: "#616161", fontSize: 12, lineHeight: 18 },
  pendingCard: { gap: 10, padding: 14, backgroundColor: "#FFF1E3", borderRadius: 14 },
  pendingText: { color: "#66330E", fontSize: 13, lineHeight: 19 },
  removeAvatar: { minHeight: 44, justifyContent: "center", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: "#E2E2E2" },
  removeAvatarText: { color: "#8E3906", fontSize: 14, fontWeight: "600" },
  message: { color: "#363636", fontSize: 14, lineHeight: 21 },
  messageCard: { padding: 16, gap: 12, backgroundColor: "#FFFFFF", borderRadius: 14 },
  errorText: { color: "#9B2525", fontSize: 14, lineHeight: 21 },
  successText: { color: "#246341", fontSize: 14, lineHeight: 21 },
  formCard: { padding: 14, gap: 16, backgroundColor: "#FFFFFF", borderRadius: 14 },
  selectHeader: { gap: 12 },
  selectCopy: { gap: 3 },
  selectButton: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: "#D8D8D8", borderRadius: 10, backgroundColor: "#FFFFFF" },
  selectButtonOpen: { borderColor: "#B64800" },
  selectedValue: { flex: 1, color: "#363636", fontSize: 14 },
  selectChevron: { color: "#646464", fontSize: 17 },
  dropdown: { overflow: "hidden", borderWidth: 1, borderColor: "#E5E5E5", borderRadius: 10, paddingHorizontal: 10, backgroundColor: "#FFFFFF" },
  catalogFeedback: { gap: 8, paddingVertical: 12 },
  retryCatalog: { alignSelf: "flex-start", minHeight: 42, justifyContent: "center", paddingHorizontal: 4 },
  emptyCatalog: { padding: 11, color: "#616161", fontSize: 12, lineHeight: 18, backgroundColor: "#F7F7F7", borderRadius: 9 },
  option: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4, borderRadius: 8 },
  optionDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E5E5E5" },
  optionActive: { backgroundColor: "#FFF6EF" },
  optionText: { flex: 1, color: "#363636", fontSize: 14 },
  optionTextActive: { color: "#8E3906", fontWeight: "600" },
  radio: { width: 19, height: 19, borderWidth: 1.5, borderColor: "#8A8A8A", borderRadius: 10, alignItems: "center", justifyContent: "center" },
  radioActive: { borderColor: "#B64800" },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#B64800" },
  clearSelection: { alignSelf: "flex-start", minHeight: 42, justifyContent: "center", paddingHorizontal: 5 },
  clearSelectionText: { color: "#8E3906", fontSize: 13, fontWeight: "600" },
  noticeCard: { gap: 10, padding: 14, backgroundColor: "#FFF1E3", borderRadius: 14 },
  noticeText: { color: "#66330E", fontSize: 13, lineHeight: 19 },
  privacyCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 13, backgroundColor: "#FFF1E3", borderRadius: 12 },
  privacyIcon: { paddingTop: 1 },
  privacyText: { flex: 1, color: "#66330E", fontSize: 12, lineHeight: 18 },
  pressed: { opacity: 0.72 },
});
