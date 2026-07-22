import { createContext, useContext, useState, type ReactNode } from "react";

type FlowPhase = "camera" | "confirm" | "generating" | "results";

interface FlowContextType {
  flowPhase: FlowPhase;
  setFlowPhase: (phase: FlowPhase) => void;
}

const FlowContext = createContext<FlowContextType>({
  flowPhase: "camera",
  setFlowPhase: () => {},
});

export function FlowProvider({ children }: { children: ReactNode }) {
  const [flowPhase, setFlowPhase] = useState<FlowPhase>("camera");
  return (
    <FlowContext.Provider value={{ flowPhase, setFlowPhase }}>
      {children}
    </FlowContext.Provider>
  );
}

export function useFlowPhase() {
  return useContext(FlowContext);
}
