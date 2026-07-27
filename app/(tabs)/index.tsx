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
  TextInput,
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
import { BlurView } from "expo-blur";
import Svg, { Circle, Rect, Line, Path, Polyline, G } from "react-native-svg";
import GalleryScreen, { type HistoryRecord, HISTORY_STORAGE_KEY } from "./gallery";
import { useAuth } from "@/hooks/use-auth";
import { startOAuthLogin } from "@/constants/oauth";
import * as Notifications from "expo-notifications";

// ── 复古工业风色盘 ──
const C = {
  body: "#C8BEA8",        // 沙色机身
  bodyDark: "#A09880",    // 深沙/阴影
  bodyLight: "#DDD6C8",   // 浅沙/高光
  knob: "#B0A898",        // 旋钮色
  knobShadow: "#8C8070",  // 旋钮阴影
  lens: "#1A1A1A",        // 镜头深黑
  viewfinder: "#0A0A0A",  // 取景框黑
  gridLine: "rgba(255,255,255,0.25)", // 取景框网格线
  accent: "#E8623A",      // 橙红强调色（快门中心）
  accentGlow: "#FF8C5A",  // 快门高光
  text: "#3A3228",        // 深棕文字
  textMuted: "#7A7060",   // 次要文字
  textLight: "#F0EBE0",   // 浅色文字
  surface: "#D4CCBA",     // 卡片面
  border: "#B8B0A0",      // 边框
  white: "#FFFFFF",
  black: "#000000",
  overlay: "rgba(0,0,0,0.55)",
};

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const VIEWFINDER_HEIGHT = SCREEN_HEIGHT * 0.52;

// 复古工业风格 SVG 图标组件
function IconScan({ size = 20, color = "#E8623A" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="3" width="7" height="7" rx="1" stroke={color} strokeWidth="1.8" />
      <Rect x="14" y="3" width="7" height="7" rx="1" stroke={color} strokeWidth="1.8" />
      <Rect x="3" y="14" width="7" height="7" rx="1" stroke={color} strokeWidth="1.8" />
      <Line x1="14" y1="14" x2="21" y2="14" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="14" y1="18" x2="21" y2="18" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="14" y1="21" x2="18" y2="21" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

function IconRuler({ size = 20, color = "#E8623A" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="2" y="8" width="20" height="8" rx="1.5" stroke={color} strokeWidth="1.8" />
      <Line x1="6" y1="8" x2="6" y2="12" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <Line x1="10" y1="8" x2="10" y2="11" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <Line x1="14" y1="8" x2="14" y2="12" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <Line x1="18" y1="8" x2="18" y2="11" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    </Svg>
  );
}

function IconFace({ size = 20, color = "#E8623A" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.8" />
      <Circle cx="9" cy="10" r="1.2" fill={color} />
      <Circle cx="15" cy="10" r="1.2" fill={color} />
      <Path d="M9 15 Q12 17.5 15 15" stroke={color} strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

function IconLight({ size = 20, color = "#E8623A" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth="1.8" />
      <Line x1="12" y1="2" x2="12" y2="5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="12" y1="19" x2="12" y2="22" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="2" y1="12" x2="5" y2="12" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="19" y1="12" x2="22" y2="12" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="4.93" y1="4.93" x2="7.05" y2="7.05" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="16.95" y1="16.95" x2="19.07" y2="19.07" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="19.07" y1="4.93" x2="16.95" y2="7.05" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="7.05" y1="16.95" x2="4.93" y2="19.07" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

function IconLayers({ size = 20, color = "#E8623A" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 2 L22 8 L12 14 L2 8 Z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" fill="none" />
      <Path d="M2 12 L12 18 L22 12" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M2 16 L12 22 L22 16" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

function IconRefresh({ size = 20, color = "#E8623A" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M1 4v6h6" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M3.51 15a9 9 0 1 0 .49-4.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

const AI_STEPS: { icon: React.ReactNode; label: string }[] = [
  { icon: <IconScan size={20} color={C.accent} />, label: "Detecting face & body landmarks" },
  { icon: <IconRuler size={20} color={C.accent} />, label: "Analyzing pose angles & balance" },
  { icon: <IconFace size={20} color={C.accent} />, label: "Refining facial expression" },
  { icon: <IconLight size={20} color={C.accent} />, label: "Matching lighting & skin tone" },
  { icon: <IconLayers size={20} color={C.accent} />, label: "Compositing final image" },
  { icon: <IconRefresh size={20} color={C.accent} />, label: "Generating 4 variations" },
];

function getTimestamp() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `${mm}/${dd}  ${hh}:${min}`;
}

// ── 工业风旋钮装饰 ──
function Knob({ size = 52, style }: { size?: number; style?: object }) {
  return (
    <View style={[{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: C.knob,
      shadowColor: C.black, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.35, shadowRadius: 5,
      elevation: 6,
      justifyContent: "center", alignItems: "center",
    }, style]}>
      {/* 旋钮纹路 */}
      {[0, 45, 90, 135].map((deg) => (
        <View key={deg} style={{
          position: "absolute",
          width: size * 0.6, height: 1.5,
          backgroundColor: C.knobShadow,
          transform: [{ rotate: `${deg}deg` }],
          opacity: 0.6,
        }} />
      ))}
      <View style={{
        width: size * 0.28, height: size * 0.28, borderRadius: size * 0.14,
        backgroundColor: C.bodyDark,
      }} />
    </View>
  );
}

// ── 工业风脊纹装饰（顶部散热格栅） ──
function RidgeBlock({ width = 120, height = 56 }: { width?: number; height?: number }) {
  const ridgeCount = Math.floor(width / 10);
  return (
    <View style={{
      width, height, borderRadius: 8,
      backgroundColor: C.bodyDark,
      overflow: "hidden",
      flexDirection: "row",
      shadowColor: C.black, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4,
      elevation: 4,
    }}>
      {Array.from({ length: ridgeCount }).map((_, i) => (
        <View key={i} style={{
          flex: 1, height: "100%",
          backgroundColor: i % 2 === 0 ? C.bodyDark : C.knob,
          borderRadius: 2,
          marginHorizontal: 1,
        }} />
      ))}
    </View>
  );
}

// ── 圆角方形按钮（左侧功能键） ──
function SquareBtn({ icon, onPress, size = 52 }: { icon: string; onPress?: () => void; size?: number }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={{
        width: size, height: size, borderRadius: 12,
        backgroundColor: C.surface,
        shadowColor: C.black, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 5,
        elevation: 5,
        justifyContent: "center", alignItems: "center",
        borderWidth: 1, borderColor: C.border,
      }}
    >
      <Text style={{ fontSize: 20, color: C.text }}>{icon}</Text>
    </TouchableOpacity>
  );
}

// ── 全屏图片查看器 ──
function ImageViewer({
  images,
  initialIndex,
  onClose,
  onSaveToSystem,
  originalUri,
  onRefined,
}: {
  images: string[];
  initialIndex: number;
  onClose: () => void;
  onSaveToSystem: (uri: string, index: number) => void;
  originalUri: string;
  onRefined: (newUri: string, index: number) => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const flatListRef = useRef<FlatList>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const [promptText, setPromptText] = useState("");
  const [promptMode, setPromptMode] = useState<"refine" | "similar">("refine");
  const [isRefining, setIsRefining] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  // Undo: 保存每张图的上一个版本
  const [undoStack, setUndoStack] = useState<Record<number, string>>({});
  // Prompt 历史：最近 5 条
  const [promptHistory, setPromptHistory] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const refineMutation = trpc.refine.single.useMutation({
    onSuccess: (data: { url: string }) => {
      // 将旧图存入 undo 栈
      setUndoStack((prev) => ({ ...prev, [currentIndex]: images[currentIndex] }));
      onRefined(data.url, currentIndex);
      setIsRefining(false);
      // 将 prompt 存入历史
      const trimmed = promptText.trim();
      if (trimmed) {
        setPromptHistory((prev) => {
          const filtered = prev.filter((p) => p !== trimmed);
          return [trimmed, ...filtered].slice(0, 5);
        });
      }
      setPromptText("");
      setPromptOpen(false);
      setShowHistory(false);
    },
    onError: () => {
      setIsRefining(false);
      Alert.alert("Refinement Failed", "Please try again");
    },
  });

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    setTimeout(() => {
      flatListRef.current?.scrollToIndex({ index: initialIndex, animated: false });
    }, 50);
  }, []);

  const handleClose = () => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start(onClose);
  };

  const handleRefine = () => {
    if (!promptText.trim()) return;
    setIsRefining(true);
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    refineMutation.mutate({
      imageUri: images[currentIndex],
      originalUri,
      userPrompt: promptText.trim(),
      mode: promptMode,
    });
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.black, opacity: fadeAnim, zIndex: 100 }]}>
      <View style={viewerStyles.topBar}>
        <Text style={viewerStyles.counter}>{currentIndex + 1} / {images.length}</Text>
        <TouchableOpacity onPress={handleClose} style={viewerStyles.closeBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Text style={viewerStyles.closeBtnText}>✕</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        ref={flatListRef}
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => `viewer-${i}`}
        initialScrollIndex={initialIndex}
        getItemLayout={(_, index) => ({ length: SCREEN_WIDTH, offset: SCREEN_WIDTH * index, index })}
        onMomentumScrollEnd={(e) => {
          setCurrentIndex(Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH));
        }}
        renderItem={({ item }) => (
          <View style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT, justifyContent: "center", alignItems: "center" }}>
            {isRefining && (
              <View style={viewerStyles.refiningOverlay}>
                <ActivityIndicator size="large" color={C.accent} />
                <Text style={viewerStyles.refiningText}>Refining…</Text>
              </View>
            )}
            <Image source={{ uri: item }} style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.75 }} resizeMode="contain" />
          </View>
        )}
      />

      {/* 底部区域 */}
      <View style={viewerStyles.bottomBar}>
        {/* 模式切换 + 保存 */}
        <View style={viewerStyles.bottomRow}>
          <TouchableOpacity
            style={[viewerStyles.modeBtn, promptMode === "refine" && viewerStyles.modeBtnActive]}
            onPress={() => { setPromptMode("refine"); setPromptOpen(true); }}
            activeOpacity={0.8}
          >
            <Text style={[viewerStyles.modeBtnText, promptMode === "refine" && viewerStyles.modeBtnTextActive]}>✏  Refine</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[viewerStyles.modeBtn, promptMode === "similar" && viewerStyles.modeBtnActive]}
            onPress={() => { setPromptMode("similar"); setPromptOpen(true); }}
            activeOpacity={0.8}
          >
            <Text style={[viewerStyles.modeBtnText, promptMode === "similar" && viewerStyles.modeBtnTextActive]}>⟳  Similar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={viewerStyles.saveBtn}
            onPress={() => onSaveToSystem(images[currentIndex], currentIndex)}
            activeOpacity={0.8}
          >
            <Text style={viewerStyles.saveBtnText}>↓</Text>
          </TouchableOpacity>
        </View>

        {/* Prompt 输入框 */}
        {promptOpen && (
          <View style={{ gap: 8 }}>
            {/* Prompt 历史 chips */}
            {promptHistory.length > 0 && showHistory && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
                <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 4 }}>
                  {promptHistory.map((h, i) => (
                    <TouchableOpacity
                      key={i}
                      onPress={() => { setPromptText(h); setShowHistory(false); }}
                      style={viewerStyles.historyChip}
                      activeOpacity={0.8}
                    >
                      <Text style={viewerStyles.historyChipText} numberOfLines={1}>{h}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            )}
            <View style={viewerStyles.promptRow}>
              {/* 历史按钮 */}
              {promptHistory.length > 0 && (
                <TouchableOpacity
                  onPress={() => setShowHistory((v) => !v)}
                  style={[viewerStyles.historyToggleBtn, showHistory && { backgroundColor: "rgba(255,255,255,0.25)" }]}
                  activeOpacity={0.8}
                >
                  <Text style={viewerStyles.historyToggleBtnText}>⏱</Text>
                </TouchableOpacity>
              )}
              <TextInput
                style={viewerStyles.promptInput}
                placeholder={promptMode === "refine" ? "e.g. make the smile more natural…" : "e.g. more dramatic lighting…"}
                placeholderTextColor={C.textMuted}
                value={promptText}
                onChangeText={setPromptText}
                multiline={false}
                returnKeyType="done"
                onSubmitEditing={handleRefine}
                editable={!isRefining}
              />
              <TouchableOpacity
                style={[viewerStyles.promptSendBtn, (!promptText.trim() || isRefining) && { opacity: 0.4 }]}
                onPress={handleRefine}
                disabled={!promptText.trim() || isRefining}
                activeOpacity={0.8}
              >
                {isRefining ? <ActivityIndicator size="small" color={C.white} /> : <Text style={viewerStyles.promptSendText}>→</Text>}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Undo 按钮：有可撤销时显示 */}
        {undoStack[currentIndex] && (
          <TouchableOpacity
            onPress={() => {
              const prev = undoStack[currentIndex];
              onRefined(prev, currentIndex);
              setUndoStack((s) => { const n = { ...s }; delete n[currentIndex]; return n; });
              if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
            style={viewerStyles.undoBtn}
            activeOpacity={0.8}
          >
            <Text style={viewerStyles.undoBtnText}>↩ Undo</Text>
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );
}

const viewerStyles = StyleSheet.create({
  topBar: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: Platform.OS === "web" ? 16 : 56, paddingHorizontal: 20, paddingBottom: 12, backgroundColor: "rgba(0,0,0,0.5)" },
  counter: { fontSize: 14, color: C.textLight, fontWeight: "600" },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", justifyContent: "center", alignItems: "center" },
  closeBtnText: { fontSize: 16, color: C.white, fontWeight: "700" },
  bottomBar: { position: "absolute", bottom: 0, left: 0, right: 0, paddingBottom: Platform.OS === "web" ? 32 : 52, paddingHorizontal: 16, gap: 10 },
  bottomRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  modeBtn: { flex: 1, paddingVertical: 11, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center" },
  modeBtnActive: { backgroundColor: C.accent },
  modeBtnText: { fontSize: 13, color: "rgba(255,255,255,0.7)", fontWeight: "600" },
  modeBtnTextActive: { color: C.white },
  saveBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.15)", justifyContent: "center", alignItems: "center" },
  saveBtnText: { fontSize: 18, color: C.white, fontWeight: "700" },
  promptRow: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 4 },
  promptInput: { flex: 1, color: C.white, fontSize: 14, paddingVertical: 10 },
  promptSendBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.accent, justifyContent: "center", alignItems: "center" },
  promptSendText: { fontSize: 16, color: C.white, fontWeight: "700" },
  refiningOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 10, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.55)", gap: 12 },
  refiningText: { color: C.textLight, fontSize: 15, fontWeight: "600" },
  undoBtn: { alignSelf: "center", paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.15)", borderWidth: 1, borderColor: "rgba(255,255,255,0.25)" },
  undoBtnText: { fontSize: 13, color: C.white, fontWeight: "600" },
  historyChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.15)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", maxWidth: 160 },
  historyChipText: { fontSize: 12, color: C.white, fontWeight: "500" },
  historyToggleBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center", alignItems: "center" },
  historyToggleBtnText: { fontSize: 16 },
});

// ── 单张生成图卡片 ──
function GeneratedImageCard({
  uri, index, onPress, savedToApp,
}: { uri: string; index: number; onPress: () => void; savedToApp: boolean; }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.94)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }),
    ]).start();
  }, []);
  return (
    <Animated.View style={{ opacity: fadeAnim, transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.88} style={resultStyles.gridItem}>
        <Image source={{ uri }} style={resultStyles.gridImage} resizeMode="cover" />
        <View style={resultStyles.indexBadge}>
          <Text style={resultStyles.indexText}>{index + 1}</Text>
        </View>
        {savedToApp && (
          <View style={resultStyles.savedBadge}>
            <Text style={resultStyles.savedBadgeText}>✓</Text>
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
  const { setFlowPhase, setBackgroundTask, updateBackgroundTaskProgress, isGeneratingInBackground } = useFlowPhase();
  const { user, isAuthenticated } = useAuth();
  const [galleryVisible, setGalleryVisible] = useState(false);

  // 请求通知权限（首次进入相机页时）
  useEffect(() => {
    if (Platform.OS === "web") return;
    Notifications.requestPermissionsAsync().catch(() => {});
    // 设置 Android 通知渠道
    if (Platform.OS === "android") {
      Notifications.setNotificationChannelAsync("aicam", {
        name: "AICam",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
      }).catch(() => {});
    }
  }, []);

  type FlowState = "camera" | "confirm" | "generating" | "results";
  const [flowState, setFlowStateLocal] = useState<FlowState>("camera");

  const setFlowState = (state: FlowState) => {
    setFlowStateLocal(state);
    setFlowPhase(state);
  };

  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [generatingCount, setGeneratingCount] = useState(0);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [savedToAppSet, setSavedToAppSet] = useState<Set<number>>(new Set());
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerInitialIndex, setViewerInitialIndex] = useState(0);
  const currentHistoryIdRef = useRef<string | null>(null);
  const [setPromptOpen, setSetPromptOpen] = useState(false);
  const [setPromptText, setSetPromptText] = useState("");
  const [isRegeneratingAll, setIsRegeneratingAll] = useState(false);

  // Loading 动画
  const spinAnim = useRef(new Animated.Value(0)).current;
  const dot1Anim = useRef(new Animated.Value(0.3)).current;
  const dot2Anim = useRef(new Animated.Value(0.3)).current;
  const dot3Anim = useRef(new Animated.Value(0.3)).current;
  const scanAnim = useRef(new Animated.Value(0)).current;
  const [activeStep, setActiveStep] = useState(0);

  const cameraRef = useRef<CameraView>(null);

  useFocusEffect(
    useCallback(() => {
      if (flowState === "camera") setIsCameraActive(true);
      return () => setIsCameraActive(false);
    }, [flowState])
  );

  // Loading 动画
  useEffect(() => {
    if (flowState !== "generating") return;
    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, { toValue: 1, duration: 1800, useNativeDriver: true })
    );
    const dotLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(dot1Anim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.timing(dot2Anim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.timing(dot3Anim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.delay(400),
        Animated.parallel([
          Animated.timing(dot1Anim, { toValue: 0.3, duration: 200, useNativeDriver: true }),
          Animated.timing(dot2Anim, { toValue: 0.3, duration: 200, useNativeDriver: true }),
          Animated.timing(dot3Anim, { toValue: 0.3, duration: 200, useNativeDriver: true }),
        ]),
      ])
    );
    // 扫描线：0 = 顶部，1 = 底部，来回循环
    const scanLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanAnim, { toValue: 1, duration: 1600, useNativeDriver: true }),
        Animated.timing(scanAnim, { toValue: 0, duration: 1600, useNativeDriver: true }),
      ])
    );
    spinAnim.setValue(0);
    scanAnim.setValue(0);
    setActiveStep(0);
    spinLoop.start();
    dotLoop.start();
    scanLoop.start();
    // 每 1.8s 切换一个步骤
    const stepTimer = setInterval(() => {
      setActiveStep((s) => (s + 1) % AI_STEPS.length);
    }, 1800);
    return () => { spinLoop.stop(); dotLoop.stop(); scanLoop.stop(); clearInterval(stepTimer); };
  }, [flowState]);

  const spinInterpolate = spinAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  const startMutation = trpc.ai.startGeneration.useMutation({
    onSuccess: (data: { taskId: string }) => { setTaskId(data.taskId); },
    onError: () => {
      setFlowState("confirm");
      Alert.alert("Submission Failed", "Please check your network connection and try again");
    },
  });

  const refineSetMutation = trpc.refine.set.useMutation({
    onSuccess: (data) => {
      setGeneratedImages(data.urls);
      setIsRegeneratingAll(false);
      setSetPromptText("");
      setSetPromptOpen(false);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: () => {
      setIsRegeneratingAll(false);
      Alert.alert("Regeneration Failed", "Please try again");
    },
  });

  const pollQuery = trpc.ai.getTaskStatus.useQuery(
    { taskId: taskId ?? "" },
    { enabled: !!taskId, refetchInterval: 3000, refetchIntervalInBackground: true }
  );

  useEffect(() => {
    if (!pollQuery.data) return;
    const { status, images } = pollQuery.data;
    const isBackground = flowState !== "generating" && flowState !== "results";

    if (images.length > generatingCount) {
      setGeneratingCount(images.length);
      setGeneratedImages([...images]);
      // 前台模式：第一张完成就跳结果页
      if (!isBackground && images.length >= 1 && flowState === "generating") {
        setFlowState("results");
        if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
      // 后台模式：更新全局进度
      if (isBackground && taskId) {
        updateBackgroundTaskProgress(taskId, images.length, false);
      }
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
      // 前台模式：跳结果页
      if (!isBackground && flowState !== "results") setFlowState("results");
      setTaskId(null);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // 后台模式：清除后台任务 + 发送本地通知
      if (isBackground) {
        setBackgroundTask(null);
        if (Platform.OS !== "web") {
          Notifications.scheduleNotificationAsync({
            content: {
              title: "Your photos are ready! 📸",
              body: `${images.length} AI-enhanced portraits have been generated.`,
              data: { type: "generation_complete" },
            },
            trigger: null, // 立即发送
          }).catch(() => {});
        }
      }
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
      if (isBackground) {
        setBackgroundTask(null);
      } else {
        if (images.length === 0) { setFlowState("confirm"); Alert.alert("AI Generation Failed", "Please try a different photo"); }
        else if (flowState !== "results") setFlowState("results");
      }
    }
  }, [pollQuery.data, generatingCount]);

  const toBase64DataUrl = async (uri: string): Promise<string> => {
    if (uri.startsWith("data:")) return uri;
    if (Platform.OS === "web") return uri;
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    return `data:image/jpeg;base64,${base64}`;
  };

  const startGeneration = async (uri: string) => {
    setFlowState("generating");
    setGeneratedImages([]);
    setGeneratingCount(0);
    setTaskId(null);
    setSavedToAppSet(new Set());
    const historyId = `${Date.now()}`;
    currentHistoryIdRef.current = historyId;
    try {
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const partialRecord: HistoryRecord = { id: historyId, originalUri: uri, generatedImages: [], createdAt: dateStr, isComplete: false };
      const existing = await AsyncStorage.getItem(HISTORY_STORAGE_KEY);
      const history: HistoryRecord[] = existing ? JSON.parse(existing) : [];
      history.unshift(partialRecord);
      await AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 50)));
    } catch (e) { console.error("Create partial history error:", e); }
    try {
      const imageUri = await toBase64DataUrl(uri);
      startMutation.mutate({ imageUri });
    } catch (e) {
      console.error("Failed to read image:", e);
      setFlowState("confirm");
      Alert.alert("Failed to Read Image", "Please try again");
    }
  };

  const handleCapture = async () => {
    if (isCapturing || !cameraRef.current) return;
    setIsCapturing(true);
    if (Platform.OS !== "web") await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85, base64: false, skipProcessing: false });
      if (photo?.uri) {
        setCapturedUri(photo.uri);
        setIsCameraActive(false);
        setFlowState("confirm");
      }
    } catch (e) {
      Alert.alert("Capture Failed", "Please try again");
    } finally {
      setIsCapturing(false);
    }
  };

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 0.85, base64: true });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const imageUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      setCapturedUri(asset.uri);
      setIsCameraActive(false);
      setFlowState("confirm");
      (asset as typeof asset & { _b64?: string })._b64 = imageUri;
    }
  };

  const handleRetake = () => {
    setCapturedUri(null);
    setGeneratedImages([]);
    setFlowState("camera");
    setTaskId(null);
    setSavedToAppSet(new Set());
    setIsCameraActive(true);
  };

  const handleConfirm = async () => {
    if (!capturedUri) return;
    if (Platform.OS !== "web") await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await startGeneration(capturedUri);
  };

  const handleOpenViewer = (index: number) => {
    setViewerInitialIndex(index);
    setViewerVisible(true);
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleSaveToSystem = async (uri: string, index: number) => {
    try {
      if (!mediaPermission?.granted) {
        const { granted } = await requestMediaPermission();
        if (!granted) { Alert.alert("Photos Access Required", "Please allow AICam to access your photos in Settings"); return; }
      }
      let localUri = uri;
      if (uri.startsWith("http")) {
        const dl = await FileSystem.downloadAsync(uri, FileSystem.cacheDirectory + `aicam_${Date.now()}_${index}.jpg`);
        localUri = dl.uri;
      }
      await mlSaveToLibrary(localUri);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("Saved", `Photo ${index + 1} saved to Photos ✓`);
    } catch (e) { Alert.alert("Save Failed", "Please try again"); }
  };

  const handleSaveAll = async () => {
    if (generatedImages.length === 0) return;
    try {
      if (!mediaPermission?.granted) {
        const { granted } = await requestMediaPermission();
        if (!granted) { Alert.alert("Photos Access Required", "Please allow AICam to access your photos in Settings"); return; }
      }
      let saved = 0;
      for (let i = 0; i < generatedImages.length; i++) {
        let localUri = generatedImages[i];
        if (localUri.startsWith("http")) {
          const dl = await FileSystem.downloadAsync(localUri, FileSystem.cacheDirectory + `aicam_all_${Date.now()}_${i}.jpg`);
          localUri = dl.uri;
        }
        await mlSaveToLibrary(localUri);
        saved++;
      }
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("All Saved", `${saved} photos saved to your Photos library ✓`);
    } catch (e) { Alert.alert("Save Failed", "Please try again"); }
  };

  // ── 权限页 ──
  if (!permission) return <View style={[s.fill, { backgroundColor: C.body }]} />;

  if (!permission.granted) {
    return (
      <View style={[s.fill, s.center, { backgroundColor: C.body }]}>
        <View style={permStyles.iconWrap}>
          <Text style={{ fontSize: 40 }}>📷</Text>
        </View>
        <Text style={permStyles.title}>Camera Access Required</Text>
        <Text style={permStyles.sub}>AICam needs access to your camera to take photos</Text>
        <TouchableOpacity onPress={requestPermission} style={permStyles.btn} activeOpacity={0.8}>
          <Text style={permStyles.btnText}>Allow Camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── 照片确认页 ──
  if (flowState === "confirm" && capturedUri) {
    return (
      <View style={[s.fill, { backgroundColor: C.body }]}>
        {/* 顶部机身 */}
        <View style={confirmStyles.topBar}>
          <TouchableOpacity onPress={handleRetake} style={confirmStyles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={confirmStyles.backBtnText}>←</Text>
          </TouchableOpacity>
          <Text style={confirmStyles.topTitle}>Confirm Photo</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* 取景框（预览图） */}
        <View style={confirmStyles.viewfinder}>
          <Image source={{ uri: capturedUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          {/* 网格线 */}
          <View style={s.gridOverlay} pointerEvents="none">
            <View style={s.gridH1} /><View style={s.gridH2} />
            <View style={s.gridV1} /><View style={s.gridV2} />
          </View>
          {/* 时间戳 */}
          <View style={confirmStyles.timestampWrap}>
            <Text style={confirmStyles.timestampText}>{timestamp}</Text>
          </View>
        </View>

        {/* 底部控制区 */}
        <View style={confirmStyles.bottomArea}>
          <Text style={confirmStyles.hintText}>Use this photo?</Text>
          <View style={confirmStyles.btnRow}>
            {/* 重拍 */}
            <TouchableOpacity onPress={handleRetake} style={confirmStyles.retakeBtn} activeOpacity={0.8}>
              <Text style={confirmStyles.retakeBtnText}>Retake</Text>
            </TouchableOpacity>
            {/* 确认优化 */}
            <TouchableOpacity onPress={handleConfirm} style={confirmStyles.confirmBtn} activeOpacity={0.8}>
              <Text style={confirmStyles.confirmBtnText}>Enhance Pose & Expression</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // ── Loading 页 ──
  if (flowState === "generating") {
    const scanTranslate = scanAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, SCREEN_HEIGHT * 0.55],
    });
    return (
      <View style={[s.fill, { backgroundColor: C.black }]}>
        {/* 全屏原图 */}
        {capturedUri && (
          <Image
            source={{ uri: capturedUri }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
        )}

        {/* 模糊遮罩 */}
        <BlurView
          intensity={55}
          tint="dark"
          style={StyleSheet.absoluteFill}
          experimentalBlurMethod="dimezisBlurView"
        />
        {/* 额外暗色半透明覆盖，增强可读性 */}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.35)" }]} />

        {/* 扫描线 */}
        <Animated.View
          pointerEvents="none"
          style={[
            loadingStyles.scanLine,
            { transform: [{ translateY: scanTranslate }] },
          ]}
        />

        {/* 顶部标题 */}
        <View style={loadingStyles.topOverlay}>
          <View style={loadingStyles.statusDot} />
          <Text style={loadingStyles.topTitle}>AI Enhancing…</Text>
          <Text style={loadingStyles.topCount}>{generatingCount}/4</Text>
          {/* 关闭按钮：转为后台任务并返回相机 */}
          <TouchableOpacity
            onPress={() => {
              // 将当前任务注册为后台任务
              if (taskId && currentHistoryIdRef.current) {
                setBackgroundTask({
                  taskId,
                  historyId: currentHistoryIdRef.current,
                  capturedUri: capturedUri ?? "",
                  generatedCount: generatingCount,
                  isDone: false,
                });
              }
              // 返回相机界面
              setFlowState("camera");
              setIsCameraActive(true);
            }}
            style={loadingStyles.dismissBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Text style={loadingStyles.dismissBtnText}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* 底部卡片：AI 步骤列表 */}
        <View style={loadingStyles.bottomCard}>
          {/* 当前步骤（大字） */}
          <View style={loadingStyles.activeStepRow}>
            <View style={loadingStyles.activeStepIconWrap}>{AI_STEPS[activeStep].icon}</View>
            <Text style={loadingStyles.activeStepLabel}>{AI_STEPS[activeStep].label}</Text>
            <View style={loadingStyles.dotRow}>
              {[dot1Anim, dot2Anim, dot3Anim].map((anim, i) => (
                <Animated.View key={i} style={[loadingStyles.dot, { opacity: anim }]} />
              ))}
            </View>
          </View>

          {/* 所有步骤列表 */}
          <View style={loadingStyles.stepList}>
            {AI_STEPS.map((step, i) => (
              <View key={i} style={loadingStyles.stepRow}>
                <View style={[loadingStyles.stepDot, i <= activeStep && loadingStyles.stepDotDone]} />
                <Text style={[
                  loadingStyles.stepText,
                  i === activeStep && loadingStyles.stepTextActive,
                  i < activeStep && loadingStyles.stepTextDone,
                ]}>
                  {step.label}
                </Text>
                {i < activeStep && <Text style={loadingStyles.checkMark}>✓</Text>}
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  }

  // ── 结果页 ──
  if (flowState === "results" && capturedUri) {
    return (
      <View style={[s.fill, { backgroundColor: C.body }]}>
        {/* 顶部导航 */}
        <View style={resultStyles.topBar}>
          <TouchableOpacity onPress={handleRetake} style={resultStyles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={resultStyles.backBtnText}>←</Text>
          </TouchableOpacity>
          <Text style={resultStyles.topTitle}>AI Enhanced Results</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={resultStyles.scroll}>
          {/* 原图 */}
          <Text style={resultStyles.sectionLabel}>Original Photo</Text>
          <View style={resultStyles.originalWrap}>
            <Image source={{ uri: capturedUri }} style={resultStyles.originalImage} resizeMode="cover" />
            <View style={resultStyles.originalGrid} pointerEvents="none">
              <View style={s.gridH1} /><View style={s.gridH2} />
              <View style={s.gridV1} /><View style={s.gridV2} />
            </View>
            <View style={resultStyles.originalTimestamp}>
              <Text style={resultStyles.originalTimestampText}>{timestamp}</Text>
            </View>
          </View>

          {/* 分隔 */}
          <View style={resultStyles.divider}>
            <View style={resultStyles.dividerLine} />
            <Text style={resultStyles.dividerText}>AI Enhanced</Text>
            <View style={resultStyles.dividerLine} />
          </View>

          {/* 生成图网格 */}
          <Text style={resultStyles.tapHint}>Tap to enlarge</Text>
          <View style={resultStyles.grid}>
            {isRegeneratingAll
              ? [0, 1, 2, 3].map((i) => (
                  <View key={`regen-${i}`} style={[resultStyles.gridItem, resultStyles.placeholder]}>
                    <ActivityIndicator size="small" color={C.accent} />
                    <Text style={resultStyles.placeholderText}>Regenerating…</Text>
                  </View>
                ))
              : (
                <>
                  {generatedImages.map((uri: string, index: number) => (
                    <GeneratedImageCard
                      key={`done-${index}`}
                      uri={uri}
                      index={index}
                      onPress={() => handleOpenViewer(index)}
                      savedToApp={savedToAppSet.has(index)}
                    />
                  ))}
                  {generatedImages.length < 4 &&
                    [0, 1, 2, 3].slice(generatedImages.length).map((_, i) => (
                      <View key={`ph-${i}`} style={[resultStyles.gridItem, resultStyles.placeholder]}>
                        <ActivityIndicator size="small" color={C.accent} />
                        <Text style={resultStyles.placeholderText}>Generating…</Text>
                      </View>
                    ))}
                </>
              )}
          </View>

          {/* 底部操作 */}
          <View style={resultStyles.actions}>
            {generatedImages.length > 0 && (
              <TouchableOpacity onPress={handleSaveAll} style={resultStyles.saveAllBtn} activeOpacity={0.8}>
                <Text style={resultStyles.saveAllBtnText}>↓  Save All to Photos</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={handleRetake} style={resultStyles.retakeBtn} activeOpacity={0.8}>
              <Text style={resultStyles.retakeBtnText}>New Photo</Text>
            </TouchableOpacity>

            {/* Regenerate All with prompt */}
            <TouchableOpacity
              style={resultStyles.regenBtn}
              onPress={() => setSetPromptOpen((v) => !v)}
              activeOpacity={0.8}
            >
              <Text style={resultStyles.regenBtnText}>✦  Regenerate All</Text>
            </TouchableOpacity>
            {setPromptOpen && (
              <View style={resultStyles.setPromptRow}>
                <TextInput
                  style={resultStyles.setPromptInput}
                  placeholder="Describe the style you want for all 4 images…"
                  placeholderTextColor={C.textMuted}
                  value={setPromptText}
                  onChangeText={setSetPromptText}
                  multiline={false}
                  returnKeyType="done"
                  editable={!isRegeneratingAll}
                  onSubmitEditing={() => {
                    if (!setPromptText.trim() || isRegeneratingAll) return;
                    setIsRegeneratingAll(true);
                    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    refineSetMutation.mutate({ imageUri: capturedUri ?? "", userPrompt: setPromptText.trim() });
                  }}
                />
                <TouchableOpacity
                  style={[resultStyles.setPromptSendBtn, (!setPromptText.trim() || isRegeneratingAll) && { opacity: 0.4 }]}
                  disabled={!setPromptText.trim() || isRegeneratingAll}
                  onPress={() => {
                    if (!setPromptText.trim() || isRegeneratingAll) return;
                    setIsRegeneratingAll(true);
                    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    refineSetMutation.mutate({ imageUri: capturedUri ?? "", userPrompt: setPromptText.trim() });
                  }}
                  activeOpacity={0.8}
                >
                  {isRegeneratingAll
                    ? <ActivityIndicator size="small" color={C.white} />
                    : <Text style={resultStyles.setPromptSendText}>→</Text>}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>

        {/* 全屏查看器 */}
        {viewerVisible && (
          <ImageViewer
            images={generatedImages}
            initialIndex={viewerInitialIndex}
            onClose={() => setViewerVisible(false)}
            onSaveToSystem={handleSaveToSystem}
            originalUri={capturedUri ?? ""}
            onRefined={(newUri, idx) => {
              const updated = [...generatedImages];
              updated[idx] = newUri;
              setGeneratedImages(updated);
            }}
          />
        )}
      </View>
    );
  }

  // ── 相机页 ──
  const safeTop = Platform.OS === "web" ? 16 : 52;

  return (
    <View style={[s.fill, { backgroundColor: C.body }]}>
      {/* ── 顶部机身区 ── */}
      <View style={[cameraStyles.topBody, { paddingTop: safeTop }]}>
        {/* 状态指示灯 */}
        <View style={cameraStyles.statusRow}>
          <View style={cameraStyles.statusPill}>
            <View style={cameraStyles.statusLed} />
          </View>
        </View>

        {/* 顶部控件行：用户头像 + 散热格栅 + 相册旋钮 */}
        <View style={cameraStyles.topControlRow}>
          {/* 左侧：用户头像/登录入口 */}
          <TouchableOpacity
            onPress={() => isAuthenticated ? setGalleryVisible(true) : startOAuthLogin()}
            activeOpacity={0.8}
            style={cameraStyles.userAvatarBtn}
          >
            {isAuthenticated && user ? (
              <View style={cameraStyles.userAvatarInner}>
                <Text style={cameraStyles.userAvatarInitial}>
                  {(user.name ?? user.email ?? "?").charAt(0).toUpperCase()}
                </Text>
              </View>
            ) : (
              <View style={cameraStyles.userAvatarInner}>
                <Text style={cameraStyles.userAvatarIcon}>👤</Text>
              </View>
            )}
            {!isAuthenticated && (
              <View style={cameraStyles.userLoginDot} />
            )}
          </TouchableOpacity>

          {/* 中央散热格栅 */}
          <RidgeBlock width={SCREEN_WIDTH * 0.45} height={40} />

          {/* 右侧相册旋钮 */}
          <TouchableOpacity
            onPress={() => setGalleryVisible(true)}
            activeOpacity={0.8}
            style={cameraStyles.albumKnob}
          >
            <View style={cameraStyles.albumKnobInner}>
              <Text style={cameraStyles.albumKnobIcon}>⊞</Text>
            </View>
            {/* 后台生成中角标 */}
            {isGeneratingInBackground && (
              <View style={cameraStyles.albumBadge}>
                <ActivityIndicator size="small" color={C.white} style={{ transform: [{ scale: 0.55 }] }} />
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ── 取景框 ── */}
      <View style={cameraStyles.viewfinderWrap}>
        {isCameraActive ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            mode="picture"
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: C.viewfinder }]} />
        )}
        {/* 网格线 */}
        <View style={s.gridOverlay} pointerEvents="none">
          <View style={s.gridH1} /><View style={s.gridH2} />
          <View style={s.gridV1} /><View style={s.gridV2} />
        </View>
        {/* 时间戳 */}
        <View style={cameraStyles.timestampWrap}>
          <Text style={cameraStyles.timestampText}>{timestamp}</Text>
        </View>

      </View>

      {/* ── 底部控制区 ── */}
      <View style={cameraStyles.bottomBody}>
        {/* 控件行：相册方块 + 大快门 + 滚轮 */}
        <View style={cameraStyles.bottomControlRow}>
          {/* 左侧：选择照片上传 */}
          <TouchableOpacity onPress={handlePickImage} style={cameraStyles.sideBtn} activeOpacity={0.8}>
            <Text style={cameraStyles.sideBtnIcon}>🖼</Text>
            <Text style={cameraStyles.sideBtnLabel}>Album</Text>
          </TouchableOpacity>

          {/* 中央大快门 */}
          <TouchableOpacity
            onPress={handleCapture}
            disabled={isCapturing}
            activeOpacity={0.85}
            style={[cameraStyles.shutterOuter, isCapturing && { opacity: 0.7 }]}
          >
            <View style={cameraStyles.shutterMiddle}>
              <View style={cameraStyles.shutterInner}>
                {/* 十字准心 */}
                <View style={cameraStyles.crossH} />
                <View style={cameraStyles.crossV} />
              </View>
            </View>
          </TouchableOpacity>

          {/* 右侧：翻转摄像头 */}
          <TouchableOpacity
            onPress={() => setFacing((f) => (f === "back" ? "front" : "back"))}
            style={cameraStyles.sideBtn}
            activeOpacity={0.8}
          >
            <Text style={cameraStyles.sideBtnIcon}>↺</Text>
            <Text style={cameraStyles.sideBtnLabel}>Flip</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 相册 Modal */}
      <Modal visible={galleryVisible} animationType="slide" presentationStyle="pageSheet">
        <GalleryScreen onClose={() => setGalleryVisible(false)} />
      </Modal>
    </View>
  );
}

// ── 共用样式 ──
const s = StyleSheet.create({
  fill: { flex: 1 },
  center: { justifyContent: "center", alignItems: "center" },
  gridOverlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  gridH1: { position: "absolute", top: "33%", left: 0, right: 0, height: 0.5, backgroundColor: C.gridLine },
  gridH2: { position: "absolute", top: "66%", left: 0, right: 0, height: 0.5, backgroundColor: C.gridLine },
  gridV1: { position: "absolute", left: "33%", top: 0, bottom: 0, width: 0.5, backgroundColor: C.gridLine },
  gridV2: { position: "absolute", left: "66%", top: 0, bottom: 0, width: 0.5, backgroundColor: C.gridLine },
});

// ── 权限页样式 ──
const permStyles = StyleSheet.create({
  iconWrap: { width: 88, height: 88, borderRadius: 22, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", marginBottom: 20, shadowColor: C.black, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 6 },
  title: { fontSize: 20, fontWeight: "700", color: C.text, marginBottom: 8 },
  sub: { fontSize: 14, color: C.textMuted, textAlign: "center", paddingHorizontal: 40, lineHeight: 22, marginBottom: 32 },
  btn: { backgroundColor: C.accent, paddingHorizontal: 36, paddingVertical: 14, borderRadius: 28, shadowColor: C.black, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 5 },
  btnText: { fontSize: 15, color: C.white, fontWeight: "700" },
});

// ── 相机页样式 ──
const cameraStyles = StyleSheet.create({
  topBody: { backgroundColor: C.body, paddingHorizontal: 16, paddingBottom: 12 },
  statusRow: { alignItems: "center", marginBottom: 10 },
  statusPill: { width: 80, height: 24, borderRadius: 12, backgroundColor: C.lens, justifyContent: "center", alignItems: "center" },
  statusLed: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#4ADE80" },
  topControlRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  leftBtns: { gap: 8 },
  viewfinderWrap: { flex: 1, marginHorizontal: 14, borderRadius: 4, backgroundColor: C.viewfinder, overflow: "hidden", position: "relative" },
  timestampWrap: { position: "absolute", bottom: 12, right: 14 },
  timestampText: { fontSize: 13, color: "#FF8C00", fontFamily: Platform.OS === "ios" ? "Courier New" : "monospace", fontWeight: "700", letterSpacing: 1 },
  galleryBtn: { position: "absolute", top: 14, right: 14, width: 40, height: 40, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" },
  galleryBtnText: { fontSize: 20 },
  bottomBody: { backgroundColor: C.body, paddingHorizontal: 20, paddingTop: 16, paddingBottom: Platform.OS === "web" ? 24 : 40 },
  bottomControlRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  bottomLeft: { gap: 10, alignItems: "center" },
  albumBtn: { width: 56, height: 56, borderRadius: 12, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", shadowColor: C.black, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 5, elevation: 4, borderWidth: 1, borderColor: C.border },
  albumBtnIcon: { fontSize: 24 },
  flipBtn: { width: 44, height: 44, borderRadius: 10, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", shadowColor: C.black, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 3, borderWidth: 1, borderColor: C.border },
  flipBtnIcon: { fontSize: 22, color: C.text },
  // 大快门按钮
  shutterOuter: { width: 88, height: 88, borderRadius: 44, backgroundColor: C.knob, justifyContent: "center", alignItems: "center", shadowColor: C.black, shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 10 },
  shutterMiddle: { width: 74, height: 74, borderRadius: 37, backgroundColor: C.bodyDark, justifyContent: "center", alignItems: "center" },
  shutterInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", position: "relative" },
  crossH: { position: "absolute", width: 24, height: 3, borderRadius: 1.5, backgroundColor: C.accent },
  crossV: { position: "absolute", width: 3, height: 24, borderRadius: 1.5, backgroundColor: C.accent },
  // 右侧滚轮
  scrollWheel: { width: 36, height: 88, borderRadius: 10, backgroundColor: C.bodyDark, justifyContent: "space-evenly", alignItems: "center", paddingVertical: 6, shadowColor: C.black, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 5 },
  scrollWheelRidge: { width: 28, height: 5, borderRadius: 2.5, backgroundColor: C.knob },
  // 相册旋钮（右上角）
  albumKnob: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.knob, justifyContent: "center", alignItems: "center", shadowColor: C.black, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 6, elevation: 8 },
  albumKnobInner: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.bodyDark, justifyContent: "center", alignItems: "center" },
  albumKnobIcon: { fontSize: 22, color: C.text },
  albumBadge: { position: "absolute", top: 2, right: 2, width: 18, height: 18, borderRadius: 9, backgroundColor: C.accent, justifyContent: "center", alignItems: "center" },
  // 左右侧功能键
  sideBtn: { width: 64, height: 64, borderRadius: 14, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", gap: 4, shadowColor: C.black, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.2, shadowRadius: 5, elevation: 4, borderWidth: 1, borderColor: C.border },
  sideBtnIcon: { fontSize: 22 },
  sideBtnLabel: { fontSize: 10, color: C.textMuted, fontWeight: "600", letterSpacing: 0.3 },
  // 用户头像按钮
  userAvatarBtn: { width: 44, height: 44, borderRadius: 22, position: "relative", justifyContent: "center", alignItems: "center" },
  userAvatarInner: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.knob, justifyContent: "center", alignItems: "center", shadowColor: C.black, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 6, borderWidth: 2, borderColor: C.bodyDark },
  userAvatarInitial: { fontSize: 17, color: C.textLight, fontWeight: "700" },
  userAvatarIcon: { fontSize: 20 },
  userLoginDot: { position: "absolute", top: 0, right: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: C.accent, borderWidth: 2, borderColor: C.body },
});

// ── 确认页样式 ──
const confirmStyles = StyleSheet.create({
  topBar: { backgroundColor: C.body, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: Platform.OS === "web" ? 16 : 52, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  backBtn: { width: 40, height: 40, borderRadius: 10, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: C.border },
  backBtnText: { fontSize: 20, color: C.text },
  topTitle: { fontSize: 16, fontWeight: "700", color: C.text, letterSpacing: 0.5 },
  viewfinder: { flex: 1, backgroundColor: C.viewfinder, overflow: "hidden", position: "relative" },
  timestampWrap: { position: "absolute", bottom: 12, right: 14 },
  timestampText: { fontSize: 13, color: "#FF8C00", fontFamily: Platform.OS === "ios" ? "Courier New" : "monospace", fontWeight: "700", letterSpacing: 1 },
  bottomArea: { backgroundColor: C.body, paddingHorizontal: 20, paddingTop: 20, paddingBottom: Platform.OS === "web" ? 32 : 48 },
  hintText: { fontSize: 14, color: C.textMuted, textAlign: "center", marginBottom: 16, letterSpacing: 0.3 },
  btnRow: { flexDirection: "row", gap: 12 },
  retakeBtn: { flex: 1, height: 52, borderRadius: 14, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", borderWidth: 1.5, borderColor: C.border, shadowColor: C.black, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 4, elevation: 3 },
  retakeBtnText: { fontSize: 15, color: C.text, fontWeight: "600" },
  confirmBtn: { flex: 2, height: 52, borderRadius: 14, backgroundColor: C.accent, justifyContent: "center", alignItems: "center", shadowColor: C.accent, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 6 },
  confirmBtnText: { fontSize: 15, color: C.white, fontWeight: "700", letterSpacing: 0.3 },
});

// ── Loading 页样式 ──
const loadingStyles = StyleSheet.create({
  // 扫描线
  scanLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: C.accent,
    opacity: 0.75,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  // 顶部标题区
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "web" ? 20 : 56,
    paddingBottom: 16,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent },
  topTitle: { fontSize: 15, fontWeight: "700", color: C.white, letterSpacing: 0.5 },
  topCount: { fontSize: 13, color: "rgba(255,255,255,0.7)", fontWeight: "600" },
  // 底部卡片
  bottomCard: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(20,18,16,0.82)",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: Platform.OS === "web" ? 28 : 44,
    gap: 16,
  },
  // 当前步骤大字行
  activeStepRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  activeStepIconWrap: { width: 28, height: 28, justifyContent: "center", alignItems: "center" },
  activeStepLabel: { flex: 1, fontSize: 15, fontWeight: "700", color: C.white, letterSpacing: 0.2 },
  dotRow: { flexDirection: "row", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.accent },
  // 步骤列表
  stepList: { gap: 10 },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.2)", flexShrink: 0 },
  stepDotDone: { backgroundColor: C.accent },
  stepText: { flex: 1, fontSize: 13, color: "rgba(255,255,255,0.45)", letterSpacing: 0.1 },
  stepTextActive: { color: C.white, fontWeight: "600" },
  stepTextDone: { color: "rgba(255,255,255,0.65)" },
  checkMark: { fontSize: 12, color: C.accent, fontWeight: "700" },
  // 不再使用但保留以防 TS 报错
  topBar: { backgroundColor: C.body, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: Platform.OS === "web" ? 16 : 52, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  loadingTitle: { fontSize: 16, fontWeight: "700", color: C.text, textAlign: "center", letterSpacing: 0.3 },
  loadingSub: { fontSize: 13, color: C.textMuted, textAlign: "center" },
  bottomHint: { paddingHorizontal: 24, paddingBottom: Platform.OS === "web" ? 32 : 48, alignItems: "center" },
  bottomHintText: { fontSize: 12, color: C.textMuted, letterSpacing: 0.3 },
  dismissBtn: { position: "absolute", top: 0, right: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.15)", justifyContent: "center", alignItems: "center" },
  dismissBtnText: { fontSize: 14, color: C.white, fontWeight: "700" },
});

// ── 结果页样式 ──
const resultStyles = StyleSheet.create({
  topBar: { backgroundColor: C.body, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: Platform.OS === "web" ? 16 : 52, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  backBtn: { width: 40, height: 40, borderRadius: 10, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: C.border },
  backBtnText: { fontSize: 20, color: C.text },
  topTitle: { fontSize: 16, fontWeight: "700", color: C.text, letterSpacing: 0.5 },
  scroll: { paddingBottom: 40 },
  sectionLabel: { fontSize: 12, color: C.textMuted, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  originalWrap: { marginHorizontal: 16, borderRadius: 12, overflow: "hidden", aspectRatio: 3 / 4, position: "relative", backgroundColor: C.viewfinder },
  originalImage: { width: "100%", height: "100%" },
  originalGrid: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  originalTimestamp: { position: "absolute", bottom: 10, right: 12 },
  originalTimestampText: { fontSize: 12, color: "#FF8C00", fontFamily: Platform.OS === "ios" ? "Courier New" : "monospace", fontWeight: "700" },
  divider: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 20, gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: C.border },
  dividerText: { fontSize: 12, color: C.textMuted, fontWeight: "700", letterSpacing: 1 },
  tapHint: { fontSize: 12, color: C.textMuted, textAlign: "center", marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12, gap: 8 },
  gridItem: { width: (SCREEN_WIDTH - 32 - 8) / 2, aspectRatio: 3 / 4, borderRadius: 10, overflow: "hidden", backgroundColor: C.surface, position: "relative" },
  gridImage: { width: "100%", height: "100%" },
  indexBadge: { position: "absolute", top: 8, left: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" },
  indexText: { fontSize: 11, color: C.white, fontWeight: "700" },
  savedBadge: { position: "absolute", bottom: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: C.accent, justifyContent: "center", alignItems: "center" },
  savedBadgeText: { fontSize: 11, color: C.white, fontWeight: "700" },
  placeholder: { justifyContent: "center", alignItems: "center", gap: 6 },
  placeholderText: { fontSize: 11, color: C.textMuted },
  actions: { paddingHorizontal: 16, paddingTop: 24, gap: 12 },
  saveAllBtn: { height: 52, borderRadius: 14, backgroundColor: C.accent, justifyContent: "center", alignItems: "center", shadowColor: C.accent, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 8, elevation: 6 },
  saveAllBtnText: { fontSize: 15, color: C.white, fontWeight: "700", letterSpacing: 0.3 },
  retakeBtn: { height: 48, borderRadius: 14, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", borderWidth: 1.5, borderColor: C.border },
  retakeBtnText: { fontSize: 14, color: C.text, fontWeight: "600" },
  regenBtn: { height: 44, borderRadius: 14, backgroundColor: "transparent", justifyContent: "center", alignItems: "center", borderWidth: 1.5, borderColor: C.accent },
  regenBtnText: { fontSize: 13, color: C.accent, fontWeight: "700", letterSpacing: 0.3 },
  setPromptRow: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.surface, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4, borderWidth: 1, borderColor: C.border },
  setPromptInput: { flex: 1, color: C.text, fontSize: 14, paddingVertical: 10 },
  setPromptSendBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.accent, justifyContent: "center", alignItems: "center" },
  setPromptSendText: { fontSize: 16, color: C.white, fontWeight: "700" },
});
