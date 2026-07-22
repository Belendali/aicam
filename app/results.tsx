import { useState, useEffect } from "react";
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
import { useColors } from "@/hooks/use-colors";
// HistoryItem was removed; using inline type instead
type HistoryItem = {
  id: string;
  originalUri: string;
  poseImages: string[];
  styleImages: string[];
  expressionImages: string[];
  createdAt: number;
};

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const GRID_GAP = 8;
const GRID_PADDING = 16;
const IMAGE_SIZE = (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP) / 2;

const STORAGE_KEY = "aicam_history";

type TabType = "pose" | "style" | "expression";

const TABS: { key: TabType; label: string; icon: string }[] = [
  { key: "pose", label: "姿势", icon: "🧍" },
  { key: "style", label: "风格", icon: "🎨" },
  { key: "expression", label: "表情", icon: "😊" },
];

export default function ResultsScreen() {
  const colors = useColors();
  const params = useLocalSearchParams<{
    imageUri: string;
    poseImages: string;
    styleImages: string;
    expressionImages: string;
  }>();

  const [activeTab, setActiveTab] = useState<TabType>("pose");
  const [savedImages, setSavedImages] = useState<Set<string>>(new Set());
  const [savedToHistory, setSavedToHistory] = useState(false);

  const imageUri = params.imageUri ?? "";
  const poseImages: string[] = params.poseImages ? JSON.parse(params.poseImages) : [];
  const styleImages: string[] = params.styleImages ? JSON.parse(params.styleImages) : [];
  const expressionImages: string[] = params.expressionImages ? JSON.parse(params.expressionImages) : [];

  const totalGenerated = poseImages.length + styleImages.length + expressionImages.length;

  // 自动保存到历史记录
  useEffect(() => {
    if (totalGenerated > 0 && !savedToHistory) {
      saveToHistory();
    }
  }, [totalGenerated]);

  const saveToHistory = async () => {
    try {
      const existing = await AsyncStorage.getItem(STORAGE_KEY);
      const history: HistoryItem[] = existing ? JSON.parse(existing) : [];

      const newItem: HistoryItem = {
        id: Date.now().toString(),
        originalUri: imageUri,
        poseImages,
        styleImages,
        expressionImages,
        createdAt: Date.now(),
      };

      const updated = [newItem, ...history].slice(0, 50); // 最多保留 50 条
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setSavedToHistory(true);
    } catch (e) {
      console.error("Failed to save history:", e);
    }
  };

  const getActiveImages = (): string[] => {
    switch (activeTab) {
      case "pose": return poseImages;
      case "style": return styleImages;
      case "expression": return expressionImages;
    }
  };

  const handleSave = (uri: string) => {
    setSavedImages((prev) => new Set([...prev, uri]));
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const handleTabPress = (tab: TabType) => {
    setActiveTab(tab);
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleViewDetail = (uri: string, index: number) => {
    router.push({
      pathname: "/photo-detail" as const,
      params: {
        imageUri: uri,
        originalUri: imageUri,
        allImages: JSON.stringify(getActiveImages()),
        currentIndex: index.toString(),
      },
    });
  };

  const activeImages = getActiveImages();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* 顶部导航 */}
      <View style={[styles.topBar, { paddingTop: Platform.OS === "web" ? 20 : 52 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <IconSymbol name="arrow.left" size={20} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: colors.foreground }]}>AI 生成结果</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* 原片展示 */}
        <View style={styles.originalSection}>
          <View style={styles.originalHeader}>
            <Text style={[styles.sectionLabel, { color: colors.muted }]}>原始照片</Text>
            <View style={[styles.originalBadge, { backgroundColor: `${colors.primary}20`, borderColor: colors.primary }]}>
              <Text style={[styles.originalBadgeText, { color: colors.primary }]}>原片</Text>
            </View>
          </View>
          {imageUri ? (
            <Image
              source={{ uri: imageUri }}
              style={[styles.originalImage, { borderColor: colors.border }]}
              resizeMode="cover"
            />
          ) : null}
        </View>

        {/* AI 生成统计 */}
        <View style={[styles.statsRow, { borderColor: colors.border }]}>
          {[
            { count: poseImages.length, label: "姿势变体", icon: "🧍" },
            { count: styleImages.length, label: "风格变体", icon: "🎨" },
            { count: expressionImages.length, label: "表情变体", icon: "😊" },
          ].map((stat, i) => (
            <View key={i} style={styles.statItem}>
              <Text style={styles.statIcon}>{stat.icon}</Text>
              <Text style={[styles.statCount, { color: colors.primary }]}>{stat.count}</Text>
              <Text style={[styles.statLabel, { color: colors.muted }]}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {/* 分类 Tab */}
        <View style={styles.tabContainer}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              onPress={() => handleTabPress(tab.key)}
              style={[
                styles.tab,
                {
                  backgroundColor: activeTab === tab.key ? colors.primary : colors.surface,
                  borderColor: activeTab === tab.key ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={styles.tabIcon}>{tab.icon}</Text>
              <Text
                style={[
                  styles.tabLabel,
                  { color: activeTab === tab.key ? "#FFFFFF" : colors.muted },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* 图片网格 */}
        <View style={styles.gridContainer}>
          {activeImages.length === 0 ? (
            <View style={[styles.emptyState, { borderColor: colors.border }]}>
              <Text style={styles.emptyIcon}>⏳</Text>
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                暂无生成结果
              </Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {activeImages.map((uri, index) => (
                <TouchableOpacity
                  key={index}
                  onPress={() => handleViewDetail(uri, index)}
                  style={[styles.gridItem, { borderColor: colors.border }]}
                  activeOpacity={0.85}
                >
                  <Image
                    source={{ uri }}
                    style={styles.gridImage}
                    resizeMode="cover"
                  />
                  {/* 保存按钮 */}
                  <TouchableOpacity
                    onPress={() => handleSave(uri)}
                    style={[
                      styles.saveButton,
                      {
                        backgroundColor: savedImages.has(uri)
                          ? colors.success
                          : "rgba(0,0,0,0.6)",
                      },
                    ]}
                  >
                    <IconSymbol
                      name={savedImages.has(uri) ? "checkmark.circle.fill" : "square.and.arrow.down"}
                      size={16}
                      color="#FFFFFF"
                    />
                  </TouchableOpacity>
                  {/* 序号标签 */}
                  <View style={[styles.indexBadge, { backgroundColor: `${colors.primary}CC` }]}>
                    <Text style={styles.indexText}>{index + 1}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* 底部操作 */}
        <View style={styles.bottomActions}>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => router.replace("/")}
          >
            <IconSymbol name="camera.fill" size={18} color={colors.foreground} />
            <Text style={[styles.actionButtonText, { color: colors.foreground }]}>再拍一张</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: colors.primary }]}
            onPress={() => {
              activeImages.forEach((uri) => handleSave(uri));
            }}
          >
            <IconSymbol name="square.and.arrow.down" size={18} color="#FFFFFF" />
            <Text style={[styles.actionButtonText, { color: "#FFFFFF" }]}>保存全部</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  topTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  originalSection: {
    paddingHorizontal: GRID_PADDING,
    marginBottom: 16,
  },
  originalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  originalBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  originalBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  originalImage: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    borderWidth: 1,
  },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: GRID_PADDING,
    marginBottom: 16,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  statItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    gap: 4,
  },
  statIcon: {
    fontSize: 18,
  },
  statCount: {
    fontSize: 20,
    fontWeight: "700",
  },
  statLabel: {
    fontSize: 11,
  },
  tabContainer: {
    flexDirection: "row",
    paddingHorizontal: GRID_PADDING,
    gap: 8,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  tabIcon: {
    fontSize: 15,
  },
  tabLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  gridContainer: {
    paddingHorizontal: GRID_PADDING,
    marginBottom: 16,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GRID_GAP,
  },
  gridItem: {
    width: IMAGE_SIZE,
    height: IMAGE_SIZE * 1.3,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  gridImage: {
    width: "100%",
    height: "100%",
  },
  saveButton: {
    position: "absolute",
    bottom: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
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
  indexText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  emptyState: {
    height: 200,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  emptyIcon: {
    fontSize: 40,
  },
  emptyText: {
    fontSize: 15,
  },
  bottomActions: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: GRID_PADDING,
    paddingBottom: Platform.OS === "web" ? 24 : 40,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
