import type { ListingDraftBinding } from "../business/listing-draft-binding";
import { ListingDraftBanner } from "./listing-draft-banner";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Alert,
  BackHandler,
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
import { AuthButton, AuthField } from "../../auth/presentation/auth-components";
import type { ListingCreateModel } from "../business/listing-create-model";
import type { ListingCondition, ListingDraft, ListingLookup, ListingType } from "../business/listing-create";
import type { ListingMediaModel } from "../business/listing-media-model";
import { ListingMediaPicker } from "./listing-media-picker";
import { CatalogSelector } from "./catalog-selector";

function formatVndPreview(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const normalized = trimmed.replace(/^0+(?=\d)/, "");
  const formatted = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formatted} vnđ`;
}

function Choices({
  items,
  value,
  select,
  disabled,
}: {
  items: ListingLookup[];
  value: string;
  select(id: string): void;
  disabled: boolean;
}) {
  return (
    <View style={styles.choices}>
      {items.map(item => {
        const active = item.id === value;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: active, disabled }}
            disabled={disabled}
            onPress={() => select(item.id)}
            style={[styles.choice, active && styles.selected]}
          >
            <Text style={[styles.choiceText, active && styles.selectedText]}>{item.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ListingComposeScreen({
  model,
  media,
  draftBinding,
  onBack,
  onCreated,
}: {
  model: ListingCreateModel;
  media: ListingMediaModel;
  draftBinding: ListingDraftBinding;
  onBack(): void;
  onCreated(id: string): void;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const draftState = useSyncExternalStore(draftBinding.subscribe, draftBinding.getSnapshot);
  const images = useSyncExternalStore(media.subscribe, media.getSnapshot);
  const [touched, setTouched] = useState<Partial<Record<keyof ListingDraft, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const d = state.draft;
  const errors = model.errors();
  const locked = draftBinding.blocked() || state.busy || state.uncertain || images.busy;
  const touch = (field: keyof ListingDraft) =>
    setTouched(prev => (prev[field] ? prev : { ...prev, [field]: true }));
  const fieldError = (field: keyof ListingDraft) =>
    submitted || touched[field] ? errors[field] : undefined;

  useEffect(() => {
    void model.loadCatalog();
  }, [model]);

  useEffect(() => {
    if (state.listing && draftState.status === "saved") {
      const id = state.listing.id;
      void draftBinding.finish().then(done => {
        if (done) onCreated(id);
      });
    }
  }, [state.listing, draftState.status, draftBinding, onCreated]);

  function leave() {
    if (state.busy || images.busy) return;
    if (model.dirty() || images.entries.length) {
      Alert.alert(
        "Rời màn hình đăng tin?",
        "Nội dung được tự lưu trên thiết bị khi có thông báo đã lưu. Nếu báo lỗi lưu nháp, hãy thử lại trước khi tắt app. Đăng xuất sẽ xóa bản nháp của tài khoản.",
        [
          { text: "Tiếp tục soạn", style: "cancel" },
          { text: "Rời màn hình", onPress: onBack },
        ],
      );
    } else {
      onBack();
    }
  }

  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => listener.remove();
  });

  function changeType(type: ListingType) {
    if (type === d.type || locked) return;
    Alert.alert(
      "Đổi loại tin?",
      "Tiêu đề, mô tả và ảnh được giữ. Chỉ các trường phù hợp với loại tin mới được gửi.",
      [
        { text: "Hủy", style: "cancel" },
        { text: "Đổi loại", onPress: () => model.set("type", type) },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            disabled={state.busy || images.busy}
            onPress={leave}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <Text style={styles.backArrow}>←</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.headerTitle}>
            Đăng tin mới
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        >
          <ListingDraftBanner
            binding={draftBinding}
            onDiscard={() => {
              setTouched({});
              setSubmitted(false);
              void model.loadCatalog();
            }}
          />

          <View style={styles.section}>
            <Text style={styles.heading}>Bạn muốn đăng loại tin nào?</Text>
            <View style={styles.choices}>
              {(
                [
                  ["SELL", "Tin bán"],
                  ["BUY", "Tìm mua"],
                  ["EXCHANGE", "Trao đổi"],
                ] as const
              ).map(([type, label]) => {
                const active = d.type === type;
                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active, disabled: locked }}
                    disabled={locked}
                    key={type}
                    onPress={() => changeType(type)}
                    style={[styles.typeTab, active && styles.typeTabActive]}
                  >
                    <Text style={[styles.typeTabText, active && styles.typeTabActiveText]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <AuthField
            label={d.type === "BUY" ? "Món đồ cần tìm" : "Tên sản phẩm hoặc món đồ"}
            value={d.title}
            error={fieldError("title")}
            helper="Từ 10 đến 120 ký tự"
            editable={!locked}
            onChangeText={value => model.set("title", value)}
            onBlur={() => touch("title")}
            placeholder="Nhập tên sản phẩm"
          />

          <CatalogSelector
            label="Danh mục"
            items={state.categories}
            value={d.categoryId}
            onSelect={id => {
              touch("categoryId");
              model.set("categoryId", id);
            }}
            onClose={() => touch("categoryId")}
            status={state.catalogStatus}
            disabled={locked}
            error={fieldError("categoryId")}
            helper="Chọn danh mục phù hợp với sản phẩm"
            onRetry={() => {
              void model.loadCatalog();
            }}
          />

          {d.type !== "EXCHANGE" && (
            <View style={styles.amountGroup}>
              <AuthField
                label={d.type === "SELL" ? "Giá bán" : "Ngân sách (không bắt buộc)"}
                value={d.amount}
                error={fieldError("amount")}
                helper={
                  d.type === "BUY"
                    ? "Để trống nếu chưa có ngân sách, hoặc nhập số nguyên VND"
                    : "Số nguyên VND từ 0 đến 1.000.000.000"
                }
                keyboardType="number-pad"
                editable={!locked}
                onChangeText={value => model.set("amount", value)}
                onBlur={() => touch("amount")}
                placeholder={d.type === "BUY" ? "Để trống nếu chưa có ngân sách" : "Nhập giá bán"}
              />
              {formatVndPreview(d.amount) ? (
                <Text style={styles.pricePreview}>{formatVndPreview(d.amount)}</Text>
              ) : null}
            </View>
          )}

          <AuthField
            label={d.type === "BUY" ? "Yêu cầu món cần tìm" : "Mô tả sản phẩm"}
            placeholder="Viết mô tả về sản phẩm của bạn..."
            value={d.description}
            error={fieldError("description")}
            helper="Từ 1 đến 5.000 ký tự, nêu rõ tình trạng hoặc phụ kiện đi kèm"
            multiline
            editable={!locked}
            onChangeText={value => model.set("description", value)}
            onBlur={() => touch("description")}
          />

          {d.type === "EXCHANGE" && (
            <AuthField
              label="Món hoặc điều kiện mong muốn trao đổi"
              placeholder="Ví dụ: Đổi giáo trình hoặc phụ kiện học tập"
              value={d.exchangeWanted}
              error={fieldError("exchangeWanted")}
              helper="Tối đa 2.000 ký tự"
              multiline
              editable={!locked}
              onChangeText={value => model.set("exchangeWanted", value)}
              onBlur={() => touch("exchangeWanted")}
            />
          )}

          <View style={styles.section}>
            <Text style={styles.label}>Hình ảnh</Text>
            <View pointerEvents={locked ? "none" : "auto"} style={locked ? { opacity: 0.6 } : undefined}>
              <ListingMediaPicker model={media} />
            </View>
            {d.type !== "BUY" && (
              <Text style={submitted && !images.entries.length ? styles.error : styles.helper}>
                {submitted && !images.entries.length
                  ? "Cần tối thiểu 1 ảnh cho tin bán hoặc trao đổi."
                  : "Cần ít nhất 1 ảnh, tối đa 8 ảnh."}
              </Text>
            )}
          </View>

          <CatalogSelector
            label="Khu vực"
            items={state.areas}
            value={d.areaId}
            onSelect={id => {
              touch("areaId");
              model.set("areaId", id);
            }}
            onClose={() => touch("areaId")}
            status={state.catalogStatus}
            disabled={locked}
            error={fieldError("areaId")}
            helper="Chọn khu vực giao dịch thuận tiện"
            onRetry={() => {
              void model.loadCatalog();
            }}
          />

          {state.catalogStatus === "ready" && (!state.categories.length || !state.areas.length) && (
            <Text style={styles.hint}>
              Danh mục hoặc khu vực hỗ trợ chưa được cung cấp. Bạn có thể soạn nội dung, nhưng chưa
              thể đăng khi danh sách còn thiếu.
            </Text>
          )}

          {d.type !== "BUY" && (
            <View style={styles.section}>
              <Text style={styles.label}>Tình trạng món đồ</Text>
              <Choices
                items={[
                  { id: "USED_GOOD", name: "Đã dùng, còn tốt" },
                  { id: "USED_FAIR", name: "Đã dùng, có hao mòn" },
                  { id: "NEEDS_REPAIR", name: "Cần sửa chữa" },
                ]}
                value={d.condition}
                select={id => model.set("condition", id as ListingCondition)}
                disabled={locked}
              />
            </View>
          )}

          {!!state.message && (
            <Text
              accessibilityLiveRegion="polite"
              style={state.uncertain ? styles.error : styles.hint}
            >
              {state.message}
            </Text>
          )}
          {state.uncertain && (
            <Text style={styles.hint}>
              Đang giữ nguyên nội dung và khóa lần gửi trước. Không tạo lần đăng khác cho đến khi
              xác định được kết quả.
            </Text>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <AuthButton
            label={state.uncertain ? "Đối chiếu và thử lại lần đăng trước" : "Đăng tin"}
            loading={state.busy}
            disabled={
              draftBinding.blocked() ||
              images.busy ||
              (!state.uncertain &&
                (state.catalogStatus !== "ready" || !state.categories.length || !state.areas.length))
            }
            onPress={() => {
              setSubmitted(true);
              void model.submit();
            }}
          />
        </View>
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
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: { fontSize: 20, color: colors.textPrimary, fontWeight: "600" },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  content: {
    padding: 16,
    gap: 16,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingBottom: 28,
  },
  section: { gap: 8 },
  heading: { fontSize: 17, fontWeight: "700", color: colors.textPrimary },
  label: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  typeTab: {
    minHeight: 38,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.pill,
    justifyContent: "center",
  },
  typeTabActive: { backgroundColor: colors.primarySoft },
  typeTabText: { color: colors.textSecondary, fontSize: 14, fontWeight: "500" },
  typeTabActiveText: { color: colors.primary, fontWeight: "700" },
  choice: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selected: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoftBorder },
  choiceText: { color: colors.textPrimary, fontSize: 13.5, fontWeight: "500" },
  selectedText: { color: colors.primaryText, fontWeight: "700" },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  helper: { color: colors.textMuted, fontSize: 12.5, lineHeight: 18 },
  amountGroup: { gap: 4 },
  pricePreview: {
    color: colors.success,
    fontSize: 13.5,
    fontWeight: "700",
    paddingLeft: 2,
  },
  hint: { color: colors.textSecondary, fontSize: 12.5, lineHeight: 19 },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});
