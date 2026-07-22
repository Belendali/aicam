import { createContext, useContext, useState, useRef, type ReactNode } from "react";

export type FlowPhase = "camera" | "confirm" | "generating" | "results";

// 后台生成任务的状态
export interface BackgroundTask {
  taskId: string;
  historyId: string;
  capturedUri: string;
  generatedCount: number; // 已生成张数
  isDone: boolean;
}

interface FlowContextType {
  // 当前前台流程阶段
  flowPhase: FlowPhase;
  setFlowPhase: (phase: FlowPhase) => void;

  // 后台任务（关闭 loading 后仍在轮询）
  backgroundTask: BackgroundTask | null;
  setBackgroundTask: (task: BackgroundTask | null) => void;
  updateBackgroundTaskProgress: (taskId: string, count: number, isDone: boolean) => void;

  // 是否有任务正在后台生成（用于相册图标角标）
  isGeneratingInBackground: boolean;
}

const FlowContext = createContext<FlowContextType>({
  flowPhase: "camera",
  setFlowPhase: () => {},
  backgroundTask: null,
  setBackgroundTask: () => {},
  updateBackgroundTaskProgress: () => {},
  isGeneratingInBackground: false,
});

export function FlowProvider({ children }: { children: ReactNode }) {
  const [flowPhase, setFlowPhase] = useState<FlowPhase>("camera");
  const [backgroundTask, setBackgroundTask] = useState<BackgroundTask | null>(null);

  const updateBackgroundTaskProgress = (taskId: string, count: number, isDone: boolean) => {
    setBackgroundTask((prev) => {
      if (!prev || prev.taskId !== taskId) return prev;
      return { ...prev, generatedCount: count, isDone };
    });
  };

  const isGeneratingInBackground = !!backgroundTask && !backgroundTask.isDone;

  return (
    <FlowContext.Provider value={{
      flowPhase,
      setFlowPhase,
      backgroundTask,
      setBackgroundTask,
      updateBackgroundTaskProgress,
      isGeneratingInBackground,
    }}>
      {children}
    </FlowContext.Provider>
  );
}

export function useFlowPhase() {
  return useContext(FlowContext);
}
