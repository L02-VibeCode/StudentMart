export type MockChatMessage = {
  id: string;
  sender: "me" | "peer";
  text: string;
  time: string;
};

export type MockConversation = {
  id: string;
  peerId: string;
  peerName: string;
  peerInitials: string;
  peerSchool: string;
  peerArea: string;
  peerVerified: boolean;
  avatarAccent: boolean;
  listingId: string;
  listingTitle: string;
  listingPrice: string;
  listingStatus: string;
  listingCoverUrl: string | null;
  lastMessage: string;
  lastTime: string;
  unread: number;
  messages: MockChatMessage[];
};

const INITIAL_CONVERSATIONS: MockConversation[] = [
  {
    id: "conv-1",
    peerId: "user-minh-anh",
    peerName: "Nguyễn Minh Anh",
    peerInitials: "NMA",
    peerSchool: "ĐH Công nghệ Thông tin",
    peerArea: "Làng Đại học",
    peerVerified: true,
    avatarAccent: true,
    listingId: "listing-java",
    listingTitle: "Giáo trình Lập trình Java",
    listingPrice: "85.000đ",
    listingStatus: "Đang hiển thị",
    listingCoverUrl: null,
    lastMessage: "Sách còn mới không bạn?",
    lastTime: "14:32",
    unread: 2,
    messages: [
      { id: "m1", sender: "peer", text: "Chào bạn, giáo trình Java này còn không?", time: "14:20" },
      { id: "m2", sender: "me", text: "Chào bạn, sách vẫn còn nhé.", time: "14:22" },
      { id: "m3", sender: "peer", text: "Tình trạng sách hiện tại như thế nào vậy?", time: "14:24" },
      { id: "m4", sender: "me", text: "Sách còn khá mới, mình vẫn giữ gìn cẩn thận.", time: "14:26" },
      { id: "m5", sender: "peer", text: "Mình có thể xem sách trực tiếp được không?", time: "14:28" },
      { id: "m6", sender: "me", text: "Được nhé, mình có thể hẹn bạn ở khu vực Làng Đại học.", time: "14:30" },
    ],
  },
  {
    id: "conv-2",
    peerId: "user-hoang-nam",
    peerName: "Trần Hoàng Nam",
    peerInitials: "THN",
    peerSchool: "ĐH Bách khoa",
    peerArea: "KTX khu B",
    peerVerified: true,
    avatarAccent: false,
    listingId: "listing-headphone",
    listingTitle: "Tai nghe Bluetooth",
    listingPrice: "150.000đ",
    listingStatus: "Đang hiển thị",
    listingCoverUrl: null,
    lastMessage: "Mình có thể xem hàng vào chiều nay không?",
    lastTime: "13:15",
    unread: 0,
    messages: [
      { id: "m21", sender: "peer", text: "Tai nghe pin còn lâu không bạn?", time: "13:10" },
      { id: "m22", sender: "me", text: "Pin còn nghe liên tục tầm 6-7 tiếng nhé bạn.", time: "13:12" },
      { id: "m23", sender: "peer", text: "Mình có thể xem hàng vào chiều nay không?", time: "13:15" },
    ],
  },
  {
    id: "conv-3",
    peerId: "user-thu-ha",
    peerName: "Lê Thu Hà",
    peerInitials: "LTH",
    peerSchool: "ĐH Khoa học Xã hội & Nhân văn",
    peerArea: "KTX khu A",
    peerVerified: false,
    avatarAccent: false,
    listingId: "listing-desk",
    listingTitle: "Bàn học mini",
    listingPrice: "120.000đ",
    listingStatus: "Đang hiển thị",
    listingCoverUrl: null,
    lastMessage: "Cảm ơn bạn nhé!",
    lastTime: "Hôm qua",
    unread: 0,
    messages: [
      { id: "m31", sender: "me", text: "Mình đã gửi bạn kích thước bàn rồi nhé.", time: "Hôm qua" },
      { id: "m32", sender: "peer", text: "Cảm ơn bạn nhé!", time: "Hôm qua" },
    ],
  },
  {
    id: "conv-4",
    peerId: "user-quoc-bao",
    peerName: "Phạm Quốc Bảo",
    peerInitials: "PQB",
    peerSchool: "ĐH Kinh tế - Luật",
    peerArea: "Làng Đại học",
    peerVerified: true,
    avatarAccent: true,
    listingId: "listing-chair",
    listingTitle: "Ghế xoay văn phòng",
    listingPrice: "320.000đ",
    listingStatus: "Đang hiển thị",
    listingCoverUrl: null,
    lastMessage: "Bạn còn bán sản phẩm này không?",
    lastTime: "Hôm qua",
    unread: 1,
    messages: [
      { id: "m41", sender: "peer", text: "Bạn còn bán sản phẩm này không?", time: "Hôm qua" },
    ],
  },
];

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function makeInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .map(part => part[0]?.toUpperCase() ?? "")
      .join("") || "SM"
  );
}

export function createMockChatStore() {
  let conversations: MockConversation[] = INITIAL_CONVERSATIONS.map(c => ({
    ...c,
    messages: [...c.messages],
  }));
  const listeners = new Set<() => void>();
  const emit = () => {
    conversations = [...conversations];
    listeners.forEach(l => l());
  };

  return {
    getSnapshot: () => conversations,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getUnreadTotal() {
      return conversations.reduce((sum, c) => sum + c.unread, 0);
    },
    getById(id: string) {
      return conversations.find(c => c.id === id) ?? null;
    },
    markRead(id: string) {
      let changed = false;
      conversations = conversations.map(c => {
        if (c.id === id && c.unread > 0) {
          changed = true;
          return { ...c, unread: 0 };
        }
        return c;
      });
      if (changed) emit();
    },
    sendMessage(id: string, rawText: string) {
      const text = rawText.trim();
      if (!text) return;
      const time = nowTime();
      conversations = conversations.map(c => {
        if (c.id !== id) return c;
        const msg: MockChatMessage = {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: "me",
          text,
          time,
        };
        return {
          ...c,
          lastMessage: text,
          lastTime: time,
          unread: 0,
          messages: [...c.messages, msg],
        };
      });
      emit();
    },
    openForListing(input: {
      listingId: string;
      listingTitle: string;
      listingPrice: string;
      listingCoverUrl?: string | null;
      peerId: string;
      peerName: string;
      peerArea?: string;
    }): string {
      const existing = conversations.find(
        c => c.listingId === input.listingId && c.peerId === input.peerId,
      );
      if (existing) {
        this.markRead(existing.id);
        return existing.id;
      }
      const id = `conv-${Date.now()}`;
      const created: MockConversation = {
        id,
        peerId: input.peerId,
        peerName: input.peerName,
        peerInitials: makeInitials(input.peerName),
        peerSchool: "ĐH Quốc gia TP.HCM",
        peerArea: input.peerArea ?? "Làng Đại học",
        peerVerified: true,
        avatarAccent: true,
        listingId: input.listingId,
        listingTitle: input.listingTitle,
        listingPrice: input.listingPrice,
        listingStatus: "Đang hiển thị",
        listingCoverUrl: input.listingCoverUrl ?? null,
        lastMessage: "Bắt đầu cuộc trò chuyện về tin đăng này",
        lastTime: nowTime(),
        unread: 0,
        messages: [],
      };
      conversations = [created, ...conversations];
      emit();
      return id;
    },
  };
}

export type MockChatStore = ReturnType<typeof createMockChatStore>;
