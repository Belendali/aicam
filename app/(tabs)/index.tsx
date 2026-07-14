import { useState, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  Image,
} from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useColors } from "@/hooks/use-colors";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const VIEWFINDER_SIZE = SCREEN_WIDTH * 0.92;

export default function CameraScreen() {
  const colors = useColors();
  const [flashOn, setFlashOn] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.9,
    });

    if (!result.canceled && result.assets[0]) {
      const imageUri = result.assets[0].uri;
      router.push({
        pathname: "/processing",
        params: { imageUri },
      });
    }
  };

  const handleCapture = async () => {
    if (isCapturing) return;
    setIsCapturing(true);

    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }

    // 在 Demo 中，直接打开图库选择照片
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.9,
    });

    setIsCapturing(false);

    if (!result.canceled && result.assets[0]) {
      const imageUri = result.assets[0].uri;
      router.push({
        pathname: "/processing",
        params: { imageUri },
      });
    }
  };

  const toggleFlash = () => {
    setFlashOn((prev) => !prev);
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* 顶部导航栏 */}
      <View style={styles.topBar}>
        <Text style={[styles.brandName, { color: colors.foreground }]}>AICam</Text>
        <TouchableOpacity onPress={toggleFlash} style={styles.iconButton}>
          <IconSymbol
            name={flashOn ? "bolt.fill" : "bolt.slash.fill"}
            size={22}
            color={flashOn ? colors.primary : colors.muted}
          />
        </TouchableOpacity>
      </View>

      {/* 相机取景框区域 */}
      <View style={styles.viewfinderContainer}>
        {/* 模拟相机预览 */}
        <View style={[styles.viewfinder, { borderColor: colors.primary }]}>
          {/* 取景框角落装饰 */}
          <View style={[styles.cornerTL, { borderColor: colors.primary }]} />
          <View style={[styles.cornerTR, { borderColor: colors.primary }]} />
          <View style={[styles.cornerBL, { borderColor: colors.primary }]} />
          <View style={[styles.cornerBR, { borderColor: colors.primary }]} />

          {/* 中央引导内容 */}
          <View style={styles.guideContent}>
            <View style={[styles.personOutline, { borderColor: colors.muted }]}>
              <IconSymbol name="figure.stand" size={80} color={colors.muted} />
            </View>
            <Text style={[styles.guideText, { color: colors.muted }]}>
              让人物自然站在画面中央
            </Text>
          </View>

          {/* AI 标签 */}
          <View style={[styles.aiTag, { backgroundColor: colors.primary }]}>
            <IconSymbol name="sparkles" size={12} color="#FFFFFF" />
            <Text style={styles.aiTagText}>AI 增强</Text>
          </View>
        </View>
      </View>

      {/* 底部控制区 */}
      <View style={styles.bottomControls}>
        {/* 提示文字 */}
        <Text style={[styles.hintText, { color: colors.muted }]}>
          拍照后 AI 将自动生成多种风格变体
        </Text>

        {/* 控制按钮行 */}
        <View style={styles.controlRow}>
          {/* 相册按钮 */}
          <TouchableOpacity
            onPress={handlePickImage}
            style={[styles.sideButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <IconSymbol name="photo.fill" size={24} color={colors.foreground} />
          </TouchableOpacity>

          {/* 拍摄按钮 */}
          <TouchableOpacity
            onPress={handleCapture}
            style={styles.captureButtonOuter}
            activeOpacity={0.85}
          >
            <View style={[styles.captureButtonInner, { backgroundColor: colors.primary }]}>
              <IconSymbol name="camera.fill" size={28} color="#FFFFFF" />
            </View>
          </TouchableOpacity>

          {/* 翻转相机按钮 */}
          <TouchableOpacity
            style={[styles.sideButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <IconSymbol name="arrow.triangle.2.circlepath" size={24} color={colors.foreground} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const CORNER_SIZE = 22;
const CORNER_THICKNESS = 3;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Platform.OS === "web" ? 20 : 50,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  brandName: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: 1,
  },
  iconButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  viewfinderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  viewfinder: {
    width: VIEWFINDER_SIZE,
    height: VIEWFINDER_SIZE * 1.25,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
    backgroundColor: "rgba(108, 99, 255, 0.04)",
  },
  cornerTL: {
    position: "absolute",
    top: -1,
    left: -1,
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderTopWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderTopLeftRadius: 14,
  },
  cornerTR: {
    position: "absolute",
    top: -1,
    right: -1,
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderTopWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderTopRightRadius: 14,
  },
  cornerBL: {
    position: "absolute",
    bottom: -1,
    left: -1,
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderBottomWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderBottomLeftRadius: 14,
  },
  cornerBR: {
    position: "absolute",
    bottom: -1,
    right: -1,
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderBottomWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderBottomRightRadius: 14,
  },
  guideContent: {
    alignItems: "center",
    gap: 12,
  },
  personOutline: {
    width: 120,
    height: 180,
    borderRadius: 60,
    borderWidth: 1,
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
  },
  guideText: {
    fontSize: 14,
    fontWeight: "400",
    letterSpacing: 0.3,
  },
  aiTag: {
    position: "absolute",
    top: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  aiTagText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "600",
  },
  bottomControls: {
    paddingBottom: Platform.OS === "web" ? 24 : 32,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 20,
  },
  hintText: {
    fontSize: 13,
    textAlign: "center",
    letterSpacing: 0.2,
  },
  controlRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 32,
  },
  sideButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  captureButtonOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: "rgba(108, 99, 255, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  captureButtonInner: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: "center",
    alignItems: "center",
  },
});
