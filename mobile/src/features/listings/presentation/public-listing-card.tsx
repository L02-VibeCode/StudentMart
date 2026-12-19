import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { listingAmount, type PublicListingCard as Card } from "../business/home-model";
import { HomeIcon } from "./home-icon";

export function PublicListingCard({
  item,
  onOpen,
  showType = false,
  showTime = false,
}: {
  item: Card;
  onOpen(id: string): void;
  showType?: boolean;
  showTime?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [item.id, item.coverUrl]);

  const typeLabel =
    item.type === "SELL"
      ? "Tin bán"
      : item.type === "BUY"
        ? "Tìm mua - Ngân sách"
        : "Trao đổi";
  const isBuy = item.type === "BUY";
  const timeText = showTime ? relativeListingTime(item.createdAt) : "";
  const sellerTime = [item.ownerName, timeText].filter(Boolean).join(" · ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Xem tin ${item.title}, ${listingAmount(item)}`}
      onPress={() => onOpen(item.id)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {showType && (
        <View style={[styles.typeBadge, isBuy && styles.typeBadgeBuy]}>
          <Text numberOfLines={1} style={[styles.typeBadgeText, isBuy && styles.typeBadgeTextBuy]}>
            {typeLabel}
          </Text>
        </View>
      )}
      {item.coverUrl && !failed ? (
        <Image
          source={{ uri: item.coverUrl }}
          onError={() => setFailed(true)}
          accessibilityLabel={item.title}
          style={styles.image}
        />
      ) : (
        <View style={[styles.image, styles.fallback]}>
          <Text style={styles.fallbackText}>Chưa có ảnh</Text>
        </View>
      )}
      <View style={styles.body}>
        <Text numberOfLines={2} style={styles.title}>
          {item.title}
        </Text>
        <Text numberOfLines={1} style={styles.amount}>
          {listingAmount(item)}
        </Text>
        {!!sellerTime && (
          <Text numberOfLines={1} style={styles.meta}>
            {sellerTime}
          </Text>
        )}
        {!!item.areaName && (
          <View style={styles.areaRow}>
            <HomeIcon name="pin" color={colors.textMuted} size={12} />
            <Text numberOfLines={1} style={styles.areaText}>
              {item.areaName}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

export function relativeListingTime(value: string, now = Date.now()) {
  const at = Date.parse(value);
  if (!Number.isFinite(at)) return "";
  const minutes = Math.max(0, Math.floor((now - at) / 60000));
  return minutes < 1
    ? "Vừa đăng"
    : minutes < 60
      ? `${minutes} phút`
      : minutes < 1440
        ? `${Math.floor(minutes / 60)} giờ`
        : `${Math.floor(minutes / 1440)} ngày`;
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 8,
    gap: 8,
  },
  pressed: { opacity: 0.85 },
  typeBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  typeBadgeBuy: {
    backgroundColor: colors.primarySoft,
  },
  typeBadgeText: {
    fontSize: 10.5,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  typeBadgeTextBuy: {
    color: colors.primaryText,
  },
  image: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: radius.sm,
    backgroundColor: "#EFEFEF",
  },
  fallback: { alignItems: "center", justifyContent: "center" },
  fallbackText: { color: colors.textMuted, fontSize: 12 },
  body: { gap: 4, paddingHorizontal: 2 },
  title: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  amount: {
    fontSize: 15.5,
    lineHeight: 21,
    fontWeight: "700",
    color: colors.primary,
  },
  meta: {
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.textSecondary,
  },
  areaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  areaText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.textSecondary,
  },
});
