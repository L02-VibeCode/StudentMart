import { StyleSheet, View } from "react-native";
import { colors } from "../../../shared/presentation/theme/design-tokens";

export type HomeIconName =
  | "filter"
  | "home"
  | "grid"
  | "plus"
  | "chat"
  | "person"
  | "bell"
  | "bell-off"
  | "search"
  | "book"
  | "phone"
  | "mail"
  | "furniture"
  | "shirt"
  | "appliance"
  | "pin"
  | "eye"
  | "eye-off"
  | "send"
  | "check"
  | "ban"
  | "refresh"
  | "flag"
  | "list"
  | "alert";

export function HomeIcon({
  name,
  color = colors.primary,
  size = 22,
}: {
  name: HomeIconName;
  color?: string;
  size?: number;
}) {
  const stroke = { borderColor: color };
  const fill = { backgroundColor: color };
  const box = { width: size, height: size };

  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.box, box]}>
      {name === "filter" ? (
        <>
          {[0, 1, 2].map(i => (
            <View
              key={i}
              style={{
                position: "absolute",
                width: "82%",
                height: 1.6,
                backgroundColor: color,
                top: size * (0.2 + i * 0.28),
                borderRadius: 1,
              }}
            />
          ))}
          {[0, 1, 2].map(i => (
            <View
              key={i}
              style={{
                position: "absolute",
                height: size * 0.22,
                width: size * 0.22,
                borderRadius: size * 0.11,
                borderWidth: 1.5,
                borderColor: color,
                backgroundColor: "#FFFFFF",
                top: size * (0.12 + i * 0.28),
                left: i === 1 ? size * 0.22 : size * 0.56,
              }}
            />
          ))}
        </>
      ) : name === "plus" ? (
        <>
          <View style={[styles.horizontal, fill]} />
          <View style={[styles.vertical, fill]} />
        </>
      ) : name === "grid" ? (
        <View style={styles.grid}>
          {[0, 1, 2, 3].map(i => (
            <View key={i} style={[styles.square, stroke]} />
          ))}
        </View>
      ) : name === "search" ? (
        <>
          <View style={[styles.search, stroke]} />
          <View style={[styles.handle, fill]} />
        </>
      ) : name === "person" ? (
        <>
          <View style={[styles.head, stroke]} />
          <View style={[styles.shoulders, stroke]} />
        </>
      ) : name === "chat" ? (
        <>
          <View style={[styles.chat, stroke]} />
          <View style={[styles.tail, stroke]} />
        </>
      ) : name === "bell" || name === "bell-off" ? (
        <>
          <View style={[styles.bell, stroke]} />
          <View style={[styles.bellBase, fill]} />
          <View style={[styles.dot, fill]} />
          {name === "bell-off" && <View style={[styles.slash, fill]} />}
        </>
      ) : name === "book" ? (
        <View style={styles.book}>
          {[0, 1].map(i => (
            <View key={i} style={[styles.page, stroke]} />
          ))}
        </View>
      ) : name === "phone" ? (
        <View style={[styles.phone, stroke]}>
          <View style={[styles.phoneDot, fill]} />
        </View>
      ) : name === "mail" ? (
        <View style={[styles.mail, stroke]}>
          <View style={[styles.mailLeft, stroke]} />
          <View style={[styles.mailRight, stroke]} />
        </View>
      ) : name === "furniture" ? (
        <>
          <View style={[styles.sofaBack, stroke]} />
          <View style={[styles.sofaSeat, stroke]} />
        </>
      ) : name === "shirt" ? (
        <>
          <View style={[styles.shirtBody, stroke]} />
          <View style={[styles.sleeveLeft, stroke]} />
          <View style={[styles.sleeveRight, stroke]} />
        </>
      ) : name === "appliance" ? (
        <>
          <View style={[styles.potLid, fill]} />
          <View style={[styles.potBody, stroke]} />
        </>
      ) : name === "pin" ? (
        <>
          <View style={[styles.pinHead, stroke]}>
            <View style={[styles.pinInner, fill]} />
          </View>
          <View style={[styles.pinTip, { borderTopColor: color }]} />
        </>
      ) : name === "eye" || name === "eye-off" ? (
        <>
          <View style={[styles.eyeOuter, stroke]}>
            <View style={[styles.eyePupil, stroke]} />
          </View>
          {name === "eye-off" && <View style={[styles.slash, fill]} />}
        </>
      ) : name === "send" ? (
        <View style={[styles.sendArrow, { borderLeftColor: color }]} />
      ) : name === "check" ? (
        <View style={[styles.checkMark, stroke]} />
      ) : name === "ban" ? (
        <View style={[styles.banCircle, stroke]}>
          <View style={[styles.banSlash, fill]} />
        </View>
      ) : name === "refresh" ? (
        <View style={[styles.refreshArc, { borderColor: color, borderTopColor: "transparent" }]} />
      ) : name === "flag" ? (
        <>
          <View style={[styles.flagPole, fill]} />
          <View style={[styles.flagBody, stroke]} />
        </>
      ) : name === "list" ? (
        <View style={styles.listBox}>
          {[0, 1, 2].map(i => (
            <View key={i} style={[styles.listLine, fill]} />
          ))}
        </View>
      ) : name === "alert" ? (
        <View style={[styles.alertCircle, stroke]}>
          <View style={[styles.alertBar, fill]} />
          <View style={[styles.alertDot, fill]} />
        </View>
      ) : (
        <>
          <View style={[styles.roof, { borderTopColor: color, borderLeftColor: color }]} />
          <View style={[styles.house, stroke]} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  horizontal: { position: "absolute", width: "62%", height: 2, borderRadius: 1 },
  vertical: { position: "absolute", height: "62%", width: 2, borderRadius: 1 },
  grid: { width: "78%", height: "78%", flexDirection: "row", flexWrap: "wrap", gap: 3, alignContent: "center", justifyContent: "center" },
  square: { width: "38%", height: "38%", borderWidth: 1.5, borderRadius: 2 },
  search: { width: "58%", height: "58%", borderWidth: 1.6, borderRadius: 20, position: "absolute", top: 2, left: 2 },
  handle: { width: "36%", height: 1.7, borderRadius: 1, position: "absolute", bottom: 4, right: 1, transform: [{ rotate: "45deg" }] },
  head: { width: "36%", height: "36%", borderWidth: 1.6, borderRadius: 10, position: "absolute", top: 1 },
  shoulders: { width: "68%", height: "42%", borderWidth: 1.6, borderBottomWidth: 0, borderTopLeftRadius: 12, borderTopRightRadius: 12, position: "absolute", bottom: 1 },
  chat: { width: "78%", height: "70%", borderWidth: 1.6, borderRadius: 9 },
  tail: { width: 6, height: 6, borderLeftWidth: 1.6, position: "absolute", bottom: 1, left: 3, transform: [{ rotate: "25deg" }] },
  bell: { width: "54%", height: "58%", borderWidth: 1.6, borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  bellBase: { height: 1.6, width: "74%", borderRadius: 1, position: "absolute", bottom: 4 },
  dot: { height: 3, width: 3, borderRadius: 2, position: "absolute", bottom: 0.5 },
  slash: { position: "absolute", width: "92%", height: 1.8, borderRadius: 1, transform: [{ rotate: "-45deg" }] },
  book: { flexDirection: "row", width: "84%", height: "64%" },
  page: { flex: 1, borderWidth: 1.4, borderRadius: 2 },
  phone: { width: "48%", height: "80%", borderWidth: 1.4, borderRadius: 3.5, alignItems: "center", justifyContent: "flex-end", paddingBottom: 2 },
  phoneDot: { height: 2.2, width: 2.2, borderRadius: 1.1 },
  mail: { width: "82%", height: "60%", borderWidth: 1.4, borderRadius: 3.5, overflow: "hidden" },
  mailLeft: { position: "absolute", width: "65%", height: "65%", left: 1, top: -5, borderLeftWidth: 1.4, borderBottomWidth: 1.4, transform: [{ rotate: "-45deg" }] },
  mailRight: { position: "absolute", width: "65%", height: "65%", right: 1, top: -5, borderRightWidth: 1.4, borderBottomWidth: 1.4, transform: [{ rotate: "45deg" }] },
  sofaBack: { width: "60%", height: "52%", borderWidth: 1.4, borderRadius: 3, position: "absolute", top: 2 },
  sofaSeat: { width: "84%", height: "38%", borderWidth: 1.4, borderRadius: 3, position: "absolute", bottom: 3 },
  shirtBody: { width: "46%", height: "60%", borderWidth: 1.4, borderRadius: 2, position: "absolute", bottom: 1 },
  sleeveLeft: { width: "26%", height: "28%", borderWidth: 1.4, position: "absolute", top: 4, left: 1, transform: [{ rotate: "30deg" }] },
  sleeveRight: { width: "26%", height: "28%", borderWidth: 1.4, position: "absolute", top: 4, right: 1, transform: [{ rotate: "-30deg" }] },
  potLid: { width: "68%", height: 2, borderRadius: 1, position: "absolute", top: 4 },
  potBody: { width: "62%", height: "54%", borderWidth: 1.4, borderBottomLeftRadius: 5, borderBottomRightRadius: 5, position: "absolute", bottom: 3 },
  pinHead: { width: "60%", height: "60%", borderWidth: 1.5, borderRadius: 20, position: "absolute", top: 1, alignItems: "center", justifyContent: "center" },
  pinInner: { width: 4, height: 4, borderRadius: 2 },
  pinTip: { width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderTopWidth: 6, borderLeftColor: "transparent", borderRightColor: "transparent", position: "absolute", bottom: 1 },
  eyeOuter: { width: "86%", height: "54%", borderWidth: 1.5, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  eyePupil: { width: 6, height: 6, borderWidth: 1.5, borderRadius: 3 },
  sendArrow: { width: 0, height: 0, borderTopWidth: 6, borderBottomWidth: 6, borderLeftWidth: 11, borderTopColor: "transparent", borderBottomColor: "transparent", marginLeft: 2 },
  checkMark: { width: "54%", height: "32%", borderLeftWidth: 2, borderBottomWidth: 2, transform: [{ rotate: "-45deg" }], marginTop: -2 },
  banCircle: { width: "80%", height: "80%", borderWidth: 1.7, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  banSlash: { width: "92%", height: 1.7, transform: [{ rotate: "-45deg" }] },
  refreshArc: { width: "74%", height: "74%", borderWidth: 1.7, borderRadius: 20, transform: [{ rotate: "35deg" }] },
  flagPole: { position: "absolute", left: "24%", top: "14%", width: 1.6, height: "72%", borderRadius: 1 },
  flagBody: { position: "absolute", left: "28%", top: "16%", width: "48%", height: "38%", borderWidth: 1.5, borderRadius: 2 },
  listBox: { width: "74%", height: "64%", justifyContent: "space-between" },
  listLine: { width: "100%", height: 1.7, borderRadius: 1 },
  alertCircle: { width: "82%", height: "82%", borderWidth: 1.6, borderRadius: 20, alignItems: "center", justifyContent: "center", gap: 2 },
  alertBar: { width: 1.8, height: "36%", borderRadius: 1 },
  alertDot: { width: 2.2, height: 2.2, borderRadius: 1.1 },
  roof: { width: "52%", height: "52%", borderTopWidth: 1.6, borderLeftWidth: 1.6, transform: [{ rotate: "45deg" }], position: "absolute", top: 2 },
  house: { width: "54%", height: "48%", borderWidth: 1.6, borderTopWidth: 0, position: "absolute", bottom: 1 },
});
