// Web 平台 stub：expo-media-library 不支持 Web
export async function saveToLibraryAsync(_uri: string): Promise<void> {
  console.warn("saveToLibraryAsync is not supported on web");
}

export function usePermissions(): [{ granted: boolean } | null, () => Promise<{ granted: boolean }>] {
  return [{ granted: false }, async () => ({ granted: false })];
}
