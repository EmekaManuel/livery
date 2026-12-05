"use client";

export function ThemeToggle() {
  function flip() {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try {
      localStorage.setItem("theme", root.dataset.theme);
    } catch {
      // Storage can be blocked; the choice then lasts until the page is reloaded.
    }
  }
  return (
    <button type="button" className="quiet icon" onClick={flip} aria-label="Switch between light and dark" title="Light or dark">
      ◐
    </button>
  );
}
