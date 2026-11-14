import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import Ozet from "./Ozet";

createRoot(document.getElementById("kok")!).render(
  <StrictMode>
    <Ozet />
  </StrictMode>,
);
