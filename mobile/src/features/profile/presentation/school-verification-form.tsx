import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { PrivateAccount } from "../../auth/business/auth";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import { AuthButton, AuthField, styles } from "../../auth/presentation/auth-components";
import { featureHttp } from "../../../shared/data/feature-http";

type School = { id: string; name: string; domains: string[] };
export function SchoolVerificationForm({ origin, auth, account, onBack }: { origin: string; auth: AuthCoordinator; account: PrivateAccount; onBack: () => void }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [selected, setSelected] = useState<School | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [tick, setTick] = useState(Date.now());
  const alive = useRef(true);
  const locked = useRef(false);
  async function load() {
    try {
      const r = await featureHttp(origin, auth).private("/accounts/me/school-verification/schools");
      if (!Array.isArray(r.items) || r.items.some((s: School) => !s.id || typeof s.name !== "string" || !Array.isArray(s.domains))) throw new Error("Dữ liệu trường chưa hợp lệ.");
      if (alive.current) { setSchools(r.items); setError(""); }
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : "Chưa tải được trường."); }
  }
  useEffect(() => {
    alive.current = true; void load();
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => { alive.current = false; clearInterval(timer); };
  }, [origin, auth]);
  async function act(confirm: boolean) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const api = featureHttp(origin, auth);
      if (confirm) {
        await api.private("/accounts/me/school-verification/confirm", { code });
        await auth.runPrivate(async () => undefined);
        if (alive.current) { setSentTo(""); setCode(""); setNotice("Đã xác thực email trường."); }
      } else {
        const r = await api.private("/accounts/me/school-verification/request", { schoolId: selected?.id, email: email.trim().toLowerCase() });
        if (alive.current) { setSentTo(email.trim()); setCode(""); setRetryAt(Date.now() + r.retryAfter * 1000); setNotice("Mã OTP có hiệu lực 10 phút. Kiểm tra hộp thư và thư rác."); }
      }
    } catch (e) {
      if (alive.current) {
        setError(e instanceof Error ? e.message : "Chưa thực hiện được yêu cầu.");
        const seconds = (e as { retryAfter?: number }).retryAfter;
        if (seconds) setRetryAt(Date.now() + seconds * 1000);
      }
    } finally { locked.current = false; if (alive.current) setBusy(false); }
  }
  const seconds = Math.max(0, Math.ceil((retryAt - tick) / 1000));
  return <View style={{ gap: 16 }}>
    {account.schoolVerification.status === "VERIFIED" && <View style={styles.notice}><Text style={styles.noticeText}>Đã xác thực · {account.schoolVerification.school.name}</Text><Text style={styles.hint}>Ngày xác thực: {new Date(account.schoolVerification.verifiedAt).toLocaleDateString("vi-VN")}</Text></View>}
    {!schools.length ? <><Text style={styles.hint}>Chưa có trường được cấu hình nhận OTP. Vui lòng thử lại sau.</Text><AuthButton label="Tải lại danh sách trường" onPress={() => { void load(); }} /></> : <>
      <Text style={styles.label}>Chọn trường</Text>
      {schools.map(s => <Pressable key={s.id} accessibilityRole="radio" accessibilityState={{ checked: selected?.id === s.id, disabled: busy }} disabled={busy}
        style={[styles.notice, selected?.id === s.id && { borderWidth: 2, borderColor: "#AD4709" }]} onPress={() => setSelected(s)}>
        <Text style={styles.label}>{s.name}</Text><Text style={styles.hint}>{s.domains.map(d => `@${d}`).join(", ")}</Text>
      </Pressable>)}
      <AuthField label="Email trường" value={email} onChangeText={setEmail} editable={!busy} autoCapitalize="none" keyboardType="email-address" maxLength={254} />
      <AuthButton label={seconds ? `Gửi lại sau ${seconds}s` : sentTo ? "Gửi lại mã OTP" : "Gửi mã OTP"} disabled={!selected || !email.trim() || seconds > 0} loading={busy} onPress={() => { void act(false); }} />
      {!!sentTo && <><Text style={styles.hint}>Nhập mã đã gửi tới {sentTo}</Text><AuthField label="Mã OTP 6 chữ số" value={code} onChangeText={v => setCode(v.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={6} editable={!busy} autoComplete="one-time-code" /><AuthButton label="Xác nhận" disabled={code.length !== 6} loading={busy} onPress={() => { void act(true); }} /></>}
    </>}
    {!!notice && <Text style={styles.noticeText} accessibilityLiveRegion="polite">{notice}</Text>}
    {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
    <AuthButton label="Quay về hồ sơ" disabled={busy} onPress={onBack} />
  </View>;
}
