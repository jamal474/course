export const THEME_KEY = "course-app:theme";

/**
 * Runs before the page paints: applies the saved theme, or the system
 * preference when nothing is saved, so the page never flashes the wrong theme.
 */
export const themeScript = `(() => {
  try {
    const saved = localStorage.getItem(${JSON.stringify(THEME_KEY)});
    const dark = saved ? saved === "dark" : !window.matchMedia("(prefers-color-scheme: light)").matches;
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  } catch {}
})();`;
