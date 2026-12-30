// Coach page: every client's log, and assigning or editing a client's program.
(function () {
  "use strict";
  var A = window.App, el = A.el, sb = A.sb;
  var main = document.getElementById("main"), banner = document.getElementById("banner"), statusEl = document.getElementById("status");
  var user = null, clients = [], lastLogged = {}, selected = null, invites = [], templates = [], links = [], linksError = "";

  document.getElementById("today").textContent = "All clients";
  function showBanner(t) { banner.textContent = t; banner.hidden = !t; }
  function setStatus(t, ok) { statusEl.textContent = t; statusEl.className = "status" + (ok ? " ok" : ""); }

  if (!A.configured) {
    main.appendChild(el("div", "card", "This app is not connected to its database yet. The Supabase settings in config.js are missing."));
    return;
  }
  document.getElementById("signOut").addEventListener("click", function () { sb.auth.signOut(); });

  A.watchAuth(function (u) {
    user = u; selected = null; showBanner(""); setStatus("");
    document.getElementById("signOut").hidden = !u;
    if (!u) { A.mountAuth(main); return; }
    main.textContent = ""; main.appendChild(el("p", "empty", "Loading..."));
    sb.from("coaches").select("user_id").eq("user_id", u.id).limit(1).then(function (r) {
      if (r.error) { showBanner("Could not check coach access: " + r.error.message); return; }
      if (!r.data || !r.data.length) { main.textContent = ""; main.appendChild(el("div", "card", "This page is for the coach. Your own log is under My log.")); return; }
      loadClients();
    }, function () { showBanner("Could not reach the server. Check your connection and reload."); });
  });

  // Starter programs live in programs/index.json. A missing or broken list is shown, never hidden.
  function loadTemplates() {
    return fetch("programs/index.json").then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (list) {
      templates = Array.isArray(list) ? list.filter(function (t) { return t && typeof t.file === "string" && /^[a-z0-9-]+\.json$/.test(t.file) && typeof t.title === "string"; }) : [];
    }).catch(function () { templates = []; showBanner("Could not load the list of starter programs. Reload the page."); });
  }
  function templatePicker(id) {
    var sel = el("select", "input"); sel.id = id;
    templates.forEach(function (t) { var o = el("option", null, t.title); o.value = t.file; sel.appendChild(o); });
    return sel;
  }
  function fetchTemplate(file) {
    return fetch("programs/" + file).then(function (r) { if (!r.ok) throw new Error("could not load that starter program."); return r.json(); }).then(function (data) {
      var why = A.validateProgram(data); if (why) throw new Error(why);
      return data;
    });
  }

  function loadClients() {
    loadTemplates().then(function () { loadClientsNow(); });
  }
  function loadClientsNow() {
    Promise.all([
      sb.from("profiles").select("id,email,display_name,created_at").order("created_at", { ascending: true }),
      sb.from("sessions").select("client_id,date").order("date", { ascending: false }).limit(2000),
      sb.from("invites").select("email,kind,created_at,program").order("created_at", { ascending: true }),
      sb.from("invite_links").select("code,kind,created_at").eq("active", true).order("created_at", { ascending: false })
    ]).then(function (res) {
      if (res[0].error || res[1].error || res[2].error) { showBanner("Could not load clients: " + (res[0].error || res[1].error || res[2].error).message); return; }
      clients = res[0].data || []; lastLogged = {}; invites = res[2].data || [];
      links = res[3].error ? [] : (res[3].data || []); linksError = res[3].error ? res[3].error.message : "";
      (res[1].data || []).forEach(function (s) { if (!lastLogged[s.client_id]) lastLogged[s.client_id] = s.date; });
      render();
    }, function () { showBanner("Could not reach the server. Check your connection and reload."); });
  }

  function render() {
    main.textContent = "";
    var card = el("div", "card"); card.appendChild(el("h2", null, "Clients"));
    var list = el("div", "clients");
    if (!clients.length) list.appendChild(el("p", "empty", "No one has signed up yet."));
    clients.forEach(function (c) {
      var b = el("button", "client"); b.type = "button"; b.setAttribute("aria-pressed", selected === c.id ? "true" : "false");
      b.appendChild(el("span", null, (c.display_name || c.email || "No email on file") + (kindOf(c.email) === "plan" ? " · 8-week plan" : "")));
      b.appendChild(el("small", null, lastLogged[c.id] ? "Last logged " + A.niceDate(lastLogged[c.id]) : "No log yet"));
      b.addEventListener("click", function () { selected = c.id; render(); loadClient(c); });
      list.appendChild(b);
    });
    card.appendChild(list); main.appendChild(card);
    main.appendChild(planCard());
    main.appendChild(linkCard());
    var detail = el("div"); detail.id = "detail"; detail.style.display = "flex"; detail.style.flexDirection = "column"; detail.style.gap = "16px";
    main.appendChild(detail);
  }

  function kindOf(email) {
    var e = String(email || "").toLowerCase();
    for (var i = 0; i < invites.length; i++) if (invites[i].email === e) return invites[i].kind;
    return "";
  }

  // Only emails added here can create an account. The type decides what they see first.
  function planCard() {
    var card = el("div", "card"); card.id = "plan-card";
    card.appendChild(el("h2", null, "Add a client"));
    card.appendChild(el("p", "sub", "Add their email before you send them the app link. Only emails added here can sign in, and it has to be the same email they sign in with."));
    var lbl = el("label", "lbl", "Client email"); lbl.htmlFor = "plan-email";
    var inp = el("input", "input"); inp.id = "plan-email"; inp.type = "email"; inp.autocomplete = "off"; inp.inputMode = "email";
    var fs = el("fieldset"); fs.appendChild(el("legend", null, "Type"));
    var opts = el("div", "opts"), kind = "coaching";
    [["coaching", "1:1 coaching client", "Fills in the full intake first."], ["plan", "8-week plan customer", "Skips the intake and goes straight to the plan."]].forEach(function (o, i) {
      var lab = el("label", "opt"), r = el("input"); r.type = "radio"; r.name = "add-kind"; r.id = "add-kind-" + o[0]; r.checked = i === 0;
      r.addEventListener("change", function () { kind = o[0]; });
      lab.appendChild(r); lab.appendChild(el("span", null, o[1] + ". " + o[2])); opts.appendChild(lab);
    });
    fs.appendChild(opts);
    var add = el("button", "btn", "Add client"); add.type = "button";
    var msg = el("p", "sub"); msg.setAttribute("role", "status");
    [lbl, inp, fs, add, msg].forEach(function (n) { card.appendChild(n); });
    var signedUp = {}; clients.forEach(function (c) { if (c.email) signedUp[c.email.toLowerCase()] = 1; });
    var waiting = invites.filter(function (i) { return !signedUp[i.email]; });
    if (waiting.length) {
      card.appendChild(el("p", "lbl", "Added, not signed in yet"));
      var list = el("div", "clients");
      waiting.forEach(function (i) {
        var row = el("div", "client stack"); row.style.cursor = "default";
        var hasProg = i.program && typeof i.program === "object";
        row.appendChild(el("span", null, i.email + (i.kind === "plan" ? " · 8-week plan" : " · 1:1 coaching") + (hasProg ? " · program ready: " + (i.program.title || "untitled") : "")));
        var acts = el("div", "row");
        if (!hasProg) {
          // Attaches the chosen starter program to this email so it is already assigned when they first sign in.
          var slug = i.email.replace(/[^a-z0-9]/g, "-");
          var pick = templatePicker("tpl-" + slug); pick.setAttribute("aria-label", "Starter program for " + i.email);
          var at = el("button", "linkbtn", "Attach program"); at.type = "button"; at.id = "attach-" + slug;
          at.addEventListener("click", function () {
            if (!pick.value) { msg.className = "err"; msg.textContent = "No starter programs to choose from."; return; }
            at.disabled = true; msg.className = "sub"; msg.textContent = "Attaching...";
            fetchTemplate(pick.value).then(function (data) {
              return sb.from("invites").update({ program: data }).eq("email", i.email).select("email");
            }).then(function (r) {
              if (r.error || !r.data || !r.data.length) throw new Error(r.error ? r.error.message : "the server did not accept the change.");
              setStatus("Program attached", true); loadClients();
            }).catch(function (e) { at.disabled = false; msg.className = "err"; msg.textContent = "Not attached: " + (e && e.message ? e.message : "could not reach the server."); });
          });
          acts.appendChild(pick);
          acts.appendChild(at);
        }
        var rm = el("button", "linkbtn", "Remove"); rm.type = "button";
        rm.addEventListener("click", function () {
          rm.disabled = true;
          sb.from("invites").delete().eq("email", i.email).select("email").then(function (r) {
            if (r.error || !r.data || !r.data.length) { rm.disabled = false; msg.className = "err"; msg.textContent = "Not removed: " + (r.error ? r.error.message : "the server did not accept the change."); return; }
            loadClients();
          }, function () { rm.disabled = false; msg.className = "err"; msg.textContent = "Not removed: could not reach the server."; });
        });
        acts.appendChild(rm); row.appendChild(acts); list.appendChild(row);
      });
      card.appendChild(list);
    }
    add.addEventListener("click", function () {
      var v = inp.value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { msg.className = "err"; msg.textContent = "Enter a full email address."; return; }
      add.disabled = true; msg.className = "sub"; msg.textContent = "Adding...";
      sb.from("invites").upsert({ email: v, kind: kind }, { onConflict: "email" }).select("email").then(function (r) {
        add.disabled = false;
        if (r.error || !r.data || !r.data.length) { msg.className = "err"; msg.textContent = "Not added: " + (r.error ? r.error.message : "the server did not accept the change."); return; }
        setStatus("Client added", true); loadClients();
      }, function () { add.disabled = false; msg.className = "err"; msg.textContent = "Not added: could not reach the server."; });
    });
    return card;
  }

  // Invite link: anyone who has it can create an account with their own email and gets the full intake.
  function newCode() {
    var abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789", out = "", buf = new Uint8Array(40), i = 0;
    while (out.length < 24) {
      if (i === 0) crypto.getRandomValues(buf);
      var n = buf[i]; i = (i + 1) % buf.length;
      if (n < 224) out += abc.charAt(n % 56);   // 224 = 4 x 56, so every letter is equally likely
    }
    return out;
  }
  function linkCard() {
    var card = el("div", "card"); card.id = "link-card";
    card.appendChild(el("h2", null, "Invite link"));
    card.appendChild(el("p", "sub", "For someone who skips the free call. They open the link, sign up with their own email and fill in the full intake. You don't add their email first. Anyone who has the link can use it, so replace it if it gets passed around."));
    var msg = el("p", "sub"); msg.setAttribute("role", "status");
    if (linksError) { msg.className = "err"; msg.textContent = "Could not load the invite link: " + linksError; card.appendChild(msg); return card; }
    var cur = links[0];
    if (cur) {
      var url = location.origin + location.pathname.replace(/coach\.html$/, "") + "#join=" + cur.code;
      var lbl = el("label", "lbl", "Current link"); lbl.htmlFor = "invite-link";
      var box = el("input", "input"); box.id = "invite-link"; box.readOnly = true; box.value = url;
      box.addEventListener("focus", function () { box.select(); });
      var copy = el("button", "btn", "Copy link"); copy.type = "button"; copy.id = "invite-copy";
      copy.addEventListener("click", function () {
        var done = function () { msg.className = "sub"; msg.textContent = "Copied."; };
        var manual = function () { box.focus(); box.select(); msg.className = "sub"; msg.textContent = "Select the link above and copy it."; };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, manual); else manual();
      });
      card.appendChild(lbl); card.appendChild(box); card.appendChild(copy);
    }
    var make = el("button", cur ? "btn ghost" : "btn", cur ? "Replace with a new link" : "Make an invite link"); make.type = "button"; make.id = "invite-new";
    make.addEventListener("click", function () {
      make.disabled = true; msg.className = "sub"; msg.textContent = "Working...";
      // The old link is turned off first, so there is never more than one that works.
      var off = cur ? sb.from("invite_links").update({ active: false }).eq("active", true).select("code") : Promise.resolve({});
      off.then(function (r) {
        if (r.error) throw new Error(r.error.message);
        return sb.from("invite_links").insert({ code: newCode(), kind: "coaching" }).select("code");
      }).then(function (r) {
        if (r.error || !r.data || !r.data.length) throw new Error(r.error ? r.error.message : "the server did not accept the change.");
        setStatus(cur ? "New link made, old one is off" : "Invite link made", true); loadClients();
      }).catch(function (e) { make.disabled = false; msg.className = "err"; msg.textContent = "Not changed: " + (e && e.message ? e.message : "could not reach the server."); });
    });
    card.appendChild(make); card.appendChild(msg);
    return card;
  }

  function loadClient(c) {
    var detail = document.getElementById("detail"); detail.textContent = ""; detail.appendChild(el("p", "empty", "Loading " + (c.email || "client") + "..."));
    Promise.all([
      sb.from("programs").select("id,title,data,updated_at").eq("client_id", c.id).eq("active", true).order("updated_at", { ascending: false }).limit(1),
      sb.from("sessions").select("day_id,date,sets,updated_at").eq("client_id", c.id).order("date", { ascending: false }).limit(200),
      sb.from("intakes").select("answers,submitted_at,updated_at").eq("client_id", c.id).limit(1)
    ]).then(function (res) {
      if (selected !== c.id) return;
      if (res[0].error || res[1].error || res[2].error) { showBanner("Could not load this client: " + (res[0].error || res[1].error || res[2].error).message); return; }
      var prog = res[0].data && res[0].data.length ? res[0].data[0] : null;
      renderClient(c, prog, res[1].data || [], res[2].data && res[2].data.length ? res[2].data[0] : null);
    }, function () { showBanner("Could not reach the server. Check your connection and reload."); });
  }

  function renderClient(c, prog, rows, intake) {
    var detail = document.getElementById("detail"); detail.textContent = "";
    var names = {}, dayTitles = {}, bw = {};
    if (prog && !A.validateProgram(prog.data)) prog.data.days.forEach(function (d) {
      dayTitles[d.id] = d.title; d.exercises.forEach(function (x) { names[x.id] = x.name; bw[x.id] = !!x.bw; });
    });

    var ic = el("div", "card"); ic.appendChild(el("h2", null, "Intake"));
    if (!intake) ic.appendChild(el("p", "empty", kindOf(c.email) === "plan" ? "8-week plan customer. No coaching intake; their details are on the plan request form." : "Not started."));
    else {
      ic.appendChild(el("p", "sub", intake.submitted_at ? "Sent " + new Date(intake.submitted_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Started, not sent yet. Answers so far are below."));
      var fl = window.Intake.flags(intake.answers || {});
      if (fl.length) { var ul = el("ul", "flags"); fl.forEach(function (t) { ul.appendChild(el("li", null, t)); }); ic.appendChild(ul); }
      else if (intake.submitted_at) ic.appendChild(el("p", "sub", "No screening flags from the answers. Still read the PAR-Q+."));
      var ab = el("div", "hist"); window.Intake.renderAnswers(ab, intake.answers || {}); ic.appendChild(ab);
    }
    detail.appendChild(ic);

    var log = el("div", "card"); log.appendChild(el("h2", null, "Log"));
    log.appendChild(el("p", "sub", c.email || ""));
    var h = el("div", "hist"), shown = 0;
    rows.forEach(function (s) {
      if (!A.hasAny(s.sets)) return; shown++;
      var d = el("details"); if (shown <= 3) d.open = true;
      d.appendChild(el("summary", null, A.niceDate(s.date) + " · " + (dayTitles[s.day_id] || s.day_id) + " · " + A.doneCount(s.sets) + " sets done"));
      for (var k in s.sets) if (A.hasData(s.sets[k])) d.appendChild(el("p", null, (names[k] || k) + ": " + A.fmtSets(s.sets[k], bw[k])));
      h.appendChild(d);
    });
    if (!shown) h.appendChild(el("p", "empty", "Nothing logged yet."));
    log.appendChild(h); detail.appendChild(log);

    var ed = el("div", "card"); ed.appendChild(el("h2", null, prog ? "Program: " + prog.title : "Assign a program"));
    ed.appendChild(el("p", "sub", "Paste or edit the program JSON. Keep day and exercise ids the same when you edit, so past logs still line up."));
    var lbl = el("label", "lbl", "Program JSON"); lbl.htmlFor = "prog-json";
    var ta = el("textarea", "json"); ta.id = "prog-json"; ta.spellcheck = false; ta.value = prog ? JSON.stringify(prog.data, null, 1) : "";
    var msg = el("p", "sub"); msg.setAttribute("role", "status");
    var row = el("div", "row");
    var tpl = templatePicker("tpl-editor"); tpl.setAttribute("aria-label", "Starter program");
    var load = el("button", "btn ghost", "Load starter program"); load.type = "button";
    var save = el("button", "btn", prog ? "Save changes" : "Assign program"); save.type = "button";
    row.appendChild(save);
    var row2 = el("div", "row"); row2.appendChild(tpl); row2.appendChild(load);
    var lbl2 = el("label", "lbl", "Or start from a starter program"); lbl2.htmlFor = "tpl-editor";
    [lbl, ta, row, msg, lbl2, row2].forEach(function (n) { ed.appendChild(n); });
    detail.appendChild(ed);

    load.addEventListener("click", function () {
      if (!tpl.value) { msg.className = "err"; msg.textContent = "No starter programs to choose from."; return; }
      if (ta.value.trim() && ta.dataset.confirm !== tpl.value) { ta.dataset.confirm = tpl.value; msg.className = "err"; msg.textContent = "This replaces what is in the box. Tap again to load it."; return; }
      ta.dataset.confirm = "";
      fetchTemplate(tpl.value).then(function (data) {
        ta.value = JSON.stringify(data, null, 1); msg.className = "sub"; msg.textContent = "Loaded. Edit it if needed, then save.";
      }).catch(function (e) { msg.className = "err"; msg.textContent = "Not loaded: " + (e && e.message ? e.message : "could not load that starter program."); });
    });
    save.addEventListener("click", function () {
      var data; try { data = JSON.parse(ta.value); } catch (e) { msg.className = "err"; msg.textContent = "This is not valid JSON: " + e.message; return; }
      var why = A.validateProgram(data); if (why) { msg.className = "err"; msg.textContent = why; return; }
      save.disabled = true; msg.className = "sub"; msg.textContent = "Saving...";
      var q = prog
        ? sb.from("programs").update({ title: data.title, data: data, updated_at: new Date().toISOString() }).eq("id", prog.id).select("id")
        : sb.from("programs").insert({ client_id: c.id, title: data.title, data: data, active: true }).select("id");
      q.then(function (r) {
        save.disabled = false;
        if (r.error) { msg.className = "err"; msg.textContent = "Not saved: " + r.error.message; return; }
        if (!r.data || !r.data.length) { msg.className = "err"; msg.textContent = "Not saved: the server did not accept the change."; return; }
        setStatus("Program saved", true); loadClient(c);
      }, function () { save.disabled = false; msg.className = "err"; msg.textContent = "Not saved: could not reach the server."; });
    });
  }
})();
