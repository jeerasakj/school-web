"use strict";
(() => {
  const root = document.getElementById("root");
  // เก็บการเข้าสู่ระบบเฉพาะแท็บนี้ ปิดแท็บแล้วต้องเข้าใหม่ (เหมาะกับเครื่องที่ใช้ร่วมกัน)
  const db = supabase.createClient(SCHOOL_CONFIG.url, SCHOOL_CONFIG.key, { auth: { storage: sessionStorage, detectSessionInUrl: false } });
  const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

  // t: text area num bool url(อัปโหลดได้) select | ro = แสดงอย่างเดียว
  const F = (k, l, t = "text", x = {}) => ({ k, l, t, ...x });
  const sort = F("sort", "ลำดับ", "num");
  const TABS = [
    { id: "news", t: "ข่าว", pk: "id", order: "created_at", desc: true, list: ["title", "published"], f: [F("title", "หัวข้อ", "text", { req: 1 }), F("body", "เนื้อหา", "area"), F("cover_url", "รูปปก", "url"), F("file_url", "เอกสารแนบ", "url"), F("published", "เผยแพร่บนเว็บ", "bool")] },
    { id: "pages", t: "หน้าข้อมูล", pk: "slug", fixed: 1, list: ["title"], f: [F("title", "ชื่อหน้า", "text", { req: 1 }), F("body", "เนื้อหา", "area"), F("file_url", "เอกสารแนบ", "url")] },
    { id: "site_info", t: "ข้อมูลโรงเรียน", pk: "key", fixed: 1, list: ["label", "value"], f: [F("label", "รายการ", "text", { ro: 1 }), F("value", "ข้อมูล", "url")] },
    { id: "staff", t: "บุคลากร", pk: "id", list: ["name", "position"], f: [F("name", "ชื่อ-สกุล", "text", { req: 1 }), F("position", "ตำแหน่ง"), F("photo_url", "รูป", "url"), F("is_director", "เป็นผู้บริหารปัจจุบัน", "bool"), sort] },
    { id: "student_stats", t: "จำนวนนักเรียน", pk: "id", list: ["year", "grade", "male", "female"], f: [F("year", "ปีการศึกษา (พ.ศ.)", "num", { req: 1 }), F("grade", "ชั้น", "text", { req: 1 }), F("male", "ชาย", "num"), F("female", "หญิง", "num"), sort] },
    { id: "assets", t: "อาคาร/ครุภัณฑ์", pk: "id", list: ["kind", "name", "qty"], f: [F("kind", "ประเภท", "select", { o: { building: "ที่ดิน สิ่งก่อสร้าง", equipment: "ครุภัณฑ์" } }), F("name", "รายการ", "text", { req: 1 }), F("qty", "จำนวน", "num"), F("detail", "รายละเอียด", "area"), sort] },
    { id: "ita_items", t: "ITA (OIT)", pk: "id", list: ["code", "title"], f: [F("code", "ข้อ เช่น O1", "text", { req: 1 }), F("title", "รายการ", "text", { req: 1 }), F("url", "ลิงก์หรือไฟล์", "url"), sort] },
    { id: "links", t: "เว็บไซต์สำคัญ", pk: "id", list: ["title", "url"], f: [F("title", "ชื่อ", "text", { req: 1 }), F("url", "ลิงก์", "text", { req: 1 }), sort] },
    { id: "qa", t: "ถาม-ตอบ", pk: "id", order: "created_at", desc: true, noAdd: 1, list: ["question", "published"], f: [F("name", "ผู้ถาม", "text", { ro: 1 }), F("question", "คำถาม", "area", { ro: 1 }), F("answer", "คำตอบ", "area"), F("published", "เผยแพร่บนเว็บ", "bool")] },
    { id: "feedback", t: "ความเห็น", pk: "id", order: "created_at", desc: true, noAdd: 1, noSave: 1, delAdmin: 1, list: ["name", "message"], f: [F("name", "ชื่อ", "text", { ro: 1 }), F("message", "ความเห็น", "area", { ro: 1 })] },
    { id: "complaints", t: "ร้องเรียนทุจริต", admin: 1, pk: "id", order: "created_at", desc: true, noAdd: 1, list: ["subject", "status"], f: [F("subject", "เรื่อง", "text", { ro: 1 }), F("detail", "รายละเอียด", "area", { ro: 1 }), F("contact", "ติดต่อกลับ", "text", { ro: 1 }), F("status", "สถานะ", "select", { o: { new: "ใหม่", in_progress: "กำลังดำเนินการ", closed: "ปิดเรื่อง" } })] },
    { id: "profiles", t: "ผู้ใช้", admin: 1, pk: "user_id", order: "email", fixed: 1, list: ["email", "display_name", "role"], f: [F("email", "อีเมล", "text", { ro: 1 }), F("display_name", "ชื่อ"), F("role", "สิทธิ์", "select", { o: { none: "ไม่มีสิทธิ์", editor: "ครู (ลงข้อมูล)", admin: "ผู้ดูแล" } })] }
  ];
  let me = null, note = null, turn = 0;

  const login = (err) => {
    const btn = h("button", { type: "submit" }, "เข้าสู่ระบบ");
    const f = h("form", { onsubmit: async (e) => {
      e.preventDefault(); btn.disabled = true;
      const { error } = await db.auth.signInWithPassword({ email: f.elements.email.value.trim(), password: f.elements.password.value });
      if (error) login("อีเมลหรือรหัสผ่านไม่ถูกต้อง"); else start();
    } }, h("label", {}, "อีเมล", h("input", { name: "email", type: "email", autocomplete: "username", required: true })), h("label", {}, "รหัสผ่าน", h("input", { name: "password", type: "password", autocomplete: "current-password", required: true })), btn);
    root.replaceChildren(h("section", { class: "panel login-box" }, h("h1", {}, "เข้าสู่ระบบ"), err && h("p", { class: "msg err", role: "alert" }, err), f));
  };
  const logout = async () => { turn++; await db.auth.signOut(); me = null; login(); };

  const start = async () => {
    const { data: { user } } = await db.auth.getUser();
    if (!user) return login();
    const { data } = await db.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
    me = data;
    if (!me || me.role === "none") return root.replaceChildren(h("section", { class: "panel login-box" }, h("h1", {}, "บัญชีนี้ยังไม่มีสิทธิ์"), h("p", {}, "กรุณาแจ้งผู้ดูแลระบบให้กำหนดสิทธิ์"), h("button", { onclick: logout }, "ออกจากระบบ")));
    show(TABS[0]);
  };

  const frame = (tab, ...kids) => {
    const nav = h("details", { open: true }, h("summary", {}, me.role === "admin" ? "ผู้ดูแล" : "ครู"),
      TABS.filter((x) => !x.admin || me.role === "admin").map((x) => h("a", { href: "#", "aria-current": x === tab ? "page" : null, onclick: (e) => { e.preventDefault(); show(x); } }, x.t)),
      h("a", { href: "#", onclick: (e) => { e.preventDefault(); logout(); } }, "ออกจากระบบ"));
    root.replaceChildren(h("div", { class: "layout" }, h("aside", { class: "side" }, nav), h("main", {}, h("section", { class: "panel" }, note && h("p", { class: "msg", role: "status" }, note), kids))));
    note = null;
  };
  const cell = (tab, k, v) => {
    const f = tab.f.find((x) => x.k === k);
    if (f.t === "bool") return v ? "เผยแพร่แล้ว" : "ฉบับร่าง";
    if (f.t === "select") return f.o[v] || v;
    const s = String(v ?? ""); return s.length > 90 ? s.slice(0, 90) + "…" : s;
  };

  const show = async (tab) => {
    const my = ++turn, msg = note;
    frame(tab, h("p", { class: "muted" }, "กำลังโหลด…"));
    const { data, error } = await db.from(tab.id).select("*").order(tab.order || "sort", { ascending: !tab.desc }).limit(1000);
    if (my !== turn) return; // ผู้ใช้เปลี่ยนเมนูไปแล้ว
    note = msg;
    if (error) return frame(tab, h("p", { class: "msg err" }, "โหลดข้อมูลไม่สำเร็จ"));
    frame(tab, h("div", { class: "row" }, h("h1", {}, tab.t), !tab.fixed && !tab.noAdd && h("button", { onclick: () => edit(tab, null) }, "เพิ่มรายการ")),
      data.length ? h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, tab.list.map((k) => h("th", {}, tab.f.find((x) => x.k === k).l)), h("th", {}, ""))),
        h("tbody", {}, data.map((r) => h("tr", {}, tab.list.map((k) => h("td", {}, cell(tab, k, r[k]))), h("td", {}, h("button", { class: "alt", onclick: () => edit(tab, r) }, tab.noSave ? "เปิดดู" : "แก้ไข"))))))) : h("p", { class: "muted" }, "ยังไม่มีรายการ"));
  };

  const upload = async (file) => {
    if (!TYPES[file.type]) throw new Error("รองรับเฉพาะ JPG, PNG, WebP และ PDF");
    if (file.size > 10485760) throw new Error("ไฟล์ใหญ่เกิน 10 MB");
    const path = new Date().getFullYear() + "/" + crypto.randomUUID() + "." + TYPES[file.type];
    const { error } = await db.storage.from("school-files").upload(path, file, { contentType: file.type });
    if (error) throw new Error("อัปโหลดไม่สำเร็จ");
    return db.storage.from("school-files").getPublicUrl(path).data.publicUrl;
  };

  const edit = (tab, r) => {
    turn++;
    const out = h("div", { role: "alert" });
    const say = (t) => out.replaceChildren(h("p", { class: "msg err" }, t));
    const field = (f) => {
      const v = r ? r[f.k] : f.t === "num" ? 0 : "";
      if (f.t === "bool") { const c = h("input", { type: "checkbox", name: f.k }); c.checked = !!v; return h("label", {}, c, f.l); }
      if (f.t === "select") { const s = h("select", { name: f.k }, Object.entries(f.o).map(([k, t]) => h("option", { value: k }, t))); s.value = v || Object.keys(f.o)[0]; return h("label", {}, f.l, s); }
      const el = h(f.t === "area" ? "textarea" : "input", { name: f.k, type: f.t === "num" ? "number" : f.t === "area" ? null : "text", min: f.t === "num" ? "0" : null, required: !!f.req, readonly: !!f.ro });
      el.value = v ?? "";
      const lab = h("label", {}, f.l, el);
      if (f.t !== "url" || (tab.id === "site_info" && !/_url$/.test(r.key))) return lab;
      const up = h("input", { type: "file", accept: Object.keys(TYPES).join(","), "aria-label": "อัปโหลดไฟล์สำหรับ " + f.l, onchange: async () => {
        if (!up.files[0]) return; save.disabled = true; out.replaceChildren(h("p", { class: "msg" }, "กำลังอัปโหลด…"));
        try { el.value = await upload(up.files[0]); out.replaceChildren(h("p", { class: "msg" }, "อัปโหลดแล้ว กดบันทึกเพื่อใช้งาน")); } catch (e) { say(e.message); }
        save.disabled = false;
      } });
      return h("div", {}, lab, up, h("p", { class: "muted small" }, "วางลิงก์ หรือเลือกไฟล์จากเครื่อง (ไฟล์ที่อัปโหลดจะเปิดดูได้สาธารณะ)"));
    };
    const save = h("button", { type: "submit" }, "บันทึก");
    const f = h("form", { onsubmit: async (e) => {
      e.preventDefault();
      const val = {};
      for (const x of tab.f) {
        if (x.ro) continue;
        const el = f.elements[x.k];
        val[x.k] = x.t === "bool" ? el.checked : x.t === "num" ? Number(el.value || 0) : el.value.trim();
        const isUrl = /url$/.test(x.k) || (tab.id === "site_info" && /_url$/.test(r.key));
        if (isUrl && val[x.k] && !safeUrl(val[x.k])) return say("ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://");
        if (/url$/.test(x.k) && !val[x.k]) val[x.k] = null;
      }
      if (tab.id === "profiles" && r.user_id === me.user_id && val.role !== "admin") return say("ลดสิทธิ์ของตัวเองไม่ได้ ให้ผู้ดูแลอีกคนทำแทน");
      save.disabled = true;
      const res = r ? await db.from(tab.id).update(val).eq(tab.pk, r[tab.pk]).select(tab.pk) : await db.from(tab.id).insert(val).select(tab.pk);
      save.disabled = false;
      if (res.error || !res.data.length) { console.error(res.error); return say("บันทึกไม่สำเร็จ กรุณาตรวจข้อมูลหรือสิทธิ์ของบัญชี"); }
      note = "บันทึกแล้ว"; show(tab);
    } }, tab.f.map(field), h("div", { class: "row" }, !tab.noSave && save, h("button", { type: "button", class: "alt", onclick: () => show(tab) }, "กลับ"),
      r && !tab.fixed && (!tab.delAdmin || me.role === "admin") && h("button", { type: "button", class: "bad", onclick: async () => {
        if (!confirm("ลบรายการนี้ถาวร?")) return;
        const { data, error } = await db.from(tab.id).delete().eq(tab.pk, r[tab.pk]).select(tab.pk);
        if (error || !data.length) return say("ลบไม่สำเร็จ");
        note = "ลบแล้ว"; show(tab);
      } }, "ลบ")));
    frame(tab, h("h1", {}, (r ? (tab.noSave ? "" : "แก้ไข: ") : "เพิ่ม: ") + tab.t), out, f);
  };
  start();
})();
