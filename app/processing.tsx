// This screen is no longer the primary flow.
// The main camera screen now handles generation inline.
// Keeping this as a redirect fallback.
import { useEffect } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";

export default function ProcessingScreen() {
  const { imageUri } = useLocalSearchParams<{ imageUri: string }>();

  useEffect(() => {
    // Redirect back to main camera screen
    router.replace("/");
  }, []);

  return <View style={{ flex: 1, backgroundColor: "#0A0A0F" }} />;
}
