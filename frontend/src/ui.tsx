// Sayfaların ortak parçaları. Uzamsal cam teması (P1 / cam-tema uyumlu).
import { useState } from "react";

type ButonTur = "birincil" | "ikincil" | "tehlike" | "hayalet";
const BUTON: Record<ButonTur, string> = {
  birincil: "bg-linear-to-br from-cam-mavi/60 to-cam-indigo/60 text-white hover:brightness-125 border-white/30 shadow-cam-parilti",
  ikincil: "bg-white/[0.08] text-white hover:bg-white/[0.16] border-white/20",
  tehlike: "bg-cam-mercan/35 text-white hover:bg-cam-mercan/55 border-cam-mercan/60",
  hayalet: "bg-transparent text-white/70 hover:bg-white/10 hover:text-white border-transparent",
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
  "h-9 w-full rounded-md border border-white/15 bg-white/[0.08] px-3 text-sm text-white placeholder:text-white/40 " +
  "focus:border-white/40 focus:bg-white/[0.12] focus:outline-none disabled:opacity-50";

export function Girdi(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${GIRDI} ${p.className || ""}`} />;
}

export function Secim(p: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${GIRDI} pr-8 ${p.className || ""}`} />;
}

export function Alan({ etiket, children, ipucu }: { etiket: string; children: React.ReactNode; ipucu?: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-white/70">{etiket}</span>
      {children}
      {ipucu && <span className="text-xs text-white/40">{ipucu}</span>}
    </label>
  );
}

export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-white/15 bg-white/[0.06] text-white shadow-cam-isik ${className}`}>{children}</section>;
}

export function PanelBaslik({ baslik, sag, aciklama }: { baslik: string; sag?: React.ReactNode; aciklama?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-white">{baslik}</h2>
        {aciklama && <p className="mt-0.5 text-xs text-white/50">{aciklama}</p>}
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
        {no !== undefined && <p className="text-xs font-medium text-cam-mavi">Adım {no}</p>}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">{baslik}</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-white/70">{aciklama}</p>
      </div>
      {sag && <div className="flex flex-wrap items-center gap-2">{sag}</div>}
    </div>
  );
}

export function Bildirim({ tur, children }: { tur: "hata" | "tamam" | "uyari" | "bilgi"; children: React.ReactNode }) {
  const renk = {
    hata: "border-cam-mercan/50 bg-cam-mercan/20 text-white",
    tamam: "border-cam-yesil/50 bg-cam-yesil/20 text-white",
    uyari: "border-cam-amber/50 bg-cam-amber/20 text-white",
    bilgi: "border-cam-mavi/50 bg-cam-mavi/20 text-white",
  }[tur];
  return (
    <div role={tur === "hata" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm ${renk}`}>
      {children}
    </div>
  );
}

export function Rozet({ children, tur = "notr" }: { children: React.ReactNode; tur?: "notr" | "uyari" | "hata" | "tamam" }) {
  const renk = {
    notr: "bg-white/10 text-white/80 ring-white/20",
    uyari: "bg-cam-amber/20 text-cam-amber ring-cam-amber/50",
    hata: "bg-cam-mercan/20 text-cam-mercan ring-cam-mercan/50",
    tamam: "bg-cam-yesil/20 text-cam-yesil ring-cam-yesil/50",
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
    <div className="rounded-lg border border-dashed border-white/20 px-4 py-6 text-center text-sm text-white/50">
      {children}
    </div>
  );
}

/** Saat yükü çubuğu: dolu/toplam, aşınca kırmızı. */
export function YukCubugu({ dolu, toplam }: { dolu: number; toplam: number }) {
  const oran = toplam ? Math.min(1, dolu / toplam) : 0;
  const asim = dolu > toplam;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
      <div
        className={`h-full rounded-full ${asim ? "bg-cam-mercan" : dolu === toplam ? "bg-cam-yesil" : "bg-cam-mavi"}`}
        style={{ width: `${oran * 100}%` }}
      />
    </div>
  );
}
