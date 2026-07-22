import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useState, useRef, useCallback, useEffect } from "react";
import { useFocusEffect } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import * as FileSystem from "expo-file-system/legacy";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { trpc } from "@/lib/trpc";

// ── Y2K 色彩常量（不依赖 useColors，避免取景器覆盖层颜色问题）──
const Y2K = {
  cream: "#F5F0E8",
  warmBeige: "#EDE5D8",
  candyPink: "#FF6B9D",
  lavender: "#B8A9F5",
  skyBlue: "#7EC8E3",
  deepBrown: "#3D2B1F",
  warmGray: "#8B7355",
  metalSilver: "#C8B89A",
  white: "#FFFFFF",
};

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// 格式化时间戳（仿老相机风格 MM/DD HH:MM）
function getTimestamp() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `${mm}/${dd}  ${hh}:${min}`;
}

export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [isCapturing, setIsCapturing] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(true);
  const [timestamp] = useState(getTimestamp());

  // 拍摄/选图后的状态
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingCount, setGeneratingCount] = useState(0);
  const [taskId, setTaskId] = useState<string | null>(null);

  const cameraRef = useRef<CameraView>(null);

  // 页面聚焦时激活相机，离开时关闭
  useFocusEffect(
    useCallback(() => {
      setIsCameraActive(true);
      return () => setIsCameraActive(false);
    }, [])
  );

  // 启动生成任务
  const startMutation = trpc.ai.startGeneration.useMutation({
    onSuccess: (data: { taskId: string }) => {
      setTaskId(data.taskId);
    },
    onError: (err: unknown) => {
      console.error("Start generation error:", err);
      setIsGenerating(false);
      Alert.alert("提交失败", "请检查网络连接后重试");
    },
  });

  // 轮询任务状态
  const pollQuery = trpc.ai.getTaskStatus.useQuery(
    { taskId: taskId ?? "" },
    {
      enabled: !!taskId && isGenerating,
      refetchInterval: 3000,
      refetchIntervalInBackground: true,
    }
  );

  // 监听轮询结果
  useEffect(() => {
    if (!pollQuery.data || !isGenerating) return;
    const { status, images } = pollQuery.data;
    if (images.length > generatingCount) {
      setGeneratingCount(images.length);
      setGeneratedImages([...images]);
    }
    if (status === "done") {
      setIsGenerating(false);
      setTaskId(null);
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } else if (status === "error") {
      setIsGenerating(false);
      setTaskId(null);
      if (images.length === 0) {
        Alert.alert("AI 生成失败", "请换一张照片重试");
      }
    }
  }, [pollQuery.data, isGenerating, generatingCount]);

  // 将图片 URI 转成 base64 data URL
  const toBase64DataUrl = async (uri: string): Promise<string> => {
    if (uri.startsWith("data:")) return uri;
    if (Platform.OS === "web") return uri;
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return `data:image/jpeg;base64,${base64}`;
  };

  // 触发 AI 生成
  const startGeneration = async (uri: string) => {
    setIsGenerating(true);
    setGeneratedImages([]);
    setGeneratingCount(0);
    setTaskId(null);
    try {
      const imageUri = await toBase64DataUrl(uri);
      startMutation.mutate({ imageUri });
    } catch (e) {
      console.error("Failed to read image:", e);
      setIsGenerating(false);
      Alert.alert("读取图片失败", "请重试");
    }
  };

  // 拍照
  const handleCapture = async () => {
    if (isCapturing || !cameraRef.current) return;
    setIsCapturing(true);
    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        base64: false,
        skipProcessing: false,
      });
      if (photo?.uri) {
        setCapturedUri(photo.uri);
        await startGeneration(photo.uri);
      }
    } catch (e) {
      console.error("Take picture error:", e);
      Alert.alert("拍照失败", "请重试");
    } finally {
      setIsCapturing(false);
    }
  };

  // 从相册选图
  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.85,
      base64: true, // iOS 系统层自动将 HEIC/Live Photo 转为 JPEG
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const imageUri = asset.base64
        ? `data:image/jpeg;base64,${asset.base64}`
        : asset.uri;
      setCapturedUri(asset.uri);
      setIsGenerating(true);
      setGeneratedImages([]);
      setGeneratingCount(0);
      setTaskId(null);
      startMutation.mutate({ imageUri });
    }
  };

  // 重新拍摄
  const handleRetake = () => {
    setCapturedUri(null);
    setGeneratedImages([]);
    setIsGenerating(false);
    setTaskId(null);
  };

  // ── 权限未获取 ──
  if (!permission) {
    return <View style={[styles.container, { backgroundColor: Y2K.cream }]} />;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: Y2K.cream }]}>
        {/* Y2K 相机图标 */}
        <View style={styles.permissionIconWrap}>
          <Text style={styles.permissionEmoji}>📷</Text>
        </View>
        <Text style={[styles.permissionTitle, { color: Y2K.deepBrown }]}>需要相机权限</Text>
        <Text style={[styles.permissionSub, { color: Y2K.warmGray }]}>
          AICam 需要访问你的相机来拍摄照片
        </Text>
        <TouchableOpacity
          onPress={requestPermission}
          style={styles.permissionBtn}
        >
          <Text style={styles.permissionBtnText}>授权相机</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── 已拍照 → 展示原片 + 生成结果 ──
  if (capturedUri) {
    return (
      <View style={[styles.container, { backgroundColor: Y2K.cream }]}>
        {/* 顶部导航 */}
        <View style={[styles.resultTopBar, { paddingTop: Platform.OS === "web" ? 20 : 56 }]}>
          <TouchableOpacity onPress={handleRetake} style={styles.backBtn}>
            <IconSymbol name="arrow.left" size={16} color={Y2K.deepBrown} />
          </TouchableOpacity>
          <Text style={[styles.resultTitle, { color: Y2K.deepBrown }]}>AI 增强结果</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.resultScroll}>
          {/* 原始照片 */}
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionDot, { backgroundColor: Y2K.metalSilver }]} />
            <Text style={[styles.sectionLabel, { color: Y2K.warmGray }]}>原始照片</Text>
          </View>
          <View style={styles.originalImageWrap}>
            <Image
              source={{ uri: capturedUri }}
              style={styles.originalImage}
              resizeMode="cover"
            />
            {/* Y2K 时间戳水印 */}
            <View style={styles.timestampBadge}>
              <Text style={styles.timestampText}>{timestamp}</Text>
            </View>
          </View>

          {/* AI 生成区域标题 */}
          <View style={styles.aiSectionHeader}>
            <View style={[styles.divider, { backgroundColor: Y2K.metalSilver }]} />
            <View style={styles.aiLabel}>
              <Text style={styles.aiLabelStar}>✦</Text>
              <Text style={styles.aiLabelText}>AI 优化姿势 & 表情</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: Y2K.metalSilver }]} />
          </View>

          {/* 生成进度提示 */}
          {isGenerating && (
            <Text style={[styles.generatingHint, { color: Y2K.warmGray }]}>
              正在生成第 {generatingCount + 1}/4 张...
            </Text>
          )}

          {/* 生成图网格 */}
          {(isGenerating || generatedImages.length > 0) && (
            <View style={styles.generatedGrid}>
              {/* 已生成的图片 */}
              {generatedImages.map((uri: string, index: number) => (
                <View key={`done-${index}`} style={styles.gridItem}>
                  <Image source={{ uri }} style={styles.gridImage} resizeMode="cover" />
                  <View style={styles.indexBadge}>
                    <Text style={styles.indexText}>{index + 1}</Text>
                  </View>
                </View>
              ))}
              {/* 占位格子 */}
              {isGenerating &&
                [0, 1, 2, 3].slice(generatedImages.length).map((_, i) => (
                  <View key={`loading-${i}`} style={[styles.gridItem, styles.placeholderItem]}>
                    <ActivityIndicator size="small" color={Y2K.candyPink} />
                    <Text style={styles.placeholderText}>{generatedImages.length + i + 1}/4</Text>
                  </View>
                ))}
            </View>
          )}

          {/* 底部操作 */}
          <View style={styles.resultActions}>
            <TouchableOpacity style={styles.retakeBtn} onPress={handleRetake}>
              <IconSymbol name="camera.fill" size={16} color={Y2K.deepBrown} />
              <Text style={styles.retakeBtnText}>再拍一张</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ── 相机取景器（Y2K 风格）──
  return (
    <View style={styles.container}>
      {/* 相机预览（全屏） */}
      {isCameraActive && (
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing={facing} />
      )}

      {/* 顶部 HUD */}
      <View style={[styles.hudTop, { paddingTop: Platform.OS === "web" ? 20 : 56 }]}>
        {/* 左：电量格 */}
        <View style={styles.batteryWrap}>
          <View style={styles.batteryBody}>
            <View style={[styles.batteryCell, { backgroundColor: Y2K.candyPink }]} />
            <View style={[styles.batteryCell, { backgroundColor: Y2K.candyPink }]} />
            <View style={[styles.batteryCell, { backgroundColor: Y2K.candyPink }]} />
            <View style={[styles.batteryCell, { backgroundColor: "rgba(255,255,255,0.3)" }]} />
          </View>
          <View style={styles.batteryTip} />
        </View>

        {/* 中：品牌名 */}
        <Text style={styles.hudBrand}>AICam</Text>

        {/* 右：翻转按钮 */}
        <TouchableOpacity
          onPress={() => setFacing((f: "back" | "front") => (f === "back" ? "front" : "back"))}
          style={styles.hudIconBtn}
        >
          <IconSymbol name="arrow.triangle.2.circlepath" size={20} color={Y2K.white} />
        </TouchableOpacity>
      </View>

      {/* 取景框引导线 */}
      <View style={styles.viewfinderOverlay} pointerEvents="none">
        <View style={styles.viewfinder}>
          <View style={[styles.cornerTL, { borderColor: "rgba(255,255,255,0.85)" }]} />
          <View style={[styles.cornerTR, { borderColor: "rgba(255,255,255,0.85)" }]} />
          <View style={[styles.cornerBL, { borderColor: "rgba(255,255,255,0.85)" }]} />
          <View style={[styles.cornerBR, { borderColor: "rgba(255,255,255,0.85)" }]} />
          {/* 站位提示 */}
          <Text style={styles.guideText}>让人物自然站在画面中央</Text>
        </View>
      </View>

      {/* Y2K 时间戳水印（取景器右下） */}
      <View style={styles.viewfinderTimestamp} pointerEvents="none">
        <Text style={styles.viewfinderTimestampText}>{timestamp}</Text>
      </View>

      {/* 底部控制区 */}
      <View style={[styles.cameraControls, { paddingBottom: Platform.OS === "web" ? 32 : 52 }]}>
        {/* 相册按钮 */}
        <TouchableOpacity onPress={handlePickImage} style={styles.sideBtn}>
          <View style={styles.sideBtnIcon}>
            <IconSymbol name="photo.fill" size={22} color={Y2K.deepBrown} />
          </View>
          <Text style={styles.sideBtnLabel}>相册</Text>
        </TouchableOpacity>

        {/* Y2K 三层快门按钮 */}
        <TouchableOpacity
          onPress={handleCapture}
          style={styles.shutterOuter}
          activeOpacity={0.85}
        >
          <View style={styles.shutterMiddle}>
            <View style={[styles.shutterInner, isCapturing && { opacity: 0.7 }]} />
          </View>
        </TouchableOpacity>

        {/* 翻转按钮 */}
        <TouchableOpacity
          onPress={() => setFacing((f: "back" | "front") => (f === "back" ? "front" : "back"))}
          style={styles.sideBtn}
        >
          <View style={styles.sideBtnIcon}>
            <IconSymbol name="arrow.triangle.2.circlepath" size={22} color={Y2K.deepBrown} />
          </View>
          <Text style={styles.sideBtnLabel}>翻转</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const CORNER = 22;
const CORNER_W = 2.5;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  centered: { justifyContent: "center", alignItems: "center", gap: 16, paddingHorizontal: 32 },

  // ── 权限页 ──
  permissionIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: Y2K.warmBeige,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  permissionEmoji: { fontSize: 40 },
  permissionTitle: { fontSize: 22, fontWeight: "700", letterSpacing: 0.3 },
  permissionSub: { fontSize: 15, textAlign: "center", lineHeight: 22 },
  permissionBtn: {
    marginTop: 8,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 50,
    backgroundColor: Y2K.candyPink,
  },
  permissionBtnText: { color: Y2K.white, fontSize: 16, fontWeight: "700" },

  // ── 相机 HUD 顶部 ──
  hudTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingBottom: 10,
    zIndex: 10,
  },
  batteryWrap: { flexDirection: "row", alignItems: "center", gap: 1 },
  batteryBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.7)",
    borderRadius: 3,
    padding: 2,
    height: 14,
  },
  batteryCell: { width: 5, height: 8, borderRadius: 1 },
  batteryTip: {
    width: 2,
    height: 5,
    backgroundColor: "rgba(255,255,255,0.7)",
    borderTopRightRadius: 1,
    borderBottomRightRadius: 1,
  },
  hudBrand: {
    fontSize: 18,
    fontWeight: "800",
    color: Y2K.white,
    letterSpacing: 2,
    fontVariant: ["tabular-nums"],
  },
  hudIconBtn: {
    width: 36,
    height: 36,
    justifyContent: "center",
    alignItems: "center",
  },

  // ── 取景框 ──
  viewfinderOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  viewfinder: {
    width: SCREEN_WIDTH * 0.82,
    height: SCREEN_WIDTH * 0.82 * 1.38,
    position: "relative",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingBottom: 18,
  },
  cornerTL: {
    position: "absolute", top: 0, left: 0,
    width: CORNER, height: CORNER,
    borderTopWidth: CORNER_W, borderLeftWidth: CORNER_W, borderTopLeftRadius: 6,
  },
  cornerTR: {
    position: "absolute", top: 0, right: 0,
    width: CORNER, height: CORNER,
    borderTopWidth: CORNER_W, borderRightWidth: CORNER_W, borderTopRightRadius: 6,
  },
  cornerBL: {
    position: "absolute", bottom: 0, left: 0,
    width: CORNER, height: CORNER,
    borderBottomWidth: CORNER_W, borderLeftWidth: CORNER_W, borderBottomLeftRadius: 6,
  },
  cornerBR: {
    position: "absolute", bottom: 0, right: 0,
    width: CORNER, height: CORNER,
    borderBottomWidth: CORNER_W, borderRightWidth: CORNER_W, borderBottomRightRadius: 6,
  },
  guideText: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 13,
    fontWeight: "400",
    textAlign: "center",
    letterSpacing: 0.5,
  },

  // Y2K 时间戳水印（取景器右下角）
  viewfinderTimestamp: {
    position: "absolute",
    bottom: 140,
    right: 28,
    zIndex: 5,
  },
  viewfinderTimestampText: {
    color: "#FFD700",
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    letterSpacing: 1,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },

  // ── 底部控制区 ──
  cameraControls: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 44,
    paddingTop: 20,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sideBtn: { alignItems: "center", gap: 6 },
  sideBtnIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: `${Y2K.cream}CC`,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    justifyContent: "center",
    alignItems: "center",
  },
  sideBtnLabel: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "500" },

  // Y2K 三层快门按钮
  shutterOuter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 3,
    borderColor: Y2K.metalSilver,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(200,184,154,0.2)",
  },
  shutterMiddle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.5)",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Y2K.cream,
  },

  // ── 结果页 ──
  resultTopBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: Y2K.cream,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    backgroundColor: Y2K.warmBeige,
    justifyContent: "center",
    alignItems: "center",
  },
  resultTitle: { fontSize: 17, fontWeight: "700", letterSpacing: 0.3 },
  resultScroll: { paddingHorizontal: 16, paddingBottom: 48, gap: 14 },

  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  sectionDot: { width: 5, height: 5, borderRadius: 3 },
  sectionLabel: { fontSize: 12, fontWeight: "500", letterSpacing: 0.5, textTransform: "uppercase" },

  originalImageWrap: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    overflow: "hidden",
    backgroundColor: Y2K.warmBeige,
    position: "relative",
  },
  originalImage: { width: "100%", height: SCREEN_WIDTH * 0.9 * 1.25 },
  timestampBadge: {
    position: "absolute",
    bottom: 12,
    right: 14,
  },
  timestampText: {
    color: "#FFD700",
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    letterSpacing: 1,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },

  aiSectionHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  divider: { flex: 1, height: 1 },
  aiLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    backgroundColor: `${Y2K.candyPink}18`,
    borderColor: `${Y2K.candyPink}50`,
  },
  aiLabelStar: { fontSize: 12, color: Y2K.candyPink },
  aiLabelText: { fontSize: 13, fontWeight: "700", color: Y2K.candyPink, letterSpacing: 0.3 },

  generatingHint: {
    fontSize: 13,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },

  generatedGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  gridItem: {
    width: (SCREEN_WIDTH - 32 - 8) / 2,
    height: ((SCREEN_WIDTH - 32 - 8) / 2) * 1.25,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    overflow: "hidden",
    position: "relative",
    backgroundColor: Y2K.warmBeige,
  },
  gridImage: { width: "100%", height: "100%" },
  placeholderItem: {
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  placeholderText: { fontSize: 12, color: Y2K.warmGray },
  indexBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Y2K.candyPink,
    justifyContent: "center",
    alignItems: "center",
  },
  indexText: { color: Y2K.white, fontSize: 11, fontWeight: "800" },

  resultActions: { marginTop: 4 },
  retakeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 50,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    backgroundColor: Y2K.warmBeige,
  },
  retakeBtnText: { fontSize: 14, fontWeight: "700", color: Y2K.deepBrown },
});
