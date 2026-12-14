export type NotificationCategory = "chat" | "listing" | "account";

export type MockNotification = {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  time: string;
  read: boolean;
};

const INITIAL_NOTIFICATIONS: MockNotification[] = [
  {
    id: "n1",
    category: "chat",
    title: "Minh Anh đã gửi tin nhắn mới",
    body: "“Giáo trình này còn không bạn?”",
    time: "2 phút trước",
    read: false,
  },
  {
    id: "n2",
    category: "listing",
    title: "Tin đăng đã được duyệt",
    body: "“Máy tính Casio FX-580VN X” đã hiển thị.",
    time: "15 phút trước",
    read: false,
  },
  {
    id: "n3",
    category: "account",
    title: "Xác thực email thành công",
    body: "Email trường của bạn đã được xác thực.",
    time: "1 giờ trước",
    read: false,
  },
  {
    id: "n4",
    category: "listing",
    title: "Tin đăng cần chỉnh sửa",
    body: "“Bàn học gấp gọn” cần bổ sung ảnh rõ nét.",
    time: "Hôm qua, 16:30",
    read: true,
  },
  {
    id: "n5",
    category: "chat",
    title: "Hoàng Nam đã gửi tin nhắn",
    body: "“Mình hẹn lấy sách chiều mai nhé!”",
    time: "Hôm qua, 09:15",
    read: true,
  },
  {
    id: "n6",
    category: "chat",
    title: "Thu Hà đã gửi tin nhắn",
    body: "“Cảm ơn bạn, sách còn rất mới!”",
    time: "12/11, 10:05",
    read: true,
  },
  {
    id: "n7",
    category: "listing",
    title: "Tin đăng đã được đánh dấu đã bán",
    body: "“Giáo trình Giải tích 1” đã chuyển sang Đã bán.",
    time: "12/11, 14:20",
    read: true,
  },
  {
    id: "n8",
    category: "account",
    title: "Mật khẩu đã được thay đổi",
    body: "Bạn vừa cập nhật mật khẩu tài khoản.",
    time: "Hôm qua, 20:10",
    read: true,
  },
  {
    id: "n9",
    category: "account",
    title: "Hồ sơ đã được cập nhật",
    body: "Thông tin cá nhân của bạn đã được lưu.",
    time: "12/11, 08:40",
    read: true,
  },
];

export function createMockNotificationsStore() {
  let items: MockNotification[] = INITIAL_NOTIFICATIONS.map(n => ({ ...n }));
  const listeners = new Set<() => void>();
  const emit = () => {
    items = [...items];
    listeners.forEach(l => l());
  };

  return {
    getSnapshot: () => items,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getUnreadCount() {
      return items.filter(n => !n.read).length;
    },
    markRead(id: string) {
      let changed = false;
      items = items.map(n => {
        if (n.id === id && !n.read) {
          changed = true;
          return { ...n, read: true };
        }
        return n;
      });
      if (changed) emit();
    },
    markAllRead(category?: NotificationCategory) {
      let changed = false;
      items = items.map(n => {
        if (!n.read && (!category || n.category === category)) {
          changed = true;
          return { ...n, read: true };
        }
        return n;
      });
      if (changed) emit();
    },
    addNotification(input: { category: NotificationCategory; title: string; body: string }) {
      const next: MockNotification = {
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        category: input.category,
        title: input.title,
        body: input.body,
        time: "Vừa xong",
        read: false,
      };
      items = [next, ...items];
      emit();
    },
    clearAll() {
      items = [];
      emit();
    },
    resetDemo() {
      items = INITIAL_NOTIFICATIONS.map(n => ({ ...n }));
      emit();
    },
  };
}

export type MockNotificationsStore = ReturnType<typeof createMockNotificationsStore>;
