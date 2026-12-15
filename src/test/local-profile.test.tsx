import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { LocalProfileProvider, useLocalProfile } from "@/features/explore/local-profile";
describe("optional local profile privacy", () => {
  beforeEach(() => localStorage.clear());
  it("persists only explicitly saved local preferences across remounts", async () => {
    const first = renderHook(() => useLocalProfile(), { wrapper: LocalProfileProvider });
    await waitFor(() => expect(first.result.current.ready).toBe(true));
    act(() =>
      first.result.current.save({
        name: " Release tester ",
        phone: "",
        preferredArea: "Bellandur",
        budget: "30000",
      }),
    );
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem("toliv-profile-v1") ?? "{}")).toEqual({
        name: "Release tester",
        phone: "",
        preferredArea: "Bellandur",
        budget: "30000",
      }),
    );
    first.unmount();
    const second = renderHook(() => useLocalProfile(), { wrapper: LocalProfileProvider });
    await waitFor(() => expect(second.result.current.profile.name).toBe("Release tester"));
  });
  it("clear removes personal values from persisted preferences", async () => {
    localStorage.setItem(
      "toliv-profile-v1",
      JSON.stringify({
        name: "Release tester",
        phone: "",
        preferredArea: "Bellandur",
        budget: "30000",
      }),
    );
    const hook = renderHook(() => useLocalProfile(), { wrapper: LocalProfileProvider });
    await waitFor(() => expect(hook.result.current.profile.name).toBe("Release tester"));
    act(() => hook.result.current.clear());
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem("toliv-profile-v1") ?? "{}")).toEqual({
        name: "",
        phone: "",
        preferredArea: "",
        budget: "",
      }),
    );
  });
  it("invalid stored profile does not block optional profile use", async () => {
    localStorage.setItem("toliv-profile-v1", "not json");
    const hook = renderHook(() => useLocalProfile(), { wrapper: LocalProfileProvider });
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    expect(hook.result.current.storageError).toBe(true);
  });
});
