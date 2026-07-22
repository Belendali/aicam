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
import { useColors } from "@/hooks/use-colors";
import { ScreenContainer } from "@/components/screen-container";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const GRID_GAP = 6;
const GRID_PADDING = 16;
const IMAGE_SIZE = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP * 2) / 3;

const STORAGE_KEY = "aicam_history";

export type HistoryItem = {
  id: string;
  originalUri: string;
  poseImages: string[];
  styleImages: string[];
  expressionImages: string[];
  createdAt: number;
};

export default function GalleryScreen() {
  const colors = useColors();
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
        setHistory(JSON.parse(data));
      }
    } catch (e) {
      console.error("Failed to load history:", e);
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  };

  const getTotalImages = (item: HistoryItem) =>
    item.poseImages.length + item.styleImages.length + item.expressionImages.length;

  const handleItemPress = (item: HistoryItem) => {
    router.push({
      pathname: "/results" as const,
      params: {
        imageUri: item.originalUri,
        poseImages: JSON.stringify(item.poseImages),
        styleImages: JSON.stringify(item.styleImages),
        expressionImages: JSON.stringify(item.expressionImages),
      },
    });
  };

  if (history.length === 0) {
    return (
      <ScreenContainer>
        <View style={[styles.emptyContainer, { backgroundColor: colors.background }]}>
          <Text style={styles.emptyEmoji}>📷</Text>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>还没有照片</Text>
          <Text style={[styles.emptySubtitle, { color: colors.muted }]}>
            去拍一张照片，让 AI 帮你生成精彩变体
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/")}
            style={[styles.goShootButton, { backgroundColor: colors.primary }]}
          >
            <IconSymbol name="camera.fill" size={18} color="#FFFFFF" />
            <Text style={styles.goShootText}>去拍照</Text>
          </TouchableOpacity>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* 顶部标题 */}
        <View style={styles.topBar}>
          <Text style={[styles.title, { color: colors.foreground }]}>我的相册</Text>
          <Text style={[styles.count, { color: colors.muted }]}>{history.length} 组</Text>
        </View>

        <FlatList
          data={history}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => handleItemPress(item)}
              style={[styles.historyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              activeOpacity={0.85}
            >
              {/* 原片 + 生成图预览 */}
              <View style={styles.cardImageRow}>
                {/* 原片 */}
                <View style={[styles.originalThumb, { borderColor: colors.border }]}>
                  <Image
                    source={{ uri: item.originalUri }}
                    style={styles.thumbImage}
                    resizeMode="cover"
                  />
                  <View style={[styles.originalLabel, { backgroundColor: `${colors.primary}CC` }]}>
                    <Text style={styles.originalLabelText}>原</Text>
                  </View>
                </View>

                {/* 生成图预览（最多显示 4 张） */}
                <View style={styles.generatedGrid}>
                  {[
                    ...item.poseImages,
                    ...item.styleImages,
                    ...item.expressionImages,
                  ]
                    .slice(0, 4)
                    .map((uri, index) => (
                      <View
                        key={index}
                        style={[styles.generatedThumb, { borderColor: colors.border }]}
                      >
                        <Image
                          source={{ uri }}
                          style={styles.thumbImage}
                          resizeMode="cover"
                        />
                      </View>
                    ))}
                </View>
              </View>

              {/* 卡片底部信息 */}
              <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                <Text style={[styles.cardDate, { color: colors.muted }]}>
                  {formatDate(item.createdAt)}
                </Text>
                <View style={styles.cardStats}>
                  <Text style={[styles.cardStatText, { color: colors.primary }]}>
                    ✨ {getTotalImages(item)} 张 AI 生成
                  </Text>
                  <IconSymbol name="chevron.right" size={14} color={colors.muted} />
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
  },
  count: {
    fontSize: 14,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 12,
  },
  historyCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  cardImageRow: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
  },
  originalThumb: {
    width: 100,
    height: 130,
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
  },
  originalLabel: {
    position: "absolute",
    top: 6,
    left: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },
  originalLabelText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  generatedGrid: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  generatedThumb: {
    width: "47%",
    aspectRatio: 0.77,
    borderRadius: 8,
    borderWidth: 1,
    overflow: "hidden",
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  cardDate: {
    fontSize: 13,
  },
  cardStats: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  cardStatText: {
    fontSize: 13,
    fontWeight: "500",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 32,
  },
  emptyEmoji: {
    fontSize: 60,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "700",
  },
  emptySubtitle: {
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
  },
  goShootButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 8,
  },
  goShootText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});
