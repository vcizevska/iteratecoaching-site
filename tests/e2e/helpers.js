// Shared setup for the app tests.
// The tests drive the real pages in a phone-sized browser. The one thing they do not do is read an
// inbox: the "send email" call is stopped in the browser, and the sign-in code is fetched from
// Supabase with the secret key instead. Email delivery itself is not covered by these tests.
const { expect } = require("@playwright/test");
const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");
const path = require("path");

// A pasted secret often carries a stray line break or space. Use the first non-empty piece only.
function clean(v) { return String(v || "").split(/\s+/).filter(Boolean)[0] || ""; }
const SUPABASE_URL = clean(process.env.SUPABASE_URL);
const PUBLISHABLE_KEY = clean(process.env.SUPABASE_PUBLISHABLE_KEY);
const SECRET_KEY = clean(process.env.SUPABASE_SECRET_KEY);

function requireEnv() {
  const missing = [];
  if (!SUPABASE_URL) missing.push("SUPABASE_URL");
  if (!PUBLISHABLE_KEY) missing.push("SUPABASE_PUBLISHABLE_KEY");
  if (!SECRET_KEY) missing.push("SUPABASE_SECRET_KEY");
  // Loud on purpose: a missing setting fails the run, it never skips it.
  if (missing.length) throw new Error("Missing settings: " + missing.join(", ") + ". Add them as GitHub Actions secrets or variables.");
  if (!/^(sb_secret_|eyJ)/.test(SECRET_KEY)) throw new Error("SUPABASE_SECRET_KEY does not look like a Supabase secret key (it should start with sb_secret_). Copy it again from Supabase, Settings, API Keys, Secret keys.");
}

function admin() {
  requireEnv();
  return createClient(SUPABASE_URL, SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
function anon() {
  requireEnv();
  return createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

function testEmail(tag) {
  return "qa+" + tag + "-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + "@iteratecoaching.com";
}

// Sign-up is limited to emails the coach has added, so every test user is added first.
const addedEmails = [];
async function createUser(db, email, kind) {
  const inv = await db.from("invites").upsert({ email: email.toLowerCase(), kind: kind || "coaching" }, { onConflict: "email" });
  if (inv.error) throw new Error("Adding the test email failed: " + inv.error.message);
  addedEmails.push(email.toLowerCase());
  const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw new Error("createUser failed: " + error.message);
  return data.user;
}
async function deleteUser(db, id) {
  if (!id) return;
  const { error } = await db.auth.admin.deleteUser(id);
  if (error) console.error("Cleanup failed for user " + id + ": " + error.message);
}
async function removeAddedEmails(db, extra) {
  const all = addedEmails.concat(extra || []);
  if (!all.length) return;
  const { error } = await db.from("invites").delete().in("email", all);
  if (error) console.error("Cleanup of test emails failed: " + error.message);
}
async function otpFor(db, email) {
  const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw new Error("generateLink failed: " + error.message);
  const code = data && data.properties && data.properties.email_otp;
  if (!code) throw new Error("No sign-in code returned for " + email);
  return code;
}

// A signed-in API client for one user, for the access-rule checks.
async function apiClientFor(db, email) {
  const c = anon();
  const { error } = await c.auth.verifyOtp({ email, token: await otpFor(db, email), type: "email" });
  if (error) throw new Error("API sign-in failed for " + email + ": " + error.message);
  return c;
}

// Signs in through the page the way a person would: type the email, ask for the code, type the code.
async function signInThroughPage(page, db, email, pagePath) {
  await page.route("**/auth/v1/otp**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await page.goto(pagePath);
  const start = page.locator("#start-client");
  const emailBox = page.locator("#auth-email");
  await expect(start.or(emailBox).first()).toBeVisible();
  if (await start.isVisible()) await start.click();
  await emailBox.fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.locator("#auth-code")).toBeVisible();
  await page.locator("#auth-code").fill(await otpFor(db, email));
  await page.getByRole("button", { name: "Sign in with code" }).click();
  await expect(page.locator("#signOut")).toBeVisible();
}

function starterProgram() {
  const dir = path.join(__dirname, "..", "..", "app", "programs");
  const list = JSON.parse(fs.readFileSync(path.join(dir, "index.json"), "utf8"));
  return JSON.parse(fs.readFileSync(path.join(dir, list[0].file), "utf8"));
}

module.exports = { admin, anon, testEmail, createUser, deleteUser, removeAddedEmails, otpFor, apiClientFor, signInThroughPage, starterProgram };
