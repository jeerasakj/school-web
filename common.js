// ฟังก์ชันร่วม: ข้อความทุกชิ้นแสดงผ่าน textContent ไม่มีการแปลงเป็น HTML จึงฝังสคริปต์ไม่ได้
"use strict";
window.safeUrl = (u) => {
  try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; }
};
window.h = (tag, props, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
};
window.extLink = (url, text, cls) => {
  const u = safeUrl(url);
  return u ? h("a", { href: u, target: "_blank", rel: "noopener noreferrer", class: cls }, text) : null;
};
// ข้อความธรรมดา + ทำลิงก์ให้ URL อัตโนมัติ
window.richText = (s) => h("div", { class: "prose" },
  String(s || "").split(/(https?:\/\/[^\s<>"']+)/).map((p, i) => i % 2 ? (extLink(p, p) || p) : p));
window.thaiDate = (d) => new Date(d).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" });
