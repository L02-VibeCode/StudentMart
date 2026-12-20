import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { HomeIcon } from "../../listings/presentation/home-icon";

export function AuthLayout({
  title,
  subtitle,
  onBack,
  backLabel = "Quay lại trang chủ",
  children,
}: {
  title: string;
  subtitle: string;
  onBack?: () => void;
  backLabel?: string;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        {onBack && (
          <View style={styles.topBar}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={backLabel}
              hitSlop={8}
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            >
              <Text style={styles.backArrow}>←</Text>
            </Pressable>
          </View>
        )}
        <ScrollView
          contentContainerStyle={[styles.page, onBack && styles.pageWithTopBar]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.content}>
            <Text style={styles.brand} accessibilityRole="header">
              StudentMart
            </Text>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
            <View style={styles.form}>{children}</View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AuthField({
  label,
  error,
  helper,
  password,
  multiline,
  ...props
}: TextInputProps & { label: string; error?: string; helper?: string; password?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          multiline && styles.inputRowMultiline,
          focused && styles.inputFocused,
          error ? styles.inputError : undefined,
        ]}
      >
        <TextInput
          {...props}
          multiline={multiline}
          accessibilityLabel={label}
          accessibilityHint={error || props.accessibilityHint}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, multiline && styles.inputMultiline]}
          secureTextEntry={password && !visible}
          onFocus={e => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            props.onBlur?.(e);
          }}
        />
        {password && (
          <Pressable
            onPress={() => setVisible(!visible)}
            accessibilityRole="button"
            accessibilityLabel={`${visible ? "Ẩn" : "Hiện"} ${label.toLowerCase()}`}
            hitSlop={6}
            style={styles.reveal}
          >
            <HomeIcon name={visible ? "eye-off" : "eye"} color={colors.textSecondary} size={20} />
          </Pressable>
        )}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
    </View>
  );
}

export function AuthButton({
  label,
  loading,
  disabled,
  variant = "primary",
  onPress,
}: {
  label: string;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
  onPress: () => void;
}) {
  const isSecondary = variant === "secondary";
  const isDanger = variant === "danger";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!loading || !!disabled, busy: !!loading }}
      disabled={loading || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        isSecondary && styles.buttonSecondary,
        isDanger && styles.buttonDanger,
        (loading || disabled) && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {loading && (
        <ActivityIndicator
          color={isSecondary ? colors.textPrimary : isDanger ? colors.danger : colors.textOnPrimary}
        />
      )}
      <Text
        style={[
          styles.buttonText,
          isSecondary && styles.buttonTextSecondary,
          isDanger && styles.buttonTextDanger,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: colors.surface },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    width: "100%",
    maxWidth: 492,
    alignSelf: "center",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: { fontSize: 20, color: colors.textPrimary, fontWeight: "600" },
  page: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 32,
    alignItems: "center",
  },
  pageWithTopBar: {
    paddingTop: 12,
  },
  content: { width: "100%", maxWidth: 460 },
  brand: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.primary,
    marginBottom: 16,
    letterSpacing: -0.4,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: colors.textPrimary,
    lineHeight: 32,
  },
  subtitle: {
    fontSize: 15,
    color: colors.textSecondary,
    lineHeight: 22,
    marginTop: 8,
  },
  form: { marginTop: 28, gap: 16 },
  field: { gap: 7 },
  label: { fontSize: 14, color: colors.textPrimary, fontWeight: "600" },
  inputRow: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
  },
  inputRowMultiline: {
    alignItems: "flex-start",
    minHeight: 112,
  },
  inputFocused: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 15,
  },
  inputMultiline: {
    minHeight: 108,
    textAlignVertical: "top",
    paddingTop: 12,
  },
  inputError: { borderColor: colors.danger, borderWidth: 1.5 },
  reveal: {
    minWidth: 46,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  link: { color: colors.primary, fontSize: 14, fontWeight: "700" },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  helper: { color: colors.textMuted, fontSize: 12.5, lineHeight: 18 },
  errorPanel: {
    borderRadius: radius.md,
    padding: 13,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  notice: {
    borderRadius: radius.md,
    padding: 14,
    backgroundColor: colors.successBg,
    gap: 6,
  },
  noticeText: { color: colors.success, lineHeight: 21, fontSize: 14, fontWeight: "500" },
  hint: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  button: {
    minHeight: 48,
    width: "100%",
    maxWidth: 320,
    alignSelf: "center",
    borderRadius: 14,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  buttonDanger: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.textOnPrimary,
    textAlign: "center",
  },
  buttonTextSecondary: { color: colors.textPrimary, fontWeight: "600" },
  buttonTextDanger: { color: colors.danger, fontWeight: "600" },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.85 },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
  },
  footerText: { color: colors.textSecondary, fontSize: 14 },
  textButton: { minHeight: 40, justifyContent: "center", paddingHorizontal: 4 },
});
