import { useState, useRef, useCallback, useEffect } from "react";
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
  Animated,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import * as FileSystem from "expo-file-system/legacy";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { trpc } from "@/lib/trpc";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// Y2K 色彩系统（直接硬编码，不依赖 theme，保证相机全屏时也正确）
const Y2K = {
  cream: "#F5F0E8",        // 奶油白背景
  warmBeige: "#EDE5D8",    // 暖米色卡片
  candyPink: "#FF6B9D",    // 糖果粉 CTA
  lavender: "#B8A9F5",     // 薰衣草紫
  skyBlue: "#7EC8E3",      // 天空蓝
  deepBrown: "#3D2B1F",    // 深棕文字
  warmGray: "#8B7355",     // 暖灰辅助文字
  metalSilver: "#C8B89A",  // 金属银边框
  mintGreen: "#7ECBA1",    // 薄荷绿成功
  white: "#FFFFFF",
  black: "#000000",
};

// 格式化时间戳（仿老相机：MM/DD HH:MM）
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
  const [timestamp, setTimestamp] = useState(getTimestamp());
  const [shotCount, setShotCount] = useState(0);

  // 拍摄/选图后的状态
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  // 闪白动画
  const flashAnim = useRef(new Animated.Value(0)).current;

  const cameraRef = useRef<CameraView>(null);

  // 轮询定时器
  const [taskId, setTaskId] = useState<string | null>(null);
  const [generatingCount, setGeneratingCount] = useState(0);

  // 时间戳每分钟更新
  useEffect(() => {
    const timer = setInterval(() => setTimestamp(getTimestamp()), 30000);
    return () => clearInterval(timer);
  }, []);

  // 页面聚焦时激活相机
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
        Alert.alert("生成失败", "AI 生成遇到问题，请重试");
      }
    }
  }, [pollQuery.data, isGenerating]);

  // 闪白动画
  const triggerFlash = () => {
    flashAnim.setValue(1);
    Animated.timing(flashAnim, {
      toValue: 0,
      duration: 250,
      useNativeDriver: true,
    }).start();
  };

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
    triggerFlash();
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        base64: false,
        skipProcessing: false,
      });
      if (photo?.uri) {
        setShotCount((c) => c + 1);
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
      base64: true,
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
        {/* Y2K 风格相机图标 */}
        <View style={styles.permissionIconWrap}>
          <Text style={styles.permissionEmoji}>📷</Text>
        </View>
        <Text style={[styles.permissionTitle, { color: Y2K.deepBrown }]}>需要相机权限</Text>
        <Text style={[styles.permissionSub, { color: Y2K.warmGray }]}>
          AICam 需要访问你的相机来拍摄照片
        </Text>
        <TouchableOpacity
          onPress={requestPermission}
          style={[styles.permissionBtn, { backgroundColor: Y2K.candyPink }]}
        >
          <Text style={styles.permissionBtnText}>授权相机</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── 已拍照 → 结果页 ──
  if (capturedUri) {
    return (
      <View style={[styles.container, { backgroundColor: Y2K.cream }]}>
        {/* 顶部导航 */}
        <View style={[styles.topBar, { paddingTop: Platform.OS === "web" ? 20 : 56, backgroundColor: Y2K.cream }]}>
          <TouchableOpacity
            onPress={handleRetake}
            style={[styles.topBackBtn, { backgroundColor: Y2K.warmBeige, borderColor: Y2K.metalSilver }]}
          >
            <IconSymbol name="arrow.left" size={16} color={Y2K.deepBrown} />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: Y2K.deepBrown }]}>AI 增强结果</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.resultScroll}
        >
          {/* 原始照片区域 */}
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionDot, { backgroundColor: Y2K.metalSilver }]} />
            <Text style={[styles.sectionLabel, { color: Y2K.warmGray }]}>原始照片</Text>
          </View>
          <View style={[styles.originalImageWrap, { borderColor: Y2K.metalSilver, backgroundColor: Y2K.warmBeige }]}>
            <Image
              source={{ uri: capturedUri }}
              style={styles.originalImage}
              resizeMode="cover"
            />
            {/* 仿老相机时间戳水印 */}
            <View style={styles.timestampOverlay}>
              <Text style={styles.timestampText}>{timestamp}</Text>
            </View>
          </View>

          {/* AI 生成区域标题 */}
          <View style={styles.aiSectionHeader}>
            <View style={[styles.divider, { backgroundColor: Y2K.metalSilver }]} />
            <View style={[styles.aiLabel, { backgroundColor: `${Y2K.candyPink}18`, borderColor: `${Y2K.candyPink}50` }]}>
              <Text style={styles.aiLabelEmoji}>✦</Text>
              <Text style={[styles.aiLabelText, { color: Y2K.candyPink }]}>AI 优化姿势 & 表情</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: Y2K.metalSilver }]} />
          </View>

          {/* 生成图网格（逐张显示） */}
          {(isGenerating || generatedImages.length > 0) && (
            <View style={styles.generatedGrid}>
              {generatedImages.map((uri, index) => (
                <View
                  key={`done-${index}`}
                  style={[styles.generatedItem, { borderColor: Y2K.metalSilver, backgroundColor: Y2K.warmBeige }]}
                >
                  <Image
                    source={{ uri }}
                    style={styles.generatedImage}
                    resizeMode="cover"
                  />
                  {/* 序号角标 */}
                  <View style={[styles.indexBadge, { backgroundColor: Y2K.candyPink }]}>
                    <Text style={styles.indexText}>{index + 1}</Text>
                  </View>
                </View>
              ))}
              {/* 生成中占位格 */}
              {isGenerating && [0, 1, 2, 3].slice(generatedImages.length).map((_, i) => (
                <View
                  key={`loading-${i}`}
                  style={[styles.placeholderItem, { backgroundColor: Y2K.warmBeige, borderColor: Y2K.lavender }]}
                >
                  <ActivityIndicator size="small" color={Y2K.lavender} />
                  <Text style={[styles.placeholderNum, { color: Y2K.lavender }]}>
                    {generatedImages.length + i + 1}/4
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* 生成中进度提示 */}
          {isGenerating && (
            <Text style={[styles.generatingHint, { color: Y2K.warmGray }]}>
              已生成 {generatingCount}/4 张 · 保留背景、服装和人物形象不变
            </Text>
          )}

          {/* 底部操作按钮 */}
          {!isGenerating && (
            <View style={styles.bottomActions}>
              <TouchableOpacity
                onPress={handleRetake}
                style={[styles.actionBtn, { backgroundColor: Y2K.warmBeige, borderColor: Y2K.metalSilver }]}
              >
                <IconSymbol name="camera.fill" size={16} color={Y2K.deepBrown} />
                <Text style={[styles.actionBtnText, { color: Y2K.deepBrown }]}>重新拍摄</Text>
              </TouchableOpacity>
              {generatedImages.length > 0 && (
                <TouchableOpacity
                  onPress={() => startGeneration(capturedUri)}
                  style={[styles.actionBtn, { backgroundColor: Y2K.candyPink, borderColor: Y2K.candyPink }]}
                >
                  <IconSymbol name="arrow.clockwise" size={16} color={Y2K.white} />
                  <Text style={[styles.actionBtnText, { color: Y2K.white }]}>重新生成</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    );
  }

  // ── 相机取景器（Y2K 风格） ──
  return (
    <View style={[styles.container, { backgroundColor: Y2K.black }]}>
      {/* 相机预览（全屏） */}
      {isCameraActive && (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
        />
      )}

      {/* 闪白动画层 */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: Y2K.white, opacity: flashAnim },
        ]}
      />

      {/* 顶部 HUD（仿老相机液晶显示） */}
      <View style={[styles.cameraHUD, { paddingTop: Platform.OS === "web" ? 20 : 56 }]}>
        {/* 左：电量格 */}
        <View style={styles.batteryWrap}>
          <View style={styles.batteryBody}>
            <View style={styles.batteryFill} />
            <View style={styles.batteryFill} />
            <View style={styles.batteryFill} />
          </View>
          <View style={styles.batteryTip} />
        </View>

        {/* 中：品牌名 */}
        <Text style={styles.hudBrand}>AICam</Text>

        {/* 右：拍摄张数 */}
        <Text style={styles.hudShotCount}>{String(shotCount).padStart(3, "0")}</Text>
      </View>

      {/* 取景框引导（人形站位虚线） */}
      <View style={styles.viewfinderOverlay} pointerEvents="none">
        {/* 四角框线 */}
        <View style={styles.viewfinder}>
          <View style={[styles.cornerTL, { borderColor: "rgba(255,255,255,0.75)" }]} />
          <View style={[styles.cornerTR, { borderColor: "rgba(255,255,255,0.75)" }]} />
          <View style={[styles.cornerBL, { borderColor: "rgba(255,255,255,0.75)" }]} />
          <View style={[styles.cornerBR, { borderColor: "rgba(255,255,255,0.75)" }]} />
        </View>
        {/* 人形站位提示文字 */}
        <Text style={styles.guideText}>让人物自然站在画面中央</Text>
      </View>

      {/* 右下角时间戳水印 */}
      <View style={styles.cameraTimestamp} pointerEvents="none">
        <Text style={styles.cameraTimestampText}>{timestamp}</Text>
      </View>

      {/* 底部控制区（半透明磨砂） */}
      <View style={[styles.cameraControls, { paddingBottom: Platform.OS === "web" ? 32 : 52 }]}>
        {/* 相册按钮 */}
        <TouchableOpacity onPress={handlePickImage} style={styles.sideBtn}>
          <View style={styles.sideBtnIcon}>
            <IconSymbol name="photo.fill" size={22} color={Y2K.deepBrown} />
          </View>
          <Text style={styles.sideBtnLabel}>相册</Text>
        </TouchableOpacity>

        {/* 快门按钮（Y2K 糖果粉大圆形） */}
        <TouchableOpacity
          onPress={handleCapture}
          style={styles.shutterOuter}
          activeOpacity={0.85}
        >
          <View style={[styles.shutterMiddle, { opacity: isCapturing ? 0.6 : 1 }]}>
            <View style={styles.shutterInner} />
          </View>
        </TouchableOpacity>

        {/* 翻转按钮 */}
        <TouchableOpacity
          onPress={() => setFacing((f) => (f === "back" ? "front" : "back"))}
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

const CORNER_SIZE = 22;
const CORNER_W = 3;
const GRID_GAP = 8;
const GRID_ITEM_W = (SCREEN_WIDTH - 32 - GRID_GAP) / 2;

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { justifyContent: "center", alignItems: "center", gap: 16, paddingHorizontal: 32 },

  // ── 权限页 ──
  permissionIconWrap: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: Y2K.warmBeige,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
    borderWidth: 2,
    borderColor: Y2K.metalSilver,
  },
  permissionEmoji: { fontSize: 44 },
  permissionTitle: { fontSize: 22, fontWeight: "700", letterSpacing: 0.3 },
  permissionSub: { fontSize: 14, textAlign: "center", lineHeight: 22 },
  permissionBtn: {
    marginTop: 8,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 50,
  },
  permissionBtnText: { color: Y2K.white, fontSize: 16, fontWeight: "700", letterSpacing: 0.5 },

  // ── 结果页顶部 ──
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  topBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  topTitle: { fontSize: 17, fontWeight: "700", letterSpacing: 0.3 },

  // ── 结果页内容 ──
  resultScroll: {
    paddingHorizontal: 16,
    paddingBottom: 48,
    gap: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  sectionDot: { width: 5, height: 5, borderRadius: 3 },
  sectionLabel: { fontSize: 12, fontWeight: "500", letterSpacing: 0.5, textTransform: "uppercase" },
  originalImageWrap: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  originalImage: {
    width: "100%",
    height: SCREEN_WIDTH * 0.9 * 1.25,
  },
  timestampOverlay: {
    position: "absolute",
    bottom: 12,
    right: 14,
  },
  timestampText: {
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontSize: 13,
    color: "rgba(255, 220, 100, 0.9)",
    letterSpacing: 1,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  aiSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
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
  aiLabelEmoji: { fontSize: 12, color: Y2K.candyPink },
  aiLabelText: { fontSize: 13, fontWeight: "700", letterSpacing: 0.3 },

  // ── 生成图网格 ──
  generatedGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GRID_GAP,
  },
  generatedItem: {
    width: GRID_ITEM_W,
    height: GRID_ITEM_W * 1.25,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: "hidden",
    position: "relative",
  },
  generatedImage: { width: "100%", height: "100%" },
  indexBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },
  indexText: { color: Y2K.white, fontSize: 11, fontWeight: "800" },
  placeholderItem: {
    width: GRID_ITEM_W,
    height: GRID_ITEM_W * 1.25,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  placeholderNum: { fontSize: 11, fontWeight: "600" },
  generatingHint: { fontSize: 12, textAlign: "center", lineHeight: 18 },

  // ── 底部操作按钮 ──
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
    borderRadius: 50,
    borderWidth: 1.5,
  },
  actionBtnText: { fontSize: 14, fontWeight: "700", letterSpacing: 0.3 },

  // ── 相机取景器 HUD ──
  cameraHUD: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  batteryWrap: {
    flexDirection: "row",
    alignItems: "center",
  },
  batteryBody: {
    flexDirection: "row",
    gap: 2,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.85)",
    borderRadius: 3,
    padding: 2,
    height: 14,
    alignItems: "center",
  },
  batteryFill: {
    width: 5,
    height: 8,
    backgroundColor: "rgba(255,255,255,0.85)",
    borderRadius: 1,
  },
  batteryTip: {
    width: 3,
    height: 6,
    backgroundColor: "rgba(255,255,255,0.85)",
    borderRadius: 1,
    marginLeft: 1,
  },
  hudBrand: {
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontSize: 15,
    fontWeight: "700",
    color: Y2K.white,
    letterSpacing: 2,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  hudShotCount: {
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontSize: 14,
    color: "rgba(255,255,255,0.85)",
    letterSpacing: 1,
  },

  // ── 取景框引导 ──
  viewfinderOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  viewfinder: {
    width: SCREEN_WIDTH * 0.72,
    height: SCREEN_WIDTH * 0.72 * 1.4,
    position: "relative",
  },
  cornerTL: {
    position: "absolute", top: 0, left: 0,
    width: CORNER_SIZE, height: CORNER_SIZE,
    borderTopWidth: CORNER_W, borderLeftWidth: CORNER_W,
    borderTopLeftRadius: 4,
  },
  cornerTR: {
    position: "absolute", top: 0, right: 0,
    width: CORNER_SIZE, height: CORNER_SIZE,
    borderTopWidth: CORNER_W, borderRightWidth: CORNER_W,
    borderTopRightRadius: 4,
  },
  cornerBL: {
    position: "absolute", bottom: 0, left: 0,
    width: CORNER_SIZE, height: CORNER_SIZE,
    borderBottomWidth: CORNER_W, borderLeftWidth: CORNER_W,
    borderBottomLeftRadius: 4,
  },
  cornerBR: {
    position: "absolute", bottom: 0, right: 0,
    width: CORNER_SIZE, height: CORNER_SIZE,
    borderBottomWidth: CORNER_W, borderRightWidth: CORNER_W,
    borderBottomRightRadius: 4,
  },
  guideText: {
    position: "absolute",
    bottom: -28,
    left: 0,
    right: 0,
    textAlign: "center",
    color: "rgba(255,255,255,0.75)",
    fontSize: 13,
    letterSpacing: 0.3,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  // ── 相机时间戳水印 ──
  cameraTimestamp: {
    position: "absolute",
    bottom: 160,
    right: 20,
  },
  cameraTimestampText: {
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontSize: 14,
    color: "rgba(255, 220, 100, 0.85)",
    letterSpacing: 1.5,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  // ── 底部相机控制区 ──
  cameraControls: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingTop: 20,
    backgroundColor: "rgba(245, 240, 232, 0.88)",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  sideBtn: {
    alignItems: "center",
    gap: 6,
  },
  sideBtnIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Y2K.warmBeige,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    justifyContent: "center",
    alignItems: "center",
  },
  sideBtnLabel: {
    fontSize: 11,
    color: Y2K.deepBrown,
    fontWeight: "600",
    letterSpacing: 0.3,
  },

  // 快门按钮（三层：外圈银边 → 中圈奶油 → 内圈糖果粉）
  shutterOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Y2K.metalSilver,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: Y2K.candyPink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  shutterMiddle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: Y2K.cream,
    justifyContent: "center",
    alignItems: "center",
  },
  shutterInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Y2K.candyPink,
  },
});
