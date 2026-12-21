import { useEffect, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import type { ListingDraftBinding } from "../business/listing-draft-binding";

export function ListingDraftBanner({
  binding,
  onDiscard,
}: {
  binding: ListingDraftBinding;
  onDiscard?: () => void;
}) {
  const state = useSyncExternalStore(binding.subscribe, binding.getSnapshot);
  useEffect(() => {
    void binding.open();
  }, [binding]);

  if (!state.message && !["pending", "error", "saved", "saving"].includes(state.status)) {
    return null;
  }

  if (state.status === "saved" || state.status === "saving") {
    const isSaving = state.status === "saving";
    return (
      <View style={styles.savedRow}>
        <Text
          numberOfLines={1}
          accessibilityLiveRegion="polite"
          style={styles.savedText}
        >
          {isSaving ? "Đang tự lưu bản nháp..." : state.message || "Đã tự lưu bản nháp trên thiết bị"}
        </Text>
        {binding.canDiscard() && (
          <Pressable
            accessibilityRole="button"
            disabled={isSaving}
            onPress={() => {
              void binding.discard().then(() => {
                if (binding.getSnapshot().status === "ready") onDiscard?.();
              });
            }}
          >
            <Text style={[styles.discardLink, isSaving && { opacity: 0.45 }]}>Xóa nháp</Text>
          </Pressable>
        )}
      </View>
    );
  }

  if (state.status !== "pending" && state.status !== "error") {
    return null;
  }

  const isError = state.status === "error";
  return (
    <View style={[styles.card, isError && styles.cardError]}>
      <Text accessibilityLiveRegion="polite" style={[styles.message, isError && styles.errorText]}>
        {state.message}
      </Text>
      <View style={styles.actions}>
        {state.status === "pending" && (
          <Pressable
            accessibilityRole="button"
            disabled={binding.busy()}
            onPress={() => {
              void binding.restore();
            }}
            style={styles.primaryPill}
          >
            <Text style={styles.primaryPillText}>Phục hồi nháp</Text>
          </Pressable>
        )}
        {isError && (
          <>
            <Pressable
              accessibilityRole="button"
              disabled={binding.busy()}
              onPress={() => {
                void binding.open();
              }}
              style={styles.secondaryPill}
            >
              <Text style={styles.secondaryPillText}>Thử đọc lại</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={binding.busy()}
              onPress={() => {
                void binding.save().catch(() => undefined);
              }}
              style={styles.secondaryPill}
            >
              <Text style={styles.secondaryPillText}>Thử lưu lại</Text>
            </Pressable>
          </>
        )}
        {binding.canDiscard() && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void binding.discard().then(() => {
                if (binding.getSnapshot().status === "ready") onDiscard?.();
              });
            }}
            style={styles.secondaryPill}
          >
            <Text style={styles.discardText}>Bỏ nháp</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  savedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  savedText: { fontSize: 12, color: colors.textSecondary, flex: 1 },
  discardLink: { fontSize: 12.5, fontWeight: "700", color: colors.primary },
  card: {
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primarySoftBorder,
    gap: 10,
  },
  cardError: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBorder,
  },
  message: { fontSize: 13, lineHeight: 18, color: colors.warningText },
  errorText: { color: colors.danger },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  primaryPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
  },
  primaryPillText: { color: colors.textOnPrimary, fontSize: 12.5, fontWeight: "700" },
  secondaryPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  secondaryPillText: { color: colors.textPrimary, fontSize: 12.5, fontWeight: "600" },
  discardText: { color: colors.danger, fontSize: 12.5, fontWeight: "600" },
});
