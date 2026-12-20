import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export type PushNotificationRouteData = {
  category?: string;
  type?: string;
  conversationId?: string;
  listingId?: string;
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(): Promise<{
  token: string;
  platform: "android" | "ios" | "web";
} | null> {
  if (Platform.OS === "web") return null;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Thông báo StudentMart",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#FF6B1A",
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== "granted") {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== "granted") return null;

    const projectId =
      Constants.easConfig?.projectId ??
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;

    const tokenResult = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    if (!tokenResult?.data) return null;
    return {
      token: tokenResult.data,
      platform: Platform.OS === "ios" ? "ios" : "android",
    };
  } catch {
    /* Graceful fallback on emulators or Expo Go builds without EAS projectId. */
    return null;
  }
}

export function subscribePushResponses(onTap: (data: PushNotificationRouteData) => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener(response => {
    const raw = response.notification.request.content.data;
    if (raw && typeof raw === "object") {
      const data = raw as Record<string, unknown>;
      onTap({
        category: typeof data.category === "string" ? data.category : undefined,
        type: typeof data.type === "string" ? data.type : undefined,
        conversationId: typeof data.conversationId === "string" ? data.conversationId : undefined,
        listingId: typeof data.listingId === "string" ? data.listingId : undefined,
      });
    }
  });
  return () => subscription.remove();
}
