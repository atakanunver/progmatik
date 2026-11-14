import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import Ozet from "./Ozet";
import Duzenleyici from "./Duzenleyici";

createRoot(document.getElementById("kok")!).render(
  <StrictMode>
    {window.location.pathname.startsWith("/duzenle") ? <Duzenleyici /> : <Ozet />}
  </StrictMode>,
);
