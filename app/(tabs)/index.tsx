import { useState, useRef, useCallback } from "react";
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
import { useFocusEffect } from "expo-router";
import { useEffect } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import * as FileSystem from "expo-file-system/legacy";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function CameraScreen() {
  const colors = useColors();
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [isCapturing, setIsCapturing] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(true);

  // 拍摄/选图后的状态
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const cameraRef = useRef<CameraView>(null);

  // 页面聚焦时激活相机，离开时关闭
  useFocusEffect(
    useCallback(() => {
      setIsCameraActive(true);
      return () => setIsCameraActive(false);
    }, [])
  );

  // 轮询定时器
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [generatingCount, setGeneratingCount] = useState(0);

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
      refetchInterval: 3000, // 每 3 秒轮询一次
      refetchIntervalInBackground: true,
    }
  );

  // 监听轮询结果
  useEffect(() => {
    if (!pollQuery.data || !isGenerating) return;
    const { status, images } = pollQuery.data;

    // 实时更新已生成的图片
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
        Alert.alert("生成失败", "AI 生成遇到问题，请重试");
      }
    }
  }, [pollQuery.data, isGenerating]);

  // 将图片 URI 转成 base64 data URL
  // 注意：相册选图已经通过 base64:true 直接返回 base64，这个函数主要用于处理拍照返回的 URI
  const toBase64DataUrl = async (uri: string): Promise<string> => {
    if (uri.startsWith("data:")) return uri;
    if (Platform.OS === "web") {
      return uri;
    }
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
      // base64: true 让 iOS 系统层自动将 HEIC/Live Photo 转换为 JPEG
      // 这样就不需要手动处理 ph:// URI 和 HEIC 格式问题
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      // 直接使用 base64 数据，避免文件读取
      const imageUri = asset.base64
        ? `data:image/jpeg;base64,${asset.base64}`
        : asset.uri;
      setCapturedUri(asset.uri); // 显示用原始 URI
      // 直接传入 base64 data URL，跳过 toBase64DataUrl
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
  };

  // ── 权限未获取 ──
  if (!permission) {
    return <View style={[styles.container, { backgroundColor: colors.background }]} />;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <Text style={styles.permissionEmoji}>📷</Text>
        <Text style={[styles.permissionTitle, { color: colors.foreground }]}>需要相机权限</Text>
        <Text style={[styles.permissionSub, { color: colors.muted }]}>
          AICam 需要访问你的相机来拍摄照片
        </Text>
        <TouchableOpacity
          onPress={requestPermission}
          style={[styles.permissionBtn, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.permissionBtnText}>授权相机</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── 已拍照 → 展示原片 + 生成结果 ──
  if (capturedUri) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* 顶部导航 */}
        <View style={[styles.topBar, { paddingTop: Platform.OS === "web" ? 20 : 52 }]}>
          <TouchableOpacity
            onPress={handleRetake}
            style={[styles.topBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <IconSymbol name="arrow.left" size={18} color={colors.foreground} />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: colors.foreground }]}>AI 增强结果</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.resultScroll}
        >
          {/* 原始照片 */}
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionDot, { backgroundColor: colors.muted }]} />
            <Text style={[styles.sectionLabel, { color: colors.muted }]}>原始照片</Text>
          </View>
          <Image
            source={{ uri: capturedUri }}
            style={[styles.originalImage, { borderColor: colors.border }]}
            resizeMode="cover"
          />

          {/* 分隔线 + AI 生成区域标题 */}
          <View style={styles.aiSectionHeader}>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={[styles.aiLabel, { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}40` }]}>
              <Text style={styles.aiLabelEmoji}>✨</Text>
              <Text style={[styles.aiLabelText, { color: colors.primary }]}>AI 优化姿势 & 表情</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
          </View>

          {/* 生成中状态 + 已生成的图片实时展示 */}
          {(isGenerating || generatedImages.length > 0) && (
            <View style={styles.generatedGrid}>
              {/* 已生成的图片 */}
              {generatedImages.map((uri, index) => (
                <View
                  key={`done-${index}`}
                  style={[styles.generatedItem, { borderColor: colors.border }]}
                >
                  <Image
                    source={{ uri }}
                    style={styles.generatedImage}
                    resizeMode="cover"
                  />
                  <View style={[styles.indexBadge, { backgroundColor: `${colors.primary}DD` }]}>
                    <Text style={styles.indexText}>{index + 1}</Text>
                  </View>
                </View>
              ))}
              {/* 生成中的占位格子 */}
              {isGenerating && [0, 1, 2, 3].slice(generatedImages.length).map((_, i) => (
                <View
                  key={`loading-${i}`}
                  style={[styles.placeholderItem, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12 }]}
                >
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={[styles.generatingSubtitle, { color: colors.muted, marginTop: 6, fontSize: 11 }]}>
                    {generatedImages.length + i + 1}/4
                  </Text>
                </View>
              ))}
            </View>
          )}
          {/* 生成中提示文字 */}
          {isGenerating && (
            <Text style={[styles.generatingSubtitle, { color: colors.muted, textAlign: "center", marginTop: 4 }]}>
              已生成 {generatingCount}/4 张 · 保留背景、服装和人物形象不变
            </Text>
          )}

          {/* 底部操作按钮 */}
          {!isGenerating && (
            <View style={styles.bottomActions}>
              <TouchableOpacity
                onPress={handleRetake}
                style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <IconSymbol name="camera.fill" size={18} color={colors.foreground} />
                <Text style={[styles.actionBtnText, { color: colors.foreground }]}>重新拍摄</Text>
              </TouchableOpacity>
              {generatedImages.length > 0 && (
                <TouchableOpacity
                  onPress={() => startGeneration(capturedUri)}
                  style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                >
                  <IconSymbol name="arrow.clockwise" size={18} color="#FFFFFF" />
                  <Text style={[styles.actionBtnText, { color: "#FFFFFF" }]}>重新生成</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    );
  }

  // ── 相机取景器 ──
  return (
    <View style={[styles.container, { backgroundColor: "#000000" }]}>
      {/* 相机预览（全屏） */}
      {isCameraActive && (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
        />
      )}

      {/* 顶部导航栏 */}
      <View style={[styles.topBar, { paddingTop: Platform.OS === "web" ? 20 : 52 }]}>
        <Text style={styles.brandName}>AICam</Text>
        <TouchableOpacity
          onPress={() => setFacing((f) => (f === "back" ? "front" : "back"))}
          style={styles.topIconBtn}
        >
          <IconSymbol name="arrow.triangle.2.circlepath" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* 取景框引导线 */}
      <View style={styles.viewfinderOverlay} pointerEvents="none">
        <View style={styles.viewfinder}>
          <View style={[styles.cornerTL, { borderColor: "rgba(255,255,255,0.8)" }]} />
          <View style={[styles.cornerTR, { borderColor: "rgba(255,255,255,0.8)" }]} />
          <View style={[styles.cornerBL, { borderColor: "rgba(255,255,255,0.8)" }]} />
          <View style={[styles.cornerBR, { borderColor: "rgba(255,255,255,0.8)" }]} />
          <Text style={styles.guideText}>让人物自然站在画面中央</Text>
        </View>
      </View>

      {/* 底部控制区 */}
      <View style={[styles.cameraControls, { paddingBottom: Platform.OS === "web" ? 32 : 48 }]}>
        {/* 相册按钮 */}
        <TouchableOpacity
          onPress={handlePickImage}
          style={styles.sideBtn}
        >
          <IconSymbol name="photo.fill" size={26} color="#FFFFFF" />
          <Text style={styles.sideBtnLabel}>相册</Text>
        </TouchableOpacity>

        {/* 拍摄按钮 */}
        <TouchableOpacity
          onPress={handleCapture}
          style={styles.captureOuter}
          activeOpacity={0.85}
        >
          <View style={[styles.captureInner, isCapturing && { opacity: 0.7 }]} />
        </TouchableOpacity>

        {/* 翻转按钮 */}
        <TouchableOpacity
          onPress={() => setFacing((f) => (f === "back" ? "front" : "back"))}
          style={styles.sideBtn}
        >
          <IconSymbol name="arrow.triangle.2.circlepath" size={26} color="#FFFFFF" />
          <Text style={styles.sideBtnLabel}>翻转</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const CORNER = 24;
const CORNER_W = 3;

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { justifyContent: "center", alignItems: "center", gap: 16, paddingHorizontal: 32 },

  // 权限
  permissionEmoji: { fontSize: 56, marginBottom: 8 },
  permissionTitle: { fontSize: 22, fontWeight: "700" },
  permissionSub: { fontSize: 15, textAlign: "center", lineHeight: 22 },
  permissionBtn: {
    marginTop: 8,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 12,
  },
  permissionBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },

  // 顶部导航
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 10,
    zIndex: 10,
  },
  brandName: { fontSize: 22, fontWeight: "700", color: "#FFFFFF", letterSpacing: 1 },
  topTitle: { fontSize: 17, fontWeight: "600" },
  topBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  topIconBtn: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },

  // 相机取景框
  viewfinderOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  viewfinder: {
    width: SCREEN_WIDTH * 0.85,
    height: SCREEN_WIDTH * 0.85 * 1.35,
    position: "relative",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingBottom: 20,
  },
  cornerTL: {
    position: "absolute", top: 0, left: 0,
    width: CORNER, height: CORNER,
    borderTopWidth: CORNER_W, borderLeftWidth: CORNER_W, borderTopLeftRadius: 8,
  },
  cornerTR: {
    position: "absolute", top: 0, right: 0,
    width: CORNER, height: CORNER,
    borderTopWidth: CORNER_W, borderRightWidth: CORNER_W, borderTopRightRadius: 8,
  },
  cornerBL: {
    position: "absolute", bottom: 0, left: 0,
    width: CORNER, height: CORNER,
    borderBottomWidth: CORNER_W, borderLeftWidth: CORNER_W, borderBottomLeftRadius: 8,
  },
  cornerBR: {
    position: "absolute", bottom: 0, right: 0,
    width: CORNER, height: CORNER,
    borderBottomWidth: CORNER_W, borderRightWidth: CORNER_W, borderBottomRightRadius: 8,
  },
  guideText: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 14,
    fontWeight: "400",
    textAlign: "center",
    letterSpacing: 0.5,
  },

  // 相机底部控制
  cameraControls: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 40,
    paddingTop: 16,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sideBtn: { alignItems: "center", gap: 4 },
  sideBtnLabel: { color: "rgba(255,255,255,0.8)", fontSize: 11 },
  captureOuter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.8)",
    justifyContent: "center",
    alignItems: "center",
  },
  captureInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#FFFFFF",
  },

  // 结果页
  resultScroll: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  sectionDot: { width: 6, height: 6, borderRadius: 3 },
  sectionLabel: { fontSize: 13, fontWeight: "500" },
  originalImage: {
    width: "100%",
    height: SCREEN_WIDTH * 0.9 * 1.25,
    borderRadius: 14,
    borderWidth: 1,
  },
  aiSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 4,
  },
  divider: { flex: 1, height: 1 },
  aiLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  aiLabelEmoji: { fontSize: 14 },
  aiLabelText: { fontSize: 13, fontWeight: "600" },

  // 生成中
  generatingContainer: { alignItems: "center" },
  generatingCard: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 12,
  },
  generatingTitle: { fontSize: 17, fontWeight: "600" },
  generatingSubtitle: { fontSize: 13, textAlign: "center" },
  placeholderGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
    width: "100%",
  },
  placeholderItem: {
    width: (SCREEN_WIDTH - 32 - 8) / 2 - 16,
    height: (SCREEN_WIDTH - 32 - 8) / 2 * 1.25,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },

  // 生成结果网格
  generatedGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  generatedItem: {
    width: (SCREEN_WIDTH - 32 - 8) / 2,
    height: (SCREEN_WIDTH - 32 - 8) / 2 * 1.25,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  generatedImage: { width: "100%", height: "100%" },
  indexBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  indexText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },

  // 底部操作
  bottomActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 4,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 15, fontWeight: "600" },
});
