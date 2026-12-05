import { migrateFinance } from "./finance-model";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  applyAction,
  emptyFilters,
  emptyWorkspace,
  id,
  workspaceSchema,
  type Action,
  type Filters,
  type Workspace,
} from "./model";
export const adminStorageKey = "xplore-admin-training-v1";
const Context = createContext<{
  w: Workspace;
  ready: boolean;
  error: string;
  notice: string;
  filters: Filters;
  setFilters: (f: Filters) => void;
  dispatch: (a: Action) => boolean;
  undo: () => void;
  canUndo: boolean;
  reset: () => void;
  dismiss: () => void;
} | null>(null);
export function AdminProvider({ children }: { children: ReactNode }) {
  const [w, setW] = useState<Workspace>(emptyWorkspace);
  const current = useRef(w);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const history = useRef<Workspace[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(adminStorageKey);
      if (raw) {
        const parsed = workspaceSchema.safeParse(migrateFinance(JSON.parse(raw)));
        if (!parsed.success) throw new Error("Invalid workspace");
        current.current = parsed.data;
        setW(parsed.data);
      }
    } catch {
      setError("Stored training records could not be read. Reset the local workspace to recover.");
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(adminStorageKey, JSON.stringify(w));
      } catch {
        setError("This browser cannot persist training records. Changes remain in memory only.");
      }
  }, [w, ready]);
  const dispatch = (a: Action) => {
    try {
      const next = applyAction(current.current, a);
      const locked = ["invoiceIssue", "invoiceVoid", "payment", "credit"].includes(a.type);
      history.current = locked ? [] : [...history.current.slice(-9), current.current];
      current.current = next;
      setW(next);
      setCanUndo(history.current.length > 0);
      setError("");
      setNotice("Local training change saved.");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update local records.");
      setNotice("");
      return false;
    }
  };
  const undo = () => {
    const previous = history.current.pop();
    if (!previous) return;
    const next = {
      ...previous,
      audit: [
        ...current.current.audit,
        {
          id: id("audit"),
          at: new Date().toISOString(),
          actor: "Local operator (not authenticated)",
          action: "undo",
          entity: "workspace",
        },
      ],
    };
    current.current = next;
    setW(next);
    setCanUndo(history.current.length > 0);
    setError("");
    setNotice("Last local change undone.");
  };
  const reset = () => {
    const next = emptyWorkspace();
    current.current = next;
    setW(next);
    history.current = [];
    setCanUndo(false);
    setFilters(emptyFilters);
    setError("");
    setNotice("Training workspace reset. Customer selections were not changed.");
  };
  return (
    <Context.Provider
      value={{
        w,
        ready,
        error,
        notice,
        filters,
        setFilters,
        dispatch,
        undo,
        canUndo,
        reset,
        dismiss: () => {
          setError("");
          setNotice("");
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAdmin() {
  const context = useContext(Context);
  if (!context) throw new Error("AdminProvider required");
  return context;
}
