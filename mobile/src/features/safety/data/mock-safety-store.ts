export type MockBlockedUser = {
  id: string;
  name: string;
  initials: string;
  school: string;
  blockedAt: string;
};

export type NotificationPrefs = {
  messages: boolean;
  listings: boolean;
  account: boolean;
};

export function createMockSafetyStore() {
  let blocked: MockBlockedUser[] = [
    {
      id: "user-demo-blocked",
      name: "Võ Văn Kiệt",
      initials: "VK",
      school: "ĐH Bách khoa",
      blockedAt: "10/11/2026",
    },
  ];
  let prefs: NotificationPrefs = {
    messages: true,
    listings: true,
    account: true,
  };
  let demoVerified = false;
  const listeners = new Set<() => void>();
  const emit = () => {
    listeners.forEach(l => l());
  };
  let snapshot = { blocked, prefs, demoVerified };
  const refreshSnapshot = () => {
    snapshot = { blocked: [...blocked], prefs: { ...prefs }, demoVerified };
    emit();
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isBlocked(userId: string) {
      return blocked.some(u => u.id === userId);
    },
    blockUser(user: { id: string; name: string; initials: string; school?: string }) {
      if (blocked.some(u => u.id === user.id)) return;
      blocked = [
        {
          id: user.id,
          name: user.name,
          initials: user.initials,
          school: user.school ?? "ĐH Quốc gia TP.HCM",
          blockedAt: "Hôm nay",
        },
        ...blocked,
      ];
      refreshSnapshot();
    },
    unblockUser(userId: string) {
      blocked = blocked.filter(u => u.id !== userId);
      refreshSnapshot();
    },
    togglePref(key: keyof NotificationPrefs) {
      prefs = { ...prefs, [key]: !prefs[key] };
      refreshSnapshot();
    },
    setDemoVerified(value: boolean) {
      demoVerified = value;
      refreshSnapshot();
    },
  };
}

export type MockSafetyStore = ReturnType<typeof createMockSafetyStore>;
