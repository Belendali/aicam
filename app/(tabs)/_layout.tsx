import { Tabs } from "expo-router";
import { HapticTab } from "@/components/haptic-tab";
import { IconSymbol } from "@/components/ui/icon-symbol";

export default function TabLayout() {

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarStyle: { display: "none" },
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
