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
  Modal,
  FlatList,
  Animated,
} from "react-native";
import { useState, useRef, useCallback, useEffect } from "react";
import { useFocusEffect } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import * as FileSystem from "expo-file-system/legacy";
import { saveToLibraryAsync as mlSaveToLibrary, usePermissions as mlUsePermissions } from "@/lib/media-library";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { trpc } from "@/lib/trpc";
import { useFlowPhase } from "@/lib/flow-context";
import GalleryScreen, { type HistoryRecord, HISTORY_STORAGE_KEY } from "./gallery";
import {
  Y2K_DIVIDER,
  Y2K_LOADINGSPINNER,
  Y2K_BUTTONCONFIRM,
  Y2K_BGTEXTURE,
  Y2K_PHOTOFRAME,
  Y2K_BADGESAVED,
  Y2K_PANELHEADER,
} from "@/constants/y2k-assets";

// ── Y2K 色彩常量 ──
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
  black: "#000000",
};

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

// 格式化时间戳（仿老相机风格 MM/DD HH:MM）
function getTimestamp() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `${mm}/${dd}  ${hh}:${min}`;
}

// ── 全屏图片查看器 ──
function ImageViewer({
  images,
  initialIndex,
  onClose,
  onSaveToSystem,
}: {
  images: string[];
  initialIndex: number;
  onClose: () => void;
  onSaveToSystem: (uri: string, index: number) => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const flatListRef = useRef<FlatList>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    // 滚动到初始位置
    setTimeout(() => {
      flatListRef.current?.scrollToIndex({ index: initialIndex, animated: false });
    }, 50);
  }, []);

  const handleClose = () => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start(onClose);
  };

  return (
    <Animated.View style={[styles.viewerOverlay, { opacity: fadeAnim }]}>
      {/* 顶部栏 */}
      <View style={styles.viewerTopBar}>
        <Text style={styles.viewerCounter}>{currentIndex + 1} / {images.length}</Text>
        <TouchableOpacity onPress={handleClose} style={styles.viewerCloseBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Text style={styles.viewerCloseBtnText}>✕</Text>
        </TouchableOpacity>
      </View>

      {/* 图片列表（水平滑动） */}
      <FlatList
        ref={flatListRef}
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => `viewer-${i}`}
        initialScrollIndex={initialIndex}
        getItemLayout={(_, index) => ({
          length: SCREEN_WIDTH,
          offset: SCREEN_WIDTH * index,
          index,
        })}
        onMomentumScrollEnd={(e) => {
          const newIndex = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
          setCurrentIndex(newIndex);
        }}
        renderItem={({ item }) => (
          <View style={styles.viewerImageWrap}>
            <Image
              source={{ uri: item }}
              style={styles.viewerImage}
              resizeMode="contain"
            />
          </View>
        )}
      />

      {/* 底部操作栏 */}
      <View style={styles.viewerBottomBar}>
        <TouchableOpacity
          style={styles.viewerSaveBtn}
          onPress={() => onSaveToSystem(images[currentIndex], currentIndex)}
          activeOpacity={0.8}
        >
          <Text style={styles.viewerSaveBtnIcon}>↓</Text>
          <Text style={styles.viewerSaveBtnText}>保存到相册</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

// ── 单张图片卡片（带淡入动画） ──
function GeneratedImageCard({
  uri,
  index,
  onPress,
  savedToApp,
}: {
  uri: string;
  index: number;
  onPress: () => void;
  savedToApp: boolean;
}) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <Animated.View style={{ opacity: fadeAnim, transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.9} style={styles.gridItem}>
        <Image source={{ uri }} style={styles.gridImage} resizeMode="cover" />
        <View style={styles.indexBadge}>
          <Text style={styles.indexText}>{index + 1}</Text>
        </View>
        {savedToApp && (
          <View style={styles.savedBadge}>
            <Text style={styles.savedBadgeText}>✓</Text>
          </View>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}

// ── 主组件 ──
export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [mediaPermission, requestMediaPermission] = mlUsePermissions();
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [isCapturing, setIsCapturing] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(true);
  const [timestamp] = useState(getTimestamp());
  const { setFlowPhase } = useFlowPhase();
  const [galleryVisible, setGalleryVisible] = useState(false);

  // 流程状态：camera | confirm | generating | results
  type FlowState = "camera" | "confirm" | "generating" | "results";
  const [flowState, setFlowStateLocal] = useState<FlowState>("camera");

  // 同步本地状态到全局 context（用于控制 Tab Bar 显示）
  const setFlowState = (state: FlowState) => {
    setFlowStateLocal(state);
    setFlowPhase(state);
  };

  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [generatingCount, setGeneratingCount] = useState(0);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [savedToAppSet, setSavedToAppSet] = useState<Set<number>>(new Set());

  // 全屏查看器状态
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerInitialIndex, setViewerInitialIndex] = useState(0);

  // 当前正在生成的历史记录 ID（用于中途退出时更新记录）
  const currentHistoryIdRef = useRef<string | null>(null);

  // Loading 动画
  const spinAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const cameraRef = useRef<CameraView>(null);

  // 页面聚焦时激活相机
  useFocusEffect(
    useCallback(() => {
      if (flowState === "camera") setIsCameraActive(true);
      return () => setIsCameraActive(false);
    }, [flowState])
  );

  // Loading 旋转动画
  useEffect(() => {
    if (flowState !== "generating") return;
    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, { toValue: 1, duration: 1200, useNativeDriver: true })
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    spinAnim.setValue(0);
    spinLoop.start();
    pulseLoop.start();
    return () => {
      spinLoop.stop();
      pulseLoop.stop();
    };
  }, [flowState]);

  const spinInterpolate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  // 启动生成任务
  const startMutation = trpc.ai.startGeneration.useMutation({
    onSuccess: (data: { taskId: string }) => {
      setTaskId(data.taskId);
    },
    onError: (err: unknown) => {
      console.error("Start generation error:", err);
      setFlowState("confirm");
      Alert.alert("提交失败", "请检查网络连接后重试");
    },
  });

  // 轮询任务状态
  const pollQuery = trpc.ai.getTaskStatus.useQuery(
    { taskId: taskId ?? "" },
    {
      enabled: !!taskId && (flowState === "generating" || flowState === "results"),
      refetchInterval: 3000,
      refetchIntervalInBackground: true,
    }
  );

  // 监听轮询结果 — 第一张图就绪立刻跳转到结果页
  useEffect(() => {
    if (!pollQuery.data) return;
    const { status, images } = pollQuery.data;
    if (images.length > generatingCount) {
      setGeneratingCount(images.length);
      setGeneratedImages([...images]);
      // ❖ 核心改动：第一张图生成完毕，立刻跳转到结果页
      if (images.length >= 1 && flowState === "generating") {
        setFlowState("results");
        if (Platform.OS !== "web") {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
      }
      // 实时更新历史记录中的 generatedImages（中途退出时相册里也能看到已生成的图）
      if (currentHistoryIdRef.current) {
        const hid = currentHistoryIdRef.current;
        AsyncStorage.getItem(HISTORY_STORAGE_KEY).then((raw) => {
          const history: HistoryRecord[] = raw ? JSON.parse(raw) : [];
          const idx = history.findIndex((r) => r.id === hid);
          if (idx !== -1) {
            history[idx] = { ...history[idx], generatedImages: [...images] };
            AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
          }
        }).catch(() => {});
      }
    }
    if (status === "done") {
      // 确保最终状态是 results
      if (flowState !== "results") setFlowState("results");
      setTaskId(null);
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      // 标记历史记录为已完成
      if (currentHistoryIdRef.current) {
        const hid = currentHistoryIdRef.current;
        currentHistoryIdRef.current = null;
        AsyncStorage.getItem(HISTORY_STORAGE_KEY).then((raw) => {
          const history: HistoryRecord[] = raw ? JSON.parse(raw) : [];
          const idx = history.findIndex((r) => r.id === hid);
          if (idx !== -1) {
            history[idx] = { ...history[idx], generatedImages: [...images], isComplete: true };
            AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
          }
        }).catch(() => {});
      }
    } else if (status === "error") {
      setTaskId(null);
      if (images.length === 0) {
        setFlowState("confirm");
        Alert.alert("AI 生成失败", "请换一张照片重试");
      } else {
        if (flowState !== "results") setFlowState("results");
      }
    }
  }, [pollQuery.data, generatingCount]);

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
    setFlowState("generating");
    setGeneratedImages([]);
    setGeneratingCount(0);
    setTaskId(null);
    setSavedToAppSet(new Set());

    // 立即创建一条「生成中」的历史记录，中途退出时也能在相册里看到
    const historyId = `${Date.now()}`;
    currentHistoryIdRef.current = historyId;
    try {
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const partialRecord: HistoryRecord = {
        id: historyId,
        originalUri: uri,
        generatedImages: [],
        createdAt: dateStr,
        isComplete: false,
      };
      const existing = await AsyncStorage.getItem(HISTORY_STORAGE_KEY);
      const history: HistoryRecord[] = existing ? JSON.parse(existing) : [];
      history.unshift(partialRecord);
      await AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 50)));
    } catch (e) {
      console.error('Create partial history error:', e);
    }

    try {
      const imageUri = await toBase64DataUrl(uri);
      startMutation.mutate({ imageUri });
    } catch (e) {
      console.error("Failed to read image:", e);
      setFlowState("confirm");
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
        setIsCameraActive(false);
        setFlowState("confirm");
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
      setIsCameraActive(false);
      setFlowState("confirm");
      // 存储 base64 供后续生成使用
      (asset as typeof asset & { _b64?: string })._b64 = imageUri;
    }
  };

  // 重新拍摄
  const handleRetake = () => {
    setCapturedUri(null);
    setGeneratedImages([]);
    setFlowState("camera");
    setTaskId(null);
    setSavedToAppSet(new Set());
    setIsCameraActive(true);
  };

  // 确认照片，开始生成
  const handleConfirm = async () => {
    if (!capturedUri) return;
    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    await startGeneration(capturedUri);
  };

  // 打开全屏查看器
  const handleOpenViewer = (index: number) => {
    setViewerInitialIndex(index);
    setViewerVisible(true);
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  // 保存单张到 iOS 系统相册
  const handleSaveToSystem = async (uri: string, index: number) => {
    try {
      if (!mediaPermission?.granted) {
        const { granted } = await requestMediaPermission();
        if (!granted) {
          Alert.alert("需要相册权限", "请在设置中允许 AICam 访问你的相册");
          return;
        }
      }
      // 如果是 http URL，先下载到本地
      let localUri = uri;
      if (uri.startsWith("http")) {
        const downloadResult = await FileSystem.downloadAsync(
          uri,
          FileSystem.cacheDirectory + `aicam_${Date.now()}_${index}.jpg`
        );
        localUri = downloadResult.uri;
      }
      await mlSaveToLibrary(localUri);
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      Alert.alert("已保存", `第 ${index + 1} 张已保存到相册 ✓`);
    } catch (e) {
      console.error("Save to system error:", e);
      Alert.alert("保存失败", "请重试");
    }
  };

  // 保存全部 4 张到 iOS 系统相册
  const handleSaveAll = async () => {
    if (generatedImages.length === 0) return;
    try {
      if (!mediaPermission?.granted) {
        const { granted } = await requestMediaPermission();
        if (!granted) {
          Alert.alert("需要相册权限", "请在设置中允许 AICam 访问你的相册");
          return;
        }
      }
      let saved = 0;
      for (let i = 0; i < generatedImages.length; i++) {
        const uri = generatedImages[i];
        let localUri = uri;
        if (uri.startsWith("http")) {
          const downloadResult = await FileSystem.downloadAsync(
            uri,
            FileSystem.cacheDirectory + `aicam_all_${Date.now()}_${i}.jpg`
          );
          localUri = downloadResult.uri;
        }
        await mlSaveToLibrary(localUri);
        saved++;
      }
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      Alert.alert("全部保存成功", `${saved} 张照片已保存到你的相册 ✓`);
    } catch (e) {
      console.error("Save all error:", e);
      Alert.alert("保存失败", "请重试");
    }
  };

  // 保存到 App 相册（AsyncStorage）
  const handleSaveToApp = async (uri: string, index: number) => {
    try {
      const existing = await AsyncStorage.getItem("aicam_gallery");
      const gallery: string[] = existing ? JSON.parse(existing) : [];
      if (!gallery.includes(uri)) {
        gallery.unshift(uri);
        await AsyncStorage.setItem("aicam_gallery", JSON.stringify(gallery));
      }
      setSavedToAppSet((prev) => new Set(prev).add(index));
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (e) {
      console.error("Save to app error:", e);
    }
  };

  // ── 权限未获取 ──
  if (!permission) {
    return <View style={[styles.container, { backgroundColor: Y2K.cream }]} />;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: Y2K.cream }]}>
        <View style={styles.permissionIconWrap}>
          <Text style={styles.permissionEmoji}>📷</Text>
        </View>
        <Text style={[styles.permissionTitle, { color: Y2K.deepBrown }]}>需要相机权限</Text>
        <Text style={[styles.permissionSub, { color: Y2K.warmGray }]}>
          AICam 需要访问你的相机来拍摄照片
        </Text>
        <TouchableOpacity onPress={requestPermission} style={styles.permissionBtn}>
          <Text style={styles.permissionBtnText}>授权相机</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── 照片确认页 ──
  if (flowState === "confirm" && capturedUri) {
    return (
      <View style={[styles.container, { backgroundColor: Y2K.black }]}>
        {/* 全屏预览图 */}
        <Image
          source={{ uri: capturedUri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
        {/* 半透明遮罩（底部渐变） */}
        <View style={styles.confirmGradient} />

        {/* Y2K 相框叠层 */}
        <View style={styles.confirmFrameWrap} pointerEvents="none">
          <Image
            source={Y2K_PHOTOFRAME}
            style={styles.confirmFrameImg}
            resizeMode="stretch"
          />
        </View>

        {/* 顶部提示 */}
        <View style={styles.confirmTopHint}>
          <Text style={styles.confirmTopHintText}>确认这张照片吗？</Text>
        </View>

        {/* 底部操作区 */}
        <View style={[styles.confirmActions, { paddingBottom: Platform.OS === "web" ? 40 : 64 }]}>
          {/* 分隔线装饰 */}
          <Image
            source={Y2K_DIVIDER}
            style={styles.confirmDivider}
            resizeMode="contain"
          />

          {/* 重新拍摄 */}
          <TouchableOpacity onPress={handleRetake} style={styles.retakeOutlineBtn} activeOpacity={0.8}>
            <Text style={styles.retakeOutlineBtnText}>重新拍摄</Text>
          </TouchableOpacity>

          {/* 确认并优化 — 使用 Y2K 按钮底图 */}
          <TouchableOpacity onPress={handleConfirm} activeOpacity={0.85} style={styles.confirmBtnWrap}>
            <Image
              source={Y2K_BUTTONCONFIRM}
              style={styles.confirmBtnBg}
              resizeMode="stretch"
            />
            <View style={styles.confirmBtnContent}>
              <Text style={styles.confirmBtnIcon}>✦</Text>
              <Text style={styles.confirmBtnText}>优化姿势和表情</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ── 生成 Loading 页 ──
  if (flowState === "generating") {
    return (
      <View style={[styles.container, { backgroundColor: Y2K.cream }]}>
        {/* 背景纹理 */}
        <Image
          source={Y2K_BGTEXTURE}
          style={styles.bgTexture}
          resizeMode="repeat"
        />

        {/* 顶部标题栏 */}
        <View style={[styles.loadingTopBar, { paddingTop: Platform.OS === "web" ? 20 : 60 }]}>
          <Image
            source={Y2K_PANELHEADER}
            style={styles.loadingHeaderBg}
            resizeMode="cover"
          />
          <View style={styles.loadingHeaderOverlay}>
            <Text style={styles.loadingHeaderTitle}>AI 正在优化中</Text>
          </View>
        </View>

        <View style={styles.loadingBody}>
          {/* 原始照片缩略图（带 Y2K 相框） */}
          {capturedUri && (
            <View style={styles.loadingThumbWrap}>
              <Image source={{ uri: capturedUri }} style={styles.loadingThumb} resizeMode="cover" />
              <Image
                source={Y2K_PHOTOFRAME}
                style={styles.loadingThumbFrame}
                resizeMode="stretch"
              />
            </View>
          )}

          {/* Y2K 旋转 Loading 图 */}
          <Animated.View style={[styles.spinnerWrap, { transform: [{ rotate: spinInterpolate }] }]}>
            <Image
              source={Y2K_LOADINGSPINNER}
              style={styles.spinnerImg}
              resizeMode="contain"
            />
          </Animated.View>

          {/* 脉冲文字 */}
          <Animated.View style={{ transform: [{ scale: pulseAnim }], alignItems: "center" }}>
            <Text style={[styles.loadingTitle, { color: Y2K.deepBrown }]}>AI 正在优化中</Text>
            <Text style={[styles.loadingSubtitle, { color: Y2K.warmGray }]}>
              正在生成第 {generatingCount + 1} / 4 张...
            </Text>
          </Animated.View>

          {/* 进度点 */}
          <View style={styles.progressDots}>
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={[
                  styles.progressDot,
                  {
                    backgroundColor:
                      i < generatingCount
                        ? Y2K.candyPink
                        : i === generatingCount
                        ? Y2K.lavender
                        : Y2K.metalSilver,
                    transform: [{ scale: i === generatingCount ? 1.3 : 1 }],
                  },
                ]}
              />
            ))}
          </View>

          {/* 分隔线装饰 */}
          <Image
            source={Y2K_DIVIDER}
            style={styles.loadingDivider}
            resizeMode="contain"
          />

          {/* 已生成的图片预览（逐张出现） */}
          {generatedImages.length > 0 && (
            <View style={styles.loadingPreviewRow}>
              {generatedImages.map((uri, i) => (
                <Animated.View key={i} style={styles.loadingPreviewItem}>
                  <Image source={{ uri }} style={styles.loadingPreviewImg} resizeMode="cover" />
                  {/* AI OPTIMIZED 徽章 */}
                  <Image
                    source={Y2K_BADGESAVED}
                    style={styles.loadingPreviewBadge}
                    resizeMode="contain"
                  />
                </Animated.View>
              ))}
            </View>
          )}
        </View>
      </View>
    );
  }

  // ── 结果页 ──
  if (flowState === "results" && capturedUri) {
    return (
      <View style={[styles.container, { backgroundColor: Y2K.cream }]}>
        {/* 背景纹理 */}
        <Image
          source={Y2K_BGTEXTURE}
          style={styles.bgTexture}
          resizeMode="repeat"
        />

        {/* 顶部标题栏（干净线性布局，正确处理 SafeArea） */}
        <View style={[styles.resultHeader, { paddingTop: Platform.OS === "web" ? 16 : 56 }]}>
          <TouchableOpacity onPress={handleRetake} style={styles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <IconSymbol name="arrow.left" size={18} color={Y2K.deepBrown} />
          </TouchableOpacity>
          <Text style={styles.resultTitle}>AI 优化结果</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.resultScroll}>
          {/* 原始照片（带 Y2K 相框） */}
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionDot, { backgroundColor: Y2K.metalSilver }]} />
            <Text style={[styles.sectionLabel, { color: Y2K.warmGray }]}>原始照片</Text>
          </View>
          <View style={styles.originalImageWrap}>
            <Image source={{ uri: capturedUri }} style={styles.originalImage} resizeMode="cover" />
            {/* Y2K 相框叠层 */}
            <Image
              source={Y2K_PHOTOFRAME}
              style={styles.originalFrameOverlay}
              resizeMode="stretch"
            />
            <View style={styles.timestampBadge}>
              <Text style={styles.timestampText}>{timestamp}</Text>
            </View>
          </View>

          {/* Y2K 分隔线 */}
          <Image
            source={Y2K_DIVIDER}
            style={styles.resultDivider}
            resizeMode="contain"
          />

          {/* AI 生成区域标题 */}
          <View style={styles.aiSectionHeader}>
            <View style={[styles.divider, { backgroundColor: Y2K.metalSilver }]} />
            <View style={styles.aiLabel}>
              <Text style={styles.aiLabelStar}>✦</Text>
              <Text style={styles.aiLabelText}>AI 优化姿势 & 表情</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: Y2K.metalSilver }]} />
          </View>

          {/* 提示文字 */}
          <Text style={[styles.tapHint, { color: Y2K.warmGray }]}>点击图片可放大查看</Text>

          {/* 生成图网格 */}
          <View style={styles.generatedGrid}>
            {generatedImages.map((uri: string, index: number) => (
              <GeneratedImageCard
                key={`done-${index}`}
                uri={uri}
                index={index}
                onPress={() => handleOpenViewer(index)}
                savedToApp={savedToAppSet.has(index)}
              />
            ))}
            {/* 占位格子（如果还在生成中） */}
            {generatedImages.length < 4 &&
              [0, 1, 2, 3].slice(generatedImages.length).map((_, i) => (
                <View key={`loading-${i}`} style={[styles.gridItem, styles.placeholderItem]}>
                  <ActivityIndicator size="small" color={Y2K.candyPink} />
                  <Text style={styles.placeholderText}>{generatedImages.length + i + 1}/4</Text>
                </View>
              ))}
          </View>

          {/* 底部操作 */}
          <View style={styles.resultActions}>
            {/* 全部保存到 iOS 系统相册 — Y2K 按钮 */}
            {generatedImages.length > 0 && (
              <TouchableOpacity onPress={handleSaveAll} activeOpacity={0.85} style={styles.saveAllBtnWrap}>
                <Image
                  source={Y2K_BUTTONCONFIRM}
                  style={styles.saveAllBtnBg}
                  resizeMode="stretch"
                />
                <View style={styles.saveAllBtnContent}>
                  <Text style={styles.saveAllBtnIcon}>↓</Text>
                  <Text style={styles.saveAllBtnText}>全部保存到相册</Text>
                </View>
              </TouchableOpacity>
            )}

            {/* 再拍一张 */}
            <TouchableOpacity style={styles.retakeBtn} onPress={handleRetake} activeOpacity={0.8}>
              <IconSymbol name="camera.fill" size={16} color={Y2K.deepBrown} />
              <Text style={styles.retakeBtnText}>再拍一张</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* 全屏查看器 */}
        {viewerVisible && (
          <Modal visible transparent animationType="none" statusBarTranslucent>
            <ImageViewer
              images={generatedImages}
              initialIndex={viewerInitialIndex}
              onClose={() => setViewerVisible(false)}
              onSaveToSystem={handleSaveToSystem}
            />
          </Modal>
        )}
      </View>
    );
  }

  // ── 相机取景器（Y2K 真实素材版）──
  return (
    <View style={styles.container}>
      {/* 相册 Modal */}
      {galleryVisible && (
        <Modal visible transparent animationType="slide" statusBarTranslucent>
          <GalleryScreen />
          <TouchableOpacity
            onPress={() => setGalleryVisible(false)}
            style={{
              position: "absolute",
              top: Platform.OS === "web" ? 16 : 56,
              right: 16,
              zIndex: 100,
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: "rgba(0,0,0,0.5)",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#fff", fontSize: 18, fontWeight: "700" }}>✕</Text>
          </TouchableOpacity>
        </Modal>
      )}
      {/* 相机预览（全屏） */}
      {isCameraActive && (
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing={facing} />
      )}

      {/* 右上角浮动相册 icon */}
      <TouchableOpacity
        onPress={() => setGalleryVisible(true)}
        style={[styles.floatingGalleryBtn, { top: Platform.OS === "web" ? 20 : 56 }]}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <IconSymbol name="photo.on.rectangle" size={22} color="#fff" />
      </TouchableOpacity>

      {/* Y2K 取景器边框叠层（AI 生成素材） */}
      <View style={styles.viewfinderAsset} pointerEvents="none">
        <Image
          source={require("../../assets/images/y2k-viewfinder.png")}
          style={{ width: "100%", height: "100%" }}
          resizeMode="stretch"
        />
      </View>

      {/* 站位引导文字 */}
      <View style={styles.guideTextWrap} pointerEvents="none">
        <Text style={styles.guideText}>让人物自然站在画面中央</Text>
      </View>

      {/* Y2K 时间戳水印 */}
      <View style={styles.viewfinderTimestamp} pointerEvents="none">
        <Text style={styles.viewfinderTimestampText}>{timestamp}</Text>
      </View>

      {/* 底部控制区 */}
      <View style={[styles.cameraControls, { paddingBottom: Platform.OS === "web" ? 32 : 52 }]}>
        {/* 相机机身背景 */}
        <View style={styles.cameraBodyBg} pointerEvents="none">
          <Image
            source={require("../../assets/images/y2k-camera-body.png")}
            style={{ width: "100%", height: "100%" }}
            resizeMode="cover"
          />
        </View>

        {/* 相册按钮 */}
        <TouchableOpacity onPress={handlePickImage} style={styles.sideBtn}>
          <View style={styles.sideBtnIcon}>
            <IconSymbol name="photo.fill" size={22} color={Y2K.deepBrown} />
          </View>
          <Text style={styles.sideBtnLabel}>相册</Text>
        </TouchableOpacity>

        {/* Y2K 快门按钮 */}
        <TouchableOpacity
          onPress={handleCapture}
          activeOpacity={0.8}
          style={styles.shutterBtnWrap}
        >
          <Image
            source={require("../../assets/images/y2k-shutter-btn.png")}
            style={[styles.shutterBtnImg, isCapturing && { opacity: 0.7, transform: [{ scale: 0.95 }] }]}
            resizeMode="contain"
          />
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
    width: 80, height: 80, borderRadius: 20,
    backgroundColor: Y2K.warmBeige, borderWidth: 1.5, borderColor: Y2K.metalSilver,
    justifyContent: "center", alignItems: "center", marginBottom: 4,
  },
  permissionEmoji: { fontSize: 40 },
  permissionTitle: { fontSize: 22, fontWeight: "700", letterSpacing: 0.3 },
  permissionSub: { fontSize: 15, textAlign: "center", lineHeight: 22 },
  permissionBtn: {
    marginTop: 8, paddingHorizontal: 32, paddingVertical: 14,
    borderRadius: 50, backgroundColor: Y2K.candyPink,
  },
  permissionBtnText: { color: Y2K.white, fontSize: 16, fontWeight: "700" },

  // ── 背景纹理 ──
  bgTexture: {
    ...StyleSheet.absoluteFillObject,
    width: "100%", height: "100%", opacity: 0.25,
  },

  // ── 照片确认页 ──
  confirmGradient: {
    position: "absolute", bottom: 0, left: 0, right: 0, height: 280,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  confirmTopHint: {
    position: "absolute", top: 0, left: 0, right: 0,
    paddingTop: Platform.OS === "web" ? 24 : 60,
    alignItems: "center",
  },
  confirmTopHintText: {
    color: "rgba(255,255,255,0.9)", fontSize: 16, fontWeight: "600",
    letterSpacing: 0.5,
    textShadowColor: "rgba(0,0,0,0.5)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4,
  },
  confirmActions: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    paddingHorizontal: 24, paddingTop: 8, gap: 12,
    alignItems: "center",
  },
  confirmDivider: { width: "100%", height: 32, opacity: 0.8 },
  retakeOutlineBtn: {
    width: "100%", paddingVertical: 15, borderRadius: 50,
    borderWidth: 1.5, borderColor: "rgba(255,255,255,0.6)",
    alignItems: "center",
  },
  retakeOutlineBtnText: { color: Y2K.white, fontSize: 16, fontWeight: "600" },
  // Y2K 按钮（用素材底图）
  confirmBtnWrap: { width: "100%", height: 58, justifyContent: "center", alignItems: "center" },
  confirmBtnBg: { position: "absolute", width: "100%", height: "100%", borderRadius: 29, overflow: "hidden" },
  confirmBtnContent: { flexDirection: "row", alignItems: "center", gap: 8, zIndex: 1 },
  confirmBtnIcon: { color: Y2K.white, fontSize: 14, textShadowColor: "rgba(0,0,0,0.3)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  confirmBtnText: { color: Y2K.white, fontSize: 17, fontWeight: "800", letterSpacing: 0.3, textShadowColor: "rgba(0,0,0,0.3)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  // Y2K 相框（确认页）
  confirmFrameWrap: { ...StyleSheet.absoluteFillObject, zIndex: 1 },
  confirmFrameImg: { width: "100%", height: "100%" },

  // ── Loading 页 ──
  loadingTopBar: { position: "relative", height: 80, overflow: "hidden" },
  loadingHeaderBg: { position: "absolute", width: "100%", height: "100%" },
  loadingHeaderOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: "center", paddingHorizontal: 20,
    backgroundColor: "rgba(245,240,232,0.5)",
  },
  loadingHeaderTitle: { fontSize: 18, fontWeight: "800", color: Y2K.deepBrown, letterSpacing: 0.5 },
  loadingBody: {
    flex: 1, justifyContent: "center", alignItems: "center",
    gap: 12, paddingHorizontal: 32,
  },
  loadingThumbWrap: {
    width: 110, height: 110, borderRadius: 16, overflow: "hidden",
    borderWidth: 2, borderColor: Y2K.metalSilver, position: "relative",
  },
  loadingThumb: { width: "100%", height: "100%" },
  loadingThumbFrame: {
    position: "absolute", top: -4, left: -4, right: -4, bottom: -4,
    width: "108%", height: "108%",
  },
  spinnerWrap: {
    width: 80, height: 80, justifyContent: "center", alignItems: "center",
  },
  spinnerImg: { width: 72, height: 72 },
  spinnerRing: {
    width: 56, height: 56, borderRadius: 28,
    borderWidth: 3, borderColor: Y2K.candyPink,
    borderTopColor: "transparent",
  },
  loadingTitle: { fontSize: 20, fontWeight: "700", letterSpacing: 0.5, marginBottom: 2 },
  loadingSubtitle: { fontSize: 14, letterSpacing: 0.3 },
  progressDots: { flexDirection: "row", gap: 10 },
  progressDot: { width: 10, height: 10, borderRadius: 5 },
  loadingDivider: { width: "100%", height: 30, opacity: 0.7 },
  loadingPreviewRow: {
    flexDirection: "row", gap: 10, paddingHorizontal: 16, flexWrap: "wrap", justifyContent: "center",
  },
  loadingPreviewItem: {
    width: 72, height: 72, borderRadius: 10, overflow: "hidden",
    borderWidth: 1.5, borderColor: Y2K.metalSilver, position: "relative",
  },
  loadingPreviewImg: { width: "100%", height: "100%" },
  loadingPreviewBadge: {
    position: "absolute", bottom: -6, right: -6, width: 32, height: 32,
  },

  // ── 相机 HUD 顶部 ──
  hudTop: {
    position: "absolute", top: 0, left: 0, right: 0,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 18, paddingBottom: 10, zIndex: 10,
  },
  batteryWrap: { flexDirection: "row", alignItems: "center", gap: 1 },
  batteryBody: {
    flexDirection: "row", alignItems: "center", gap: 2,
    borderWidth: 1.5, borderColor: "rgba(255,255,255,0.7)", borderRadius: 3, padding: 2, height: 14,
  },
  batteryCell: { width: 5, height: 8, borderRadius: 1 },
  batteryTip: {
    width: 2, height: 5, backgroundColor: "rgba(255,255,255,0.7)",
    borderTopRightRadius: 1, borderBottomRightRadius: 1,
  },
  hudBrand: {
    fontSize: 18, fontWeight: "800", color: Y2K.white, letterSpacing: 2,
    fontVariant: ["tabular-nums"],
  },
  hudIconBtn: { width: 36, height: 36, justifyContent: "center", alignItems: "center" },

  // ── 取景框 ──
  viewfinderOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: "center", alignItems: "center" },
  viewfinder: {
    width: SCREEN_WIDTH * 0.82, height: SCREEN_WIDTH * 0.82 * 1.38,
    position: "relative", justifyContent: "flex-end", alignItems: "center", paddingBottom: 18,
  },
  cornerTL: {
    position: "absolute", top: 0, left: 0, width: CORNER, height: CORNER,
    borderTopWidth: CORNER_W, borderLeftWidth: CORNER_W, borderTopLeftRadius: 6,
  },
  cornerTR: {
    position: "absolute", top: 0, right: 0, width: CORNER, height: CORNER,
    borderTopWidth: CORNER_W, borderRightWidth: CORNER_W, borderTopRightRadius: 6,
  },
  cornerBL: {
    position: "absolute", bottom: 0, left: 0, width: CORNER, height: CORNER,
    borderBottomWidth: CORNER_W, borderLeftWidth: CORNER_W, borderBottomLeftRadius: 6,
  },
  cornerBR: {
    position: "absolute", bottom: 0, right: 0, width: CORNER, height: CORNER,
    borderBottomWidth: CORNER_W, borderRightWidth: CORNER_W, borderBottomRightRadius: 6,
  },
  guideText: {
    color: "rgba(255,255,255,0.75)", fontSize: 13, fontWeight: "400",
    textAlign: "center", letterSpacing: 0.5,
  },

  // Y2K 时间戳水印
  viewfinderTimestamp: { position: "absolute", bottom: 140, right: 28, zIndex: 5 },
  viewfinderTimestampText: {
    color: "#FFD700", fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"], letterSpacing: 1,
    textShadowColor: "rgba(0,0,0,0.6)", textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 2,
  },

  // ── 底部控制区 ──
  cameraControls: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    flexDirection: "row", justifyContent: "center", alignItems: "center",
    gap: 44, paddingTop: 20, backgroundColor: "rgba(0,0,0,0.4)",
    zIndex: 10, elevation: 10,
  },
  sideBtn: { alignItems: "center", gap: 6 },
  sideBtnIcon: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: `${Y2K.cream}CC`, borderWidth: 1.5, borderColor: Y2K.metalSilver,
    justifyContent: "center", alignItems: "center",
  },
  sideBtnLabel: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "500" },

  // Y2K 素材快门按钮
  shutterBtnWrap: { width: 90, height: 90, justifyContent: "center", alignItems: "center" },
  shutterBtnImg: { width: 90, height: 90 },

  // Y2K 取景器边框素材（全屏叠层）
  viewfinderAsset: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%", zIndex: 2 },

  // 相机机身背景图
  cameraBodyBg: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    width: "100%", height: "100%", opacity: 0.35,
  },

  // 站位引导文字包裹
  guideTextWrap: { position: "absolute", bottom: 160, left: 0, right: 0, alignItems: "center", zIndex: 3 },

  // ── 结果页 ──
  resultHeader: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingBottom: 14,
    backgroundColor: Y2K.cream,
    borderBottomWidth: 1, borderBottomColor: Y2K.metalSilver,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: Y2K.metalSilver,
    backgroundColor: Y2K.warmBeige, justifyContent: "center", alignItems: "center",
  },
  resultTitle: { fontSize: 17, fontWeight: "700", letterSpacing: 0.3 },
  resultScroll: { paddingHorizontal: 16, paddingBottom: 48, gap: 14 },

  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  sectionDot: { width: 5, height: 5, borderRadius: 3 },
  sectionLabel: { fontSize: 12, fontWeight: "500", letterSpacing: 0.5, textTransform: "uppercase" },

  originalImageWrap: {
    width: "100%", borderRadius: 16, borderWidth: 1.5, borderColor: Y2K.metalSilver,
    overflow: "hidden", backgroundColor: Y2K.warmBeige, position: "relative",
  },
  originalImage: { width: "100%", height: SCREEN_WIDTH * 0.9 * 1.25 },
  originalFrameOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    width: "100%", height: "100%", opacity: 0.7,
  },
  resultDivider: { width: "100%", height: 36, marginVertical: -4 },
  timestampBadge: {
    position: "absolute", bottom: 12, right: 14,
    backgroundColor: "rgba(0,0,0,0.45)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4,
  },
  timestampText: { color: "#FFD700", fontSize: 12, fontWeight: "600", letterSpacing: 0.8 },

  aiSectionHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  divider: { flex: 1, height: 1, opacity: 0.4 },
  aiLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  aiLabelStar: { color: Y2K.candyPink, fontSize: 12 },
  aiLabelText: { fontSize: 12, fontWeight: "600", color: Y2K.warmGray, letterSpacing: 0.5 },

  tapHint: { fontSize: 12, textAlign: "center", marginTop: -4, marginBottom: 2 },

  generatedGrid: {
    flexDirection: "row", flexWrap: "wrap", gap: 10,
    justifyContent: "space-between",
  },
  gridItem: {
    width: (SCREEN_WIDTH - 32 - 10) / 2,
    height: (SCREEN_WIDTH - 32 - 10) / 2 * 1.3,
    borderRadius: 14, overflow: "hidden",
    backgroundColor: Y2K.warmBeige, position: "relative",
    borderWidth: 1, borderColor: Y2K.metalSilver,
  },
  gridImage: { width: "100%", height: "100%" },
  indexBadge: {
    position: "absolute", top: 8, left: 8,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", alignItems: "center",
  },
  indexText: { color: Y2K.white, fontSize: 11, fontWeight: "700" },
  savedBadge: {
    position: "absolute", top: 8, right: 8,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: Y2K.candyPink, justifyContent: "center", alignItems: "center",
  },
  savedBadgeText: { color: Y2K.white, fontSize: 11, fontWeight: "700" },
  placeholderItem: { justifyContent: "center", alignItems: "center", gap: 8 },
  placeholderText: { color: Y2K.warmGray, fontSize: 12 },

  resultActions: { gap: 12, marginTop: 8, alignItems: "center" },
  // Y2K 保存全部按钮（用素材底图）
  saveAllBtnWrap: { width: "100%", height: 58, justifyContent: "center", alignItems: "center" },
  saveAllBtnBg: { position: "absolute", width: "100%", height: "100%", borderRadius: 29 },
  saveAllBtnContent: { flexDirection: "row", alignItems: "center", gap: 8, zIndex: 1 },
  saveAllBtn: {
    width: "100%", paddingVertical: 15, borderRadius: 50,
    backgroundColor: Y2K.candyPink,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    shadowColor: Y2K.candyPink, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 10,
    elevation: 6,
  },
  saveAllBtnIcon: { color: Y2K.white, fontSize: 18, fontWeight: "700" },
  saveAllBtnText: { color: Y2K.white, fontSize: 16, fontWeight: "700", letterSpacing: 0.3 },
  retakeBtn: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingHorizontal: 28, paddingVertical: 12, borderRadius: 50,
    borderWidth: 1.5, borderColor: Y2K.metalSilver, backgroundColor: Y2K.warmBeige,
  },
  retakeBtnText: { color: Y2K.deepBrown, fontSize: 15, fontWeight: "600" },

  // ── 全屏图片查看器 ──
  viewerOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.96)",
    zIndex: 100,
  },
  viewerTopBar: {
    position: "absolute", top: 0, left: 0, right: 0,
    paddingTop: Platform.OS === "web" ? 20 : 56,
    paddingHorizontal: 20, paddingBottom: 12,
    flexDirection: "row", justifyContent: "center", alignItems: "center",
    zIndex: 10,
  },
  viewerCounter: {
    color: "rgba(255,255,255,0.85)", fontSize: 15, fontWeight: "600", letterSpacing: 0.5,
  },
  viewerCloseBtn: {
    position: "absolute", right: 20,
    top: Platform.OS === "web" ? 20 : 56,
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.15)",
    justifyContent: "center", alignItems: "center",
  },
  viewerCloseBtnText: { color: Y2K.white, fontSize: 16, fontWeight: "600" },
  viewerImageWrap: {
    width: SCREEN_WIDTH, height: SCREEN_HEIGHT,
    justifyContent: "center", alignItems: "center",
  },
  viewerImage: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.75 },
  viewerBottomBar: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    paddingBottom: Platform.OS === "web" ? 32 : 52,
    paddingHorizontal: 32, paddingTop: 16,
    alignItems: "center",
  },
  viewerSaveBtn: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingHorizontal: 36, paddingVertical: 14, borderRadius: 50,
    backgroundColor: Y2K.candyPink,
    shadowColor: Y2K.candyPink, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12,
    elevation: 8,
  },
  viewerSaveBtnIcon: { color: Y2K.white, fontSize: 18, fontWeight: "700" },
  viewerSaveBtnText: { color: Y2K.white, fontSize: 16, fontWeight: "700", letterSpacing: 0.3 },

  // 旧样式（保留以防引用）
  shutterOuter: {
    width: 84, height: 84, borderRadius: 42, borderWidth: 3, borderColor: Y2K.metalSilver,
    justifyContent: "center", alignItems: "center", backgroundColor: "rgba(200,184,154,0.2)",
  },
  shutterMiddle: {
    width: 70, height: 70, borderRadius: 35, borderWidth: 2, borderColor: "rgba(255,255,255,0.5)",
    justifyContent: "center", alignItems: "center", backgroundColor: "transparent",
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: Y2K.cream },

  generatingHint: { fontSize: 14, textAlign: "center", marginBottom: 8 },

  // 浮动相册按鈕
  floatingGalleryBtn: {
    position: "absolute",
    right: 16,
    zIndex: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
});
