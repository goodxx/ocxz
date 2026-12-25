import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import UpdateConfig from "./UpdateConfig";

it("shows only the local product version without installation actions", () => {
  render(<UpdateConfig />);
  expect(screen.getByText(/小筑 v0\.0\.0/)).toBeInTheDocument();
  expect(screen.queryByRole("button")).toBeNull();
});
