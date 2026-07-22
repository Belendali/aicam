import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HapticTab } from "@/components/haptic-tab";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { Platform } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { useFlowPhase } from "@/lib/flow-context";

export default function TabLayout() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { flowPhase } = useFlowPhase();
  const bottomPadding = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);
  const tabBarHeight = 56 + bottomPadding;

  // 只有在相机页面才显示 Tab Bar
  const isTabBarVisible = flowPhase === "camera";

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarStyle: isTabBarVisible
          ? {
              paddingTop: 8,
              paddingBottom: bottomPadding,
              height: tabBarHeight,
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              borderTopWidth: 0.5,
            }
          : { display: "none" },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "500",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "相机",
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="camera.fill" color={color} />,
        }}
      />
      {/* gallery 和 assets 路由保留但不显示在 Tab Bar 中 */}
      <Tabs.Screen
        name="gallery"
        options={{
          href: null, // 从 Tab Bar 隐藏
        }}
      />
      <Tabs.Screen
        name="assets"
        options={{
          href: null, // 从 Tab Bar 隐藏
        }}
      />
    </Tabs>
  );
}
