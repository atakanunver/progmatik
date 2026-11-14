// Zaman tablosu: hücre ✓ -> ? -> ✗ döngüsü; satır/sütun başlığı tüm hücreleri birlikte çevirir.
(function () {
  const SIRA = ["evet", "kacin", "hayir"];
  const ISARET = { evet: "✓", kacin: "?", hayir: "✗" };
  function ayarla(btn, d) {
    btn.className = "hucre " + d;
    btn.textContent = ISARET[d];
    btn.previousElementSibling.value = d;
  }
  function sonraki(d) { return SIRA[(SIRA.indexOf(d) + 1) % SIRA.length]; }
  document.querySelectorAll(".zt button.hucre").forEach(function (b) {
    b.addEventListener("click", function () { ayarla(b, sonraki(b.previousElementSibling.value)); });
  });
  document.querySelectorAll(".zt [data-satir], .zt [data-sutun]").forEach(function (b) {
    b.addEventListener("click", function () {
      const secici = b.dataset.satir ? '[data-g="' + b.dataset.satir + '"]' : '[data-s="' + b.dataset.sutun + '"]';
      const hucreler = document.querySelectorAll(".zt button.hucre" + secici);
      if (!hucreler.length) return;
      const d = sonraki(hucreler[0].previousElementSibling.value);
      hucreler.forEach(function (h) { ayarla(h, d); });
    });
  });

  // Üretim ilerlemesi: çalışırken saniyede bir sor, bitince sayfayı yenile.
  const kutu = document.getElementById("uretim");
  if (kutu && kutu.dataset.calisiyor === "1") {
    const yazi = document.getElementById("ilerleme");
    const zamanlayici = setInterval(function () {
      fetch("/api/uret/durum").then(function (r) { return r.json(); }).then(function (d) {
        if (!d.calisiyor) { clearInterval(zamanlayici); location.reload(); return; }
        yazi.textContent = d.asama + ": " + d.gecen_sn + " / " + d.sure_sn + " sn" +
          (d.en_iyi !== null ? " · en iyi ceza " + d.en_iyi + " (" + d.cozum_sayisi + " çözüm)" : "");
      }).catch(function () {});
    }, 1000);
  }
})();
