import "@fontsource-variable/figtree";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.jsx";
import "./styles.css";
import { start } from "./talk.js";
import { deviceLang } from "./texts.js";

document.documentElement.lang = deviceLang;
registerSW({ immediate: true });

// iOS doesn't shrink the page for its keyboard, it slides it up: the screen follows what is really visible
const vv = window.visualViewport, root = document.documentElement.style;
const fit = () => { root.setProperty("--h", `${vv.height}px`); root.setProperty("--top", `${vv.offsetTop}px`); };
if (vv) { fit(); vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); }

start();
createRoot(document.getElementById("root")).render(<App />);
