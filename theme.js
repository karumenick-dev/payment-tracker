// Light/dark mode. Loaded in <head> so the page never flashes the wrong theme.
(() => {
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch {}
  const system = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  root.dataset.theme = saved || system;

  document.addEventListener("DOMContentLoaded", () => {
    const buttons = document.querySelectorAll(".theme-toggle");
    const paint = () => {
      const dark = root.dataset.theme === "dark";
      for (const b of buttons) {
        b.querySelector("i").className = "fa-solid " + (dark ? "fa-sun" : "fa-moon");
        b.querySelector("span").textContent = dark ? "Light" : "Dark";
        b.setAttribute("aria-label", `Switch to ${dark ? "light" : "dark"} mode`);
      }
    };
    for (const b of buttons) {
      b.addEventListener("click", () => {
        root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
        try { localStorage.setItem("theme", root.dataset.theme); } catch {}
        paint();
      });
    }
    paint();
  });
})();