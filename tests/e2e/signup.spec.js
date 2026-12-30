// Weekly check 1: a brand-new person signs up, fills in the intake and lands on the waiting screen.
const { test, expect } = require("@playwright/test");
const h = require("./helpers");

test.describe("Sign-up and intake", () => {
  let db, user, email;

  test.beforeAll(async () => {
    db = h.admin();
    email = h.testEmail("signup");
    user = await h.createUser(db, email);
  });
  test.afterAll(async () => { await h.deleteUser(db, user && user.id); await h.removeAddedEmails(db); });

  test("start screen sends non-clients to the right forms", async ({ page }) => {
    await page.goto("/app/");
    await expect(page.getByRole("heading", { name: "What brings you here?" })).toBeVisible();
    for (const id of ["#start-plan", "#start-audit", "#start-apply"]) {
      const href = await page.locator(id).getAttribute("href");
      expect(href, id + " should open a Google Form").toMatch(/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform$/);
    }
  });

  test("an email the coach has not added cannot sign up", async ({ page }) => {
    const stranger = h.testEmail("stranger");
    await page.goto("/app/#signin");
    await page.locator("#auth-email").fill(stranger);
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByText("That email isn't set up as a client yet.")).toBeVisible();
    const made = await db.from("profiles").select("id").eq("email", stranger);
    expect(made.data || []).toHaveLength(0);
  });

  test("invite link lets a new email sign up without being added first", async ({ page }) => {
    const code = "qaTest" + Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "").padEnd(14, "x").slice(0, 14);
    const joiner = h.testEmail("joiner");
    const made = await db.from("invite_links").insert({ code, kind: "coaching" });
    expect(made.error).toBeNull();
    let joinedUser;
    try {
      // The "send email" call is stopped here, like in the other tests. Everything before it is real.
      await page.route("**/auth/v1/otp**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
      await page.goto("/app/#join=" + code);
      await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
      await expect(page.locator("#start-client")).toHaveCount(0);
      await page.locator("#auth-email").fill(joiner);
      await page.getByRole("button", { name: "Email me a sign-in link" }).click();
      await expect(page.locator("#auth-code")).toBeVisible();

      const added = await db.from("invites").select("email,kind").eq("email", joiner);
      expect(added.data).toEqual([{ email: joiner, kind: "coaching" }]);

      // The account can now be created, and the person gets the full intake.
      const res = await db.auth.admin.createUser({ email: joiner, email_confirm: true });
      expect(res.error).toBeNull();
      joinedUser = res.data.user;
      await page.locator("#auth-code").fill(await h.otpFor(db, joiner));
      await page.getByRole("button", { name: "Sign in with code" }).click();
      await expect(page.getByText("Step 1 of 6")).toBeVisible();
    } finally {
      await h.deleteUser(db, joinedUser && joinedUser.id);
      await h.removeAddedEmails(db, [joiner]);
      const gone = await db.from("invite_links").delete().eq("code", code);
      if (gone.error) console.error("Cleanup of the test invite link failed: " + gone.error.message);
    }
  });

  test("a made-up or turned-off invite link adds nobody", async ({ page }) => {
    const off = "qaOff" + Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "").padEnd(15, "x").slice(0, 15);
    const made = await db.from("invite_links").insert({ code: off, kind: "coaching", active: false });
    expect(made.error).toBeNull();
    try {
      for (const code of ["notARealCode12345678", off]) {
        const stranger = h.testEmail("badlink");
        await page.goto("/app/");
        await page.goto("/app/#join=" + code);
        await page.reload();
        await page.locator("#auth-email").fill(stranger);
        await page.getByRole("button", { name: "Email me a sign-in link" }).click();
        await expect(page.getByText("This invite link is no longer active.")).toBeVisible();
        const added = await db.from("invites").select("email").eq("email", stranger);
        expect(added.data || []).toHaveLength(0);
      }
      // Signed-out visitors cannot read the codes.
      const peek = await h.anon().from("invite_links").select("code");
      expect(peek.data || []).toHaveLength(0);
    } finally {
      const gone = await db.from("invite_links").delete().eq("code", off);
      if (gone.error) console.error("Cleanup of the test invite link failed: " + gone.error.message);
    }
  });

  test("direct sign-in link skips the menu", async ({ page }) => {
    await page.goto("/app/#signin");
    await expect(page.locator("#auth-email")).toBeVisible();
    await expect(page.locator("#start-client")).toHaveCount(0);
  });

  test("new client signs in, completes the intake and waits for a program", async ({ page }) => {
    await h.signInThroughPage(page, db, email, "/app/");

    // A sign-up creates the profile row on its own.
    const prof = await db.from("profiles").select("id,email").eq("id", user.id);
    expect(prof.error).toBeNull();
    expect(prof.data).toHaveLength(1);

    await expect(page.locator("#title")).toHaveText("Welcome");
    await expect(page.getByText("Step 1 of 6")).toBeVisible();

    // Needed answers are enforced.
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByText("One or more needed answers are missing on this page.")).toBeVisible();

    for (let step = 1; step <= 6; step++) {
      await expect(page.getByText("Step " + step + " of 6")).toBeVisible();
      if (step === 5) {
        // The official PAR-Q+ is linked, not rebuilt, and the link still works.
        const href = await page.locator("#parq-link").getAttribute("href");
        expect(href).toMatch(/^https:\/\/eparmedx\.com\/.+\.pdf$/);
        const res = await page.request.get(href);
        expect(res.status(), "PAR-Q+ download link").toBe(200);
      }
      await fillNeededAnswers(page);
      if (step < 6) await page.getByRole("button", { name: "Next" }).click();
    }
    for (const box of await page.locator(".intake input[type=checkbox]").all()) await box.check();
    await page.getByRole("button", { name: "Send my answers" }).click();

    await expect(page.getByText("Your coach hasn't assigned a program yet")).toBeVisible();

    const intake = await db.from("intakes").select("answers,submitted_at").eq("client_id", user.id).single();
    expect(intake.error).toBeNull();
    expect(intake.data.submitted_at).not.toBeNull();
    expect(intake.data.answers.name).toBe("Test Client");
    const after = await db.from("profiles").select("display_name").eq("id", user.id).single();
    expect(after.data.display_name).toBe("Test Client");

    // The answers survive a reload and the intake is not asked again.
    await page.reload();
    await expect(page.getByText("Your coach hasn't assigned a program yet")).toBeVisible();

    // A client cannot use the coach view.
    await page.goto("/app/coach.html");
    await expect(page.getByText("This page is for the coach.")).toBeVisible();
  });
});

// Fills every question marked * on the current step. Picks "No" where it is offered, so no health flag is raised.
async function fillNeededAnswers(page) {
  for (const q of await page.locator(".intake .q:visible").all()) {
    const legend = q.locator("legend");
    if (await legend.count()) {
      const text = (await legend.first().innerText()).trim();
      if (!text.endsWith("*") || text.startsWith("Acknowledgment")) continue;
      const no = q.locator("label.opt", { hasText: /^No$/ });
      if (await no.count()) await no.first().click(); else await q.locator("label.opt").first().click();
      continue;
    }
    const label = q.locator("label.qlabel");
    if (!(await label.count())) continue;
    const text = (await label.first().innerText()).trim();
    if (!text.endsWith("*")) continue;
    const input = q.locator("input.input, textarea.input").first();
    const id = await input.getAttribute("id");
    await input.fill(id === "q-name" ? "Test Client" : id === "q-age" ? "30" : "Test answer");
  }
}
