import { render } from "preact";
import { SoundscapeApp } from "./App.tsx";
import "./styles.css";

const mount = document.getElementById("app");
if (mount) {
  render(<SoundscapeApp />, mount);
}
