// Uygulama çerçevesi: solda adım menüsü (aSc sırası), sağda sayfa. Telefonda menü üstten açılır.
import { useState } from "react";
import type { Veri } from "./api";
import { baglantiTikla } from "./yonlendir";
import { useVeri } from "./veri";

type Durum = "tamam" | "eksik" | "istege" | "notr";
type Adim = { no?: number; ad: string; yol: string; durum: (v: Veri) => Durum; rozet?: (v: Veri) => string | null };

export const ADIMLAR: Adim[] = [
  { no: 1, ad: "Dersler", yol: "/dersler", durum: (v) => (v.dersler.length ? "tamam" : "eksik") },
  { no: 2, ad: "Derslikler", yol: "/derslikler", durum: (v) => (v.derslikler.length ? "tamam" : "istege") },
  { no: 3, ad: "Öğretmenler", yol: "/ogretmenler", durum: (v) => (v.ogretmenler.length ? "tamam" : "eksik") },
  { no: 4, ad: "Günlük ders sayısı", yol: "/gunluk", durum: () => "tamam" },
  {
    no: 5,
    ad: "Sınıfta okutulan dersler",
    yol: "/sinif-dersleri",
    durum: (v) => (v.siniflar.length && v.atamalar.length ? "tamam" : "eksik"),
  },
  {
    no: 6,
    ad: "Ders dağıtımı",
    yol: "/dagitim",
    durum: (v) => (v.atamalar.length && v.atamalar.every((a) => a.ogretmen_id !== null) ? "tamam" : "eksik"),
    rozet: (v) => {
      const n = v.atamalar.filter((a) => a.ogretmen_id === null).length;
      return n ? `${n} boşta` : null;
    },
  },
  {
    no: 7,
    ad: "Program üret",
    yol: "/uret",
    durum: (v) => (v.kontrol.hatalar.length ? "eksik" : "notr"),
    rozet: (v) => (v.kontrol.hatalar.length ? `${v.kontrol.hatalar.length} hata` : null),
  },
  { no: 8, ad: "Elle düzenle", yol: "/duzenle", durum: () => "notr" },
  { no: 9, ad: "Raporlar ve çıktı", yol: "/raporlar", durum: () => "notr" },
];

function Isaret({ no, durum, aktif }: { no?: number; durum: Durum; aktif: boolean }) {
  const renk =
    durum === "tamam"
      ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/40"
      : durum === "eksik"
        ? "bg-rose-500/10 text-rose-300 ring-rose-500/40"
        : aktif
          ? "bg-indigo-500/15 text-indigo-200 ring-indigo-400/50"
          : "bg-slate-900 text-slate-400 ring-slate-700";
  return (
    <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold ring-1 ${renk}`}>
      {durum === "tamam" ? "✓" : no}
    </span>
  );
}

function Menu({ yol, kapat }: { yol: string; kapat?: () => void }) {
  const { veri } = useVeri();
  const aktifMi = (y: string) => (y === "/" ? yol === "/" : yol === y || yol.startsWith(`${y}/`));
  const tikla = (e: React.MouseEvent<HTMLAnchorElement>) => {
    baglantiTikla(e);
    kapat?.();
  };
  return (
    <nav aria-label="Adımlar" className="flex flex-col gap-0.5">
      <a
        href="/"
        onClick={tikla}
        aria-current={aktifMi("/") ? "page" : undefined}
        className={`mb-3 flex h-9 items-center gap-3 rounded-md px-2.5 text-sm transition-colors ${
          aktifMi("/") ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
        }`}
      >
        <span className="grid size-6 place-items-center text-slate-500" aria-hidden="true">
          ◇
        </span>
        Özet
      </a>
      <p className="mb-1 px-2.5 text-xs text-slate-500">Veriler</p>
      {ADIMLAR.map((a) => {
        const aktif = aktifMi(a.yol);
        const durum = veri ? a.durum(veri) : "notr";
        const rozet = veri && a.rozet ? a.rozet(veri) : null;
        return (
          <div key={a.yol}>
            {a.no === 7 && <p className="mb-1 mt-4 px-2.5 text-xs text-slate-500">Program</p>}
            <a
              href={a.yol}
              onClick={tikla}
              aria-current={aktif ? "page" : undefined}
              className={`flex min-h-9 items-center gap-3 rounded-md px-2.5 py-1.5 text-sm transition-colors ${
                aktif ? "bg-slate-800 text-white" : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
              }`}
            >
              <Isaret no={a.no} durum={durum} aktif={aktif} />
              <span className="min-w-0 flex-1 leading-tight">{a.ad}</span>
              {rozet && <span className="shrink-0 text-xs tabular-nums text-amber-300">{rozet}</span>}
              {durum === "istege" && <span className="shrink-0 text-xs text-slate-500">isteğe bağlı</span>}
            </a>
          </div>
        );
      })}
    </nav>
  );
}

function Marka() {
  return (
    <a href="/" onClick={baglantiTikla} className="flex items-center gap-2.5">
      {/* Işaret: haftalık ızgara içinde iki dolu hücre */}
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" className="fill-indigo-500/15 stroke-indigo-400" strokeWidth="1.5" />
        <path d="M2 9h20M2 15h20M9 2v20M15 2v20" className="stroke-indigo-400/40" strokeWidth="1" />
        <rect x="9.5" y="9.5" width="5" height="5" className="fill-indigo-300" />
        <rect x="15.5" y="15.5" width="5" height="5" rx="1" className="fill-emerald-300" />
      </svg>
      <span className="leading-tight">
        <span className="block text-sm font-bold tracking-tight text-white">Progmatik</span>
        <span className="block text-xs text-slate-500">Ders programı planlayıcı</span>
      </span>
    </a>
  );
}

export default function Kabuk({ yol, children }: { yol: string; children: React.ReactNode }) {
  const [acik, setAcik] = useState(false);
  const { hata } = useVeri();
  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] print:block print:bg-white">
      <aside className="sticky top-0 hidden h-screen flex-col gap-6 overflow-y-auto border-r border-slate-800/80 px-3 py-5 lg:flex print:hidden">
        <div className="px-2">
          <Marka />
        </div>
        <Menu yol={yol} />
        <a href="/cikis" className="mt-auto rounded-md px-2.5 py-2 text-sm text-slate-500 transition-colors hover:bg-rose-500/10 hover:text-rose-300">
          Çıkış
        </a>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-800 bg-slate-950/95 px-4 lg:hidden print:hidden">
        <Marka />
        <button
          type="button"
          onClick={() => setAcik(true)}
          className="h-11 rounded-md border border-slate-700 px-4 text-sm text-slate-200"
          aria-expanded={acik}
        >
          Menü
        </button>
      </header>
      {acik && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-slate-950 px-4 py-4 lg:hidden" role="dialog" aria-label="Menü">
          <div className="mb-5 flex items-center justify-between">
            <Marka />
            <button type="button" onClick={() => setAcik(false)} className="h-11 rounded-md border border-slate-700 px-4 text-sm">
              Kapat
            </button>
          </div>
          <Menu yol={yol} kapat={() => setAcik(false)} />
          <a href="/cikis" className="mt-6 block rounded-md px-2.5 py-3 text-sm text-rose-300">
            Çıkış
          </a>
        </div>
      )}

      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8 print:p-0">
        {hata && (
          <div role="alert" className="mb-6 rounded-lg border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200 print:hidden">
            Veriler yüklenemedi: {hata}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
