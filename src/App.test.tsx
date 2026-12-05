import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect } from "react";
import {
  MemoryRouter,
  useLocation,
  useNavigate,
  type NavigateFunction
} from "react-router-dom";
import App from "./App";
import i18n from "./i18n/i18n";

type RouterProbeProps = {
  onNavigateReady: (navigate: NavigateFunction) => void;
  onPathChange: (path: string) => void;
};

function RouterProbe({ onNavigateReady, onPathChange }: RouterProbeProps) {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    onNavigateReady(navigate);
  }, [navigate, onNavigateReady]);

  useEffect(() => {
    onPathChange(location.pathname);
  }, [location.pathname, onPathChange]);

  return null;
}

function renderApp(initialEntries: string[] = ["/"], initialIndex?: number) {
  let currentPath = "";
  let navigate: NavigateFunction | null = null;

  render(
    <MemoryRouter initialEntries={initialEntries} initialIndex={initialIndex}>
      <App />
      <RouterProbe
        onNavigateReady={(nextNavigate) => {
          navigate = nextNavigate;
        }}
        onPathChange={(path) => {
          currentPath = path;
        }}
      />
    </MemoryRouter>
  );

  return {
    getPath: () => currentPath,
    go(delta: number) {
      const navigateInRouter = navigate;

      if (!navigateInRouter) {
        throw new Error("Router navigate function was not initialized.");
      }

      act(() => {
        void navigateInRouter(delta);
      });
    }
  };
}

function startHumanFirstGame() {
  fireEvent.change(screen.getByLabelText("Starts"), { target: { value: "yellow" } });
  fireEvent.click(screen.getByRole("button", { name: "Start game" }));
}

describe("App routing", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("returns from an active game to setup with browser back", async () => {
    const router = renderApp();

    startHumanFirstGame();

    await waitFor(() => {
      expect(router.getPath()).toBe("/play");
      expect(screen.getByTestId("game-board")).toBeInTheDocument();
    });

    router.go(-1);

    await waitFor(() => {
      expect(router.getPath()).toBe("/");
      expect(screen.getByRole("heading", { name: "New game" })).toBeInTheDocument();
    });
    expect(screen.queryByTestId("game-board")).not.toBeInTheDocument();
  });

  it("does not restore the game when browser forward reaches the old play entry", async () => {
    const router = renderApp();

    startHumanFirstGame();

    await waitFor(() => {
      expect(router.getPath()).toBe("/play");
      expect(screen.getByTestId("game-board")).toBeInTheDocument();
    });

    router.go(-1);

    await waitFor(() => {
      expect(router.getPath()).toBe("/");
      expect(screen.queryByTestId("game-board")).not.toBeInTheDocument();
    });

    router.go(1);

    await waitFor(() => {
      expect(router.getPath()).toBe("/");
      expect(screen.getByRole("heading", { name: "New game" })).toBeInTheDocument();
    });
    expect(screen.queryByTestId("game-board")).not.toBeInTheDocument();
  });

  it("does not leave a duplicate setup entry when the in-game back control is used", async () => {
    const router = renderApp(["/previous", "/"], 1);

    startHumanFirstGame();

    await waitFor(() => {
      expect(router.getPath()).toBe("/play");
      expect(screen.getByTestId("game-board")).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole("link", { name: "Back to setup" })[1]);

    await waitFor(() => {
      expect(router.getPath()).toBe("/");
      expect(screen.getByRole("heading", { name: "New game" })).toBeInTheDocument();
    });

    router.go(-1);

    await waitFor(() => {
      expect(router.getPath()).toBe("/previous");
    });
  });

  it("redirects direct play route visits back to setup", async () => {
    const router = renderApp(["/play"]);

    await waitFor(() => {
      expect(router.getPath()).toBe("/");
      expect(screen.getByRole("heading", { name: "New game" })).toBeInTheDocument();
    });
  });
});

describe("changing players during a match", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("stops a live AI-vs-AI worker when navigation unmounts the game", async () => {
    const postMessage = vi.fn();
    const terminate = vi.fn();
    class PendingWorker extends EventTarget {
      postMessage = postMessage;
      terminate = terminate;
    }
    vi.stubGlobal("Worker", PendingWorker);
    await i18n.changeLanguage("he");
    vi.useFakeTimers();
    renderApp();
    const yellow = within(screen.getByRole("group", { name: i18n.t("players.yellow") }));
    fireEvent.click(yellow.getByRole("radio", { name: i18n.t("players.ai") }));
    fireEvent.click(screen.getByRole("button", { name: i18n.t("setup.start") }));
    act(() => vi.advanceTimersByTime(1000));
    expect(postMessage).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("link", { name: i18n.t("accessibility.statement") }));
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("game-board")).not.toBeInTheDocument();
  });

  it.each(["en", "he", "th"])("plays both colors, cancels and applies an AI takeover in %s", async (language) => {
    await i18n.changeLanguage(language);
    vi.useFakeTimers();
    renderApp();
    const t = i18n.t.bind(i18n);
    const red = () => within(screen.getByRole("group", { name: t("players.red") }));
    const edit = () => fireEvent.click(screen.getByRole("button", { name: t("game.changePlayers") }));
    const apply = () => fireEvent.click(screen.getByRole("button", { name: t("game.applyResume") }));
    fireEvent.click(red().getByRole("radio", { name: t("players.human") }));
    fireEvent.change(screen.getByLabelText(t("setup.starter")), { target: { value: "red" } });
    fireEvent.click(screen.getByRole("button", { name: t("setup.start") }));
    expect(screen.getByTestId("game-board")).toHaveAttribute("dir", "ltr");
    const board = screen.getByRole("group", { name: t("game.board") });
    fireEvent.keyDown(board, { key: "1" });
    act(() => vi.advanceTimersByTime(600));
    fireEvent.click(screen.getByTestId("column-button-1"));
    act(() => vi.advanceTimersByTime(600));
    const checkerCount = () => board.parentElement!.querySelectorAll("[data-column] > span:nth-child(2)").length;
    expect(checkerCount()).toBe(2);
    edit();
    expect(screen.getByTestId("column-button-0")).toBeDisabled();
    fireEvent.click(red().getByRole("radio", { name: t("players.ai") }));
    fireEvent.click(screen.getByRole("button", { name: t("game.cancel") }));
    expect(screen.getByText(t("game.turn", { player: t("players.player1") }))).toBeVisible();
    edit();
    expect(red().getByRole("radio", { name: t("players.human") })).toBeChecked();
    fireEvent.click(red().getByRole("radio", { name: t("players.ai") }));
    fireEvent.change(red().getByLabelText(t("setup.difficulty")), { target: { value: "easy" } });
    apply();
    expect(checkerCount()).toBe(2);
    expect(screen.getByTestId("ai-thinking-spinner")).toBeVisible();
    act(() => vi.advanceTimersByTime(1000));
    expect(checkerCount()).toBe(3);
    expect(screen.getByTestId("column-button-0")).toBeEnabled();
    expect(screen.getByText(t("game.starter", { player: t("players.ai"), color: t("players.red") }))).toBeVisible();
    edit();
    fireEvent.click(red().getByRole("radio", { name: t("players.human") }));
    apply();
    expect(screen.getByText(t("game.turn", { player: t("players.player2") }))).toBeVisible();
    expect(screen.getByText(t("game.starter", { player: t("players.player1"), color: t("players.red") }))).toBeVisible();
    expect(checkerCount()).toBe(3);
  });
});
