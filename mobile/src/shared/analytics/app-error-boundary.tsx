import { Component, type ErrorInfo, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../presentation/theme/design-tokens";

type Props = {
  onError(error: Error, info: ErrorInfo): void;
  children: ReactNode;
};

type State = {
  hasError: boolean;
};

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError(error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.card}>
          <Text style={styles.title}>Đã xảy ra sự cố hiển thị</Text>
          <Text style={styles.body}>
            Ứng dụng đã ghi nhận sự cố để đội ngũ phát triển khắc phục. Bạn có thể bấm nút bên dưới
            để mở lại màn hình chính.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => this.setState({ hasError: false })}
            style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
          >
            <Text style={styles.btnText}>Tải lại ứng dụng</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 22,
    gap: 12,
    alignItems: "center",
  },
  title: { fontSize: 18, fontWeight: "700", color: colors.textPrimary, textAlign: "center" },
  body: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, textAlign: "center" },
  btn: {
    marginTop: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: radius.pill,
  },
  btnText: { color: colors.textOnPrimary, fontSize: 14, fontWeight: "700" },
  pressed: { opacity: 0.8 },
});
