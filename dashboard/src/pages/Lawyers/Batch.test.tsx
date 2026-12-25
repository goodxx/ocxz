import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "antd";
import { it, expect, vi } from "vitest";
import Batch from "./Batch";
import { requestUpload } from "../../api/request";

vi.mock("../../api/request", () => ({
  requestUpload: vi.fn(),
  requestBlob: vi.fn(),
}));
it("requires review for each file and omits covered lines from the merged excerpt", async () => {
  const apply = vi.fn();
  const page = {
    image: "",
    width: 50,
    height: 50,
    lines: [
      { text: "13800138000", box: [0, 0, 25, 10], hide: true },
      { text: "公开简介", box: [0, 25, 25, 40], hide: false },
    ],
  };
  vi.mocked(requestUpload).mockResolvedValue([page]);
  const { container } = render(
    <App>
      <Batch apply={apply} />
    </App>,
  );
  fireEvent.change(container.querySelector("input")!, {
    target: { files: [new File(["x"], "a.pdf"), new File(["y"], "b.png")] },
  });
  await waitFor(() => expect(requestUpload).toHaveBeenCalledTimes(2));
  const merge = await screen.findByRole("button", { name: "汇总脱敏摘录" });
  expect(merge).toBeDisabled();
  fireEvent.click(await screen.findByText("确认本页并继续"));
  expect(merge).toBeDisabled();
  fireEvent.click(screen.getByText("确认本页并继续"));
  fireEvent.click(merge);
  expect(apply).toHaveBeenCalledTimes(1);
  const text = apply.mock.calls[0][1];
  expect(text).not.toContain("13800138000");
  expect(text.match(/公开简介/g)).toHaveLength(2);
  expect(text).toContain("材料 2");
});
