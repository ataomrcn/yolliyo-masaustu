// Site sürüm takibi: yolliyo.com'a yeni sürüm çıkınca açık paneli (ve Depo
// Ekranı'nı) kendisi yeniler; kullanıcı F5'e basmak zorunda kalmaz.
//
// Yazılan bir şey kaybolmasın diye yenileme yalnız şu anlarda yapılır:
// pencere gizli/küçültülmüş ya da odakta değilken, veya bilgisayar en az
// 2 dakikadır boştayken (klavye/fare kullanılmıyor).
const { powerMonitor } = require("electron");

const YOKLAMA_MS = 5 * 60 * 1000;
const DENEME_MS = 30 * 1000;
const BOS_SN = 120;

/**
 * @param {{ ses: Electron.Session, taban: string,
 *           hedefler: () => Array<{ pencere: Electron.BaseWindow | null, wc: Electron.WebContents | null }> }} o
 */
function baslat({ ses, taban, hedefler }) {
  let bilinen = null;
  /** Yeni sürüm görüldü ama henüz yenilenmemiş sayfalar */
  const bekleyen = new Set();

  async function yokla() {
    try {
      const r = await ses.fetch(`${taban}/api/surum`, { cache: "no-store" });
      if (!r.ok) return;
      const surum = String((await r.json()).surum ?? "");
      if (!surum) return;
      if (bilinen === null) { bilinen = surum; return; }
      if (surum !== bilinen) {
        bilinen = surum;
        for (const h of hedefler()) if (h.wc && !h.wc.isDestroyed()) bekleyen.add(h.wc);
        uygula();
      }
    } catch {
      // ağ yok — bir sonraki yoklamada denenir
    }
  }

  function uygunMu(pencere) {
    if (!pencere || pencere.isDestroyed()) return true;
    if (!pencere.isVisible() || pencere.isMinimized() || !pencere.isFocused()) return true;
    return powerMonitor.getSystemIdleTime() >= BOS_SN;
  }

  function uygula() {
    for (const h of hedefler()) {
      const wc = h.wc;
      if (!wc || wc.isDestroyed() || !bekleyen.has(wc)) continue;
      // Çevrimdışı sayfası kendi yeniden denemesini yapıyor; yalnız site sayfaları yenilenir.
      if (!wc.getURL().startsWith(taban)) continue;
      if (!uygunMu(h.pencere)) continue;
      bekleyen.delete(wc);
      wc.reload();
    }
    for (const wc of bekleyen) if (wc.isDestroyed()) bekleyen.delete(wc);
  }

  yokla();
  setInterval(yokla, YOKLAMA_MS);
  setInterval(() => { if (bekleyen.size) uygula(); }, DENEME_MS);
  return { yokla, uygula };
}

module.exports = { baslat };
