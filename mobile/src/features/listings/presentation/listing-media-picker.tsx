import { useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import type { ListingMediaModel } from "../business/listing-media-model";
import { HomeIcon } from "./home-icon";

export function ListingMediaPicker({ model }: { model: ListingMediaModel }) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const canAdd = !state.busy && state.entries.length < 8;

  function promptAddPhoto() {
    if (!canAdd) return;
    Alert.alert("Thêm hình ảnh", "Chọn nguồn ảnh cho sản phẩm (tối đa 8 ảnh).", [
      { text: "Chọn từ thư viện", onPress: () => { void model.choose(); } },
      { text: "Chụp ảnh", onPress: () => { void model.choose("camera"); } },
      { text: "Hủy", style: "cancel" },
    ]);
  }

  return (
    <View style={styles.section}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.gridRow}
      >
        {state.entries.map((entry, index) => {
          const isError =
            entry.status === "error" ||
            (!!entry.media && Date.parse(entry.media.expiresAt) <= Date.now());
          const isUploading = entry.status === "uploading";
          return (
            <View key={entry.key} style={styles.tileWrap}>
              <Image
                source={{ uri: entry.media?.url ?? entry.asset.uri }}
                accessibilityLabel={`Ảnh tin đăng ${index + 1}`}
                style={styles.tileImage}
              />
              {index === 0 && (
                <View style={styles.coverTag}>
                  <Text style={styles.coverTagText}>Ảnh bìa</Text>
                </View>
              )}
              {isUploading && (
                <View style={styles.overlay}>
                  <ActivityIndicator size="small" color={colors.textOnPrimary} />
                </View>
              )}
              {isError && !isUploading && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Thử tải lại ảnh"
                  onPress={() => {
                    void model.upload(entry.key);
                  }}
                  style={styles.errorOverlay}
                >
                  <Text style={styles.retryLabel}>Thử lại</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Xóa ảnh ${index + 1}`}
                disabled={state.busy}
                onPress={() => {
                  void model.remove(entry.key);
                }}
                style={styles.removeBtn}
              >
                <Text style={styles.removeGlyph}>×</Text>
              </Pressable>
            </View>
          );
        })}

        {state.entries.length < 8 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Thêm hình ảnh"
            disabled={!canAdd}
            onPress={promptAddPhoto}
            style={({ pressed }) => [
              styles.addTile,
              !canAdd && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            {state.busy ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <>
                <HomeIcon name="plus" color={colors.primary} size={22} />
                <Text style={styles.addTileText}>{state.entries.length}/8</Text>
              </>
            )}
          </Pressable>
        )}
      </ScrollView>

      {state.settingsAvailable && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void Linking.openSettings().catch(() =>
              Alert.alert(
                "Chưa mở được cài đặt",
                "Bạn có thể mở Cài đặt của thiết bị và cho phép StudentMart dùng camera, hoặc chọn ảnh từ thư viện.",
              ),
            );
          }}
        >
          <Text style={styles.link}>Mở cài đặt quyền camera</Text>
        </Pressable>
      )}

      {state.entries.some(e => !!e.error) && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {state.entries.find(e => !!e.error)?.error}
        </Text>
      )}
      {!!state.message && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {state.message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  gridRow: { flexDirection: "row", gap: 10, paddingTop: 6, paddingBottom: 2 },
  tileWrap: {
    width: 84,
    height: 84,
    borderRadius: radius.md,
    position: "relative",
    backgroundColor: "#EFEFEF",
  },
  tileImage: {
    width: 84,
    height: 84,
    borderRadius: radius.md,
    backgroundColor: "#EFEFEF",
  },
  coverTag: {
    position: "absolute",
    left: 4,
    bottom: 4,
    backgroundColor: "rgba(31, 31, 31, 0.72)",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  coverTagText: { color: colors.textOnPrimary, fontSize: 9.5, fontWeight: "600" },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.md,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  errorOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.md,
    backgroundColor: "rgba(220, 38, 38, 0.75)",
    alignItems: "center",
    justifyContent: "center",
  },
  retryLabel: { color: colors.textOnPrimary, fontSize: 11.5, fontWeight: "700" },
  removeBtn: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  removeGlyph: { color: colors.textPrimary, fontSize: 14, fontWeight: "700", lineHeight: 16 },
  addTile: {
    width: 84,
    height: 84,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  addTileText: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
  link: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  error: { color: colors.danger, fontSize: 12.5, lineHeight: 18 },
});
