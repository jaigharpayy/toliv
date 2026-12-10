import "@testing-library/jest-dom/vitest";

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// Catalogue data comes from the backend at runtime; tests use the seed-derived fixture.
import { beforeEach } from "vitest";
import { primeFixtureCatalogue } from "./catalogue-fixture";
// Primed at load too, because some suites build test.each tables from the catalogue.
primeFixtureCatalogue();
beforeEach(() => primeFixtureCatalogue());
