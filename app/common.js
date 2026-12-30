// Shared helpers for the client page and the coach page.
(function () {
  "use strict";
  var cfg = window.APP_CONFIG || {};
  var configured = !!(cfg.supabaseUrl && cfg.supabaseAnonKey &&
    cfg.supabaseUrl.indexOf("YOUR-") !== 0 && cfg.supabaseAnonKey.indexOf("YOUR-") !== 0 && window.supabase);
  var sb = configured ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function niceDate(s) {
    var p = String(s).split("-");
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }
  function hasData(a) {
    if (!Array.isArray(a)) return false;
    for (var i = 0; i < a.length; i++) if (a[i] && (a[i].d || a[i].w !== "" || a[i].r !== "")) return true;
    return false;
  }
  function hasAny(sets) {
    if (!sets) return false;
    for (var k in sets) if (hasData(sets[k])) return true;
    return false;
  }
  function fmtSets(a, bw) {
    var out = [];
    for (var i = 0; i < a.length; i++) {
      var x = a[i];
      if (!x || (x.w === "" && x.r === "" && !x.d)) continue;
      var w = x.w !== "" ? x.w : (bw ? "BW" : "?");
      out.push(w + " x " + (x.r !== "" ? x.r : "?"));
    }
    return out.join(", ");
  }
  function doneCount(sets) {
    var n = 0;
    for (var k in sets) { var a = sets[k]; if (Array.isArray(a)) for (var i = 0; i < a.length; i++) if (a[i] && a[i].d) n++; }
    return n;
  }

  // Returns "" when the program is valid, else a plain message saying what is wrong.
  function validateProgram(p) {
    if (!p || typeof p !== "object" || Array.isArray(p)) return "The program must be one JSON object.";
    if (typeof p.title !== "string" || !p.title.trim()) return "Missing \"title\".";
    if (!Array.isArray(p.days) || !p.days.length) return "\"days\" must be a list with at least one day.";
    if (p.rules != null && !Array.isArray(p.rules)) return "\"rules\" must be a list of sentences.";
    var dayIds = {};
    for (var i = 0; i < p.days.length; i++) {
      var d = p.days[i], where = "Day " + (i + 1) + ": ";
      if (!d || typeof d.id !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(d.id)) return where + "\"id\" must be letters, numbers, - or _.";
      if (dayIds[d.id]) return where + "the id \"" + d.id + "\" is used twice.";
      dayIds[d.id] = 1;
      if (typeof d.title !== "string" || !d.title.trim()) return where + "missing \"title\".";
      if (!Array.isArray(d.exercises) || !d.exercises.length) return where + "\"exercises\" must be a list with at least one exercise.";
      var exIds = {};
      for (var j = 0; j < d.exercises.length; j++) {
        var x = d.exercises[j], w2 = where + "exercise " + (j + 1) + ": ";
        if (!x || typeof x.id !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(x.id)) return w2 + "\"id\" must be letters, numbers, - or _.";
        if (exIds[x.id]) return w2 + "the id \"" + x.id + "\" is used twice in this day.";
        exIds[x.id] = 1;
        if (typeof x.name !== "string" || !x.name.trim()) return w2 + "missing \"name\".";
        if (typeof x.sets !== "number" || x.sets % 1 !== 0 || x.sets < 1 || x.sets > 10) return w2 + "\"sets\" must be a whole number from 1 to 10.";
        if (typeof x.reps !== "string" || !x.reps.trim()) return w2 + "\"reps\" must be text like \"8-12\".";
        if (x.start != null && typeof x.start !== "number") return w2 + "\"start\" must be a number.";
      }
    }
    return "";
  }

  // Read once at load, before anything else can change the address.
  var JOIN = (function () { var m = /^#join=([A-Za-z0-9]{16,64})$/.exec(location.hash || ""); return m ? m[1] : ""; })();

  var FORMS = {
    plan: "https://docs.google.com/forms/d/e/1FAIpQLSdNYyCgjYLNX-G1Qo2xTjAN_lKyjQPwx6x_i90oQwSccgst2A/viewform",
    audit: "https://docs.google.com/forms/d/e/1FAIpQLSfE2yzvdMa7ebu5kmYmkw5yZlZY_-5uCsqxvNfd6cTXcWPXGw/viewform",
    apply: "https://docs.google.com/forms/d/e/1FAIpQLSdqukDq5q7g6dgRJo-PFOHzvI2F1r_stV_XBtiVnm90KHR2hg/viewform"
  };

  // First screen for someone who is not signed in: clients go on to sign in, everyone else to the right form.
  function mountStart(box) {
    // iteratecoaching.com/app/#join=CODE is the invite link: a new person signs up with their own email, no adding step.
    if (JOIN) { try { localStorage.setItem("ic.client", "1"); } catch (e0) {} mountAuth(box, JOIN); return; }
    // iteratecoaching.com/app/#signin is the direct link for existing clients: it skips this menu.
    var direct = location.hash === "#signin";
    var known = false; try { if (direct) localStorage.setItem("ic.client", "1"); known = localStorage.getItem("ic.client") === "1"; } catch (e) {}
    if (direct || known) { mountAuth(box); return; }
    box.textContent = "";
    var card = el("div", "card");
    card.appendChild(el("h2", null, "What brings you here?"));
    var list = el("div", "choices");
    var b = el("button", "choice"); b.type = "button"; b.id = "start-client";
    b.appendChild(el("b", null, "I'm a coaching client")); b.appendChild(el("span", null, "Sign in to your plan and training log."));
    b.addEventListener("click", function () { try { localStorage.setItem("ic.client", "1"); } catch (e) {} mountAuth(box); });
    list.appendChild(b);
    [["plan", "I want an 8-week plan", "A one-time training and nutrition plan. Opens the request form."],
     ["audit", "I want a plan audit", "A one-time review of the plan you already have. Opens the request form."],
     ["apply", "I want 1:1 coaching", "Apply to book a free call. Opens the application."]].forEach(function (r) {
      var a = el("a", "choice"); a.href = FORMS[r[0]]; a.id = "start-" + r[0];
      a.appendChild(el("b", null, r[1])); a.appendChild(el("span", null, r[2])); list.appendChild(a);
    });
    card.appendChild(list); box.appendChild(card);
  }

  // Removes this person's saved copies from the browser. Used on sign-out when nothing is waiting to sync.
  function clearLocal(uid) {
    try { ["ic.sessions.", "ic.program.", "ic.tab.", "ic.intake.", "ic.intake.done.", "ic.plan."].forEach(function (p) { localStorage.removeItem(p + uid); }); } catch (e) {}
  }

  // Sign-in card: email, then a link or a 6-digit code from the email.
  // With a join code (from an invite link) the email is added as a client first, then the sign-in email is sent.
  function mountAuth(box, join) {
    box.textContent = "";
    var card = el("div", "card");
    card.appendChild(el("h2", null, join ? "Create your account" : "Sign in"));
    card.appendChild(el("p", "sub", join
      ? "Enter your email. We send you a sign-in email, no password needed. After that you fill in the intake questions."
      : "Enter your email. We send you a sign-in email, no password needed."));
    var l1 = el("label", "lbl", "Email"); l1.htmlFor = "auth-email";
    var email = el("input", "input"); email.id = "auth-email"; email.type = "email"; email.autocomplete = "email"; email.inputMode = "email";
    var send = el("button", "btn", "Email me a sign-in link"); send.type = "button";
    var msg = el("p", "sub"); msg.setAttribute("role", "status");
    var step2 = el("div"); step2.hidden = true; step2.style.display = "none";
    var l2 = el("label", "lbl", "Code from the email (if it shows one)"); l2.htmlFor = "auth-code";
    var code = el("input", "input"); code.id = "auth-code"; code.inputMode = "numeric"; code.autocomplete = "one-time-code"; code.maxLength = 8;
    var verify = el("button", "btn ghost", "Sign in with code"); verify.type = "button";
    step2.appendChild(l2); step2.appendChild(code); step2.appendChild(verify);
    [l1, email, send, msg, step2].forEach(function (n) { card.appendChild(n); });
    box.appendChild(card);
    var sentTo = "";
    send.addEventListener("click", function () {
      var v = email.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { msg.className = "err"; msg.textContent = "Enter a full email address."; return; }
      send.disabled = true; msg.className = "sub"; msg.textContent = "Sending...";
      var back = location.origin + location.pathname;
      var ready = !join ? Promise.resolve(true) : sb.rpc("join_with_link", { p_code: join, p_email: v }).then(function (r) {
        if (r.error) throw new Error(r.error.message);
        return r.data === true;
      });
      ready.then(function (ok) {
        if (!ok) { send.disabled = false; msg.className = "err"; msg.textContent = "This invite link is no longer active. Ask your coach for a new one."; return null; }
        return sb.auth.signInWithOtp({ email: v, options: { emailRedirectTo: back, shouldCreateUser: true } });
      }).then(function (r) {
        if (!r) return;
        send.disabled = false;
        if (r.error) {
          msg.className = "err";
          // Only emails the coach has added can sign in. The server refuses anyone else when it tries to create the account.
          var closed = /saving new user|not been added|signups? not allowed/i.test(r.error.message || "");
          msg.textContent = closed
            ? "That email isn't set up as a client yet. Use the email you gave your coach. Not a client yet? Go back to iteratecoaching.com to apply or request a plan."
            : "Could not send the email: " + r.error.message;
          return;
        }
        sentTo = v; msg.className = "sub";
        msg.textContent = "Email sent to " + v + ". Tap the link in it on this phone, or type the code below.";
        step2.hidden = false; step2.style.display = "flex"; step2.style.flexDirection = "column"; step2.style.gap = "10px";
      }, function (e) { send.disabled = false; msg.className = "err"; msg.textContent = join && e && e.message ? "Could not use the invite link: " + e.message : "Could not reach the server. Check your connection and try again."; });
    });
    verify.addEventListener("click", function () {
      var t = code.value.replace(/\D/g, "");
      if (!sentTo || t.length < 6) { msg.className = "err"; msg.textContent = "Type the code from the email."; return; }
      verify.disabled = true;
      sb.auth.verifyOtp({ email: sentTo, token: t, type: "email" }).then(function (r) {
        verify.disabled = false;
        if (r.error) { msg.className = "err"; msg.textContent = "That code did not work: " + r.error.message; }
      }, function () { verify.disabled = false; msg.className = "err"; msg.textContent = "Could not reach the server. Try again."; });
    });
  }

  // Calls onUser(user) when signed in and onUser(null) when signed out. Never inside the auth callback itself.
  function watchAuth(onUser) {
    var lastId;
    function emit(session) {
      var u = session && session.user ? session.user : null;
      var id = u ? u.id : null;
      if (id === lastId) return;
      lastId = id;
      setTimeout(function () { onUser(u); }, 0);
    }
    sb.auth.onAuthStateChange(function (_e, session) { emit(session); });
    sb.auth.getSession().then(function (r) { emit(r.data ? r.data.session : null); });
  }

  window.App = {
    configured: configured, sb: sb, el: el, today: today, niceDate: niceDate, hasData: hasData, hasAny: hasAny,
    fmtSets: fmtSets, doneCount: doneCount, validateProgram: validateProgram, mountAuth: mountAuth, watchAuth: watchAuth, mountStart: mountStart, clearLocal: clearLocal
  };
})();
