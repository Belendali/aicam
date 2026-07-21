import { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  Dimensions,
  Platform,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ScreenContainer } from "@/components/screen-container";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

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

export const STORAGE_KEY = "aicam_history_v2";

export type HistoryItem = {
  id: string;
  originalUri: string;
  generatedImages: string[];
  createdAt: number;
};

export default function GalleryScreen() {
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [])
  );

  const loadHistory = async () => {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY);
      if (data) {
        const parsed = JSON.parse(data) as HistoryItem[];
        // 最新的在前
        setHistory(parsed.sort((a, b) => b.createdAt - a.createdAt));
      }
    } catch (e) {
      console.error("Failed to load history:", e);
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const hh = String(date.getHours()).padStart(2, "0");
    const min = String(date.getMinutes()).padStart(2, "0");
    return `${mm}/${dd}  ${hh}:${min}`;
  };

  // 空状态
  if (history.length === 0) {
    return (
      <ScreenContainer containerClassName="bg-[#F5F0E8]" safeAreaClassName="bg-[#F5F0E8]">
        <View style={styles.emptyContainer}>
          {/* Y2K 风格相机图标卡片 */}
          <View style={styles.emptyIconCard}>
            <Text style={styles.emptyEmoji}>📷</Text>
            <View style={styles.emptyIconDots}>
              <View style={[styles.emptyDot, { backgroundColor: Y2K.candyPink }]} />
              <View style={[styles.emptyDot, { backgroundColor: Y2K.lavender }]} />
              <View style={[styles.emptyDot, { backgroundColor: Y2K.metalSilver }]} />
            </View>
          </View>
          <Text style={styles.emptyTitle}>还没有照片</Text>
          <Text style={styles.emptySubtitle}>
            去拍一张，AI 帮你生成最好看的那一张
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/")}
            style={styles.goShootButton}
          >
            <IconSymbol name="camera.fill" size={16} color={Y2K.white} />
            <Text style={styles.goShootText}>去拍照</Text>
          </TouchableOpacity>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer containerClassName="bg-[#F5F0E8]" safeAreaClassName="bg-[#F5F0E8]">
      <View style={styles.container}>
        {/* 顶部标题 */}
        <View style={styles.topBar}>
          <View>
            <Text style={styles.title}>我的相册</Text>
            <Text style={styles.subtitle}>{history.length} 组 AI 照片</Text>
          </View>
          {/* Y2K 装饰点 */}
          <View style={styles.decorDots}>
            <View style={[styles.decorDot, { backgroundColor: Y2K.candyPink }]} />
            <View style={[styles.decorDot, { backgroundColor: Y2K.lavender }]} />
          </View>
        </View>

        <FlatList
          data={history}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => router.push({
                pathname: "/results" as const,
                params: {
                  imageUri: item.originalUri,
                  generatedImages: JSON.stringify(item.generatedImages),
                },
              })}
              style={styles.historyCard}
              activeOpacity={0.88}
            >
              {/* 卡片图片区域 */}
              <View style={styles.cardImageRow}>
                {/* 原片 */}
                <View style={styles.originalThumb}>
                  <Image
                    source={{ uri: item.originalUri }}
                    style={styles.thumbImage}
                    resizeMode="cover"
                  />
                  {/* 仿老相机时间戳 */}
                  <View style={styles.thumbTimestamp}>
                    <Text style={styles.thumbTimestampText}>{formatDate(item.createdAt)}</Text>
                  </View>
                  {/* "原" 角标 */}
                  <View style={[styles.originalBadge, { backgroundColor: Y2K.warmGray }]}>
                    <Text style={styles.originalBadgeText}>原</Text>
                  </View>
                </View>

                {/* 生成图 2×2 预览 */}
                <View style={styles.generatedPreviewGrid}>
                  {item.generatedImages.slice(0, 4).map((uri, index) => (
                    <View key={index} style={styles.previewThumb}>
                      <Image
                        source={{ uri }}
                        style={styles.thumbImage}
                        resizeMode="cover"
                      />
                      <View style={[styles.previewBadge, { backgroundColor: Y2K.candyPink }]}>
                        <Text style={styles.previewBadgeText}>{index + 1}</Text>
                      </View>
                    </View>
                  ))}
                  {/* 不足 4 张时显示占位 */}
                  {item.generatedImages.length < 4 &&
                    Array(4 - item.generatedImages.length).fill(0).map((_, i) => (
                      <View key={`empty-${i}`} style={[styles.previewThumb, styles.previewThumbEmpty]} />
                    ))
                  }
                </View>
              </View>

              {/* 卡片底部 */}
              <View style={styles.cardFooter}>
                <View style={styles.cardFooterLeft}>
                  <Text style={styles.cardAiCount}>✦ {item.generatedImages.length} 张 AI 生成</Text>
                </View>
                <IconSymbol name="chevron.right" size={13} color={Y2K.metalSilver} />
              </View>
            </TouchableOpacity>
          )}
        />
      </View>
    </ScreenContainer>
  );
}

const THUMB_SIZE = (SCREEN_WIDTH - 32 - 12 - 12) / 2; // 原片宽度
const PREVIEW_SIZE = (THUMB_SIZE - 6) / 2;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Y2K.cream },

  // 顶部
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: Y2K.deepBrown,
    letterSpacing: 0.3,
  },
  subtitle: {
    fontSize: 12,
    color: Y2K.warmGray,
    marginTop: 2,
    letterSpacing: 0.3,
  },
  decorDots: { flexDirection: "row", gap: 6, alignItems: "center" },
  decorDot: { width: 10, height: 10, borderRadius: 5 },

  // 列表
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 14,
  },
  historyCard: {
    backgroundColor: Y2K.warmBeige,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Y2K.metalSilver,
    overflow: "hidden",
  },
  cardImageRow: {
    flexDirection: "row",
    gap: 10,
    padding: 12,
  },
  originalThumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE * 1.3,
    borderRadius: 12,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
    borderColor: Y2K.metalSilver,
  },
  thumbImage: { width: "100%", height: "100%" },
  thumbTimestamp: {
    position: "absolute",
    bottom: 6,
    right: 6,
  },
  thumbTimestampText: {
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontSize: 9,
    color: "rgba(255, 220, 100, 0.9)",
    letterSpacing: 0.5,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  originalBadge: {
    position: "absolute",
    top: 7,
    left: 7,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  originalBadgeText: { color: Y2K.white, fontSize: 10, fontWeight: "800" },

  // 生成图预览网格
  generatedPreviewGrid: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignContent: "flex-start",
  },
  previewThumb: {
    width: PREVIEW_SIZE,
    height: PREVIEW_SIZE * 1.3,
    borderRadius: 8,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
    borderColor: Y2K.metalSilver,
  },
  previewThumbEmpty: {
    backgroundColor: Y2K.cream,
    borderStyle: "dashed",
    borderColor: Y2K.metalSilver,
  },
  previewBadge: {
    position: "absolute",
    top: 4,
    left: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  previewBadgeText: { color: Y2K.white, fontSize: 9, fontWeight: "800" },

  // 卡片底部
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Y2K.metalSilver,
  },
  cardFooterLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardAiCount: { fontSize: 13, color: Y2K.candyPink, fontWeight: "700" },

  // 空状态
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 32,
    backgroundColor: Y2K.cream,
  },
  emptyIconCard: {
    width: 100,
    height: 100,
    borderRadius: 28,
    backgroundColor: Y2K.warmBeige,
    borderWidth: 2,
    borderColor: Y2K.metalSilver,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  emptyEmoji: { fontSize: 40 },
  emptyIconDots: { flexDirection: "row", gap: 5 },
  emptyDot: { width: 7, height: 7, borderRadius: 4 },
  emptyTitle: { fontSize: 22, fontWeight: "800", color: Y2K.deepBrown },
  emptySubtitle: { fontSize: 14, textAlign: "center", lineHeight: 22, color: Y2K.warmGray },
  goShootButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 50,
    backgroundColor: Y2K.candyPink,
    marginTop: 4,
  },
  goShootText: { color: Y2K.white, fontSize: 15, fontWeight: "700", letterSpacing: 0.3 },
});
