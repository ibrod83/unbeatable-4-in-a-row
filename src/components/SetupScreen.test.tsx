import { fireEvent, render, screen, within } from "@testing-library/react";
import { createDefaultSetup } from "../controller/GameController";
import i18n from "../i18n/i18n";
import { SetupScreen } from "./SetupScreen";

const veryHardAiStartsNote =
  "On Very Hard, when the AI starts, it is virtually unbeatable.";

describe("SetupScreen", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("opens with the Very Hard red AI selected to start against a yellow human", () => {
    const onStart = vi.fn();
    render(<SetupScreen onStart={onStart} />);
    const red = within(screen.getByRole("group", { name: "Red" }));
    expect(red.getByRole("radio", { name: "AI" })).toBeChecked();
    expect(red.getByLabelText("Difficulty")).toHaveValue("very_hard");
    expect(within(screen.getByRole("group", { name: "Yellow" })).getByRole("radio", { name: "Human" })).toBeChecked();
    expect(screen.getByLabelText("Starts")).toHaveValue("red");
    expect(screen.getByText(veryHardAiStartsNote)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Start game" }));
    expect(onStart).toHaveBeenCalledWith(createDefaultSetup());
  });

  it.each([
    ["Human", "Human", "yellow"], ["AI", "Human", "red"],
    ["Human", "AI", "random"], ["AI", "AI", "random"]
  ])("starts Red %s and Yellow %s with starter %s", (red, yellow, starter) => {
    const onStart = vi.fn();
    render(<SetupScreen onStart={onStart} />);
    fireEvent.change(screen.getByLabelText("Starts"), { target: { value: starter } });
    for (const [color, kind, level] of [["Red", red, "hard"], ["Yellow", yellow, "easy"]]) {
      const seat = within(screen.getByRole("group", { name: color }));
      fireEvent.click(seat.getByRole("radio", { name: kind }));
      if (kind === "AI") {
        fireEvent.change(seat.getByLabelText("Difficulty"), { target: { value: level } });
      } else {
        expect(seat.queryByRole("combobox")).toBeNull();
      }
    }
    expect(screen.queryByText(veryHardAiStartsNote)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Start game" }));
    expect(onStart.mock.calls[0][0]).toMatchObject({
      startMode: starter,
      players: {
        red: { id: "red", kind: red.toLowerCase(), ...(red === "AI" && { aiLevel: "hard" }) },
        yellow: { id: "yellow", kind: yellow.toLowerCase(), ...(yellow === "AI" && { aiLevel: "easy" }) }
      }
    });
  });

  it("shows the very-hard warning only when the AI starts", () => {
    render(<SetupScreen onStart={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Starts"), { target: { value: "yellow" } });
    expect(screen.queryByText(veryHardAiStartsNote)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Starts"), { target: { value: "red" } });
    expect(screen.getByText(veryHardAiStartsNote)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Difficulty"), {
      target: { value: "medium" }
    });

    expect(screen.queryByText(veryHardAiStartsNote)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Difficulty"), {
      target: { value: "very_hard" }
    });

    expect(screen.getByText(veryHardAiStartsNote)).toBeInTheDocument();
  });
});
