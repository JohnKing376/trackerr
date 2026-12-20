export type Theme = "system" | "light" | "dark";

export function applyTheme(theme: Theme) {
  try {
    localStorage.setItem("trackerr-theme", theme);
  } catch {}
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function storedTheme(): Theme {
  try {
    return (localStorage.getItem("trackerr-theme") as Theme) || "system";
  } catch {
    return "system";
  }
}
