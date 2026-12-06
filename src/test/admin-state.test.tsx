import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { applyAction, emptyWorkspace, today } from "@/features/admin/model";
import { addNights } from "@/features/explore/inventory";
import { AdminProvider, adminStorageKey, useAdmin } from "@/features/admin/state";
describe("isolated training persistence", () => {
  beforeEach(() => localStorage.clear());
  it("persists CRUD across remount and does not touch customer storage", async () => {
    localStorage.setItem("toliv-plans-v2", "customer sentinel");
    const first = renderHook(() => useAdmin(), { wrapper: AdminProvider });
    await waitFor(() => expect(first.result.current.ready).toBe(true));
    act(() => first.result.current.dispatch({ type: "training" }));
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(adminStorageKey) ?? "{}")["properties"]).toHaveLength(
        1,
      ),
    );
    first.unmount();
    const second = renderHook(() => useAdmin(), { wrapper: AdminProvider });
    await waitFor(() => expect(second.result.current.w.properties).toHaveLength(1));
    expect(localStorage.getItem("toliv-plans-v2")).toBe("customer sentinel");
  });
  it("undo removes a change but preserves audit event", async () => {
    const hook = renderHook(() => useAdmin(), { wrapper: AdminProvider });
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    act(() => hook.result.current.dispatch({ type: "training" }));
    act(() => hook.result.current.undo());
    expect(hook.result.current.w.properties).toHaveLength(0);
    expect(hook.result.current.w.audit.at(-1)?.action).toBe("undo");
  });
  it("reset clears training records only", async () => {
    localStorage.setItem("toliv-profile-v1", "profile sentinel");
    const hook = renderHook(() => useAdmin(), { wrapper: AdminProvider });
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    act(() => hook.result.current.dispatch({ type: "training" }));
    act(() => hook.result.current.reset());
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(adminStorageKey) ?? "{}")["enquiries"]).toEqual([]),
    );
    expect(localStorage.getItem("toliv-profile-v1")).toBe("profile sentinel");
  });
  it("migrates version-one rate records during load", async () => {
    const w = applyAction(emptyWorkspace(), { type: "training" });
    const { finance, ...old } = w;
    localStorage.setItem(adminStorageKey, JSON.stringify(old));
    const hook = renderHook(() => useAdmin(), { wrapper: AdminProvider });
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    expect(hook.result.current.w.finance.pricing[0]?.nightly).toBe(100000);
    expect(hook.result.current.w.enquiries[0]?.id).toBe(w.enquiries[0]?.id);
  });
  it("invalid workspace returns a recoverable error", async () => {
    localStorage.setItem(adminStorageKey, "not JSON");
    const hook = renderHook(() => useAdmin(), { wrapper: AdminProvider });
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    expect(hook.result.current.error).toContain("could not be read");
  });
});
