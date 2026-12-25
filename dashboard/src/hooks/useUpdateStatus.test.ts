import { expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useUpdateStatus } from "./useUpdateStatus";

it("ignores legacy releases and never polls for upgrades", () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  try {
    const { result } = renderHook(useUpdateStatus);
    window.dispatchEvent(new Event("focus"));
    expect(result.current.hasUpdate).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  } finally {
    fetchSpy.mockRestore();
  }
});
