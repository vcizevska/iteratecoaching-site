// Intake questions, the intake form, and the coach's read-only view of the answers.
(function () {
  "use strict";
  var A = window.App, el = A.el;
  var YN = ["Yes", "No"];
  // The official form, linked as is. Its terms require the whole questionnaire with no changes,
  // so it is never rebuilt inside this app. Check the link when eparmedx.com posts a new year's form.
  var PARQ = {
    url: "https://eparmedx.com/wp-content/uploads/2025/01/PARQPlus2025Fillable.pdf",
    sendTo: "vikki@iteratecoaching.com"
  };
  // A short "download it, fill it in, email it back" block. Used on the health step and after the intake is sent.
  function parqBlock(lead) {
    var box = el("div", "parq");
    box.appendChild(el("p", null, lead));
    var a = el("a", "btn ghost", "Download the PAR-Q+ (PDF)"); a.href = PARQ.url; a.target = "_blank"; a.rel = "noopener"; a.id = "parq-link";
    box.appendChild(a);
    box.appendChild(el("p", "sub", "Fill it in and email it to " + PARQ.sendTo + "."));
    return box;
  }
  function q(id, label, type, extra) { var o = { id: id, label: label, type: type }; if (extra) for (var k in extra) o[k] = extra[k]; return o; }

  var SECTIONS = [
    { id: "about", title: "About you and your goal", questions: [
      q("name", "Full name", "text", { required: true }),
      q("phone", "Phone or WhatsApp number", "text", { required: true }),
      q("age", "Age", "number", { required: true }),
      q("sex", "Sex", "choice", { options: ["Female", "Male"], required: true }),
      q("city_tz", "City and time zone", "text"),
      q("height", "Height", "text", { required: true }),
      q("weight", "Current body weight", "text", { required: true, help: "Weigh in the morning, before eating or drinking and after using the bathroom." }),
      q("bodyfat", "Body fat percentage, if you know it, and how it was measured", "text"),
      q("goal_main", "What is your main goal for the next 3 to 6 months?", "choice", { options: ["Lose fat", "Build muscle", "Get stronger", "Improve health and habits", "Other"], required: true }),
      q("goal_words", "Describe that goal in your own words. What would make you say this worked?", "long", { required: true }),
      q("goal_date", "Is there a date or event you are working toward?", "text"),
      q("goal_blockers", "What has stopped you from getting there so far?", "long"),
      q("compete", "Are you planning to compete in a physique show in the next 12 months?", "choice", { options: ["Yes", "No", "Maybe"], required: true }),
      q("dedication", "How much are you ready to change in your routine right now?", "choice", { options: [
        "Very little. I want to stay in shape without rearranging my life.",
        "A fair amount. I'll change how I train and eat, as long as it fits around work and family.",
        "As much as it takes. Results come first and I'll plan my days around the program."], required: true })
    ] },
    { id: "training", title: "Training", questions: [
      q("lifting_years", "How long have you been lifting weights consistently?", "choice", { options: ["Never", "Under 1 year", "1 to 3 years", "3 to 5 years", "Over 5 years"], required: true }),
      q("week", "Describe your current training week: days, split and roughly how long each session takes.", "long"),
      q("program", "If you follow a program now, paste it or link it.", "long"),
      q("where", "Where do you train?", "choice", { options: ["Commercial gym", "Home gym", "Both"], required: true }),
      q("gym", "Gym name, or a list of the equipment you have at home.", "long"),
      q("days", "How many days per week can you realistically train?", "choice", { options: ["2", "3", "4", "5", "6"], required: true }),
      q("days_when", "Which days and what time of day?", "text"),
      q("session_len", "Longest session you can fit in.", "choice", { options: ["45 min", "60 min", "75 min", "90 min"], required: true }),
      q("love", "Exercises you love.", "text"),
      q("dislike", "Exercises you dislike or cannot do, and why.", "long"),
      q("improve", "Which body parts do you most want to improve?", "text"),
      q("no_grow", "Are there muscle groups you do not want to grow?", "text"),
      q("best_lifts", "Your best recent lifts: exercise, weight and reps", "long", { help: "Weight x reps, added weight only. For example: squat 135 lb x 8. Please include bench press, barbell squat, chin-up and overhead press if you do them, plus hip thrust or RDL. Skip if you are new to lifting." }),
      q("track", "Do you track your lifts (weight and reps)? How?", "text"),
      q("other_activity", "Other activity each week: sports, classes, running, physical job.", "long"),
      q("film", "Are you willing to film a few lifts so I can check your form?", "choice", { options: YN })
    ] },
    { id: "nutrition", title: "Nutrition", questions: [
      q("typical_day", "Write out a typical day of eating, with rough times.", "long", { required: true }),
      q("weekends", "How do weekends differ from weekdays?", "long"),
      q("tracked", "Have you tracked calories or macros before?", "choice", { options: ["Never", "Tried it, did not stick", "Yes, on and off", "Yes, consistently"], required: true }),
      q("current_macros", "If you track now, what are your current daily calories and protein?", "text"),
      q("scale", "Do you own a food scale and are you willing to use it?", "choice", { options: YN }),
      q("meals", "How many meals per day suit you best?", "choice", { options: ["2", "3", "4", "5 or more"] }),
      q("keep_foods", "Foods you eat most days and want to keep.", "long"),
      q("no_foods", "Foods you will not eat.", "long"),
      q("allergies", "Food allergies or intolerances.", "long"),
      q("pattern", "Dietary pattern.", "choice", { options: ["None", "Vegetarian", "Vegan", "Halal", "Kosher", "Other"] }),
      q("cooks", "Who cooks and shops in your house?", "text"),
      q("eat_out", "How often do you eat out or order in each week?", "number"),
      q("alcohol", "Alcohol: how many drinks in a normal week?", "number"),
      q("supplements", "Supplements you take now, with doses.", "long"),
      q("diets", "Diets you have tried before, and how each one went.", "long")
    ] },
    { id: "lifestyle", title: "Lifestyle", questions: [
      q("work", "What do you do for work, and is it mostly sitting, standing or physical?", "text"),
      q("work_hours", "Work hours, including shifts or travel.", "text"),
      q("activity", "Outside of training, how active is your day?", "choice", { options: ["Sedentary (desk job, normal chores)", "Somewhat active (a lot of walking or cycling)", "Active (on your feet most of the day)", "Very active (manual labor)"], required: true }),
      q("steps", "Average daily steps, if you know them.", "number"),
      q("bed_wake", "Usual bedtime and wake time.", "text"),
      q("sleep_hours", "Average hours of sleep per night.", "number"),
      q("sleep_quality", "How would you rate your sleep quality? (1 poor, 5 great)", "choice", { options: ["1", "2", "3", "4", "5"], inline: true }),
      q("stress", "How would you rate your day-to-day stress? (1 low, 5 high)", "choice", { options: ["1", "2", "3", "4", "5"], inline: true }),
      q("wearable", "Do you use a wearable (Oura, Whoop, Apple Watch, Garmin)? Which one?", "text"),
      q("support", "Who at home supports this goal, and who makes it harder?", "long"),
      q("events", "Any travel, holidays or big events in the next 3 months?", "long")
    ] },
    { id: "health", title: "Health screen", parq: true, questions: [
      q("heart", "Has a doctor ever said you have a heart condition or high blood pressure?", "choice", { options: YN, required: true }),
      q("chest", "Do you get chest pain, dizziness or fainting, at rest or during exercise?", "choice", { options: YN, required: true }),
      q("symptoms", "Do you get any of these: shortness of breath at rest or with light effort, a racing or irregular heartbeat, swollen ankles, or leg pain when walking?", "choice", { options: YN, required: true }),
      q("doctor_limit", "Has a doctor told you not to exercise, or to limit it?", "choice", { options: YN, required: true }),
      q("condition", "Do you have a diagnosed medical condition (for example diabetes, thyroid, asthma, PCOS)? If yes, which?", "long"),
      q("meds", "Are you taking any prescription medication? If yes, which?", "long"),
      q("injuries", "Current or past injuries, surgeries or joint pain. What still bothers you, and in which movements?", "long"),
      q("provider", "Are you seeing a physio, chiropractor or other provider for any of it?", "text"),
      q("pregnant", "Are you pregnant, or have you given birth in the last 12 months?", "choice", { options: ["Yes", "No", "Does not apply"], required: true }),
      q("cleared", "Has your doctor or midwife cleared you to exercise?", "choice", { options: ["Yes", "Not yet"], required: true, showIf: { id: "pregnant", is: "Yes" } }),
      q("cycle", "Is your menstrual cycle regular?", "choice", { options: ["Yes", "No", "No cycle", "Does not apply"] }),
      q("contraception", "Do you use hormonal contraception?", "choice", { options: ["Yes", "No", "Prefer not to say", "Does not apply"] }),
      q("ed", "Have you ever been diagnosed with or treated for an eating disorder, or do you feel out of control around food?", "choice", { options: ["Yes", "No", "Prefer to discuss"], required: true }),
      q("bloodwork", "When was your last bloodwork, and was anything flagged?", "text"),
      q("family", "Has a parent, brother or sister had a heart attack, heart surgery or sudden death before age 55 (father or brother) or 65 (mother or sister)?", "choice", { options: ["Yes", "No", "Not sure"], required: true }),
      q("smoke", "Do you smoke or vape, or did you quit in the last 6 months?", "choice", { options: YN, required: true }),
      q("chol", "Has a doctor told you your cholesterol or blood sugar is high?", "choice", { options: ["Yes", "No", "Not sure"], required: true }),
      q("regular_ex", "For the last 3 months, have you done at least 30 minutes of moderate exercise on 3 or more days a week?", "choice", { options: YN, required: true }),
      q("emergency", "Emergency contact: name and phone number", "text"),
      q("parq", "I have completed and sent back the PAR-Q+ form", "choice", { options: ["Yes", "Not yet"], required: true }),
      q("health_other", "Anything else about your health I should know?", "long")
    ] },
    { id: "start", title: "Starting point and coaching fit", questions: [
      q("weights7", "Morning body weight for the last 7 days, if you have it.", "long"),
      q("waist", "Waist measurement at the navel", "text", { help: "Measure in the morning before eating. Either relax your stomach fully or flex your abs, say which, and do it the same way every time." }),
      q("hip", "Hip measurement at the widest point", "text"),
      q("thigh", "Thigh measurement at mid-thigh (say which leg)", "text"),
      q("photos", "Link to starting photos: front, side and back, standing relaxed", "text", { help: "Wear a swimsuit if you are comfortable, or shorts and a sports bra (shorts only for men). Clear light without heavy shadows. Same spot, same light and same time of day every time." }),
      q("coach_before", "Have you worked with a coach or trainer before? What worked and what did not?", "long"),
      q("expect", "What do you expect from me each week?", "long"),
      q("feedback", "How do you like feedback?", "choice", { options: ["Blunt and short", "Detailed with the reasons", "Mostly encouragement"] }),
      q("ready", "How ready are you to change your eating and training right now? (1 not ready, 10 fully ready)", "choice", { options: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], inline: true }),
      q("offtrack", "What is most likely to knock you off track?", "long"),
      q("found", "How did you find me?", "text"),
      q("anything", "Anything else you want me to know?", "long")
    ], acks: [
      ["ack_true", "My answers are true and complete, and I will tell my coach if my health changes."],
      ["ack_medical", "Coaching is not medical care. I will check with my doctor about any medical question."],
      ["ack_data", "I agree to my photos and data being stored privately for coaching. They are never shared without my written permission."],
      ["ack_risk", "I understand that exercise and diet changes carry some risk. Taking part is my choice and I can stop at any time."]
    ] }
  ];

  function visible(qu, ans) { return !qu.showIf || ans[qu.showIf.id] === qu.showIf.is; }
  function filled(v) { return v != null && String(v).trim() !== ""; }
  function missingIn(sec, ans) {
    for (var i = 0; i < sec.questions.length; i++) { var qu = sec.questions[i]; if (qu.required && visible(qu, ans) && !filled(ans[qu.id])) return "q-" + qu.id; }
    if (sec.acks) for (var j = 0; j < sec.acks.length; j++) if (ans[sec.acks[j][0]] !== "Yes") return "q-" + sec.acks[j][0];
    return "";
  }

  // The coach's screening rules, worked out from the answers. Shown only in the coach view.
  function flags(a) {
    var out = [], no = /^\s*(no|none|n\/a|na|nope|nothing)\b/i;
    if (a.heart === "Yes") out.push("Heart condition or high blood pressure: clearance form, hold the plan.");
    if (a.chest === "Yes") out.push("Chest pain, dizziness or fainting: clearance form, hold the plan.");
    if (a.symptoms === "Yes") out.push("Breathlessness, heartbeat, swollen ankles or leg pain: clearance form, hold the plan.");
    if (a.doctor_limit === "Yes") out.push("A doctor has limited exercise: clearance form, hold the plan.");
    if (a.pregnant === "Yes" && a.cleared !== "Yes") out.push("Pregnant or postpartum and not yet cleared: clearance form, hold the plan.");
    var risk = (a.family === "Yes" ? 1 : 0) + (a.smoke === "Yes" ? 1 : 0) + (a.chol === "Yes" ? 1 : 0) + (a.regular_ex === "No" ? 1 : 0);
    if (risk >= 2) out.push("Two or more risk answers together (family history, smoking, cholesterol or blood sugar, no regular exercise): clearance form, hold the plan.");
    if ((filled(a.condition) && !no.test(a.condition)) || (filled(a.meds) && !no.test(a.meds))) out.push("Condition or medication listed: read it. If real, clearance form and light training only until the doctor answers.");
    if (a.ed === "Yes" || a.ed === "Prefer to discuss") out.push("Eating disorder question: outside scope. No calorie targets, refer to a doctor or registered dietitian.");
    var age = parseFloat(a.age); if (age && age < 18) out.push("Under 18: a parent or guardian signs.");
    if (a.parq === "Not yet") out.push("PAR-Q+ not sent back yet.");
    return out;
  }

  // Read-only answers, grouped by section.
  function renderAnswers(box, a) {
    SECTIONS.forEach(function (sec) {
      var d = el("details"); d.appendChild(el("summary", null, sec.title));
      var any = false;
      sec.questions.forEach(function (qu) {
        if (!filled(a[qu.id])) return; any = true;
        var p = el("p"); p.appendChild(el("span", "ql", qu.label)); p.appendChild(el("span", "qa", String(a[qu.id]))); d.appendChild(p);
      });
      if (!any) d.appendChild(el("p", "empty", "No answers in this section."));
      box.appendChild(d);
    });
  }

  // The form. opts: { user, answers, onSave(answers, submitted) -> Promise, onDone() }
  function mount(box, opts) {
    var ans = opts.answers || {}, step = 0, timer = null;
    for (var s = 0; s < SECTIONS.length; s++) if (missingIn(SECTIONS[s], ans)) { step = s; break; }
    function changed() { clearTimeout(timer); timer = setTimeout(function () { opts.onSave(ans, false); }, 1200); }

    function draw(focusId) {
      box.textContent = "";
      var sec = SECTIONS[step];
      var head = el("div", "dayhead"), left = el("div");
      left.appendChild(el("p", "mono", "Step " + (step + 1) + " of " + SECTIONS.length));
      left.appendChild(el("h2", null, sec.title)); head.appendChild(left); box.appendChild(head);
      if (step === 0) box.appendChild(el("p", "sub", "This is how I get to know you before I write your plan. Your answers save as you go, so you can stop and come back. Questions marked * are needed."));
      if (sec.intro) box.appendChild(el("p", "sub", sec.intro));
      if (sec.parq) box.appendChild(parqBlock("The PAR-Q+ is a short, standard health questionnaire. It is a separate form, so download it here."));
      var form = el("div", "intake");
      sec.questions.forEach(function (qu) {
        var wrap = el("div", "q"); wrap.id = "wrap-" + qu.id;
        var star = qu.required ? " *" : "";
        if (qu.type === "choice") {
          var fs = el("fieldset"); fs.id = "q-" + qu.id; fs.tabIndex = -1;
          fs.appendChild(el("legend", null, qu.label + star));
          if (qu.help) fs.appendChild(el("p", "help", qu.help));
          var opts2 = el("div", "opts" + (qu.inline ? " inline" : ""));
          qu.options.forEach(function (o, i) {
            var lab = el("label", "opt"), r = el("input"); r.type = "radio"; r.name = "q-" + qu.id; r.id = "q-" + qu.id + "-" + i; r.value = o; r.checked = ans[qu.id] === o;
            r.addEventListener("change", function () { ans[qu.id] = o; changed(); if (hasDependents(qu.id)) draw("q-" + qu.id + "-" + i); });
            lab.appendChild(r); lab.appendChild(el("span", null, o)); opts2.appendChild(lab);
          });
          fs.appendChild(opts2); wrap.appendChild(fs);
        } else {
          var lab2 = el("label", "qlabel", qu.label + star); lab2.htmlFor = "q-" + qu.id;
          var inp = qu.type === "long" ? el("textarea", "input area") : el("input", "input");
          inp.id = "q-" + qu.id; if (qu.type === "number") inp.inputMode = "decimal";
          if (qu.id === "name") inp.autocomplete = "name"; else if (qu.id === "phone") { inp.autocomplete = "tel"; inp.inputMode = "tel"; } else inp.autocomplete = "off";
          inp.value = ans[qu.id] || "";
          inp.addEventListener("input", function () { ans[qu.id] = inp.value; changed(); });
          wrap.appendChild(lab2); if (qu.help) wrap.appendChild(el("p", "help", qu.help)); wrap.appendChild(inp);
        }
        if (!visible(qu, ans)) wrap.hidden = true;
        form.appendChild(wrap);
      });
      if (sec.acks) {
        var fa = el("fieldset"); fa.appendChild(el("legend", null, "Acknowledgment (tick all four) *"));
        sec.acks.forEach(function (ak) {
          var lab = el("label", "opt"), c = el("input"); c.type = "checkbox"; c.id = "q-" + ak[0]; c.checked = ans[ak[0]] === "Yes";
          c.addEventListener("change", function () { ans[ak[0]] = c.checked ? "Yes" : ""; changed(); });
          lab.appendChild(c); lab.appendChild(el("span", null, ak[1])); fa.appendChild(lab);
        });
        var w = el("div", "q"); w.appendChild(fa); form.appendChild(w);
      }
      box.appendChild(form);
      var msg = el("p", "err"); msg.setAttribute("role", "alert"); box.appendChild(msg);
      var row = el("div", "row");
      var last = step === SECTIONS.length - 1;
      var next = el("button", "btn", last ? "Send my answers" : "Next"); next.type = "button";
      if (step > 0) { var back = el("button", "btn ghost", "Back"); back.type = "button"; back.addEventListener("click", function () { step--; draw(); window.scrollTo(0, 0); }); row.appendChild(back); }
      row.appendChild(next); box.appendChild(row);
      next.addEventListener("click", function () {
        var miss = missingIn(sec, ans);
        if (miss) { msg.textContent = "One or more needed answers are missing on this page."; var t = document.getElementById(miss); if (t) { t.scrollIntoView({ block: "center" }); if (t.focus) t.focus(); } return; }
        clearTimeout(timer);
        if (!last) { opts.onSave(ans, false); step++; draw(); window.scrollTo(0, 0); return; }
        for (var i = 0; i < SECTIONS.length; i++) if (missingIn(SECTIONS[i], ans)) { step = i; draw(); msg = null; return; }
        next.disabled = true; msg.textContent = "";
        opts.onSave(ans, true).then(function (ok) { if (ok) opts.onDone(); else { next.disabled = false; msg.textContent = "Not sent. Check your connection and tap Send again. Your answers are kept on this phone."; } });
      });
      if (focusId) { var f = document.getElementById(focusId); if (f) f.focus(); }
    }
    function hasDependents(id) { for (var i = 0; i < SECTIONS[step].questions.length; i++) { var d = SECTIONS[step].questions[i].showIf; if (d && d.id === id) return true; } return false; }
    draw();
  }

  window.Intake = { sections: SECTIONS, mount: mount, flags: flags, renderAnswers: renderAnswers, parqBlock: parqBlock };
})();
