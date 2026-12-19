import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { OtpInput } from "@/components/onboarding/otp-input";

function Harness({
  onComplete,
  invalid,
}: {
  onComplete?: (code: string) => void;
  invalid?: boolean;
}) {
  const [value, setValue] = useState("");
  return (
    <OtpInput value={value} onChange={setValue} onComplete={onComplete} invalid={invalid} />
  );
}

describe("OtpInput", () => {
  it("auto-advances on numeric input and calls onComplete on the 6th digit", () => {
    const onComplete = jest.fn();
    render(<Harness onComplete={onComplete} />);
    const inputs = screen.getAllByRole("textbox");
    expect(inputs).toHaveLength(6);

    "481920".split("").forEach((digit, idx) => {
      fireEvent.change(inputs[idx], { target: { value: digit } });
    });

    expect(onComplete).toHaveBeenCalledWith("481920");
  });

  it("ignores non-numeric characters", () => {
    render(<Harness />);
    const first = screen.getByLabelText("Digit 1 of 6");
    fireEvent.change(first, { target: { value: "a" } });
    expect(first).toHaveValue("");
  });

  it("supports pasting a full 6-digit code with spaces", () => {
    const onComplete = jest.fn();
    render(<Harness onComplete={onComplete} />);
    const first = screen.getByLabelText("Digit 1 of 6");
    fireEvent.paste(first, {
      clipboardData: { getData: () => "481 920" },
    });
    expect(onComplete).toHaveBeenCalledWith("481920");
    expect(screen.getByLabelText("Digit 6 of 6")).toHaveValue("0");
  });

  it("moves back and clears previous digit on Backspace from an empty box", () => {
    render(<Harness />);
    const d1 = screen.getByLabelText("Digit 1 of 6");
    const d2 = screen.getByLabelText("Digit 2 of 6");
    fireEvent.change(d1, { target: { value: "4" } });
    expect(d2).toHaveFocus();
    fireEvent.keyDown(d2, { key: "Backspace" });
    expect(d1).toHaveFocus();
    expect(d1).toHaveValue("");
  });
});
