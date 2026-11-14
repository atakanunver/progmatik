// Yol -> sayfa. Sunucu bu yolların hepsine aynı index.html'i verir.
import Duzenleyici from "./Duzenleyici";
import Kabuk from "./Kabuk";
import Ozet from "./Ozet";
import Dagitim from "./sayfalar/Dagitim";
import Dersler from "./sayfalar/Dersler";
import Derslikler from "./sayfalar/Derslikler";
import Gunluk from "./sayfalar/Gunluk";
import Ogretmenler from "./sayfalar/Ogretmenler";
import Raporlar from "./sayfalar/Raporlar";
import SinifDersleri from "./sayfalar/SinifDersleri";
import Uret from "./sayfalar/Uret";
import { useYol } from "./yonlendir";
import { VeriSaglayici } from "./veri";

const SAYFALAR: Record<string, () => React.ReactNode> = {
  "/": () => <Ozet />,
  "/dersler": () => <Dersler />,
  "/derslikler": () => <Derslikler />,
  "/ogretmenler": () => <Ogretmenler />,
  "/gunluk": () => <Gunluk />,
  "/sinif-dersleri": () => <SinifDersleri />,
  "/dagitim": () => <Dagitim />,
  "/uret": () => <Uret />,
  "/duzenle": () => <Duzenleyici />,
  "/raporlar": () => <Raporlar />,
};

export default function App() {
  const yol = useYol();
  const kok = `/${yol.split("/")[1] || ""}`;
  const sayfa = SAYFALAR[kok];
  return (
    <VeriSaglayici>
      <Kabuk yol={yol}>
        {/* key: yol değişince sayfa sıfırdan kurulur (ör. /duzenle/3 -> /duzenle/4) */}
        {sayfa ? <div key={yol}>{sayfa()}</div> : <p className="text-sm text-slate-400">Sayfa bulunamadı.</p>}
      </Kabuk>
    </VeriSaglayici>
  );
}
