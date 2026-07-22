import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  FlatList,
  Image,
  Modal,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  Animated,
} from "react-native";
import { useState, useCallback, useRef, useEffect } from "react";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ScreenContainer } from "@/components/screen-container";
import { IconSymbol } from "@/components/ui/icon-symbol";
import {
  Y2K_PANELHEADER,
  Y2K_DIVIDER,
  Y2K_PHOTOFRAME,
  Y2K_BADGESAVED,
} from "@/constants/y2k-assets";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

const Y2K = {
  cream: "#F5F0E8",
  warmBeige: "#EDE5D8",
  candyPink: "#FF6B9D",
  deepBrown: "#3D2B1F",
  warmGray: "#8B7355",
  metalSilver: "#C8B89A",
};

export interface HistoryRecord {
  id: string;
  originalUri: string;
  generatedImages: string[];
  createdAt: string;
  isComplete?: boolean;
}

export const HISTORY_STORAGE_KEY = "aicam_history_v2";

// ── 对比查看弹窗 ──
function CompareModal({ record, onClose }: { record: HistoryRecord; onClose: () => void }) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, []);

  const handleClose = () => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 160, useNativeDriver: true }).start(onClose);
  };

  if (viewerIndex !== null) {
    const imgs = record.generatedImages;
    return (
      <View style={styles.fullscreenViewer}>
        <View style={styles.viewerTopBar}>
          <Text style={styles.viewerCounter}>{viewerIndex + 1} / {imgs.length}</Text>
          <TouchableOpacity onPress={() => setViewerIndex(null)} style={styles.viewerCloseBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={styles.viewerCloseBtnText}>✕</Text>
          </TouchableOpacity>
        </View>
        <FlatList
          data={imgs}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={viewerIndex}
          getItemLayout={(_, i) => ({ length: SCREEN_WIDTH, offset: SCREEN_WIDTH * i, index: i })}
          onMomentumScrollEnd={(e) => setViewerIndex(Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH))}
          keyExtractor={(_, i) => `fv-${i}`}
          renderItem={({ item }) => (
            <View style={styles.viewerImageWrap}>
              <Image source={{ uri: item }} style={styles.viewerImage} resizeMode="contain" />
            </View>
          )}
        />
      </View>
    );
  }

  return (
    <Animated.View style={[styles.compareOverlay, { opacity: fadeAnim }]}>
      <View style={[styles.compareTopBar, { paddingTop: Platform.OS === "web" ? 16 : 56 }]}>
        <Image source={Y2K_PANELHEADER} style={styles.compareHeaderBg} resizeMode="cover" />
        <View style={styles.compareHeaderContent}>
          <TouchableOpacity onPress={handleClose} style={styles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <IconSymbol name="arrow.left" size={18} color={Y2K.deepBrown} />
          </TouchableOpacity>
          <Text style={styles.compareTitle}>对比查看</Text>
          <View style={{ width: 36 }} />
        </View>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.compareScroll}>
        <Text style={styles.compareDate}>{record.createdAt}</Text>
        <Text style={styles.sectionLabel}>原始照片</Text>
        <View style={styles.originalWrap}>
          <Image source={{ uri: record.originalUri }} style={styles.originalImg} resizeMode="cover" />
          <Image source={Y2K_PHOTOFRAME} style={styles.originalFrame} resizeMode="stretch" />
        </View>
        <Image source={Y2K_DIVIDER} style={styles.dividerImg} resizeMode="contain" />
        <View style={styles.aiHeader}>
          <View style={styles.aiLine} />
          <Text style={styles.aiLabel}>✦ AI 优化姿势 & 表情</Text>
          <View style={styles.aiLine} />
        </View>
        <Text style={styles.tapHint}>点击图片可全屏查看</Text>
        <View style={styles.generatedGrid}>
          {record.generatedImages.map((uri, i) => (
            <TouchableOpacity key={i} onPress={() => setViewerIndex(i)} activeOpacity={0.85} style={styles.gridItem}>
              <Image source={{ uri }} style={styles.gridImg} resizeMode="cover" />
              <View style={styles.indexBadge}><Text style={styles.indexText}>{i + 1}</Text></View>
              <Image source={Y2K_BADGESAVED} style={styles.gridBadge} resizeMode="contain" />
            </TouchableOpacity>
          ))}
          {record.generatedImages.length < 4 && Array.from({ length: 4 - record.generatedImages.length }).map((_, i) => (
            <View key={`ph-${i}`} style={[styles.gridItem, styles.placeholderItem]}>
              <ActivityIndicator size="small" color={Y2K.candyPink} />
            </View>
          ))}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

// ── 相册主页 ──
export default function GalleryScreen() {
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState<HistoryRecord | null>(null);

  const loadHistory = async () => {
    try {
      const raw = await AsyncStorage.getItem(HISTORY_STORAGE_KEY);
      setRecords(raw ? JSON.parse(raw) : []);
    } catch (e) {
      console.error("Load history error:", e);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { loadHistory(); }, []));

  const handleDelete = (id: string) => {
    Alert.alert("删除记录", "确定要删除这条记录吗？", [
      { text: "取消", style: "cancel" },
      { text: "删除", style: "destructive", onPress: async () => {
        const updated = records.filter((r) => r.id !== id);
        setRecords(updated);
        await AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      }},
    ]);
  };

  if (loading) {
    return (
      <ScreenContainer containerClassName="bg-background">
        <View style={styles.emptyWrap}><ActivityIndicator size="large" color={Y2K.candyPink} /></View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer containerClassName="bg-background">
      <View style={[styles.topBar, { paddingTop: Platform.OS === "web" ? 16 : 0 }]}>
        <Image source={Y2K_PANELHEADER} style={styles.topBannerImg} resizeMode="cover" />
        <View style={styles.topBarOverlay}>
          <Text style={styles.topBarTitle}>✦ 我的相册</Text>
          <Text style={styles.topBarSub}>{records.length} 条记录</Text>
        </View>
      </View>

      {records.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyEmoji}>📷</Text>
          <Text style={styles.emptyTitle}>还没有拍摄记录</Text>
          <Text style={styles.emptySub}>拍摄并生成优化照片后，会自动保存到这里</Text>
        </View>
      ) : (
        <FlatList
          data={records}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity onPress={() => setSelectedRecord(item)} activeOpacity={0.88} style={[styles.card, !item.isComplete && styles.cardInProgress]}>
              <View style={styles.cardThumbWrap}>
                <Image source={{ uri: item.originalUri }} style={styles.cardThumb} resizeMode="cover" />
                <Image source={Y2K_PHOTOFRAME} style={styles.cardThumbFrame} resizeMode="stretch" />
                {!item.isComplete && (
                  <View style={styles.cardInProgressBadge}>
                    <ActivityIndicator size="small" color="#fff" />
                  </View>
                )}
              </View>
              <View style={styles.cardRight}>
                <View style={styles.cardDateRow}>
                  <Text style={styles.cardDate}>{item.createdAt}</Text>
                  {!item.isComplete && (
                    <View style={styles.generatingTag}>
                      <Text style={styles.generatingTagText}>生成中</Text>
                    </View>
                  )}
                </View>
                <View style={styles.cardPreviewRow}>
                  {item.generatedImages.slice(0, 4).map((uri, i) => (
                    <Image key={i} source={{ uri }} style={styles.cardPreviewImg} resizeMode="cover" />
                  ))}
                  {item.generatedImages.length < 4 && Array.from({ length: 4 - item.generatedImages.length }).map((_, i) => (
                    <View key={`ph-${i}`} style={[styles.cardPreviewImg, styles.cardPreviewPlaceholder]}>
                      <ActivityIndicator size="small" color={Y2K.candyPink} />
                    </View>
                  ))}
                </View>
                <Text style={styles.cardHint}>{item.isComplete ? '点击查看对比 →' : `已生成 ${item.generatedImages.length}/4 张`}</Text>
              </View>
              <TouchableOpacity onPress={() => handleDelete(item.id)} style={styles.deleteBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={styles.deleteBtnText}>✕</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          )}
        />
      )}

      {selectedRecord && (
        <Modal visible transparent animationType="none" statusBarTranslucent>
          <CompareModal record={selectedRecord} onClose={() => setSelectedRecord(null)} />
        </Modal>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: { position: "relative", height: 72, overflow: "hidden" },
  topBannerImg: { position: "absolute", width: "100%", height: "100%" },
  topBarOverlay: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 12 },
  topBarTitle: { fontSize: 18, fontWeight: "700", color: Y2K.deepBrown, letterSpacing: 1 },
  topBarSub: { fontSize: 12, color: Y2K.warmGray },
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 40 },
  emptyEmoji: { fontSize: 56 },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: Y2K.deepBrown },
  emptySub: { fontSize: 13, color: Y2K.warmGray, textAlign: "center", lineHeight: 20 },
  listContent: { padding: 16, gap: 12 },
  card: { flexDirection: "row", backgroundColor: "#FFF8F2", borderRadius: 16, padding: 12, gap: 12, borderWidth: 1, borderColor: Y2K.metalSilver, position: "relative" },
  cardThumbWrap: { width: 80, height: 100, borderRadius: 10, overflow: "hidden", position: "relative" },
  cardThumb: { width: "100%", height: "100%" },
  cardThumbFrame: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  cardRight: { flex: 1, gap: 6 },
  cardInProgress: { borderColor: Y2K.candyPink, borderWidth: 1.5 },
  cardInProgressBadge: { position: "absolute", bottom: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(255,107,157,0.85)", alignItems: "center", justifyContent: "center" },
  cardDateRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardDate: { fontSize: 11, color: Y2K.warmGray },
  generatingTag: { backgroundColor: Y2K.candyPink, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  generatingTagText: { fontSize: 10, color: "#fff", fontWeight: "700" },
  cardPreviewRow: { flexDirection: "row", gap: 4 },
  cardPreviewImg: { width: 44, height: 56, borderRadius: 6, backgroundColor: Y2K.warmBeige },
  cardPreviewPlaceholder: { alignItems: "center", justifyContent: "center" },
  cardHint: { fontSize: 11, color: Y2K.candyPink, fontWeight: "600" },
  deleteBtn: { position: "absolute", top: 8, right: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: Y2K.warmBeige, alignItems: "center", justifyContent: "center" },
  deleteBtnText: { fontSize: 10, color: Y2K.warmGray, fontWeight: "700" },
  compareOverlay: { flex: 1, backgroundColor: Y2K.cream },
  compareTopBar: { position: "relative", height: 100, overflow: "hidden" },
  compareHeaderBg: { position: "absolute", width: "100%", height: "100%" },
  compareHeaderContent: { flex: 1, flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 16, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.6)", alignItems: "center", justifyContent: "center" },
  compareTitle: { flex: 1, textAlign: "center", fontSize: 16, fontWeight: "700", color: Y2K.deepBrown },
  compareDate: { fontSize: 12, color: Y2K.warmGray, textAlign: "center", marginTop: 12, marginBottom: 4 },
  compareScroll: { padding: 20, gap: 16 },
  sectionLabel: { fontSize: 13, fontWeight: "600", color: Y2K.warmGray, letterSpacing: 0.5 },
  originalWrap: { width: "100%", aspectRatio: 3 / 4, borderRadius: 16, overflow: "hidden", position: "relative" },
  originalImg: { width: "100%", height: "100%" },
  originalFrame: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  dividerImg: { width: "100%", height: 40, opacity: 0.8 },
  aiHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  aiLine: { flex: 1, height: 1, backgroundColor: Y2K.metalSilver },
  aiLabel: { fontSize: 12, fontWeight: "700", color: Y2K.deepBrown, letterSpacing: 0.5 },
  tapHint: { fontSize: 11, color: Y2K.warmGray, textAlign: "center" },
  generatedGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gridItem: { width: (SCREEN_WIDTH - 40 - 8) / 2, aspectRatio: 3 / 4, borderRadius: 12, overflow: "hidden", position: "relative", backgroundColor: Y2K.warmBeige },
  gridImg: { width: "100%", height: "100%" },
  indexBadge: { position: "absolute", top: 8, left: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" },
  indexText: { fontSize: 11, color: "#fff", fontWeight: "700" },
  gridBadge: { position: "absolute", bottom: 6, right: 6, width: 32, height: 32 },
  placeholderItem: { alignItems: "center", justifyContent: "center" },
  fullscreenViewer: { flex: 1, backgroundColor: "#000" },
  viewerTopBar: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: Platform.OS === "web" ? 16 : 56, paddingHorizontal: 20, paddingBottom: 12, backgroundColor: "rgba(0,0,0,0.4)" },
  viewerCounter: { fontSize: 14, color: "#fff", fontWeight: "600" },
  viewerCloseBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  viewerCloseBtnText: { fontSize: 16, color: "#fff", fontWeight: "700" },
  viewerImageWrap: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT, alignItems: "center", justifyContent: "center" },
  viewerImage: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT },
});
