// Paketsiz istemci yönlendirmesi: history.pushState + popstate.
import { useEffect, useState } from "react";

const OLAY = "progmatik:yol";

export function git(yol: string) {
  if (yol === window.location.pathname) return;
  window.history.pushState(null, "", yol);
  window.dispatchEvent(new Event(OLAY));
}

export function useYol(): string {
  const [yol, setYol] = useState(window.location.pathname);
  useEffect(() => {
    const guncelle = () => setYol(window.location.pathname);
    window.addEventListener("popstate", guncelle);
    window.addEventListener(OLAY, guncelle);
    return () => {
      window.removeEventListener("popstate", guncelle);
      window.removeEventListener(OLAY, guncelle);
    };
  }, []);
  return yol;
}

/** Sol tıkla gelen bağlantıyı sayfa yenilemeden açar; ctrl/orta tık yeni sekmede açılmaya devam eder. */
export function baglantiTikla(e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = e.currentTarget.getAttribute("href");
  if (!href || !href.startsWith("/") || href.startsWith("/cikti/") || href === "/cikis") return;
  e.preventDefault();
  git(href);
}
