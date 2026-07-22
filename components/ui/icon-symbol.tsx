// Fallback for using MaterialIcons on Android and web.

import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { SymbolWeight, SymbolViewProps } from "expo-symbols";
import { ComponentProps } from "react";
import { OpaqueColorValue, type StyleProp, type TextStyle } from "react-native";

type IconMapping = Record<SymbolViewProps["name"], ComponentProps<typeof MaterialIcons>["name"]>;
type IconSymbolName = keyof typeof MAPPING;

/**
 * Add your SF Symbols to Material Icons mappings here.
 * - see Material Icons in the [Icons Directory](https://icons.expo.fyi).
 * - see SF Symbols in the [SF Symbols](https://developer.apple.com/sf-symbols/) app.
 */
const MAPPING = {
  "house.fill": "home",
  "paperplane.fill": "send",
  "chevron.left.forwardslash.chevron.right": "code",
  "chevron.right": "chevron-right",
  "camera.fill": "camera-alt",
  "photo.on.rectangle": "photo-library",
  "photo.fill": "photo",
  "sparkles": "auto-awesome",
  "wand.and.stars": "auto-fix-high",
  "arrow.left": "arrow-back",
  "xmark": "close",
  "square.and.arrow.down": "save-alt",
  "square.and.arrow.up": "ios-share",
  "bolt.fill": "flash-on",
  "bolt.slash.fill": "flash-off",
  "arrow.triangle.2.circlepath": "flip-camera-ios",
  "checkmark.circle.fill": "check-circle",
  "face.smiling": "sentiment-satisfied",
  "person.fill": "person",
  "paintbrush.fill": "brush",
  "figure.stand": "accessibility",
  "arrow.clockwise": "refresh",
  "swatchpalette.fill": "palette",
  "star.fill": "star",
  "grid.circle.fill": "grid-view",
} as IconMapping;

/**
 * An icon component that uses native SF Symbols on iOS, and Material Icons on Android and web.
 * This ensures a consistent look across platforms, and optimal resource usage.
 * Icon `name`s are based on SF Symbols and require manual mapping to Material Icons.
 */
export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: string | OpaqueColorValue;
  style?: StyleProp<TextStyle>;
  weight?: SymbolWeight;
}) {
  return <MaterialIcons color={color} size={size} name={MAPPING[name]} style={style} />;
}
