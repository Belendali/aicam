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
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";
import { startOAuthLogin } from "@/constants/oauth";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// ── 复古工业风色盘（与 index.tsx 保持一致） ──
const C = {
  body: "#C8BEA8",
  bodyDark: "#A09880",
  bodyLight: "#DDD6C8",
  surface: "#D4CCBA",
  border: "#B8B0A0",
  text: "#3A3228",
  textMuted: "#7A7060",
  textLight: "#F0EBE0",
  accent: "#E8623A",
  viewfinder: "#0A0A0A",
  gridLine: "rgba(255,255,255,0.25)",
  white: "#FFFFFF",
  black: "#000000",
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
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, []);

  const handleClose = () => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 160, useNativeDriver: true }).start(onClose);
  };

  // 全屏查看器
  if (viewerIndex !== null) {
    const imgs = record.generatedImages;
    return (
      <View style={cmpStyles.fullscreen}>
        <View style={cmpStyles.viewerTopBar}>
          <Text style={cmpStyles.viewerCounter}>{viewerIndex + 1} / {imgs.length}</Text>
          <TouchableOpacity onPress={() => setViewerIndex(null)} style={cmpStyles.viewerCloseBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={cmpStyles.viewerCloseBtnText}>✕</Text>
          </TouchableOpacity>
        </View>
        <FlatList
          ref={flatListRef}
          data={imgs}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={viewerIndex}
          getItemLayout={(_, i) => ({ length: SCREEN_WIDTH, offset: SCREEN_WIDTH * i, index: i })}
          onMomentumScrollEnd={(e) => setViewerIndex(Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH))}
          keyExtractor={(_, i) => `fv-${i}`}
          renderItem={({ item }) => (
            <View style={cmpStyles.viewerImageWrap}>
              <Image source={{ uri: item }} style={cmpStyles.viewerImage} resizeMode="contain" />
            </View>
          )}
        />
      </View>
    );
  }

  return (
    <Animated.View style={[cmpStyles.overlay, { opacity: fadeAnim }]}>
      {/* 顶部导航 */}
      <View style={cmpStyles.topBar}>
        <TouchableOpacity onPress={handleClose} style={cmpStyles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={cmpStyles.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={cmpStyles.topTitle}>Compare</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={cmpStyles.scroll}>
        <Text style={cmpStyles.dateText}>{record.createdAt}</Text>

        {/* 原图 */}
        <Text style={cmpStyles.sectionLabel}>Original Photo</Text>
        <View style={cmpStyles.originalWrap}>
          <Image source={{ uri: record.originalUri }} style={cmpStyles.originalImg} resizeMode="cover" />
          {/* 网格线 */}
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <View style={{ position: "absolute", top: "33%", left: 0, right: 0, height: 0.5, backgroundColor: C.gridLine }} />
            <View style={{ position: "absolute", top: "66%", left: 0, right: 0, height: 0.5, backgroundColor: C.gridLine }} />
            <View style={{ position: "absolute", left: "33%", top: 0, bottom: 0, width: 0.5, backgroundColor: C.gridLine }} />
            <View style={{ position: "absolute", left: "66%", top: 0, bottom: 0, width: 0.5, backgroundColor: C.gridLine }} />
          </View>
        </View>

        {/* 分隔 */}
        <View style={cmpStyles.divider}>
          <View style={cmpStyles.dividerLine} />
          <Text style={cmpStyles.dividerText}>AI Enhanced</Text>
          <View style={cmpStyles.dividerLine} />
        </View>

        <Text style={cmpStyles.tapHint}>Tap to view fullscreen</Text>

        {/* 生成图网格 */}
        <View style={cmpStyles.grid}>
          {record.generatedImages.map((uri, i) => (
            <TouchableOpacity key={i} onPress={() => setViewerIndex(i)} activeOpacity={0.85} style={cmpStyles.gridItem}>
              <Image source={{ uri }} style={cmpStyles.gridImg} resizeMode="cover" />
              <View style={cmpStyles.indexBadge}><Text style={cmpStyles.indexText}>{i + 1}</Text></View>
            </TouchableOpacity>
          ))}
          {record.generatedImages.length < 4 && Array.from({ length: 4 - record.generatedImages.length }).map((_, i) => (
            <View key={`ph-${i}`} style={[cmpStyles.gridItem, cmpStyles.placeholder]}>
              <ActivityIndicator size="small" color={C.accent} />
              <Text style={cmpStyles.placeholderText}>Generating…</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const cmpStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: C.body },
  topBar: { backgroundColor: C.body, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: Platform.OS === "web" ? 16 : 52, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  backBtn: { width: 40, height: 40, borderRadius: 10, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: C.border },
  backBtnText: { fontSize: 20, color: C.text },
  topTitle: { fontSize: 16, fontWeight: "700", color: C.text, letterSpacing: 0.5 },
  scroll: { padding: 16, gap: 12 },
  dateText: { fontSize: 12, color: C.textMuted, textAlign: "center", marginBottom: 4 },
  sectionLabel: { fontSize: 12, color: C.textMuted, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 },
  originalWrap: { width: "100%", aspectRatio: 3 / 4, borderRadius: 12, overflow: "hidden", position: "relative", backgroundColor: C.viewfinder },
  originalImg: { width: "100%", height: "100%" },
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 4 },
  dividerLine: { flex: 1, height: 1, backgroundColor: C.border },
  dividerText: { fontSize: 12, color: C.textMuted, fontWeight: "700", letterSpacing: 1 },
  tapHint: { fontSize: 12, color: C.textMuted, textAlign: "center", marginBottom: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gridItem: { width: (SCREEN_WIDTH - 32 - 8) / 2, aspectRatio: 3 / 4, borderRadius: 10, overflow: "hidden", position: "relative", backgroundColor: C.surface },
  gridImg: { width: "100%", height: "100%" },
  indexBadge: { position: "absolute", top: 8, left: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" },
  indexText: { fontSize: 11, color: C.white, fontWeight: "700" },
  placeholder: { alignItems: "center", justifyContent: "center", gap: 6 },
  placeholderText: { fontSize: 11, color: C.textMuted },
  fullscreen: { flex: 1, backgroundColor: C.black },
  viewerTopBar: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: Platform.OS === "web" ? 16 : 56, paddingHorizontal: 20, paddingBottom: 12, backgroundColor: "rgba(0,0,0,0.5)" },
  viewerCounter: { fontSize: 14, color: C.white, fontWeight: "600" },
  viewerCloseBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", justifyContent: "center", alignItems: "center" },
  viewerCloseBtnText: { fontSize: 16, color: C.white, fontWeight: "700" },
  viewerImageWrap: { width: SCREEN_WIDTH, flex: 1, justifyContent: "center", alignItems: "center" },
  viewerImage: { width: SCREEN_WIDTH, height: "80%" },
});

// ── 相册主页 ──
export default function GalleryScreen({ onClose }: { onClose?: () => void }) {
  const { user, loading: authLoading, logout } = useAuth();
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState<HistoryRecord | null>(null);

  // Server-side records query (only when authenticated)
  const serverRecordsQuery = trpc.records.list.useQuery(undefined, {
    enabled: !!user,
    refetchInterval: (query) => {
      // Poll every 3s if any record is still generating
      const data = query.state.data;
      const hasIncomplete = Array.isArray(data) && data.some((r) => !r.isComplete);
      return hasIncomplete ? 3000 : false;
    },
  });

  const deleteRecordMutation = trpc.records.delete.useMutation();
  const deleteAccountMutation = trpc.account.delete.useMutation();

  const handleLogout = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign Out", style: "destructive", onPress: async () => {
        await logout();
      }},
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete Account",
      "This will permanently delete your account and all your photos. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete Account", style: "destructive", onPress: async () => {
          try {
            await deleteAccountMutation.mutateAsync();
            await logout();
          } catch (e) {
            Alert.alert("Error", "Failed to delete account. Please try again.");
          }
        }},
      ]
    );
  };

  // Sync server records to local state
  useEffect(() => {
    if (serverRecordsQuery.data) {
      setRecords(serverRecordsQuery.data);
      setLoading(false);
    } else if (!user && !authLoading) {
      setLoading(false);
    }
  }, [serverRecordsQuery.data, user, authLoading]);

  // Also load local AsyncStorage records for backward compat (unauthenticated)
  const loadLocalHistory = async () => {
    if (user) return; // skip if authenticated
    try {
      const raw = await AsyncStorage.getItem(HISTORY_STORAGE_KEY);
      setRecords(raw ? JSON.parse(raw) : []);
    } catch (e) {
      console.error("Load history error:", e);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => {
    if (user) {
      serverRecordsQuery.refetch();
    } else {
      loadLocalHistory();
    }
  }, [user]));

  const handleDelete = (id: string) => {
    Alert.alert("Delete Record", "Are you sure you want to delete this record?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        if (user) {
          // Delete from server
          try {
            await deleteRecordMutation.mutateAsync({ recordId: parseInt(id, 10) });
            setRecords((prev) => prev.filter((r) => r.id !== id));
          } catch (e) {
            Alert.alert("Error", "Failed to delete record");
          }
        } else {
          // Delete from local storage
          const updated = records.filter((r) => r.id !== id);
          setRecords(updated);
          await AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
        }
      }},
    ]);
  };

  if (loading) {
    return (
      <View style={[galStyles.fill, galStyles.center, { backgroundColor: C.body }]}>
        <ActivityIndicator size="large" color={C.accent} />
      </View>
    );
  }

  return (
    <View style={[galStyles.fill, { backgroundColor: C.body }]}>
      {/* 顶部导航 */}
      <View style={galStyles.topBar}>
        {onClose ? (
          <TouchableOpacity onPress={onClose} style={galStyles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={galStyles.closeBtnText}>✕</Text>
          </TouchableOpacity>
        ) : <View style={{ width: 40 }} />}
        <Text style={galStyles.topTitle}>My Album</Text>
          <Text style={galStyles.topCount}>{records.length}</Text>
      </View>

      {!user ? (
        // Not logged in — show sign-in prompt
        <View style={[galStyles.fill, galStyles.center, { gap: 16, paddingHorizontal: 40 }]}>
          <View style={galStyles.emptyIconWrap}>
            <Text style={{ fontSize: 36 }}>🔒</Text>
          </View>
          <Text style={galStyles.emptyTitle}>Sign in to save your photos</Text>
          <Text style={galStyles.emptySub}>Your AI-enhanced photos will be saved to your account and synced across devices.</Text>
          <TouchableOpacity
            onPress={() => startOAuthLogin()}
            style={{ marginTop: 8, backgroundColor: C.accent, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 28 }}
          >
            <Text style={{ color: C.white, fontWeight: "700", fontSize: 15 }}>Sign In</Text>
          </TouchableOpacity>
        </View>
      ) : records.length === 0 ? (
        <View style={[galStyles.fill, galStyles.center, { gap: 12, paddingHorizontal: 40 }]}>
          <View style={galStyles.emptyIconWrap}>
            <Text style={{ fontSize: 36 }}>📷</Text>
          </View>
          <Text style={galStyles.emptyTitle}>No photos yet</Text>
          <Text style={galStyles.emptySub}>Take a photo and generate enhancements — they'll appear here automatically</Text>
          {/* Account actions when empty */}
          <View style={galStyles.accountActions}>
            <TouchableOpacity onPress={handleLogout} style={galStyles.logoutBtn} activeOpacity={0.8}>
              <Text style={galStyles.logoutBtnText}>Sign Out</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDeleteAccount} style={galStyles.deleteAccountBtn} activeOpacity={0.8}>
              <Text style={galStyles.deleteAccountBtnText}>Delete Account</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          data={records}
          keyExtractor={(item) => item.id}
          contentContainerStyle={galStyles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => setSelectedRecord(item)}
              activeOpacity={0.88}
              style={[galStyles.card, !item.isComplete && galStyles.cardInProgress]}
            >
              {/* 原图缩略 */}
              <View style={galStyles.thumbWrap}>
                <Image source={{ uri: item.originalUri }} style={galStyles.thumb} resizeMode="cover" />
                {!item.isComplete && (
                  <View style={galStyles.inProgressBadge}>
                    <ActivityIndicator size="small" color={C.white} />
                  </View>
                )}
              </View>

              {/* 右侧内容 */}
              <View style={galStyles.cardRight}>
                <View style={galStyles.cardTopRow}>
                  <Text style={galStyles.cardDate}>{item.createdAt}</Text>
                  {!item.isComplete && (
                    <View style={galStyles.generatingTag}>
                      <Text style={galStyles.generatingTagText}>Generating</Text>
                    </View>
                  )}
                </View>
                <View style={galStyles.previewRow}>
                  {item.generatedImages.slice(0, 4).map((uri, i) => (
                    <Image key={i} source={{ uri }} style={galStyles.previewImg} resizeMode="cover" />
                  ))}
                  {item.generatedImages.length < 4 && Array.from({ length: 4 - item.generatedImages.length }).map((_, i) => (
                    <View key={`ph-${i}`} style={[galStyles.previewImg, galStyles.previewPlaceholder]}>
                      <ActivityIndicator size="small" color={C.accent} />
                    </View>
                  ))}
                </View>
                <Text style={galStyles.cardHint}>
                  {item.isComplete ? "Tap to compare →" : `${item.generatedImages.length}/4 generated`}
                </Text>
              </View>

              {/* 删除按钮 */}
              <TouchableOpacity
                onPress={() => handleDelete(item.id)}
                style={galStyles.deleteBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={galStyles.deleteBtnText}>✕</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          )}
          ListFooterComponent={user ? (
            <View style={galStyles.accountActions}>
              <TouchableOpacity onPress={handleLogout} style={galStyles.logoutBtn} activeOpacity={0.8}>
                <Text style={galStyles.logoutBtnText}>Sign Out</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleDeleteAccount} style={galStyles.deleteAccountBtn} activeOpacity={0.8}>
                <Text style={galStyles.deleteAccountBtnText}>Delete Account</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        />
      )}

      {selectedRecord && (
        <Modal visible transparent animationType="none" statusBarTranslucent>
          <CompareModal record={selectedRecord} onClose={() => setSelectedRecord(null)} />
        </Modal>
      )}
    </View>
  );
}

const galStyles = StyleSheet.create({
  fill: { flex: 1 },
  center: { justifyContent: "center", alignItems: "center" },
  topBar: {
    backgroundColor: C.body,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "web" ? 16 : 52,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  closeBtn: { width: 40, height: 40, borderRadius: 10, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: C.border },
  closeBtnText: { fontSize: 16, color: C.text, fontWeight: "700" },
  topTitle: { fontSize: 16, fontWeight: "700", color: C.text, letterSpacing: 0.5 },
  topCount: { fontSize: 13, color: C.textMuted, minWidth: 40, textAlign: "right" },
  emptyIconWrap: { width: 80, height: 80, borderRadius: 20, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: C.border },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: C.text },
  emptySub: { fontSize: 13, color: C.textMuted, textAlign: "center", lineHeight: 20 },
  listContent: { padding: 16, gap: 12 },
  card: {
    flexDirection: "row",
    backgroundColor: C.surface,
    borderRadius: 14,
    padding: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: C.border,
    position: "relative",
    shadowColor: C.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  cardInProgress: { borderColor: C.accent, borderWidth: 1.5 },
  thumbWrap: { width: 72, height: 92, borderRadius: 8, overflow: "hidden", position: "relative", backgroundColor: C.viewfinder },
  thumb: { width: "100%", height: "100%" },
  inProgressBadge: { position: "absolute", bottom: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(232,98,58,0.85)", alignItems: "center", justifyContent: "center" },
  cardRight: { flex: 1, gap: 6 },
  cardTopRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardDate: { fontSize: 11, color: C.textMuted },
  generatingTag: { backgroundColor: C.accent, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  generatingTagText: { fontSize: 10, color: C.white, fontWeight: "700" },
  previewRow: { flexDirection: "row", gap: 4 },
  previewImg: { width: 40, height: 52, borderRadius: 6, backgroundColor: C.bodyDark },
  previewPlaceholder: { alignItems: "center", justifyContent: "center" },
  cardHint: { fontSize: 11, color: C.accent, fontWeight: "600" },
  deleteBtn: { position: "absolute", top: 8, right: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: C.bodyDark, alignItems: "center", justifyContent: "center" },
  deleteBtnText: { fontSize: 10, color: C.textLight, fontWeight: "700" },
  accountActions: { marginTop: 24, marginHorizontal: 16, marginBottom: 32, gap: 10 },
  logoutBtn: { height: 46, borderRadius: 12, backgroundColor: C.surface, justifyContent: "center", alignItems: "center", borderWidth: 1.5, borderColor: C.border },
  logoutBtnText: { fontSize: 14, color: C.text, fontWeight: "600" },
  deleteAccountBtn: { height: 46, borderRadius: 12, backgroundColor: "transparent", justifyContent: "center", alignItems: "center", borderWidth: 1.5, borderColor: "#E53E3E" },
  deleteAccountBtnText: { fontSize: 14, color: "#E53E3E", fontWeight: "600" },
});
