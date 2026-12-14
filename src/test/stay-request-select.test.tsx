import { beforeAll, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { StayRequestPage } from "@/features/stay-request/landing";
import { areaGroups } from "@/features/stay-request/requirement";

// Radix Select relies on a few DOM APIs jsdom does not implement. Mock them so the
// listbox can open during these presentational regression tests.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

const openArea = () => {
  const trigger = screen.getByRole("combobox", { name: /Area or landmark/i });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  return trigger;
};

describe("stay-request dropdowns migrated to Radix Select", () => {
  it("renders the area control as a combobox showing the placeholder, not a sentinel", () => {
    render(<StayRequestPage utm={{}} />);
    const trigger = screen.getByRole("combobox", { name: /Area or landmark/i });
    expect(trigger).toBeInTheDocument();
    // Empty requirement → placeholder text, never an internal sentinel value.
    expect(trigger).toHaveTextContent(/Select one/i);
    expect(trigger.textContent).not.toMatch(/__sr/);
  });

  it("preserves the grouped locality options and the 'Other / not sure' choice", () => {
    render(<StayRequestPage utm={{}} />);
    openArea();
    const listbox = screen.getByRole("listbox");
    expect(within(listbox).getByRole("option", { name: "Other / not sure" })).toBeInTheDocument();

    const first = areaGroups[0]!;
    // Group heading preserved.
    expect(within(listbox).getByText(first.name)).toBeInTheDocument();
    // "<name> (anywhere)" option preserved with its exact value/label.
    expect(
      within(listbox).getByRole("option", { name: `${first.name} (anywhere)` }),
    ).toBeInTheDocument();
    // Landmark sub-options preserved.
    if (first.landmarks[0]) {
      expect(
        within(listbox).getByRole("option", { name: `Near ${first.landmarks[0]}` }),
      ).toBeInTheDocument();
    }
  });

  it("selecting a grouped option updates the trigger value", () => {
    render(<StayRequestPage utm={{}} />);
    openArea();
    const option = screen.getByRole("option", { name: "Other / not sure" });
    fireEvent.click(option);
    expect(screen.getByRole("combobox", { name: /Area or landmark/i })).toHaveTextContent(
      "Other / not sure",
    );
  });
});
