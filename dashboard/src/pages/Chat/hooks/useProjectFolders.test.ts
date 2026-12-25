import { renderHook, act } from "@testing-library/react";
import { it, expect, afterEach } from "vitest";
import { useProjectFolders } from "./useProjectFolders";
afterEach(() => localStorage.clear());
it("keeps project chats out of recent and restores archived chats", () => {
  const { result, rerender } = renderHook(
    (user: number) => useProjectFolders(user),
    { initialProps: 1 },
  );
  act(() => result.current.save("", "案件"));
  const id = result.current.active;
  act(() => result.current.move("a", "1", id));
  expect(result.current.includes("a", "1")).toBe(true);
  act(() => result.current.select(""));
  expect(result.current.includes("a", "1")).toBe(false);
  expect(result.current.includes("b", "1")).toBe(true);
  rerender(2);
  expect(result.current.projects).toHaveLength(0);
  rerender(1);
  act(() => result.current.select(id));
  act(() => result.current.remove(true));
  expect(result.current.active).toBe("archive");
  expect(result.current.includes("a", "1")).toBe(true);
  act(() => result.current.restore(id));
  expect(result.current.active).toBe(id);
  expect(result.current.includes("a", "1")).toBe(true);
  act(() => result.current.move("a", "1", ""));
  act(() => result.current.select(""));
  expect(result.current.includes("a", "1")).toBe(true);
});
