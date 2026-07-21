import { useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  Platform,
  ScrollView,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { STORAGE_KEY, type HistoryItem } from "./(tabs)/gallery";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const GRID_GAP = 8;
const GRID_PADDING = 16;
const IMAGE_SIZE = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP) / 2;

const Y2K = {
  cream: "#F5F0E8",
  warmBeige: "#EDE5D8",
  candyPink: "#FF6B9D",
  lavender: "#B8A9F5",
  deepBrown: "#3D2B1F",
  warmGray: "#8B7355",
  metalSilver: "#C8B89A",
  white: "#FFFFFF",
};

export default function ResultsScreen() {
  const params = useLocalSearchParams<{
    imageUri: string;
    generatedImages: string;
  }>();

  const imageUri = params.imageUri ?? "";
  const generatedImages: string[] = params.generatedImages
    ? JSON.parse(params.generatedImages)
    : [];

  // 自动保存到历史记录
  useEffect(() => {
    if (generatedImages.length > 0 && imageUri) {
      saveToHistory();
    }
  }, []);

  const saveToHistory = async () => {
    try {
      const existing = await AsyncStorage.getItem(STORAGE_KEY);
      const history: HistoryItem[] = existing ? JSON.parse(existing) : [];
      const newItem: HistoryItem = {
        id: Date.now().toString(),
        originalUri: imageUri,
        generatedImages,
        createdAt: Date.now(),
      };
      const updated = [newItem, ...history].slice(0, 50);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error("Failed to save history:", e);
    }
  };

  return (
    <View style={styles.container}>
      {/* 顶部导航 */}
      <View style={[styles.topBar, { paddingTop: Platform.OS === "web" ? 20 : 56 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <IconSymbol name="arrow.left" size={16} color={Y2K.deepBrown} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>AI 增强结果</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* 原始照片 */}
        <View style={styles.sectionHeader}>
          <View style={[styles.sectionDot, { backgroundColor: Y2K.metalSilver }]} />
          <Text style={styles.sectionLabel}>原始照片</Text>
        </View>
        {imageUri ? (
          <View style={styles.originalImageWrap}>
            <Image
              source={{ uri: imageUri }}
              style={styles.originalImage}
              resizeMode="cover"
            />
          </View>
        ) : null}

        {/* AI 生成区域标题 */}
        <View style={styles.aiSectionHeader}>
          <View style={[styles.divider, { backgroundColor: Y2K.metalSilver }]} />
          <View style={styles.aiLabel}>
            <Text style={styles.aiLabelEmoji}>✦</Text>
            <Text style={styles.aiLabelText}>AI 优化姿势 & 表情</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: Y2K.metalSilver }]} />
        </View>

        {/* 生成图网格 */}
        {generatedImages.length > 0 ? (
          <View style={styles.grid}>
            {generatedImages.map((uri, index) => (
              <TouchableOpacity
                key={index}
                style={styles.gridItem}
                activeOpacity={0.88}
                onPress={() => {
                  if (Platform.OS !== "web") {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }
                }}
              >
                <Image
                  source={{ uri }}
                  style={styles.gridImage}
                  resizeMode="cover"
                />
                <View style={styles.indexBadge}>
                  <Text style={styles.indexText}>{index + 1}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>⏳</Text>
            <Text style={styles.emptyText}>暂无生成结果</Text>
          </View>
        )}

        {/* 底部操作 */}
        <View style={styles.bottomActions}>
          <TouchableOpacity
            style={styles.actionBtnSecondary}
            onPress={() => router.replace("/")}
          >
            <IconSymbol name="camera.fill" size={16} color={Y2K.deepBrown} />
            <Text style={styles.actionBtnSecondaryText}>再拍一张</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtnPrimary}
            onPress={() => {
              if (Platform.OS !== "web") {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              }
            }}
          >
            <IconSymbol name="square.and.arrow.down" size={16} color={Y2K.white} />
            <Text style={styles.actionBtnPrimaryText}>保存全部</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Y2K.cream },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: Y2K.cream,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Y2K.metalSilver,
    backgroundColor: Y2K.warmBeige,
    justifyContent: "center",
    alignItems: "center",
  },
  topTitle: { fontSize: 17, fontWeight: "700", color: Y2K.deepBrown, letterSpacing: 0.3 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 48, gap: 14 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  sectionDot: { width: 5, height: 5, borderRadius: 3 },
  sectionLabel: { fontSize: 12, fontWeight: "500", color: Y2K.warmGray, letterSpacing: 0.5, textTransform: "uppercase" },
  originalImageWrap: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    overflow: "hidden",
    backgroundColor: Y2K.warmBeige,
  },
  originalImage: { width: "100%", height: SCREEN_WIDTH * 0.9 * 1.25 },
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
  aiLabelEmoji: { fontSize: 12, color: Y2K.candyPink },
  aiLabelText: { fontSize: 13, fontWeight: "700", color: Y2K.candyPink, letterSpacing: 0.3 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP },
  gridItem: {
    width: IMAGE_SIZE,
    height: IMAGE_SIZE * 1.25,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    overflow: "hidden",
    position: "relative",
    backgroundColor: Y2K.warmBeige,
  },
  gridImage: { width: "100%", height: "100%" },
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
  emptyState: {
    height: 160,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: Y2K.metalSilver,
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  emptyIcon: { fontSize: 36 },
  emptyText: { fontSize: 14, color: Y2K.warmGray },
  bottomActions: { flexDirection: "row", gap: 12, marginTop: 4 },
  actionBtnSecondary: {
    flex: 1,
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
  actionBtnSecondaryText: { fontSize: 14, fontWeight: "700", color: Y2K.deepBrown },
  actionBtnPrimary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 50,
    backgroundColor: Y2K.candyPink,
  },
  actionBtnPrimaryText: { fontSize: 14, fontWeight: "700", color: Y2K.white },
});
