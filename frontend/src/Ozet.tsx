import { useEffect, useState } from "react";
import { motion } from "framer-motion";

type OzetVeri = {
  gun: number;
  saat: number;
  ders_sayisi: number;
  sinif_sayisi: number;
  ogretmen_sayisi: number;
  atama_sayisi: number;
  hata_sayisi: number;
  uyari_sayisi: number;
  cozum_sayisi: number;
  yayinda: { id: number; ad: string; zaman: string } | null;
};

const MENU = [
  { ad: "Özet", yol: "/" },
  { ad: "Genel", yol: "/genel" },
  { ad: "Dersler", yol: "/dersler" },
  { ad: "Sınıflar", yol: "/siniflar" },
  { ad: "Öğretmenler", yol: "/ogretmenler" },
  { ad: "Ders atamaları", yol: "/atamalar" },
  { ad: "Üret", yol: "/uret" },
  { ad: "Düzenleyici", yol: "/duzenle/0" },
  { ad: "Çıktı", yol: "/cikti" },
];

type Adim = {
  no: number;
  baslik: string;
  aciklama: string;
  deger: string;
  yol: string;
  tamam: boolean;
  rozet?: string;
  genis?: boolean;
};

function adimlar(v: OzetVeri): Adim[] {
  return [
    { no: 1, baslik: "Genel", aciklama: "Haftanın günleri ve ders saatleri", deger: `${v.gun} gün × ${v.saat} saat`, yol: "/genel", tamam: true },
    {
      no: 2, baslik: "Temel veriler", aciklama: "Dersler, sınıflar ve öğretmenler",
      deger: `${v.ders_sayisi} ders · ${v.sinif_sayisi} sınıf · ${v.ogretmen_sayisi} öğretmen`,
      yol: "/dersler", tamam: v.ders_sayisi > 0 && v.sinif_sayisi > 0 && v.ogretmen_sayisi > 0,
    },
    { no: 3, baslik: "Ders atamaları", aciklama: "Hangi sınıfa hangi ders, kim, nasıl bölünerek", deger: `${v.atama_sayisi} atama`, yol: "/atamalar", tamam: v.atama_sayisi > 0 },
    {
      no: 4, baslik: "Kontrol", aciklama: "Üretimden önce imkânsızlık denetimi",
      deger: v.hata_sayisi ? `${v.hata_sayisi} hata` : "Hata yok",
      rozet: v.uyari_sayisi ? `${v.uyari_sayisi} uyarı` : undefined,
      yol: "/uret", tamam: v.hata_sayisi === 0, genis: true,
    },
    {
      no: 5, baslik: "Yayın", aciklama: "Farabi'nin kullanacağı program",
      deger: v.yayinda ? `#${v.yayinda.id} ${v.yayinda.ad}` : `${v.cozum_sayisi} çözüm hazır`,
      rozet: v.yayinda ? undefined : "Yayında çözüm yok",
      yol: "/cikti", tamam: v.yayinda !== null, genis: true,
    },
  ];
}

function Onay() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5 10 17.5 19 7" />
    </svg>
  );
}

function Bilgi() {
  return (
    <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  );
}

function AdimKarti({ a, sira }: { a: Adim; sira: number }) {
  const uyari = !a.tamam;
  const yayinUyarisi = uyari && a.no === 5;
  return (
    <motion.a
      href={a.yol}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: sira * 0.08, ease: "easeOut" }}
      className={[
        "group relative flex flex-col gap-4 rounded-xl border bg-slate-900 p-5 transition-all",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400",
        a.genis ? "lg:col-span-3" : "lg:col-span-2",
        yayinUyarisi
          ? "border-amber-500/40 shadow-[0_0_32px_-8px_rgba(245,158,11,0.35)] hover:border-amber-400/60"
          : uyari
            ? "border-rose-500/30 hover:border-rose-400/50"
            : "border-slate-800 hover:border-slate-700",
      ].join(" ")}
    >
      <div className="flex items-center justify-between">
        {a.tamam ? (
          <span className="grid size-8 place-items-center rounded-full bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/40 shadow-[0_0_14px_-2px_rgba(16,185,129,0.45)]">
            <Onay />
          </span>
        ) : (
          <span
            className={[
              "grid size-8 place-items-center rounded-full text-sm font-semibold ring-1",
              yayinUyarisi
                ? "bg-amber-500/10 text-amber-300 ring-amber-500/50 shadow-[0_0_14px_-2px_rgba(245,158,11,0.5)]"
                : "bg-rose-500/10 text-rose-300 ring-rose-500/40",
            ].join(" ")}
          >
            {a.no}
          </span>
        )}
        <span className="text-xs text-slate-500 transition-colors group-hover:text-slate-300">
          Adım {a.no} →
        </span>
      </div>
      <div>
        <h3 className="text-base font-semibold text-white">{a.baslik}</h3>
        <p className="mt-1 text-sm text-slate-400">{a.aciklama}</p>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-slate-100 tabular-nums">{a.deger}</span>
        {a.rozet && (
          <span
            className={[
              "rounded-full px-2 py-0.5 text-xs font-medium ring-1",
              yayinUyarisi ? "bg-amber-500/10 text-amber-300 ring-amber-500/30" : "bg-slate-800 text-slate-300 ring-slate-700",
            ].join(" ")}
          >
            {a.rozet}
          </span>
        )}
      </div>
    </motion.a>
  );
}

export default function Ozet() {
  const [veri, setVeri] = useState<OzetVeri | null>(null);
  const [hata, setHata] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ozet", { credentials: "same-origin" })
      .then((r) => {
        if (r.status === 401) {
          window.location.href = "/giris";
          return null;
        }
        if (!r.ok) throw new Error(`Sunucu ${r.status} döndü`);
        return r.json() as Promise<OzetVeri>;
      })
      .then((v) => v && setVeri(v))
      .catch((e: Error) => setHata(e.message));
  }, []);

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-slate-200">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/4 size-[36rem] rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute top-1/3 -right-32 size-[28rem] rounded-full bg-emerald-500/5 blur-3xl" />
      </div>

      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-900/60 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 pt-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="text-lg font-bold tracking-tight text-white">Progmatik</span>
            <span className="rounded-full border border-slate-800 bg-slate-900 px-2 py-0.5 text-xs text-slate-400">
              Ders programı planlayıcı
            </span>
            <a
              href="/cikis"
              className="ml-auto rounded-md px-3 py-1.5 text-sm text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
            >
              Çıkış
            </a>
          </div>
          <nav className="-mx-1 flex gap-1 overflow-x-auto pb-3 [scrollbar-width:none]" aria-label="Ana menü">
            {MENU.map((m) => {
              const aktif = m.yol === "/";
              return (
                <a
                  key={m.yol}
                  href={m.yol}
                  aria-current={aktif ? "page" : undefined}
                  className={[
                    "shrink-0 rounded-md px-3 py-1.5 text-sm transition-colors",
                    aktif ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-800/50 hover:text-white",
                  ].join(" ")}
                >
                  {m.ad}
                </a>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight text-white">Program hazırlama adımları</h1>
        <div className="mt-4 flex max-w-2xl gap-2 rounded-lg border border-indigo-500/20 bg-indigo-950/40 p-3 text-sm text-indigo-300">
          <Bilgi />
          <p>aSc'deki sıra: önce temel veriler, sonra ders atamaları ve kısıtlar, en son üretim.</p>
        </div>

        {hata && (
          <div className="mt-8 rounded-xl border border-rose-500/30 bg-rose-950/30 p-5 text-sm text-rose-200">
            Özet yüklenemedi: {hata}. Sayfayı yenileyin.
          </div>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {veri
            ? adimlar(veri).map((a, i) => <AdimKarti key={a.no} a={a} sira={i} />)
            : !hata &&
              [2, 2, 2, 3, 3].map((span, i) => (
                <div
                  key={i}
                  className={`h-40 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60 ${span === 3 ? "lg:col-span-3" : "lg:col-span-2"}`}
                />
              ))}
        </div>
      </main>
    </div>
  );
}
