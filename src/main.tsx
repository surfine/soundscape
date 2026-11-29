import { render } from "preact";
import { App } from "./pocket-player/App.tsx";
import "./pocket-player/styles.css";

const mount = document.getElementById("app");
if (mount) {
  render(<App />, mount);
}
