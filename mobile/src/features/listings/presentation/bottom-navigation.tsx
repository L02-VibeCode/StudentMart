import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { createContext, useContext } from "react";
import { colors } from "../../../shared/presentation/theme/design-tokens";
import { HomeIcon, type HomeIconName } from "./home-icon";

export const InboxNavigationContext = createContext<(() => void) | null>(null);
export type BottomTab = "home" | "categories" | "my-listings" | "create" | "chat" | "profile";

export function BottomNavigation({
  active = "home",
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  active?: BottomTab;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat?: () => void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const openInbox = useContext(InboxNavigationContext);
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      <Item label="Trang chủ" icon="home" active={active === "home"} onPress={onHome} />
      <Item
        label="Quản lý tin"
        icon="list"
        active={active === "categories" || active === "my-listings"}
        onPress={onCategories}
      />
      <Item label="Đăng tin" icon="plus" featured active={active === "create"} onPress={onCreate} />
      <Item
        label="Tin nhắn"
        icon="chat"
        active={active === "chat"}
        badge={unreadChatCount}
        onPress={
          onChat ??
          openInbox ??
          (() => Alert.alert("Tin nhắn chưa sẵn sàng", "Hộp thư sẽ được bổ sung khi chức năng hội thoại sẵn sàng."))
        }
      />
      <Item label="Cá nhân" icon="person" active={active === "profile"} onPress={onProfile} />
    </View>
  );
}

function Item({
  label,
  icon,
  active = false,
  featured = false,
  badge = 0,
  onPress,
}: {
  label: string;
  icon: HomeIconName;
  active?: boolean;
  featured?: boolean;
  badge?: number;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View style={styles.iconWrap}>
        <View style={featured ? styles.plus : undefined}>
          <HomeIcon
            name={icon}
            color={featured ? colors.textOnPrimary : active ? colors.primary : colors.textSecondary}
            size={featured ? 20 : 21}
          />
        </View>
        {badge > 0 && !featured && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 9 ? "9+" : badge}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.label, (active || featured) && styles.active]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    paddingTop: 6,
    paddingBottom: 4,
  },
  item: {
    flex: 1,
    minHeight: 58,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  pressed: { opacity: 0.72 },
  iconWrap: { position: "relative", alignItems: "center", justifyContent: "center" },
  label: {
    fontSize: 10.5,
    lineHeight: 14,
    color: colors.textSecondary,
    textAlign: "center",
    fontWeight: "500",
  },
  active: { color: colors.primary, fontWeight: "700" },
  plus: {
    backgroundColor: colors.primary,
    borderRadius: 9,
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  badgeText: { color: colors.textOnPrimary, fontSize: 9, fontWeight: "700" },
});
