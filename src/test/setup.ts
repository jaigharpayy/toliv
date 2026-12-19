import "@testing-library/jest-dom/vitest";

if (typeof globalThis.localStorage === "undefined") {
  const values = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, String(value)),
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  Object.defineProperty(window, "localStorage", { configurable: true, value: storage });
}

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Element.prototype.scrollIntoView = () => {};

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
