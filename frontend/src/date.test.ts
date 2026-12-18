import { test, expect } from "vitest";
import { local, seconds } from "./date";
test("дата открытия сохраняет UTC при редактировании", () => {
  for (const t of ["2026-01-19T13:40:00Z", "2026-07-12T11:00:00Z"]) {
    expect(seconds(local(Date.parse(t) / 1000))).toBe(Date.parse(t) / 1000);
  }
  expect(seconds("")).toBe(0);
});
