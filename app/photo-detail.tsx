import { useState, useRef } from "react";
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
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useColors } from "@/hooks/use-colors";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

export default function PhotoDetailScreen() {
  const colors = useColors();
  const params = useLocalSearchParams<{
    imageUri: string;
    originalUri: string;
    allImages: string;
    currentIndex: string;
  }>();

  const [showOriginal, setShowOriginal] = useState(false);
  const [saved, setSaved] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(
    parseInt(params.currentIndex ?? "0", 10)
  );

  const allImages: string[] = params.allImages ? JSON.parse(params.allImages) : [params.imageUri];
  const currentImage = allImages[currentIndex] ?? params.imageUri;

  const handleSave = () => {
    setSaved(true);
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    }
  };

  const handleNext = () => {
    if (currentIndex < allImages.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: "#000000" }]}>
      {/* 主图展示 */}
      <View style={styles.imageContainer}>
        <Image
          source={{ uri: showOriginal ? params.originalUri : currentImage }}
          style={styles.mainImage}
          resizeMode="contain"
        />

        {/* 原片对比标签 */}
        {showOriginal && (
          <View style={[styles.compareBadge, { backgroundColor: "rgba(0,0,0,0.7)" }]}>
            <Text style={styles.compareBadgeText}>原始照片</Text>
          </View>
        )}

        {/* 左右切换箭头 */}
        {allImages.length > 1 && (
          <>
            {currentIndex > 0 && (
              <TouchableOpacity
                onPress={handlePrev}
                style={[styles.arrowButton, styles.arrowLeft, { backgroundColor: "rgba(0,0,0,0.5)" }]}
              >
                <IconSymbol name="arrow.left" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            )}
            {currentIndex < allImages.length - 1 && (
              <TouchableOpacity
                onPress={handleNext}
                style={[styles.arrowButton, styles.arrowRight, { backgroundColor: "rgba(0,0,0,0.5)" }]}
              >
                <IconSymbol name="chevron.right" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {/* 顶部关闭按钮 */}
      <View style={[styles.topBar, { paddingTop: Platform.OS === "web" ? 20 : 52 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.topButton, { backgroundColor: "rgba(0,0,0,0.6)" }]}
        >
          <IconSymbol name="xmark" size={18} color="#FFFFFF" />
        </TouchableOpacity>

        {/* 图片序号 */}
        {allImages.length > 1 && (
          <View style={[styles.indexIndicator, { backgroundColor: "rgba(0,0,0,0.6)" }]}>
            <Text style={styles.indexIndicatorText}>
              {currentIndex + 1} / {allImages.length}
            </Text>
          </View>
        )}

        <View style={{ width: 40 }} />
      </View>

      {/* 底部操作栏 */}
      <View style={[styles.bottomBar, { paddingBottom: Platform.OS === "web" ? 24 : 40 }]}>
        {/* 缩略图导航 */}
        {allImages.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbnailRow}
          >
            {allImages.map((uri, index) => (
              <TouchableOpacity
                key={index}
                onPress={() => setCurrentIndex(index)}
                style={[
                  styles.thumbnail,
                  {
                    borderColor: index === currentIndex ? "#6C63FF" : "rgba(255,255,255,0.3)",
                    borderWidth: index === currentIndex ? 2 : 1,
                  },
                ]}
              >
                <Image source={{ uri }} style={styles.thumbnailImage} resizeMode="cover" />
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* 操作按钮 */}
        <View style={styles.actionRow}>
          {/* 对比原片按钮 */}
          <TouchableOpacity
            onPressIn={() => setShowOriginal(true)}
            onPressOut={() => setShowOriginal(false)}
            style={[styles.actionBtn, { backgroundColor: "rgba(255,255,255,0.12)", borderColor: "rgba(255,255,255,0.2)" }]}
          >
            <Text style={styles.actionBtnIcon}>🔄</Text>
            <Text style={styles.actionBtnText}>对比原片</Text>
          </TouchableOpacity>

          {/* 分享按钮 */}
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: "rgba(255,255,255,0.12)", borderColor: "rgba(255,255,255,0.2)" }]}
          >
            <IconSymbol name="square.and.arrow.up" size={18} color="#FFFFFF" />
            <Text style={styles.actionBtnText}>分享</Text>
          </TouchableOpacity>

          {/* 保存按钮 */}
          <TouchableOpacity
            onPress={handleSave}
            style={[
              styles.actionBtn,
              {
                backgroundColor: saved ? "rgba(74, 222, 128, 0.3)" : "#6C63FF",
                borderColor: saved ? "#4ADE80" : "#6C63FF",
              },
            ]}
          >
            <IconSymbol
              name={saved ? "checkmark.circle.fill" : "square.and.arrow.down"}
              size={18}
              color="#FFFFFF"
            />
            <Text style={styles.actionBtnText}>{saved ? "已保存" : "保存"}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  imageContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  mainImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.65,
  },
  compareBadge: {
    position: "absolute",
    top: 16,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
  },
  compareBadgeText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  arrowButton: {
    position: "absolute",
    top: "50%",
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    marginTop: -22,
  },
  arrowLeft: {
    left: 16,
  },
  arrowRight: {
    right: 16,
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  topButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  indexIndicator: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  indexIndicatorText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 14,
  },
  thumbnailRow: {
    gap: 8,
    paddingHorizontal: 4,
  },
  thumbnail: {
    width: 56,
    height: 72,
    borderRadius: 8,
    overflow: "hidden",
  },
  thumbnailImage: {
    width: "100%",
    height: "100%",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionBtnIcon: {
    fontSize: 16,
  },
  actionBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
});
