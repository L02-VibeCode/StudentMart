import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { filterCatalog, type CatalogChoice } from "../business/catalog-search";

type Props = {
  label: string;
  items: CatalogChoice[];
  value: string;
  onSelect(id: string): void;
  status: "idle" | "loading" | "ready" | "error";
  disabled?: boolean;
  error?: string;
  helper?: string;
  onClose?: () => void;
  onRetry(): void;
};

export function CatalogSelector({
  label,
  items,
  value,
  onSelect,
  status,
  disabled,
  error,
  helper,
  onClose,
  onRetry,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = items.find(item => item.id === value);
  const available = status === "ready" && items.length > 0;
  const close = () => {
    setOpen(false);
    setQuery("");
    onClose?.();
  };
  useEffect(() => {
    if (disabled || !available) {
      setOpen(false);
      setQuery("");
    }
  }, [disabled, available]);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.name ?? "Chưa chọn"}`}
        accessibilityHint="Mở danh sách có tìm kiếm"
        accessibilityState={{ disabled: !!disabled || !available }}
        disabled={disabled || !available}
        onPress={() => {
          setQuery("");
          setOpen(true);
        }}
        style={[
          styles.trigger,
          (disabled || !available) && styles.disabled,
          !!error && styles.invalid,
        ]}
      >
        <Text style={[styles.value, !selected && styles.placeholder]}>
          {selected?.name ?? `Chọn ${label.toLocaleLowerCase("vi")}`}
        </Text>
        <Text style={styles.chevron}>⌄</Text>
      </Pressable>

      {(status === "loading" || status === "idle") && (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.muted}>Đang tải {label.toLocaleLowerCase("vi")}…</Text>
        </View>
      )}
      {status === "error" && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          Chưa tải được {label.toLocaleLowerCase("vi")}. Nội dung bạn đang soạn vẫn được giữ.
        </Text>
      )}
      {status === "ready" && !items.length && (
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          Chưa có {label.toLocaleLowerCase("vi")} được cấu hình. Vui lòng tải lại sau.
        </Text>
      )}
      {(status === "error" || (status === "ready" && !items.length)) && (
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          accessibilityState={{ disabled: !!disabled }}
          onPress={onRetry}
          style={styles.retry}
        >
          <Text style={styles.link}>Tải lại {label.toLocaleLowerCase("vi")}</Text>
        </Pressable>
      )}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}

      <Modal
        visible={open && !disabled && available}
        animationType="slide"
        onRequestClose={close}
        presentationStyle="fullScreen"
      >
        <SafeAreaView style={styles.safe}>
          <KeyboardAvoidingView
            style={styles.safe}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <View style={styles.header}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Quay lại từ chọn ${label.toLocaleLowerCase("vi")}`}
                onPress={close}
                hitSlop={8}
                style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
              >
                <Text style={styles.backArrow}>←</Text>
              </Pressable>
              <Text accessibilityRole="header" style={styles.title}>
                Chọn {label.toLocaleLowerCase("vi")}
              </Text>
            </View>
            <TextInput
              accessibilityLabel={`Tìm ${label.toLocaleLowerCase("vi")}`}
              value={query}
              onChangeText={setQuery}
              placeholder="Tìm theo tên, có hoặc không dấu"
              placeholderTextColor={colors.textMuted}
              autoCorrect={false}
              style={styles.search}
            />
            <FlatList
              data={filterCatalog(items, query)}
              keyExtractor={item => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.list}
              ListEmptyComponent={
                <Text style={styles.muted}>
                  Không có lựa chọn phù hợp. Hãy thử từ khóa khác.
                </Text>
              }
              renderItem={({ item }) => {
                const active = item.id === value;
                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      onSelect(item.id);
                      close();
                    }}
                    style={[styles.option, active && styles.selected]}
                  >
                    <Text style={[styles.value, active && styles.selectedText]}>{item.name}</Text>
                    <View style={[styles.radio, active && styles.radioActive]}>
                      {active && <View style={styles.radioDot} />}
                    </View>
                  </Pressable>
                );
              }}
            />
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  trigger: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  value: { fontSize: 14.5, color: colors.textPrimary, flex: 1, lineHeight: 20 },
  placeholder: { color: colors.textMuted },
  muted: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  chevron: { color: colors.textSecondary, fontSize: 18, marginTop: -4 },
  disabled: { opacity: 0.55 },
  invalid: { borderColor: colors.danger, borderWidth: 1.5 },
  error: { color: colors.danger, fontSize: 12.5, lineHeight: 18 },
  helper: { color: colors.textMuted, fontSize: 12.5, lineHeight: 18 },
  loading: { flexDirection: "row", alignItems: "center", gap: 8 },
  retry: { minHeight: 36, justifyContent: "center" },
  link: { color: colors.primary, fontSize: 14, fontWeight: "700" },
  safe: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: { fontSize: 22, color: colors.textPrimary, fontWeight: "600" },
  pressed: { opacity: 0.72 },
  title: { flex: 1, fontSize: 19, fontWeight: "700", color: colors.textPrimary },
  search: {
    minHeight: 46,
    marginHorizontal: 20,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    fontSize: 14.5,
    color: colors.textPrimary,
  },
  list: { paddingHorizontal: 20, paddingBottom: 24, gap: 8 },
  option: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selected: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoftBorder },
  selectedText: { color: colors.primaryText, fontWeight: "600" },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.6,
    borderColor: colors.textMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  radioActive: { borderColor: colors.primary },
  radioDot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.primary },
});
