// Sayfaların ortak parçaları. Renk ve ölçüler Özet sayfasıyla aynı koyu temadan gelir.
import { useState } from "react";

type ButonTur = "birincil" | "ikincil" | "tehlike" | "hayalet";
const BUTON: Record<ButonTur, string> = {
  birincil: "bg-indigo-500 text-white hover:bg-indigo-400 border-indigo-400/50",
  ikincil: "bg-slate-900 text-slate-200 hover:border-slate-500 border-slate-700",
  tehlike: "bg-transparent text-rose-300 hover:bg-rose-500/10 border-rose-500/30",
  hayalet: "bg-transparent text-slate-400 hover:bg-slate-800 hover:text-white border-transparent",
};

export function Buton({
  tur = "ikincil",
  className = "",
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tur?: ButonTur }) {
  return (
    <button
      type="button"
      {...p}
      className={[
        "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400",
        "disabled:cursor-not-allowed disabled:opacity-40",
        BUTON[tur],
        className,
      ].join(" ")}
    />
  );
}

export const GIRDI =
  "h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 " +
  "focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 disabled:opacity-50";

export function Girdi(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${GIRDI} ${p.className || ""}`} />;
}

export function Secim(p: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${GIRDI} pr-8 ${p.className || ""}`} />;
}

export function Alan({ etiket, children, ipucu }: { etiket: string; children: React.ReactNode; ipucu?: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-slate-400">{etiket}</span>
      {children}
      {ipucu && <span className="text-xs text-slate-500">{ipucu}</span>}
    </label>
  );
}

export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-800 bg-slate-900/70 ${className}`}>{children}</section>;
}

export function PanelBaslik({ baslik, sag, aciklama }: { baslik: string; sag?: React.ReactNode; aciklama?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-white">{baslik}</h2>
        {aciklama && <p className="mt-0.5 text-xs text-slate-400">{aciklama}</p>}
      </div>
      {sag}
    </div>
  );
}

export function SayfaBaslik({
  no,
  baslik,
  aciklama,
  sag,
}: {
  no?: number;
  baslik: string;
  aciklama: string;
  sag?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {no !== undefined && <p className="text-xs font-medium text-indigo-300">Adım {no}</p>}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">{baslik}</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-400">{aciklama}</p>
      </div>
      {sag && <div className="flex flex-wrap items-center gap-2">{sag}</div>}
    </div>
  );
}

export function Bildirim({ tur, children }: { tur: "hata" | "tamam" | "uyari" | "bilgi"; children: React.ReactNode }) {
  const renk = {
    hata: "border-rose-500/30 bg-rose-950/40 text-rose-200",
    tamam: "border-emerald-500/30 bg-emerald-950/30 text-emerald-200",
    uyari: "border-amber-500/30 bg-amber-950/30 text-amber-200",
    bilgi: "border-indigo-500/20 bg-indigo-950/40 text-indigo-200",
  }[tur];
  return (
    <div role={tur === "hata" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm ${renk}`}>
      {children}
    </div>
  );
}

export function Rozet({ children, tur = "notr" }: { children: React.ReactNode; tur?: "notr" | "uyari" | "hata" | "tamam" }) {
  const renk = {
    notr: "bg-slate-800 text-slate-300 ring-slate-700",
    uyari: "bg-amber-500/10 text-amber-300 ring-amber-500/30",
    hata: "bg-rose-500/10 text-rose-300 ring-rose-500/30",
    tamam: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30",
  }[tur];
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ring-1 ${renk}`}>
      {children}
    </span>
  );
}

/** Kayıt yapan düğmeler için: meşgul durumu ve son işlemin mesajı. */
export function useIslem() {
  const [mesgul, setMesgul] = useState(false);
  const [mesaj, setMesaj] = useState<{ tur: "hata" | "tamam"; metin: string } | null>(null);
  async function calistir(is: () => Promise<unknown>, basari?: string) {
    setMesgul(true);
    setMesaj(null);
    try {
      await is();
      if (basari) setMesaj({ tur: "tamam", metin: basari });
      return true;
    } catch (e) {
      setMesaj({ tur: "hata", metin: (e as Error).message });
      return false;
    } finally {
      setMesgul(false);
    }
  }
  return { mesgul, mesaj, setMesaj, calistir };
}

export function BosDurum({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-700 px-4 py-6 text-center text-sm text-slate-400">
      {children}
    </div>
  );
}

/** Saat yükü çubuğu: dolu/toplam, aşınca kırmızı. */
export function YukCubugu({ dolu, toplam }: { dolu: number; toplam: number }) {
  const oran = toplam ? Math.min(1, dolu / toplam) : 0;
  const asim = dolu > toplam;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
      <div
        className={`h-full rounded-full ${asim ? "bg-rose-400" : dolu === toplam ? "bg-emerald-400" : "bg-indigo-400"}`}
        style={{ width: `${oran * 100}%` }}
      />
    </div>
  );
}
