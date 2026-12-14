import "@testing-library/jest-dom/vitest";
import { IDBFactory } from "fake-indexeddb";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

beforeEach(() => {
  // A fresh database per test keeps saved plans from leaking between tests.
  globalThis.indexedDB = new IDBFactory();
});

afterEach(() => cleanup());
