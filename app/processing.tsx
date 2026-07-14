import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Platform,
  Image,
  Animated,
  Easing,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const STEPS = [
  { label: "分析人物姿态...", icon: "🧍" },
  { label: "生成姿势变体...", icon: "✨" },
  { label: "生成风格变体...", icon: "🎨" },
  { label: "生成表情变体...", icon: "😊" },
  { label: "最终优化中...", icon: "🪄" },
];

export default function ProcessingScreen() {
  const colors = useColors();
  const { imageUri } = useLocalSearchParams<{ imageUri: string }>();
  const [currentStep, setCurrentStep] = useState(0);

  // 动画值
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  // tRPC mutation
  const generateMutation = trpc.ai.generateVariants.useMutation({
    onSuccess: (data: { poseImages: string[]; styleImages: string[]; expressionImages: string[] }) => {
      router.replace({
        pathname: "/results" as const,
        params: {
          imageUri: imageUri ?? "",
          poseImages: JSON.stringify(data.poseImages),
          styleImages: JSON.stringify(data.styleImages),
          expressionImages: JSON.stringify(data.expressionImages),
        },
      });
    },
    onError: (error: unknown) => {
      console.error("Generation error:", error);
      // 出错时仍然跳转，使用空数据
      router.replace({
        pathname: "/results" as const,
        params: {
          imageUri: imageUri ?? "",
          poseImages: JSON.stringify([]),
          styleImages: JSON.stringify([]),
          expressionImages: JSON.stringify([]),
        },
      });
    },
  });

  useEffect(() => {
    // 脉冲动画
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.08,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    // 旋转动画
    const rotate = Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 3000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    pulse.start();
    rotate.start();

    return () => {
      pulse.stop();
      rotate.stop();
    };
  }, []);

  useEffect(() => {
    if (!imageUri) return;

    // 触发 AI 生成
    generateMutation.mutate({ imageUri });

    // 步骤进度动画（模拟）
    const stepInterval = setInterval(() => {
      setCurrentStep((prev) => {
        if (prev < STEPS.length - 1) return prev + 1;
        return prev;
      });
    }, 3000);

    // 进度条动画
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 15000,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    return () => clearInterval(stepInterval);
  }, [imageUri]);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "95%"],
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* 原片预览 */}
      {imageUri && (
        <View style={styles.imagePreviewContainer}>
          <Image
            source={{ uri: imageUri }}
            style={styles.imagePreview}
            resizeMode="cover"
          />
          <View style={[styles.imageOverlay, { backgroundColor: colors.background }]} />
        </View>
      )}

      {/* 主内容 */}
      <View style={styles.content}>
        {/* AI 处理动画 */}
        <View style={styles.animationContainer}>
          {/* 外圈旋转环 */}
          <Animated.View
            style={[
              styles.outerRing,
              {
                borderColor: colors.primary,
                transform: [{ rotate: spin }],
              },
            ]}
          />
          {/* 内圈脉冲 */}
          <Animated.View
            style={[
              styles.innerCircle,
              {
                backgroundColor: `${colors.primary}20`,
                borderColor: `${colors.primary}60`,
                transform: [{ scale: pulseAnim }],
              },
            ]}
          >
            <Text style={styles.sparkleEmoji}>✨</Text>
          </Animated.View>
        </View>

        {/* 标题 */}
        <Text style={[styles.title, { color: colors.foreground }]}>AI 正在创作</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>
          保留背景、服装和人物形象
        </Text>

        {/* 当前步骤 */}
        <View style={[styles.stepCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={styles.stepIcon}>{STEPS[currentStep]?.icon}</Text>
          <Text style={[styles.stepLabel, { color: colors.foreground }]}>
            {STEPS[currentStep]?.label}
          </Text>
        </View>

        {/* 进度条 */}
        <View style={styles.progressContainer}>
          <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
            <Animated.View
              style={[
                styles.progressFill,
                {
                  backgroundColor: colors.primary,
                  width: progressWidth,
                },
              ]}
            />
          </View>
        </View>

        {/* 生成说明 */}
        <View style={styles.variantHints}>
          {[
            { icon: "🧍", label: "3 种姿势" },
            { icon: "🎨", label: "3 种风格" },
            { icon: "😊", label: "3 种表情" },
          ].map((item, index) => (
            <View
              key={index}
              style={[
                styles.variantChip,
                {
                  backgroundColor: index <= currentStep ? `${colors.primary}20` : colors.surface,
                  borderColor: index <= currentStep ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={styles.variantIcon}>{item.icon}</Text>
              <Text
                style={[
                  styles.variantLabel,
                  { color: index <= currentStep ? colors.primary : colors.muted },
                ]}
              >
                {item.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  imagePreviewContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "45%",
  },
  imagePreview: {
    width: "100%",
    height: "100%",
  },
  imageOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "60%",
    opacity: 0.95,
  },
  content: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingBottom: Platform.OS === "web" ? 40 : 60,
    paddingHorizontal: 24,
    gap: 20,
  },
  animationContainer: {
    width: 120,
    height: 120,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  outerRing: {
    position: "absolute",
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 2,
    borderStyle: "dashed",
  },
  innerCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  sparkleEmoji: {
    fontSize: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 14,
    textAlign: "center",
    letterSpacing: 0.3,
  },
  stepCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    width: "100%",
  },
  stepIcon: {
    fontSize: 20,
  },
  stepLabel: {
    fontSize: 15,
    fontWeight: "500",
  },
  progressContainer: {
    width: "100%",
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
  },
  variantHints: {
    flexDirection: "row",
    gap: 10,
  },
  variantChip: {
    flex: 1,
    flexDirection: "column",
    alignItems: "center",
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  variantIcon: {
    fontSize: 18,
  },
  variantLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
});
