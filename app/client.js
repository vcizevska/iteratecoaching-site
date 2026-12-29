// Client page: shows the assigned program, logs sets, saves to Supabase with a local copy.
(function () {
  "use strict";
  var A = window.App, el = A.el, sb = A.sb;
  var main = document.getElementById("main"), banner = document.getElementById("banner"), statusEl = document.getElementById("status");
  var user = null, program = null, programId = null, current = null;
  var sessions = {};   // key "dayId_date" -> { day_id, date, sets, t, dirty }
  var timers = {}, writing = {}, intakeAnswers = {}, planCustomer = false;

  document.getElementById("today").textContent =
    new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  function setStatus(t, ok) { statusEl.textContent = t; statusEl.className = "status" + (ok ? " ok" : ""); }
  function showBanner(t) { banner.textContent = t; banner.hidden = !t; }

  if (!A.configured) {
    main.appendChild(el("div", "card", "This app is not connected to its database yet. The Supabase settings in config.js are missing."));
    return;
  }

  document.getElementById("signOut").addEventListener("click", function () {
    var unsent = false, k2; for (k2 in sessions) if (sessions[k2] && sessions[k2].dirty) unsent = true;
    try { if (user && localStorage.getItem("ic.intake." + user.id)) unsent = true; } catch (e) {}
    if (user && !unsent) A.clearLocal(user.id);
    sb.auth.signOut();
  });

  A.watchAuth(function (u) {
    user = u; program = null; programId = null; sessions = {}; showBanner(""); setStatus("");
    document.getElementById("signOut").hidden = !u;
    document.getElementById("coachLink").hidden = true;
    if (!u) { document.getElementById("title").textContent = "Training log"; A.mountStart(main); return; }
    loadLocal();
    start();
  });

  function lsKey() { return "ic.sessions." + user.id; }
  function loadLocal() {
    try { var r = localStorage.getItem(lsKey()); if (r) { var o = JSON.parse(r); if (o && typeof o === "object") sessions = o; } } catch (e) {}
  }
  function saveLocal() { try { localStorage.setItem(lsKey(), JSON.stringify(sessions)); } catch (e) {} }

  function start() {
    main.textContent = ""; main.appendChild(el("p", "empty", "Loading your program..."));
    var uid = user.id;
    Promise.all([
      sb.from("programs").select("id,title,data").eq("client_id", uid).eq("active", true).order("updated_at", { ascending: false }).limit(1),
      sb.from("sessions").select("day_id,date,sets,updated_at").eq("client_id", uid).order("date", { ascending: false }).limit(300),
      sb.from("coaches").select("user_id").eq("user_id", uid).limit(1),
      sb.from("intakes").select("answers,submitted_at").eq("client_id", uid).limit(1),
      sb.from("invites").select("kind").eq("email", String(user.email || "").toLowerCase()).limit(1)
    ]).then(function (res) {
      if (!user || user.id !== uid) return;
      var pr = res[0], se = res[1], co = res[2];
      if (co && !co.error && co.data && co.data.length) document.getElementById("coachLink").hidden = false;
      if (pr.error || se.error) {
        showBanner("Could not load from the server: " + ((pr.error || se.error).message) + ". Showing what is saved on this phone.");
      }
      if (!pr.error && pr.data && pr.data.length) {
        var why = A.validateProgram(pr.data[0].data);
        if (why) { showBanner("Your program has a problem and cannot be shown. Tell your coach: " + why); }
        else {
          program = pr.data[0].data; programId = pr.data[0].id;
          try { localStorage.setItem("ic.program." + uid, JSON.stringify({ id: programId, data: program })); } catch (e) {}
        }
      } else if (pr.error) {
        try { var c = JSON.parse(localStorage.getItem("ic.program." + uid) || "null"); if (c && !A.validateProgram(c.data)) { program = c.data; programId = c.id; } } catch (e) {}
      }
      if (!se.error && se.data) mergeServer(se.data);
      var it = res[3], row = it && !it.error && it.data && it.data.length ? it.data[0] : null;
      intakeAnswers = row && row.answers ? row.answers : {};
      var done = !!(row && row.submitted_at);
      try { if (done) localStorage.setItem("ic.intake.done." + uid, "1"); else if (it && it.error) done = localStorage.getItem("ic.intake.done." + uid) === "1"; } catch (e) {}
      if (it && it.error) showBanner("Could not load your intake answers from the server: " + it.error.message);
      // An 8-week plan customer already sent their details on the request form, so the coaching intake is skipped.
      var inv = res[4]; planCustomer = !!(inv && !inv.error && inv.data && inv.data.length && inv.data[0].kind === "plan");
      try { if (planCustomer) localStorage.setItem("ic.plan." + uid, "1"); else if (inv && inv.error) planCustomer = localStorage.getItem("ic.plan." + uid) === "1"; } catch (e) {}
      if (!done && !planCustomer) { showIntake(); return; }
      if (!program) {
        main.textContent = "";
        document.getElementById("title").textContent = "Training log";
        var waitMsg = planCustomer ? "You're in. Your 8-week plan isn't in the app yet. Check back soon." : "Thanks, your answers are in. Your coach hasn't assigned a program yet. Check back soon.";
        main.appendChild(el("div", "card", pr.error ? "Your program could not be loaded. Check your connection and reload." : waitMsg));
        if (intakeAnswers.parq === "Not yet") main.appendChild(parqCard());
        if (!planCustomer) {
          var ed = el("button", "linkbtn", "Edit my intake answers"); ed.type = "button"; ed.style.alignSelf = "flex-start";
          ed.addEventListener("click", function () { window.scrollTo(0, 0); showIntake(); }); main.appendChild(ed);
        }
        return;
      }
      document.getElementById("title").textContent = program.title;
      pickDay(); render(); flushAll();
    }, function () {
      showBanner("Could not reach the server. Check your connection and reload.");
    });
  }

  // Intake: shown after sign-up until it is sent, and again from "Edit my intake answers".
  function showIntake() {
    var uid = user.id, draft = null;
    try { draft = JSON.parse(localStorage.getItem("ic.intake." + uid) || "null"); } catch (e) {}
    var answers = {}, k;
    for (k in intakeAnswers) answers[k] = intakeAnswers[k];
    if (draft && typeof draft === "object") for (k in draft) answers[k] = draft[k];
    document.getElementById("title").textContent = "Welcome";
    main.textContent = ""; var box = el("div"); box.className = "intakebox"; main.appendChild(box);
    window.Intake.mount(box, {
      answers: answers,
      onSave: function (ans, submitted) {
        try { localStorage.setItem("ic.intake." + uid, JSON.stringify(ans)); } catch (e) {}
        var now = new Date().toISOString(), row = { client_id: uid, answers: ans, updated_at: now };
        if (submitted) row.submitted_at = now;
        setStatus("Saving...");
        return sb.from("intakes").upsert(row, { onConflict: "client_id" }).then(function (r) {
          if (r.error) { intakeFailed(r.error.message); return false; }
          setStatus("Saved", true); showBanner(""); intakeAnswers = ans;
          if (!submitted) return true;
          try { localStorage.removeItem("ic.intake." + uid); localStorage.setItem("ic.intake.done." + uid, "1"); } catch (e) {}
          var nm = String(ans.name || "").trim().slice(0, 80);
          if (!nm) return true;
          return sb.from("profiles").update({ display_name: nm }).eq("id", uid).then(function () { return true; }, function () { return true; });
        }, function () { intakeFailed("no connection"); return false; });
      },
      onDone: function () { window.scrollTo(0, 0); start(); }
    });
  }
  function intakeFailed(why) {
    setStatus("Not saved to the server");
    showBanner("Your answers are not saved to the server yet (" + why + "). They are kept on this phone. Keep going and they will be sent with your next answer.");
  }

  // Shown until the client changes their PAR-Q+ answer to "Yes" in the intake.
  function parqCard() {
    var c = el("div", "card"); c.id = "parq-card";
    c.appendChild(el("h2", null, "One thing left"));
    c.appendChild(window.Intake.parqBlock("Your PAR-Q+ health questionnaire is not back yet. I need it before your plan starts."));
    c.appendChild(el("p", "sub", "Once you have emailed it, tap \"Edit my intake answers\" at the bottom and change the PAR-Q+ answer to Yes."));
    return c;
  }

  function mergeServer(rows) {
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], k = r.day_id + "_" + r.date, loc = sessions[k], st = Date.parse(r.updated_at) || 0;
      if (loc && loc.dirty && (loc.t || 0) > st) continue;
      sessions[k] = { day_id: r.day_id, date: r.date, sets: r.sets || {}, t: st, dirty: false };
    }
    saveLocal();
  }

  function pickDay() {
    var saved = null; try { saved = localStorage.getItem("ic.tab." + user.id); } catch (e) {}
    var names = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], wd = names[new Date().getDay()];
    current = null;
    program.days.forEach(function (d) { if (!current && typeof d.when === "string" && d.when.toLowerCase().indexOf(wd) === 0) current = d.id; });
    if (!current) program.days.forEach(function (d) { if (d.id === saved) current = d.id; });
    if (!current) current = program.days[0].id;
  }
  function dayById(id) { for (var i = 0; i < program.days.length; i++) if (program.days[i].id === id) return program.days[i]; return program.days[0]; }
  function key(dayId) { return dayId + "_" + A.today(); }
  function getSession(dayId, create) {
    var k = key(dayId), s = sessions[k];
    if (!s && create) { s = { day_id: dayId, date: A.today(), sets: {}, t: Date.now(), dirty: false }; sessions[k] = s; }
    return s;
  }
  function getSets(dayId, ex, create) {
    var s = getSession(dayId, create); if (!s) return null;
    if (!Array.isArray(s.sets[ex.id]) && create) s.sets[ex.id] = [];
    var a = s.sets[ex.id];
    if (a && create) while (a.length < ex.sets) a.push({ w: "", r: "", d: false });
    return a || null;
  }
  function lastFor(exId) {
    var best = null, td = A.today();
    for (var k in sessions) { var s = sessions[k]; if (!s || !s.sets || s.date >= td) continue; if (A.hasData(s.sets[exId]) && (!best || s.date > best.date)) best = s; }
    return best;
  }

  function touch(dayId) {
    var s = getSession(dayId, true); s.t = Date.now(); s.dirty = true; saveLocal();
    var k = key(dayId); clearTimeout(timers[k]); timers[k] = setTimeout(function () { flush(k); }, 900);
    setStatus("Saving...");
  }
  function flushAll() { for (var k in sessions) if (sessions[k] && sessions[k].dirty) flush(k); }
  function flush(k) {
    var s = sessions[k]; if (!s || !s.dirty || !user) return;
    if (writing[k]) { clearTimeout(timers[k]); timers[k] = setTimeout(function () { flush(k); }, 900); return; }
    writing[k] = true; var sentAt = s.t;
    var row = { client_id: user.id, program_id: programId, day_id: s.day_id, date: s.date, sets: s.sets, updated_at: new Date(s.t).toISOString() };
    sb.from("sessions").upsert(row, { onConflict: "client_id,day_id,date" }).then(function (r) {
      writing[k] = false;
      if (r.error) return failed(k, r.error.message);
      if (sessions[k] && sessions[k].t === sentAt) { sessions[k].dirty = false; saveLocal(); }
      var left = false; for (var q in sessions) if (sessions[q] && sessions[q].dirty) left = true;
      if (!left) { setStatus("Saved", true); showBanner(""); } else flushAll();
    }, function () { writing[k] = false; failed(k, "no connection"); });
  }
  function failed(k, why) {
    setStatus("Not saved to the server");
    showBanner("Your log is not saved to the server yet (" + why + "). It is kept on this phone and will be sent again. Do not clear your browser data.");
    clearTimeout(timers[k]); timers[k] = setTimeout(function () { flush(k); }, 15000);
  }
  window.addEventListener("online", flushAll);

  function clean(s, dec) { return String(s).replace(dec ? /[^0-9.]/g : /[^0-9]/g, "").slice(0, 6); }

  function updateProgress() {
    var day = dayById(current), total = 0, done = 0;
    day.exercises.forEach(function (ex) { total += ex.sets; var a = getSets(current, ex, false); if (a) for (var i = 0; i < ex.sets; i++) if (a[i] && a[i].d) done++; });
    document.getElementById("prog").textContent = done + " of " + total + " sets";
    document.getElementById("barFill").style.width = (total ? Math.round(done / total * 100) : 0) + "%";
  }

  function render() {
    main.textContent = "";
    var unit = typeof program.unit === "string" ? program.unit : "lb";
    if (intakeAnswers.parq === "Not yet") main.appendChild(parqCard());
    var nav = el("nav", "days"); nav.setAttribute("aria-label", "Workout days");
    program.days.forEach(function (d) {
      var b = el("button", "day"); b.type = "button"; b.setAttribute("aria-pressed", d.id === current ? "true" : "false");
      b.appendChild(el("b", null, d.label || d.title)); b.appendChild(el("span", null, d.when || ""));
      b.addEventListener("click", function () { current = d.id; try { localStorage.setItem("ic.tab." + user.id, current); } catch (e) {} render(); });
      nav.appendChild(b);
    });
    main.appendChild(nav);

    var day = dayById(current), sec = el("section");
    var head = el("div", "dayhead"), left = el("div");
    left.appendChild(el("h2", null, day.title)); if (day.note) left.appendChild(el("div", "sub", day.note));
    var prog = el("div", "prog"); prog.id = "prog"; head.appendChild(left); head.appendChild(prog); sec.appendChild(head);
    var bar = el("div", "bar-track"), fill = el("i"); fill.id = "barFill"; bar.appendChild(fill); sec.appendChild(bar);
    var list = el("div", "list");
    day.exercises.forEach(function (ex) {
      var card = el("article", "ex");
      card.appendChild(el("h3", null, ex.name));
      card.appendChild(el("div", "target", ex.sets + " x " + ex.reps + (ex.bw ? " · bodyweight" : (ex.start != null ? " · start " + ex.start + " " + unit : ""))));
      if (ex.cue) card.appendChild(el("div", "cue", ex.cue));
      var last = lastFor(ex.id);
      if (last) card.appendChild(el("div", "last", "Last time (" + A.niceDate(last.date) + "): " + A.fmtSets(last.sets[ex.id], ex.bw)));
      var box = el("div", "sets"), cur = getSets(current, ex, false);
      for (var i = 0; i < ex.sets; i++) (function (i) {
        var v = (cur && cur[i]) || { w: "", r: "", d: false };
        var lw = ""; if (last) { var ls = last.sets[ex.id], p = ls[i] || ls[ls.length - 1]; if (p && p.w !== "") lw = p.w; }
        var hint = lw !== "" ? String(lw) : (ex.start != null ? String(ex.start) : "");
        var row = el("div", "set" + (v.d ? " done" : ""));
        row.appendChild(el("div", "n", String(i + 1)));
        var f1 = el("div", "field"), w = el("input"); w.type = "text"; w.inputMode = "decimal"; w.autocomplete = "off";
        w.id = "w-" + current + "-" + ex.id + "-" + i; w.setAttribute("aria-label", ex.name + " set " + (i + 1) + " weight");
        w.placeholder = ex.bw ? "BW" : (hint || "0"); w.value = v.w; f1.appendChild(w); f1.appendChild(el("small", null, unit));
        var f2 = el("div", "field"), r = el("input"); r.type = "text"; r.inputMode = "numeric"; r.autocomplete = "off";
        r.id = "r-" + current + "-" + ex.id + "-" + i; r.setAttribute("aria-label", ex.name + " set " + (i + 1) + " reps");
        r.placeholder = "reps"; r.value = v.r; f2.appendChild(r); f2.appendChild(el("small", null, "x"));
        var c = el("button", "check", "\u2713"); c.type = "button"; c.setAttribute("aria-label", ex.name + " set " + (i + 1) + " done"); c.setAttribute("aria-pressed", v.d ? "true" : "false");
        w.addEventListener("input", function () { var a = getSets(current, ex, true); a[i].w = clean(w.value, true); if (w.value !== a[i].w) w.value = a[i].w; touch(current); });
        r.addEventListener("input", function () { var a = getSets(current, ex, true); a[i].r = clean(r.value, false); if (r.value !== a[i].r) r.value = a[i].r; touch(current); });
        c.addEventListener("click", function () {
          var a = getSets(current, ex, true); a[i].d = !a[i].d;
          if (a[i].d && a[i].w === "" && !ex.bw && hint !== "") { a[i].w = hint; w.value = hint; }
          row.className = "set" + (a[i].d ? " done" : ""); c.setAttribute("aria-pressed", a[i].d ? "true" : "false");
          touch(current); updateProgress();
        });
        row.appendChild(f1); row.appendChild(f2); row.appendChild(c); box.appendChild(row);
      })(i);
      card.appendChild(box); list.appendChild(card);
    });
    sec.appendChild(list); main.appendChild(sec);

    if (Array.isArray(program.rules) && program.rules.length) {
      var rules = el("details", "box"); rules.open = true; rules.appendChild(el("summary", null, "How to train"));
      var ul = el("ul"); program.rules.forEach(function (t) {
        t = String(t); var li = el("li"), m = /^([A-Z][^:.]{2,40}):\s+(.+)$/.exec(t);
        if (m) { li.appendChild(el("b", null, m[1] + ". ")); li.appendChild(document.createTextNode(m[2].charAt(0).toUpperCase() + m[2].slice(1))); } else li.textContent = t;
        ul.appendChild(li);
      }); rules.appendChild(ul); main.appendChild(rules);
    }
    var hb = el("details", "box"); hb.appendChild(el("summary", null, "Past sessions for this day"));
    var h = el("div", "hist"), arr = [];
    for (var k in sessions) { var s = sessions[k]; if (s && s.day_id === current && A.hasAny(s.sets)) arr.push(s); }
    arr.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (!arr.length) h.appendChild(el("p", "empty", "Nothing logged for this day yet."));
    arr.slice(0, 10).forEach(function (s) {
      var d = el("details"); d.appendChild(el("summary", null, A.niceDate(s.date) + " · " + A.doneCount(s.sets) + " sets done"));
      day.exercises.forEach(function (ex) { if (A.hasData(s.sets[ex.id])) d.appendChild(el("p", null, ex.name + ": " + A.fmtSets(s.sets[ex.id], ex.bw))); });
      h.appendChild(d);
    });
    hb.appendChild(h); main.appendChild(hb);
    if (!planCustomer) {
      var edit = el("button", "linkbtn", "Edit my intake answers"); edit.type = "button"; edit.style.alignSelf = "flex-start";
      edit.addEventListener("click", function () { window.scrollTo(0, 0); showIntake(); });
      main.appendChild(edit);
    }
    updateProgress();
  }
})();
