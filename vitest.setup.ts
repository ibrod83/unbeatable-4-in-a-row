import "@testing-library/jest-dom/vitest";

// jsdom doesn't implement the native dialog lifecycle. Real-browser checks cover focus and Escape.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
}
