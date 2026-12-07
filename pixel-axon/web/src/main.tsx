import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { useStore } from "./state";

// handle for scripted checks and screenshots (tools/shoot.mjs)
(window as unknown as { axon: typeof useStore }).axon = useStore;

// No StrictMode: its double-mounted effects make drei's Html portals drop a label.
createRoot(document.getElementById("root")!).render(<App />);
