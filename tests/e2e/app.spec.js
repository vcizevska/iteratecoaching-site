// Weekly check 2: a client with a program logs a workout, the coach sees it, and the access rules hold.
const { test, expect } = require("@playwright/test");
const h = require("./helpers");

test.describe("Training log, coach view and access rules", () => {
  let db, coach, clientA, clientB, planUser, readyUser, emails = {};
  const program = h.starterProgram();
  const firstDay = program.days[0];
  const firstEx = firstDay.exercises[0];

  test.beforeAll(async () => {
    db = h.admin();
    emails = { coach: h.testEmail("coach"), a: h.testEmail("client-a"), b: h.testEmail("client-b"), plan: h.testEmail("plan"), added: h.testEmail("added"), ready: h.testEmail("ready") };
    coach = await h.createUser(db, emails.coach);
    clientA = await h.createUser(db, emails.a);
    clientB = await h.createUser(db, emails.b);
    planUser = await h.createUser(db, emails.plan, "plan");
    const now = new Date().toISOString();
    const steps = [
      db.from("coaches").insert({ user_id: coach.id }),
      db.from("intakes").upsert([
        { client_id: clientA.id, answers: { name: "Client A", age: "30" }, submitted_at: now },
        { client_id: clientB.id, answers: { name: "Client B", age: "30" }, submitted_at: now },
        { client_id: coach.id, answers: { name: "Test Coach" }, submitted_at: now }
      ]),
      db.from("programs").insert({ client_id: clientA.id, title: program.title, data: program, active: true })
    ];
    for (const s of steps) { const r = await s; if (r.error) throw new Error("Test setup failed: " + r.error.message); }
  });
  test.afterAll(async () => {
    for (const u of [clientA, clientB, planUser, readyUser, coach]) await h.deleteUser(db, u && u.id);
    await h.removeAddedEmails(db, [emails.added]);
  });

  test("client logs sets and they are still there after a reload", async ({ page }) => {
    await h.signInThroughPage(page, db, emails.a, "/app/");
    await expect(page.locator("#title")).toHaveText(program.title);
    await page.locator(".day", { hasText: firstDay.label }).click();
    await expect(page.getByRole("heading", { name: firstEx.name }).first()).toBeVisible();

    const w = page.locator("#w-" + firstDay.id + "-" + firstEx.id + "-0");
    const r = page.locator("#r-" + firstDay.id + "-" + firstEx.id + "-0");
    await w.fill("95");
    await r.fill("10");
    await page.getByRole("button", { name: firstEx.name + " set 1 done" }).click();
    await expect(page.locator("#status")).toHaveText("Saved");
    await expect(page.locator("#prog")).toContainText("1 of");

    await page.reload();
    await page.locator(".day", { hasText: firstDay.label }).click();
    await expect(page.locator("#w-" + firstDay.id + "-" + firstEx.id + "-0")).toHaveValue("95");
    await expect(page.locator("#r-" + firstDay.id + "-" + firstEx.id + "-0")).toHaveValue("10");

    const rows = await db.from("sessions").select("sets").eq("client_id", clientA.id);
    expect(rows.error).toBeNull();
    expect(rows.data).toHaveLength(1);
    expect(rows.data[0].sets[firstEx.id][0]).toMatchObject({ w: "95", r: "10", d: true });
  });

  test("coach sees the client's log and intake", async ({ page }) => {
    await h.signInThroughPage(page, db, emails.coach, "/app/coach.html");
    await page.locator(".client", { hasText: emails.a }).click();
    await expect(page.getByRole("heading", { name: "Intake" })).toBeVisible();
    await expect(page.locator("#detail")).toContainText(firstEx.name + ": 95 x 10");
    await expect(page.locator("#prog-json")).toHaveValue(/"title"/);
    // Every starter program in the list loads and passes the app's own checks.
    const count = await page.locator("#tpl-editor option").count();
    expect(count).toBeGreaterThan(0);
    for (let n = 0; n < count; n++) {
      await page.locator("#tpl-editor").selectOption({ index: n });
      await page.getByRole("button", { name: "Load starter program" }).click();
      await page.getByRole("button", { name: "Load starter program" }).click();
      await expect(page.getByText("Loaded. Edit it if needed, then save.")).toBeVisible();
    }

    // The coach adds an 8-week plan customer by email.
    await page.locator("#plan-email").fill(emails.added);
    await page.locator("label.opt", { hasText: "8-week plan customer" }).click();
    await page.getByRole("button", { name: "Add client" }).click();
    await expect(page.locator("#plan-card")).toContainText(emails.added);
    await page.locator("#attach-" + emails.added.toLowerCase().replace(/[^a-z0-9]/g, "-")).click();
    await expect(page.locator("#plan-card")).toContainText("program ready: " + program.title);
    const row = await db.from("invites").select("kind").eq("email", emails.added).single();
    expect(row.error).toBeNull();
    expect(row.data.kind).toBe("plan");
  });

  test("a program attached to an email is assigned the moment that person signs up", async ({ page }) => {
    const pre = await db.from("invites").upsert({ email: emails.ready.toLowerCase(), kind: "plan", program: program }, { onConflict: "email" });
    expect(pre.error).toBeNull();
    readyUser = await h.createUser(db, emails.ready, "plan");
    const assigned = await db.from("programs").select("title,active").eq("client_id", readyUser.id);
    expect(assigned.error).toBeNull();
    expect(assigned.data).toHaveLength(1);
    expect(assigned.data[0]).toMatchObject({ title: program.title, active: true });
    await h.signInThroughPage(page, db, emails.ready, "/app/#signin");
    await expect(page.locator("#title")).toHaveText(program.title);
  });

  test("8-week plan customer skips the coaching intake", async ({ page }) => {
    await h.signInThroughPage(page, db, emails.plan, "/app/#signin");
    await expect(page.getByText("Your 8-week plan isn't in the app yet")).toBeVisible();
    await expect(page.getByText("Step 1 of 6")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Edit my intake answers" })).toHaveCount(0);
  });

  test("access rules: nobody reads or changes another person's data", async () => {
    const b = await h.apiClientFor(db, emails.b);
    const a = await h.apiClientFor(db, emails.a);
    const out = h.anon();

    // Signed-out visitors get nothing from any table.
    for (const t of ["profiles", "coaches", "programs", "sessions", "intakes", "invites", "invite_links"]) {
      const r = await out.from(t).select("*").limit(1);
      expect(r.error || (r.data && r.data.length === 0), "signed-out read of " + t).toBeTruthy();
      expect(r.data || [], "signed-out read of " + t).toHaveLength(0);
    }

    // Client B cannot see client A.
    for (const [t, col] of [["sessions", "client_id"], ["intakes", "client_id"], ["programs", "client_id"], ["profiles", "id"]]) {
      const r = await b.from(t).select("*").eq(col, clientA.id);
      expect(r.data || [], "client B reading client A's " + t).toHaveLength(0);
    }
    const everyone = await b.from("profiles").select("id");
    expect(everyone.data.map((p) => p.id)).toEqual([clientB.id]);

    // Client B cannot write as client A, make themselves a coach, or touch programs.
    const today = new Date().toISOString().slice(0, 10);
    const forged = await b.from("sessions").insert({ client_id: clientA.id, day_id: "forged", date: today, sets: {} });
    expect(forged.error, "client B writing a session for client A").not.toBeNull();
    const forgedIntake = await b.from("intakes").update({ answers: { name: "changed" } }).eq("client_id", clientA.id).select();
    expect(forgedIntake.data || []).toHaveLength(0);
    const selfCoach = await b.from("coaches").insert({ user_id: clientB.id });
    expect(selfCoach.error, "client making themselves a coach").not.toBeNull();
    const ownProgram = await b.from("programs").insert({ client_id: clientB.id, title: "x", data: {}, active: true });
    expect(ownProgram.error, "client writing a program").not.toBeNull();

    // Clients cannot see who else was added, and cannot add themselves as a plan customer.
    const otherInvites = await b.from("invites").select("email");
    expect((otherInvites.data || []).map((r) => r.email), "client B sees only their own entry").toEqual([emails.b.toLowerCase()]);
    const selfInvite = await b.from("invites").insert({ email: "someone-else-" + Date.now() + "@iteratecoaching.com", kind: "plan" });
    expect(selfInvite.error, "client adding an email to the client list").not.toBeNull();
    const switchKind = await b.from("invites").update({ kind: "plan" }).eq("email", emails.b.toLowerCase()).select();
    expect(switchKind.data || [], "client changing their own type").toHaveLength(0);

    // Clients cannot read invite links or make one.
    const seeLinks = await b.from("invite_links").select("code");
    expect(seeLinks.data || [], "client reading invite links").toHaveLength(0);
    const makeLink = await b.from("invite_links").insert({ code: "clientMadeThisCode1234", kind: "coaching" });
    expect(makeLink.error, "client making an invite link").not.toBeNull();

    // Client A cannot edit or delete the program the coach assigned.
    const edit = await a.from("programs").update({ title: "changed" }).eq("client_id", clientA.id).select();
    expect(edit.data || []).toHaveLength(0);
    const del = await a.from("programs").delete().eq("client_id", clientA.id).select();
    expect(del.data || []).toHaveLength(0);

    // Nothing above changed the real rows.
    const check = await db.from("programs").select("title").eq("client_id", clientA.id).single();
    expect(check.data.title).toBe(program.title);
    const intake = await db.from("intakes").select("answers").eq("client_id", clientA.id).single();
    expect(intake.data.answers.name).toBe("Client A");
    const coaches = await db.from("coaches").select("user_id").eq("user_id", clientB.id);
    expect(coaches.data).toHaveLength(0);
  });
});
