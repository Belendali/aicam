import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Modal,
  Platform,
  Animated,
} from "react-native";
import { useState, useRef, useEffect } from "react";
import { ScreenContainer } from "@/components/screen-container";
import {
  Y2K_DIVIDER,
  Y2K_LOADINGSPINNER,
  Y2K_BUTTONCONFIRM,
  Y2K_CORNERORNAMENT,
  Y2K_BGTEXTURE,
  Y2K_PHOTOFRAME,
  Y2K_BADGESAVED,
  Y2K_PANELHEADER,
} from "@/constants/y2k-assets";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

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
};

// Y2K 素材清单
const Y2K_ASSETS = [
  {
    id: "divider",
    name: "全息分隔线",
    desc: "虹彩渐变 + 星形装饰，用于页面分隔",
    usage: "结果页 AI 区域分隔",
    source: Y2K_DIVIDER,
    aspectRatio: 2688 / 1152,
    tag: "装饰",
    tagColor: "#B8A9F5",
  },
  {
    id: "loading-spinner",
    name: "Loading 旋转环",
    desc: "全息渐变圆弧，用于 AI 生成等待动画",
    usage: "生成 Loading 页",
    source: Y2K_LOADINGSPINNER,
    aspectRatio: 1,
    tag: "动画",
    tagColor: "#7EC8E3",
  },
  {
    id: "button-confirm",
    name: "确认按钮底图",
    desc: "粉色光泽胶囊形按钮，chrome 边框",
    usage: "照片确认页主按钮",
    source: Y2K_BUTTONCONFIRM,
    aspectRatio: 600 / 160,
    tag: "按钮",
    tagColor: "#FF6B9D",
  },
  {
    id: "corner-ornament",
    name: "角落装饰组",
    desc: "全息星形 + 涡旋角落装饰，chrome 金属质感",
    usage: "各页面角落点缀",
    source: Y2K_CORNERORNAMENT,
    aspectRatio: 1,
    tag: "装饰",
    tagColor: "#B8A9F5",
  },
  {
    id: "bg-texture",
    name: "背景纹理",
    desc: "奶油米色底 + 全息微光点阵，无缝平铺",
    usage: "所有页面背景底纹",
    source: Y2K_BGTEXTURE,
    aspectRatio: 1,
    tag: "背景",
    tagColor: "#C8B89A",
  },
  {
    id: "photo-frame",
    name: "Y2K 照片边框",
    desc: "chrome 金属相框，四角星形装饰，薰衣草色",
    usage: "确认页 / 结果页照片展示",
    source: Y2K_PHOTOFRAME,
    aspectRatio: 1632 / 2176,
    tag: "相框",
    tagColor: "#B8A9F5",
  },
  {
    id: "badge-saved",
    name: "AI OPTIMIZED 徽章",
    desc: "粉色圆形徽章，全息边框，AI 认证印章",
    usage: "结果图已优化标记",
    source: Y2K_BADGESAVED,
    aspectRatio: 1,
    tag: "徽章",
    tagColor: "#FF6B9D",
  },
  {
    id: "panel-header",
    name: "面板标题栏",
    desc: "全息渐变横幅，chrome 上下边框 + 网格叠层",
    usage: "素材面板 / 结果页标题",
    source: Y2K_PANELHEADER,
    aspectRatio: 800 / 120,
    tag: "UI",
    tagColor: "#7EC8E3",
  },
];

// 素材预览全屏弹窗
function AssetPreviewModal({
  asset,
  onClose,
}: {
  asset: (typeof Y2K_ASSETS)[0] | null;
  onClose: () => void;
}) {
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (asset) {
      Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    }
  }, [asset]);

  const handleClose = () => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start(onClose);
  };

  if (!asset) return null;

  const imgWidth = SCREEN_WIDTH - 48;
  const imgHeight = imgWidth / asset.aspectRatio;
  const clampedHeight = Math.min(imgHeight, SCREEN_HEIGHT * 0.5);

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent>
      <Animated.View style={[styles.previewOverlay, { opacity: fadeAnim }]}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={handleClose} activeOpacity={1} />

        <View style={styles.previewCard}>
          {/* 标题栏 */}
          <View style={styles.previewHeader}>
            <View style={[styles.previewTag, { backgroundColor: asset.tagColor + "33" }]}>
              <Text style={[styles.previewTagText, { color: asset.tagColor }]}>{asset.tag}</Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.previewCloseBtn}>
              <Text style={styles.previewCloseBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* 图片预览 */}
          <View style={[styles.previewImgWrap, { height: clampedHeight }]}>
            <Image
              source={asset.source}
              style={{ width: imgWidth, height: clampedHeight }}
              resizeMode="contain"
            />
          </View>

          {/* 信息区 */}
          <View style={styles.previewInfo}>
            <Text style={styles.previewName}>{asset.name}</Text>
            <Text style={styles.previewDesc}>{asset.desc}</Text>
            <View style={styles.previewUsageRow}>
              <Text style={styles.previewUsageLabel}>使用场景</Text>
              <Text style={styles.previewUsageValue}>{asset.usage}</Text>
            </View>
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}

export default function AssetsScreen() {
  const [selectedAsset, setSelectedAsset] = useState<(typeof Y2K_ASSETS)[0] | null>(null);

  const tags = ["全部", "装饰", "动画", "按钮", "背景", "相框", "徽章", "UI"];
  const [activeTag, setActiveTag] = useState("全部");

  const filtered = activeTag === "全部" ? Y2K_ASSETS : Y2K_ASSETS.filter((a) => a.tag === activeTag);

  return (
    <ScreenContainer containerClassName="bg-background">
      {/* 顶部标题 */}
      <View style={[styles.topBar, { paddingTop: Platform.OS === "web" ? 16 : 0 }]}>
        <Image
          source={Y2K_PANELHEADER}
          style={styles.topBannerImg}
          resizeMode="cover"
        />
        <View style={styles.topBarOverlay}>
          <Text style={styles.topBarTitle}>Y2K 素材面板</Text>
          <Text style={styles.topBarSub}>{Y2K_ASSETS.length} 个资产 · 全息 / Chrome / 千禧风</Text>
        </View>
      </View>

      {/* 分类筛选 */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tagRow}
        style={styles.tagScroll}
      >
        {tags.map((tag) => (
          <TouchableOpacity
            key={tag}
            onPress={() => setActiveTag(tag)}
            style={[
              styles.tagBtn,
              activeTag === tag && styles.tagBtnActive,
            ]}
            activeOpacity={0.8}
          >
            <Text style={[styles.tagBtnText, activeTag === tag && styles.tagBtnTextActive]}>
              {tag}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* 素材网格 */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.grid}>
        {/* 分隔线装饰 */}
        <Image
          source={Y2K_DIVIDER}
          style={styles.sectionDivider}
          resizeMode="contain"
        />

        {filtered.map((asset) => {
          const cardW = (SCREEN_WIDTH - 48) / 2;
          const previewH = asset.aspectRatio > 1.5 ? cardW * 0.5 : cardW;

          return (
            <TouchableOpacity
              key={asset.id}
              style={[styles.assetCard, { width: cardW }]}
              onPress={() => setSelectedAsset(asset)}
              activeOpacity={0.85}
            >
              {/* 预览图 */}
              <View style={[styles.assetImgWrap, { height: previewH }]}>
                <Image
                  source={asset.source}
                  style={{ width: "100%", height: "100%" }}
                  resizeMode="contain"
                />
              </View>

              {/* 信息 */}
              <View style={styles.assetCardInfo}>
                <View style={[styles.assetTag, { backgroundColor: asset.tagColor + "22" }]}>
                  <Text style={[styles.assetTagText, { color: asset.tagColor }]}>{asset.tag}</Text>
                </View>
                <Text style={styles.assetName} numberOfLines={1}>{asset.name}</Text>
                <Text style={styles.assetDesc} numberOfLines={2}>{asset.desc}</Text>
              </View>
            </TouchableOpacity>
          );
        })}

        {/* 底部装饰 */}
        <Image
          source={Y2K_DIVIDER}
          style={[styles.sectionDivider, { marginTop: 8, opacity: 0.5 }]}
          resizeMode="contain"
        />
        <Text style={styles.footerText}>✦ AICam Y2K Asset Library ✦</Text>
      </ScrollView>

      {/* 全屏预览弹窗 */}
      {selectedAsset && (
        <AssetPreviewModal
          asset={selectedAsset}
          onClose={() => setSelectedAsset(null)}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: { position: "relative", height: 90, overflow: "hidden" },
  topBannerImg: { width: "100%", height: "100%", position: "absolute" },
  topBarOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: "center", paddingHorizontal: 20,
    backgroundColor: "rgba(245,240,232,0.55)",
  },
  topBarTitle: {
    fontSize: 20, fontWeight: "800", color: Y2K.deepBrown, letterSpacing: 0.5,
  },
  topBarSub: {
    fontSize: 12, color: Y2K.warmGray, marginTop: 2, letterSpacing: 0.3,
  },

  tagScroll: { maxHeight: 48, flexGrow: 0 },
  tagRow: { paddingHorizontal: 16, gap: 8, alignItems: "center", paddingVertical: 8 },
  tagBtn: {
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20,
    borderWidth: 1, borderColor: Y2K.metalSilver, backgroundColor: Y2K.warmBeige,
  },
  tagBtnActive: { backgroundColor: Y2K.candyPink, borderColor: Y2K.candyPink },
  tagBtnText: { fontSize: 12, fontWeight: "500", color: Y2K.warmGray },
  tagBtnTextActive: { color: Y2K.white, fontWeight: "700" },

  grid: {
    paddingHorizontal: 16, paddingBottom: 48, paddingTop: 8,
    flexDirection: "row", flexWrap: "wrap", gap: 16, justifyContent: "space-between",
  },
  sectionDivider: {
    width: SCREEN_WIDTH - 32, height: 40, marginBottom: 4,
  },

  assetCard: {
    borderRadius: 16, overflow: "hidden",
    backgroundColor: Y2K.white,
    borderWidth: 1, borderColor: Y2K.metalSilver,
    shadowColor: Y2K.deepBrown, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 6, elevation: 3,
  },
  assetImgWrap: {
    backgroundColor: Y2K.warmBeige,
    justifyContent: "center", alignItems: "center",
    padding: 8,
  },
  assetCardInfo: { padding: 10, gap: 4 },
  assetTag: {
    alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 2,
    borderRadius: 10, marginBottom: 2,
  },
  assetTagText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.3 },
  assetName: { fontSize: 13, fontWeight: "700", color: Y2K.deepBrown, letterSpacing: 0.2 },
  assetDesc: { fontSize: 11, color: Y2K.warmGray, lineHeight: 15 },

  footerText: {
    width: "100%", textAlign: "center", fontSize: 12,
    color: Y2K.metalSilver, letterSpacing: 1, marginTop: 4, marginBottom: 8,
  },

  // 全屏预览弹窗
  previewOverlay: {
    flex: 1, backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  previewCard: {
    backgroundColor: Y2K.cream, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingBottom: Platform.OS === "web" ? 32 : 48, overflow: "hidden",
  },
  previewHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8,
  },
  previewTag: {
    paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12,
  },
  previewTagText: { fontSize: 12, fontWeight: "700" },
  previewCloseBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: Y2K.warmBeige, borderWidth: 1, borderColor: Y2K.metalSilver,
    justifyContent: "center", alignItems: "center",
  },
  previewCloseBtnText: { color: Y2K.deepBrown, fontSize: 14, fontWeight: "600" },
  previewImgWrap: {
    paddingHorizontal: 24, backgroundColor: Y2K.warmBeige,
    justifyContent: "center", alignItems: "center",
  },
  previewInfo: { paddingHorizontal: 20, paddingTop: 16, gap: 6 },
  previewName: { fontSize: 18, fontWeight: "800", color: Y2K.deepBrown },
  previewDesc: { fontSize: 14, color: Y2K.warmGray, lineHeight: 20 },
  previewUsageRow: {
    flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4,
    paddingTop: 10, borderTopWidth: 1, borderTopColor: Y2K.metalSilver + "66",
  },
  previewUsageLabel: {
    fontSize: 11, fontWeight: "700", color: Y2K.metalSilver,
    textTransform: "uppercase", letterSpacing: 0.5,
  },
  previewUsageValue: { fontSize: 13, color: Y2K.deepBrown, fontWeight: "500" },
});
