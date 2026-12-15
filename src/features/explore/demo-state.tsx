import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { DemoTrip } from "./inventory";
interface DemoState {
  saved: string[];
  compare: string[];
  trips: DemoTrip[];
}
const empty: DemoState = { saved: [], compare: [], trips: [] };
const Context = createContext<{
  state: DemoState;
  ready: boolean;
  storageError: boolean;
  toggleSaved: (id: string) => void;
  toggleCompare: (id: string) => void;
  addTrip: (t: DemoTrip) => void;
  extend: (id: string, to: string) => void;
  reset: () => void;
} | null>(null);
export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoState>(empty);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("toliv-plans-v2");
      if (raw) {
        const parsed = JSON.parse(raw) as { saved?: unknown; compare?: unknown; trips?: unknown };
        setState({
          saved: Array.isArray(parsed.saved)
            ? parsed.saved.filter((x) => typeof x === "string")
            : [],
          compare: Array.isArray(parsed.compare)
            ? parsed.compare.filter((x) => typeof x === "string").slice(0, 3)
            : [],
          trips: Array.isArray(parsed.trips)
            ? (parsed.trips as Array<Record<string, unknown>>)
                .filter(
                  (t) =>
                    t &&
                    typeof t["id"] === "string" &&
                    typeof t["stayId"] === "string" &&
                    typeof t["from"] === "string" &&
                    typeof t["to"] === "string" &&
                    (t["status"] === "Request not sent" || t["status"] === "Local plan"),
                )
                .map((t) => ({
                  ...(t as unknown as DemoTrip),
                  status: "Request not sent" as const,
                }))
            : [],
        });
      }
    } catch {
      setStorageError(true);
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem("toliv-plans-v2", JSON.stringify(state));
      } catch {
        setStorageError(true);
      }
  }, [state, ready]);
  const toggleSaved = (id: string) =>
    setState((s) => ({
      ...s,
      saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [...s.saved, id],
    }));
  const toggleCompare = (id: string) =>
    setState((s) => ({
      ...s,
      compare: s.compare.includes(id)
        ? s.compare.filter((x) => x !== id)
        : s.compare.length < 3
          ? [...s.compare, id]
          : s.compare,
    }));
  return (
    <Context.Provider
      value={{
        state,
        ready,
        storageError,
        toggleSaved,
        toggleCompare,
        addTrip: (t) => setState((s) => ({ ...s, trips: [...s.trips, t] })),
        extend: (id, to) =>
          setState((s) => ({
            ...s,
            trips: s.trips.map((t) =>
              t.id === id ? { ...t, extensionTo: to, status: "Request not sent" as const } : t,
            ),
          })),
        reset: () => setState(empty),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useDemo() {
  const value = useContext(Context);
  if (!value) throw new Error("DemoProvider is required");
  return value;
}
