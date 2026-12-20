import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import {
  detailAmount,
  detailPostedAt,
  detailStatus,
  type ListingDetailModel,
  type PublicListingDetail,
} from "../business/listing-detail-model";
import { HomeIcon } from "./home-icon";

const typeName = (type: PublicListingDetail["type"]) =>
  type === "SELL" ? "Tin bán" : type === "BUY" ? "Tìm mua" : "Trao đổi";

const conditionName = (condition: PublicListingDetail["condition"]) =>
  condition === "USED_GOOD"
    ? "Đã dùng, còn tốt"
    : condition === "USED_FAIR"
      ? "Đã dùng, có hao mòn"
      : condition === "NEEDS_REPAIR"
        ? "Cần sửa chữa"
        : "Chưa khai báo";

function initialsOf(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(p => p[0]?.toUpperCase() ?? "")
      .join("") || "SM"
  );
}

export function ListingDetailScreen({
  id,
  model,
  viewerId,
  onBack,
  onManage,
  onContact,
  onReport,
  onOpenSeller,
  message = "",
}: {
  id: string;
  model: ListingDetailModel;
  viewerId: string | null;
  onBack(): void;
  onManage(id: string): void;
  onContact(id: string, listing?: PublicListingDetail): void;
  onReport?: (listing: PublicListingDetail) => void;
  onOpenSeller?: (listing: PublicListingDetail) => void;
  message?: string;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const lease = useRef(0);
  const currentViewer = useRef(viewerId);
  currentViewer.current = viewerId;

  useEffect(() => {
    lease.current++;
    void model.load(id);
    return () => {
      lease.current++;
      model.reset();
    };
  }, [id, model]);

  const listing = state.id === id && state.status === "ready" ? state.listing : null;
  const owner = !!listing && !!viewerId && listing.owner.id === viewerId;

  async function contact() {
    if (!listing || listing.lifecycle.status !== "OPEN") return;
    const currentLease = lease.current;
    const actor = viewerId;
    if (
      (await model.recheck(id)) &&
      currentLease === lease.current &&
      actor === currentViewer.current
    ) {
      onContact(id, listing);
    }
  }

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={styles.safe}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={onBack}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Chi tiết sản phẩm
        </Text>
        {listing && !owner && onReport ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Báo cáo tin đăng"
            onPress={() => onReport(listing)}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <HomeIcon name="flag" color={colors.textSecondary} size={18} />
          </Pressable>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={state.id === id && state.status === "loading"}
            onRefresh={() => {
              void model.load(id);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {listing ? (
          <>
            <ListingGallery key={listing.id} images={listing.images} title={listing.title} />

            <View style={styles.mainCard}>
              <View style={styles.titleRow}>
                <Text accessibilityRole="header" style={styles.title}>
                  {listing.title}
                </Text>
                <View
                  style={[styles.status, listing.lifecycle.status === "OPEN" && styles.statusOpen]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      listing.lifecycle.status === "OPEN" && styles.statusOpenText,
                    ]}
                  >
                    {listing.lifecycle.status === "OPEN" ? "• Đang hiển thị" : detailStatus(listing)}
                  </Text>
                </View>
              </View>

              <Text style={styles.amount}>{detailAmount(listing)}</Text>

              <View style={styles.metadata}>
                <View style={styles.typePill}>
                  <Text style={styles.typeText}>{typeName(listing.type)}</Text>
                </View>
                <Text style={styles.metaText}>{listing.category.name}</Text>
                <Text style={styles.metaText}>• {listing.area.name}</Text>
              </View>
              <Text style={styles.metaText}>{detailPostedAt(listing.createdAt)}</Text>
            </View>

            <View style={styles.sectionCard}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                {listing.type === "BUY" ? "Mô tả nhu cầu" : "Mô tả sản phẩm"}
              </Text>
              <Text style={styles.description}>{listing.description}</Text>
              {listing.type !== "BUY" && (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Tình trạng:</Text>
                  <Text style={styles.infoValue}>{conditionName(listing.condition)}</Text>
                </View>
              )}
              {listing.type === "EXCHANGE" && (
                <View style={styles.exchangeBox}>
                  <Text style={styles.infoLabel}>Mong muốn trao đổi</Text>
                  <Text style={styles.description}>
                    {listing.exchangeWanted || "Chưa có thông tin bổ sung."}
                  </Text>
                </View>
              )}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                owner
                  ? "Mở hồ sơ cá nhân của bạn"
                  : `Xem thông tin người đăng ${listing.owner.displayName}`
              }
              onPress={() =>
                onOpenSeller
                  ? onOpenSeller(listing)
                  : Alert.alert(
                      "Thông tin người đăng",
                      `Người đăng: ${listing.owner.displayName}`,
                    )
              }
              style={({ pressed }) => [styles.ownerCard, pressed && styles.pressed]}
            >
              <View style={styles.ownerRow}>
                <View style={styles.ownerAvatar}>
                  <Text style={styles.ownerInitials}>{initialsOf(listing.owner.displayName)}</Text>
                </View>
                <View style={styles.ownerInfo}>
                  <Text style={styles.ownerLabel}>{owner ? "Người đăng (Bạn)" : "Người đăng"}</Text>
                  <Text style={styles.ownerName}>{listing.owner.displayName}</Text>
                </View>
                <Text
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  style={styles.ownerChevron}
                >
                  ›
                </Text>
              </View>
            </Pressable>

            {listing.lifecycle.status !== "OPEN" && (
              <Text accessibilityLiveRegion="polite" style={styles.notice}>
                Tin không còn mở để bắt đầu liên hệ mới. Hội thoại đã có áp dụng quyền hiện tại của
                hệ thống.
              </Text>
            )}
          </>
        ) : (
          <View style={styles.panel}>
            {state.status === "idle" || state.status === "loading" || state.id !== id ? (
              <>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.description}>Đang tải chi tiết tin…</Text>
              </>
            ) : (
              <>
                <Text accessibilityLiveRegion="polite" style={styles.panelTitle}>
                  {state.message}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  style={styles.retry}
                  onPress={() => {
                    void model.load(id);
                  }}
                >
                  <Text style={styles.link}>Thử tải lại</Text>
                </Pressable>
              </>
            )}
          </View>
        )}
        {!!message && (
          <Text accessibilityRole="alert" style={styles.notice}>
            {message}
          </Text>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          disabled={!listing || (!owner && listing.lifecycle.status !== "OPEN")}
          style={({ pressed }) => [
            styles.contact,
            (!listing || (!owner && listing.lifecycle.status !== "OPEN")) && styles.disabled,
            pressed && styles.pressed,
          ]}
          onPress={() => {
            if (owner) onManage(id);
            else void contact();
          }}
        >
          <Text style={styles.contactText}>
            {owner
              ? "Quản lý tin của tôi"
              : listing && listing.lifecycle.status !== "OPEN"
                ? detailStatus(listing)
                : "Nhắn tin với người đăng"}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function ListingGallery({
  images,
  title,
}: {
  images: PublicListingDetail["images"];
  title: string;
}) {
  const dimensions = useWindowDimensions();
  const [width, setWidth] = useState(Math.min(dimensions.width, 640) - 32);
  const [page, setPage] = useState(0);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const imageKey = images.map(image => image.id + image.url).join("|");
  useEffect(() => {
    setPage(0);
    setFailed({});
  }, [imageKey, width]);

  return (
    <View
      onLayout={event => {
        const next = event.nativeEvent.layout.width;
        if (next > 0) setWidth(next);
      }}
      style={styles.gallery}
    >
      {images.length ? (
        <ScrollView
          key={imageKey + width}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={event =>
            setPage(
              Math.max(
                0,
                Math.min(images.length - 1, Math.round(event.nativeEvent.contentOffset.x / width)),
              ),
            )
          }
        >
          {images.map((image, index) => (
            <View key={image.id} style={[styles.slide, { width }]}>
              {failed[image.id] ? (
                <View style={styles.imageFallback}>
                  <Text style={styles.fallbackText}>Chưa tải được ảnh</Text>
                </View>
              ) : (
                <Image
                  source={{ uri: image.url }}
                  resizeMode="cover"
                  accessibilityLabel={`${title}, ảnh ${index + 1} trên ${images.length}`}
                  style={styles.image}
                  onError={() => setFailed(previous => ({ ...previous, [image.id]: true }))}
                />
              )}
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={styles.imageFallback}>
          <Text style={styles.fallbackText}>Tin chưa có ảnh</Text>
        </View>
      )}
      {images.length > 0 && (
        <View style={styles.page}>
          <Text
            accessibilityLabel={`Ảnh ${page + 1} trên ${images.length}`}
            style={styles.pageText}
          >
            {page + 1} / {images.length}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  back: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { fontSize: 26, color: colors.textPrimary, lineHeight: 30, marginTop: -2 },
  headerTitle: { fontSize: 17, fontWeight: "700", color: colors.textPrimary, flex: 1 },
  headerSpacer: { width: 38 },
  pressed: { opacity: 0.78 },
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    padding: 16,
    gap: 12,
    paddingBottom: 28,
  },
  gallery: {
    width: "100%",
    aspectRatio: 1.05,
    borderRadius: radius.xl,
    overflow: "hidden",
    backgroundColor: "#EAEAEA",
  },
  slide: { height: "100%" },
  image: { width: "100%", height: "100%" },
  imageFallback: {
    flex: 1,
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ECECEC",
  },
  fallbackText: { color: colors.textSecondary, fontSize: 14 },
  page: {
    position: "absolute",
    bottom: 10,
    right: 10,
    backgroundColor: "rgba(31, 31, 31, 0.72)",
    borderRadius: radius.pill,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  pageText: { color: colors.textOnPrimary, fontSize: 11.5, fontWeight: "600" },
  mainCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  title: {
    fontSize: 20,
    lineHeight: 27,
    fontWeight: "700",
    color: colors.textPrimary,
    flex: 1,
  },
  status: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: colors.surfaceMuted,
  },
  statusOpen: { backgroundColor: colors.successBg },
  statusText: { fontSize: 11.5, fontWeight: "600", color: colors.textSecondary },
  statusOpenText: { color: colors.success },
  amount: { fontSize: 22, lineHeight: 28, fontWeight: "800", color: colors.primary },
  metadata: { flexDirection: "row", gap: 8, flexWrap: "wrap", alignItems: "center" },
  typePill: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  typeText: { color: colors.primaryText, fontSize: 12, fontWeight: "600" },
  metaText: { fontSize: 12.5, lineHeight: 18, color: colors.textSecondary },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: "700", color: colors.textPrimary },
  description: { fontSize: 14.5, lineHeight: 22, color: "#3A3A3A" },
  infoRow: { flexDirection: "row", gap: 6, marginTop: 4 },
  infoLabel: { fontSize: 13.5, fontWeight: "600", color: colors.textSecondary },
  infoValue: { fontSize: 13.5, color: colors.textPrimary, fontWeight: "500" },
  exchangeBox: {
    marginTop: 6,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    gap: 4,
  },
  ownerCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ownerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  ownerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  ownerInitials: { color: colors.primaryText, fontWeight: "700", fontSize: 15 },
  ownerInfo: { flex: 1, gap: 2 },
  ownerLabel: { fontSize: 12, color: colors.textSecondary },
  ownerName: { fontSize: 15.5, color: colors.textPrimary, fontWeight: "700" },
  ownerChevron: { fontSize: 24, color: colors.textMuted, lineHeight: 26, paddingLeft: 4 },
  link: { color: colors.primary, fontSize: 13.5, fontWeight: "700" },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  panelTitle: { fontSize: 16, lineHeight: 23, color: colors.textPrimary, fontWeight: "600" },
  retry: { minHeight: 38, justifyContent: "center", alignSelf: "flex-start" },
  notice: { fontSize: 13.5, lineHeight: 20, color: colors.textSecondary },
  footer: {
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: colors.divider,
  },
  contact: {
    minHeight: 48,
    width: "100%",
    maxWidth: 320,
    alignSelf: "center",
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  contactText: { color: colors.textOnPrimary, fontSize: 15.5, fontWeight: "700", textAlign: "center" },
  disabled: { opacity: 0.5 },
});
