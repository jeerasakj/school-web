"use strict";
(async () => {
  const $ = (id) => document.getElementById(id);
  const main = $("main");
  const db = supabase.createClient(SCHOOL_CONFIG.url, SCHOOL_CONFIG.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const q = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
  const panel = (title, ...kids) => h("section", { class: "panel" }, h("h1", {}, title), kids);
  const empty = (t = "ยังไม่มีข้อมูล") => h("p", { class: "muted" }, t);
  const img = (url, alt, cls) => { const u = safeUrl(url); return u ? h("img", { src: u, alt, class: cls, loading: "lazy" }) : h("div", { class: "ph", "aria-hidden": "true" }); };

  let rows, pages, links;
  try {
    [rows, pages, links] = await Promise.all([
      q(db.from("site_info").select("*").order("sort")),
      q(db.from("pages").select("slug,title,sort").order("sort")),
      q(db.from("links").select("*").order("sort"))]);
  } catch (e) {
    main.replaceChildren(h("p", { class: "msg err" }, "เชื่อมต่อฐานข้อมูลไม่ได้ กรุณาตรวจค่าใน config.js หรือลองใหม่อีกครั้ง"));
    console.error(e); return;
  }
  const info = Object.fromEntries(rows.map((r) => [r.key, r.value]));

  // ---------- โครงหน้า ----------
  $("brand").append(...[safeUrl(info.logo_url) && img(info.logo_url, ""), h("div", {}, h("strong", {}, info.name_th), h("span", {}, info.area))].filter(Boolean));
  const A = (href, t) => h("a", { href }, t);
  $("bar").append(A("#/", "หน้าแรก"), A("#/info", "เกี่ยวกับโรงเรียน"), A("#/news", "ข่าวประชาสัมพันธ์"), A("#/qa", "ถาม-ตอบ"),
    A("#/feedback", "รับฟังความเห็น"), A("#/complaint", "ร้องเรียนทุจริต"), h("a", { href: "admin.html", class: "login" }, "เข้าสู่ระบบ"));
  const wide = matchMedia("(min-width:801px)").matches;
  const group = (t, items) => h("details", { open: wide }, h("summary", {}, t), items);
  const pg = pages.filter((p) => p.slug !== "service-area").map((p) => A("#/page/" + p.slug, p.title));
  $("side").append(
    group("ข้อมูลพื้นฐาน", [A("#/info", "ข้อมูลพื้นฐานโรงเรียน"), A("#/director", "ข้อมูลผู้บริหารปัจจุบัน"), ...pg]),
    group("ข้อมูลสารสนเทศ", [A("#/students", "ข้อมูลนักเรียน"), A("#/staff", "ข้อมูลบุคลากร"), A("#/building", "ข้อมูลที่ดิน สิ่งก่อสร้าง"), A("#/equipment", "ข้อมูลครุภัณฑ์"), A("#/page/service-area", "เขตพื้นที่บริการ")]),
    group("ITA และผลการเรียน", [A("#/ita", "การเปิดเผยข้อมูลสาธารณะ (OIT)"), extLink(info.eit1_url, "แบบประเมิน EIT (1)"), extLink(info.eit2_url, "แบบประเมิน EIT (2)"), extLink(info.mis_url, "ผลการเรียน School MIS")]),
    group("เว็บไซต์สำคัญ", links.map((l) => extLink(l.url, l.title))));
  $("foot").append(h("strong", {}, info.name_th), h("div", {}, info.area), h("div", { class: "small" }, [info.phone && "โทรศัพท์ " + info.phone, info.email && "อีเมล " + info.email].filter(Boolean).join("  •  ")));

  // ---------- หน้าเนื้อหา ----------
  const newsList = (list) => list.length ? list.map((n) => h("a", { class: "newsitem", href: "#/news/" + n.id }, img(n.cover_url, ""), h("div", {}, h("strong", {}, n.title), h("div", { class: "muted small" }, thaiDate(n.created_at))))) : empty("ยังไม่มีข่าว");
  const newsQ = () => db.from("news").select("id,title,cover_url,created_at").eq("published", true).order("created_at", { ascending: false });
  const people = (list) => list.length ? h("div", { class: "people" }, list.map((s) => h("div", {}, img(s.photo_url, s.name), h("strong", {}, s.name), h("div", { class: "muted small" }, s.position)))) : empty();
  const table = (heads, body, num = []) => h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, heads.map((t, i) => h("th", { class: num.includes(i) ? "n" : null }, t)))),
    h("tbody", {}, body.map((r) => h("tr", {}, r.map((c, i) => h("td", { class: num.includes(i) ? "n" : null }, c)))))));
  const assets = async (kind, title) => {
    const d = await q(db.from("assets").select("*").eq("kind", kind).order("sort"));
    return panel(title, d.length ? table(["รายการ", "จำนวน", "รายละเอียด"], d.map((x) => [x.name, String(x.qty), x.detail]), [1]) : empty());
  };

  // แบบฟอร์มสาธารณะ
  const form = (tbl, fields, done) => {
    const out = h("div", { role: "status" });
    const trap = h("input", { name: "website", tabindex: "-1", autocomplete: "off", class: "hp", "aria-hidden": "true" });
    const btn = h("button", { type: "submit" }, "ส่งข้อความ");
    const f = h("form", { onsubmit: async (e) => {
      e.preventDefault();
      if (trap.value) return;
      btn.disabled = true;
      const val = Object.fromEntries(fields.map((x) => [x.k, f.elements[x.k].value.trim()]));
      const { error } = await db.from(tbl).insert(val);
      btn.disabled = false;
      out.replaceChildren(h("p", { class: error ? "msg err" : "msg" }, !error ? done : /rate_limited/.test(error.message) ? "ขณะนี้มีผู้ส่งข้อความจำนวนมาก กรุณาลองใหม่ในอีก 1 ชั่วโมง" : "ส่งไม่สำเร็จ กรุณาตรวจข้อความแล้วลองใหม่"));
      if (!error) f.reset();
    } }, fields.map((x) => h("label", {}, x.t, h(x.area ? "textarea" : "input", { name: x.k, maxlength: x.max, minlength: x.min, required: !!x.min }))), trap, btn);
    return h("div", {}, out, f);
  };

  const routes = {
    "": async () => {
      const n = await q(newsQ().limit(6));
      return h("div", {}, safeUrl(info.cover_url) && img(info.cover_url, info.name_th, "cover"), panel("ข่าวประชาสัมพันธ์", newsList(n), n.length === 6 && h("p", {}, A("#/news", "ดูข่าวทั้งหมด"))));
    },
    info: async () => panel("ข้อมูลทั่วไปโรงเรียน", table(["รายการ", "ข้อมูล"], rows.filter((r) => r.show_in_table).map((r) => [r.label, r.value || "-"])), h("p", {}, extLink(info.map_url, "เปิดแผนที่บน Google Maps"))),
    page: async (slug) => {
      const p = await q(db.from("pages").select("*").eq("slug", slug).maybeSingle());
      if (!p) return panel("ไม่พบหน้านี้", A("#/", "กลับหน้าแรก"));
      return panel(p.title, p.body ? richText(p.body) : !p.file_url && empty(), p.file_url && h("p", {}, extLink(p.file_url, "เปิดเอกสารแนบ", "btn")), (p.body || p.file_url) && h("p", { class: "muted small" }, "ปรับปรุงเมื่อ " + thaiDate(p.updated_at)));
    },
    news: async (id) => {
      if (!id) return panel("ข่าวประชาสัมพันธ์", newsList(await q(newsQ().limit(100))));
      const n = /^\d+$/.test(id) && await q(db.from("news").select("*").eq("id", id).maybeSingle());
      if (!n) return panel("ไม่พบข่าวนี้", A("#/news", "กลับไปหน้ารวมข่าว"));
      return panel(n.title, h("p", { class: "muted small" }, thaiDate(n.created_at)), safeUrl(n.cover_url) && img(n.cover_url, "", "cover"), richText(n.body), n.file_url && h("p", {}, extLink(n.file_url, "เปิดเอกสารแนบ", "btn")));
    },
    director: async () => panel("ข้อมูลผู้บริหารปัจจุบัน", people(await q(db.from("staff").select("*").eq("is_director", true).order("sort")))),
    staff: async () => panel("ข้อมูลบุคลากร", people(await q(db.from("staff").select("*").order("sort")))),
    students: async () => {
      const d = await q(db.from("student_stats").select("*").order("year", { ascending: false }).order("sort"));
      if (!d.length) return panel("ข้อมูลนักเรียน", empty());
      const cur = d.filter((x) => x.year === d[0].year), sum = (k) => cur.reduce((a, x) => a + x[k], 0);
      return panel("ข้อมูลนักเรียน ปีการศึกษา " + d[0].year, table(["ชั้น", "ชาย", "หญิง", "รวม"], [...cur.map((x) => [x.grade, x.male, x.female, x.male + x.female]), ["รวมทั้งหมด", sum("male"), sum("female"), sum("male") + sum("female")]].map((r) => r.map(String)), [1, 2, 3]));
    },
    building: () => assets("building", "ข้อมูลที่ดิน สิ่งก่อสร้าง"),
    equipment: () => assets("equipment", "ข้อมูลครุภัณฑ์"),
    ita: async () => { const d = await q(db.from("ita_items").select("*").order("sort")); return panel("การเปิดเผยข้อมูลสาธารณะ (OIT)", d.length ? table(["ข้อ", "รายการ", "ลิงก์"], d.map((x) => [x.code, x.title, extLink(x.url, "เปิดดู") || "-"])) : empty()); },
    qa: async () => {
      const d = await q(db.from("qa").select("*").eq("published", true).order("created_at", { ascending: false }).limit(100));
      return h("div", {}, panel("ถาม-ตอบ", d.length ? d.map((x) => h("div", { class: "newsitem-qa" }, h("h2", {}, x.question), h("p", { class: "muted small" }, (x.name || "ไม่ระบุชื่อ") + " · " + thaiDate(x.created_at)), richText(x.answer || "รอคำตอบ"))) : empty("ยังไม่มีคำถามที่เผยแพร่")),
        h("section", { class: "panel" }, h("h2", {}, "ส่งคำถาม"), h("p", { class: "muted" }, "คำถามจะแสดงหลังโรงเรียนตรวจแล้ว กรุณาอย่าใส่ข้อมูลส่วนตัว"), form("qa", [{ k: "name", t: "ชื่อ (ไม่บังคับ)", max: 100 }, { k: "question", t: "คำถาม", max: 2000, min: 5, area: 1 }], "ส่งคำถามแล้ว จะแสดงหลังโรงเรียนตรวจ")));
    },
    feedback: async () => panel("รับฟังความเห็น", h("p", { class: "muted" }, "ข้อความนี้ไม่แสดงบนเว็บ บุคลากรของโรงเรียนที่มีสิทธิ์เท่านั้นที่อ่านได้"), form("feedback", [{ k: "name", t: "ชื่อ (ไม่บังคับ)", max: 100 }, { k: "message", t: "ความเห็น", max: 3000, min: 5, area: 1 }], "ส่งความเห็นแล้ว ขอบคุณครับ")),
    complaint: async () => panel("ร้องเรียนทุจริต", h("p", { class: "muted" }, "เรื่องร้องเรียนอ่านได้เฉพาะผู้ดูแลระบบ ไม่จำเป็นต้องระบุตัวตน"), form("complaints", [{ k: "subject", t: "เรื่อง", max: 200, min: 3 }, { k: "detail", t: "รายละเอียด", max: 5000, min: 5, area: 1 }, { k: "contact", t: "ช่องทางติดต่อกลับ (ไม่บังคับ)", max: 200 }], "ส่งเรื่องร้องเรียนแล้ว"))
  };

  let turn = 0;
  const go = async (first) => {
    const my = ++turn, [name = "", arg] = location.hash.replace(/^#\/?/, "").split("/");
    document.querySelectorAll(".bar a,.side a").forEach((a) => a.getAttribute("href") === (location.hash || "#/") ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    main.replaceChildren(h("p", { class: "muted" }, "กำลังโหลด…"));
    let view;
    try { view = await (Object.hasOwn(routes, name) ? routes[name](arg) : panel("ไม่พบหน้านี้", A("#/", "กลับหน้าแรก"))); }
    catch (e) { console.error(e); view = h("p", { class: "msg err" }, "โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่"); }
    if (my !== turn) return;
    main.replaceChildren(view);
    const t = main.querySelector("h1")?.textContent;
    document.title = (name && t ? t + " - " : "") + info.name_th;
    if (first !== true) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
  };
  addEventListener("hashchange", go);
  go(true);
})();
