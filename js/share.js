// ---------- sharing helpers used by the agenda image and the cards ----------
const isTouch = () => !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob), el = document.createElement("a");
  el.href = url; el.download = name; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
// Copy a PNG to the clipboard. `blob` may be a promise: then the copy can start in the click itself, while the image is
// still being made (the browser only allows writing to the clipboard right after a click; Chrome, Edge and Safari accept
// a promise). Resolves to true when copied.
function copyImage(blob) {
  if (!navigator.clipboard || !window.ClipboardItem) return Promise.resolve(false);
  try { return navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(() => true, () => false); }
  catch (e) { return Promise.resolve(false); }
}
// the browser blocked the window: offer a normal link, which a click always opens
function shareBlockedPrompt(url) {
  let box = document.getElementById("share-blocked");
  if (!box) { box = document.createElement("div"); box.id = "share-blocked"; box.className = "share-blocked"; box.setAttribute("role", "alertdialog"); document.body.appendChild(box); }
  const where = /t\.me/.test(url) ? "Telegram" : "X";
  box.innerHTML = `<p><b>O navegador bloqueou a janela do ${where}.</b> Clique abaixo para abrir com a mensagem pronta. Para não ver mais isto, permita pop-ups deste site no ícone de bloqueio da barra de endereço.</p>
    <div><a class="btn sm primary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abrir no ${where}</a><button class="btn sm" type="button" data-share-blocked="close">Fechar</button></div>`;
  box.hidden = false;
  const link = box.querySelector("a"); link.addEventListener("click", () => { box.hidden = true; }); link.focus();
}
document.addEventListener("click", (ev) => { if (ev.target.closest && ev.target.closest('[data-share-blocked="close"]')) { const b = document.getElementById("share-blocked"); if (b) b.hidden = true; } });
const shareBlocked = () => { const b = document.getElementById("share-blocked"); return !!(b && !b.hidden); };
// computer: a small window over the site, like other share buttons; phone: a new tab (the app takes over)
function openShareWindow(url) {
  const plain = () => { const tab = window.open(url, "_blank"); if (tab) { try { tab.opener = null; } catch (e) {} return true; } return false; };
  if (isTouch()) { if (!plain()) location.href = url; return; }
  const w = 600, h = 620, left = Math.round((window.screenX || 0) + Math.max(0, (window.outerWidth - w) / 2)), top = Math.round((window.screenY || 0) + Math.max(0, (window.outerHeight - h) / 3));
  const win = window.open(url, "agshare", `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
  if (win) { try { win.opener = null; win.focus(); } catch (e) {} return; }
  // ("noopener" would make window.open return null even when it works, so it isn't used here)
  if (!plain()) shareBlockedPrompt(url);
}
// X / Telegram with an image: the image goes to the clipboard and the post window opens with the text.
// No site can attach a file to another site's post, so the last step is the user's Ctrl+V.
// post: { xText, tgText, tgUrl }. Resolves to true when the image was copied (otherwise it is downloaded).
async function postWithImage(net, blob, name, post) {
  // start copying and open the window in the same click, before anything waits (or the browser blocks the window)
  const copying = copyImage(blob);
  if (net === "x") openShareWindow("https://x.com/intent/tweet?" + new URLSearchParams({ text: post.xText }));
  else openShareWindow("https://t.me/share/url?" + new URLSearchParams({ url: post.tgUrl, text: post.tgText }));
  const copied = await copying;
  if (!copied) downloadBlob(blob, name);
  toast(copied ? `Imagem copiada. No ${net === "x" ? "X" : "Telegram"}, cole com Ctrl+V (⌘+V no Mac) para anexar.` : `Imagem baixada. Anexe ela no ${net === "x" ? "post" : "Telegram"}.`);
  return copied;
}
// the line under the image in the share windows
function copyStatus(el, copied) {
  if (!el) return;
  el.classList.toggle("ok", copied);
  el.textContent = copied
    ? "✓ Imagem copiada. Escolha onde postar e cole com Ctrl+V (⌘+V no Mac)."
    : "Escolha onde postar: a imagem é copiada ao clicar, e aí é só colar com Ctrl+V (⌘+V no Mac).";
}
