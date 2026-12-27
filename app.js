// Read these before Supabase processes and clears the address bar.
const linkParams = new URLSearchParams(location.hash.slice(1));
let recovering = linkParams.get("type") === "recovery"; // arrived from a reset email
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);
const form = $("payment-form");
const money = new Intl.NumberFormat("en-KE", { style: "currency", currency: CURRENCY });

let payments = [];
let visible = []; // the rows currently on screen, used by the export
let editingId = null;
let userId = null;

const say = (text = "", ok = false) => {
  $("message").textContent = text;
  $("message").classList.toggle("success", ok);
};

function today() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

// "From" for money in, "To" for money out.
function updatePartyLabel() {
  $("party-label").textContent = form.elements.direction.value === "in" ? "From" : "To";
}

function resetForm() {
  editingId = null;
  form.reset();
  form.elements.paid_on.value = today();
  updatePartyLabel();
  $("form-title").textContent = $("save").textContent = "Add payment";
  $("cancel").hidden = true;
}

async function load() {
  const owner = userId;
  const all = [];
  // Supabase returns limited pages, so keep fetching until none are left.
  for (;;) {
    const { data, error } = await db.from("payments").select("*")
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(all.length, all.length + 999);
    if (error) return say("Could not load payments: " + error.message);
    if (!data.length) break;
    all.push(...data);
  }
  if (owner !== userId) return; // logged out while loading
  payments = all;
  render();
}

function cell(text, className = "") {
  const td = document.createElement("td");
  td.textContent = text; // textContent, never innerHTML, for stored data
  td.className = className;
  return td;
}

function button(label, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "secondary";
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

function render() {
  const month = $("filter-month").value;
  const direction = $("filter-direction").value;
  const inMonth = payments.filter((p) => !month || p.paid_on.startsWith(month));
  const shown = inMonth.filter((p) => !direction || p.direction === direction);

  // Totals follow the month filter. Summed in cents to avoid rounding drift.
  const cents = { in: 0, out: 0 };
  for (const p of inMonth) cents[p.direction] += Math.round(p.amount * 100);
  $("total-in").textContent = money.format(cents.in / 100);
  $("total-out").textContent = money.format(cents.out / 100);
  $("balance").textContent = money.format((cents.in - cents.out) / 100);

  $("rows").replaceChildren(...shown.map((p) => {
    const tr = document.createElement("tr");
    const actions = document.createElement("td");
    actions.append(button("Edit", () => edit(p)), button("Delete", () => remove(p)));
    const sign = p.direction === "in" ? "+" : "−";
    tr.append(cell(p.paid_on), cell(p.party), cell(p.description),
      cell(sign + money.format(p.amount), "num " + p.direction), actions);
    return tr;
  }));
  $("empty").hidden = shown.length > 0;
  visible = shown;
  $("party-heading").textContent = { in: "From", out: "To" }[direction] ?? "From / to";
  for (const id of ["export", "export-excel", "export-pdf"]) $(id).disabled = shown.length === 0;
}

function csvField(value) {
  let text = String(value ?? "");
  // Stop spreadsheets from running text that looks like a formula.
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
}

function saveFile(blob, extension, name = `payments-${$("filter-month").value || "all"}`) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}-${today()}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportExcel() {
  say();
  try {
    const data = await makeExcel(visible, CURRENCY);
    saveFile(new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "xlsx");
  } catch (error) {
    say("Could not create the Excel file: " + error.message);
  }
}

function exportPdf() {
  say();
  try {
    saveFile(makePdf(visible, CURRENCY).output("blob"), "pdf");
  } catch (error) {
    say("Could not create the PDF: " + error.message);
  }
}

function exportCsv() {
  const header = ["Date", "Type", "From / to", "Description", `Amount (${CURRENCY})`].map(csvField);
  const lines = visible.map((p) => [
    csvField(p.paid_on),
    csvField(p.direction === "in" ? "Money in" : "Money out"),
    csvField(p.party),
    csvField(p.description),
    Number(p.amount).toFixed(2),
  ]);
  const csv = [header, ...lines].map((row) => row.join(",")).join("\r\n");
  // The BOM makes Excel read accented characters correctly.
  saveFile(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }), "csv");
}

// Change history. The database writes it; the site can only read it.
const historyFields = {
  paid_on: "Date", direction: "Type", party: "From / to", description: "Description", amount: "Amount",
};
let entries = [];

const show = (name, value) =>
  name === "amount" ? money.format(value)
  : name === "direction" ? (value === "in" ? "Money in" : "Money out")
  : value || "(empty)";

const summary = (p) => [
  `${show("direction", p.direction)} ${money.format(p.amount)}`, p.party, p.description, "dated " + p.paid_on,
].filter(Boolean).join(" · ");

function describe(h) {
  if (h.action !== "edited") return [summary(h.new_data ?? h.old_data)];
  const changes = Object.keys(historyFields)
    .filter((name) => h.old_data[name] !== h.new_data[name])
    .map((name) => `${historyFields[name]}: ${show(name, h.old_data[name])} → ${show(name, h.new_data[name])}`);
  return [summary(h.new_data), ...changes];
}

const when = (h) => new Date(h.changed_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

async function fetchHistory(before) {
  let query = db.from("payment_history").select("*").order("id", { ascending: false }).limit(100);
  if (before) query = query.lt("id", before);
  return query;
}

function historyItem(h) {
  const li = document.createElement("li");
  const head = document.createElement("div");
  const tag = document.createElement("span");
  tag.className = "tag " + h.action;
  tag.textContent = h.action;
  const time = document.createElement("time");
  time.textContent = when(h);
  head.append(tag, time);
  li.append(head, ...describe(h).map((text, i) => {
    const line = document.createElement("p");
    line.textContent = text; // textContent, never innerHTML, for stored data
    if (i) line.className = "change";
    return line;
  }));
  return li;
}

async function showHistory(older = false) {
  const owner = userId;
  if (!older) {
    entries = [];
    $("history-list").replaceChildren();
    $("history-more").hidden = $("history-downloads").hidden = true;
    $("history-note").textContent = "Loading…";
    $("history").showModal();
  }
  $("history-more").disabled = true;
  const { data, error } = await fetchHistory(older ? entries.at(-1)?.id : null);
  $("history-more").disabled = false;
  if (owner !== userId) return;
  if (error) return void ($("history-note").textContent = "Could not load the history: " + error.message);
  entries.push(...data);
  $("history-list").append(...data.map(historyItem));
  $("history-more").hidden = data.length < 100;
  $("history-downloads").hidden = entries.length === 0;
  $("history-note").textContent = entries.length ? "Newest first." : "No changes recorded yet.";
}

// Every entry, not only the ones on screen, ready for the download.
async function allHistory() {
  const owner = userId;
  const all = [];
  for (;;) {
    const { data, error } = await fetchHistory(all.at(-1)?.id);
    if (error) throw new Error(error.message);
    if (!data.length) break;
    all.push(...data);
  }
  if (owner !== userId) return null; // logged out while loading
  return all.map((h) => {
    const [payment, ...changes] = describe(h);
    return { when: when(h), action: h.action, payment, changes };
  });
}

async function downloadHistory(format) {
  const buttons = [...$("history-downloads").querySelectorAll("button")];
  buttons.forEach((b) => (b.disabled = true));
  try {
    const list = await allHistory();
    if (!list) return;
    let blob;
    if (format === "xlsx") {
      blob = new Blob([await makeHistoryExcel(list)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    } else if (format === "pdf") {
      blob = makeHistoryPdf(list).output("blob");
    } else {
      const header = HISTORY_HEAD.map(csvField);
      const lines = list.map((e) => [e.when, e.action, e.payment, e.changes.join("; ")].map(csvField));
      const csv = [header, ...lines].map((row) => row.join(",")).join("\r\n");
      blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    }
    saveFile(blob, format, "payment-history");
  } catch (error) {
    $("history-note").textContent = "Could not download the history: " + error.message;
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}

$("show-history").addEventListener("click", () => showHistory());
$("history-more").addEventListener("click", () => showHistory(true));
for (const format of ["csv", "xlsx", "pdf"]) {
  $("history-" + format).addEventListener("click", () => downloadHistory(format));
}
$("history-close").addEventListener("click", () => $("history").close());

function edit(p) {
  editingId = p.id;
  for (const name of ["paid_on", "direction", "party", "amount", "description"]) {
    form.elements[name].value = p[name];
  }
  updatePartyLabel();
  $("form-title").textContent = "Edit payment";
  $("save").textContent = "Save changes";
  $("cancel").hidden = false;
  form.scrollIntoView({ behavior: "smooth" });
}

async function remove(p) {
  if (!confirm(`Delete ${money.format(p.amount)} (${p.party})?`)) return;
  say();
  const { error } = await db.from("payments").delete().eq("id", p.id);
  if (error) return say("Could not delete: " + error.message);
  if (editingId === p.id) resetForm();
  await load();
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  say();
  const record = Object.fromEntries(new FormData(form));
  record.amount = Number(record.amount);
  record.party = record.party.trim();
  record.description = record.description.trim();
  if (!record.party) return say(`Enter who the payment was ${record.direction === "in" ? "from" : "to"}.`);

  $("save").disabled = true;
  const table = db.from("payments");
  const { error } = editingId
    ? await table.update(record).eq("id", editingId)
    : await table.insert(record);
  $("save").disabled = false;
  if (error) return say("Could not save: " + error.message);
  resetForm();
  await load();
});

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  say();
  const f = e.target;
  const check = captcha(f);
  if (!check) return;
  const { error } = await db.auth.signInWithPassword({
    email: f.elements.email.value,
    password: f.elements.password.value,
    options: { captchaToken: check.token },
  });
  resetCaptcha(f);
  if (error) return say("Login failed: " + error.message);
  f.reset();
});

// CAPTCHA: does nothing until TURNSTILE_SITE_KEY is set in config.js.
function showCaptcha(f) {
  const box = f.querySelector(".captcha");
  if (!TURNSTILE_SITE_KEY || !window.turnstile || box.dataset.widget) return;
  box.dataset.widget = turnstile.render(box, { sitekey: TURNSTILE_SITE_KEY, size: window.innerWidth < 360 ? "compact" : "flexible" });
}

// Returns { token } to send with the request, or null if the check isn't done.
function captcha(f) {
  if (!TURNSTILE_SITE_KEY) return { token: undefined };
  const widget = f.querySelector(".captcha").dataset.widget;
  const token = widget && turnstile.getResponse(widget);
  if (token) return { token };
  say(widget ? "Please complete the security check." : "Security check didn't load. Refresh the page.");
  return null;
}

function resetCaptcha(f) { // each token works only once
  const widget = f.querySelector(".captcha").dataset.widget;
  if (widget) turnstile.reset(widget);
}

let guest = "login"; // which logged-out screen is showing
function showGuest(name) {
  guest = name;
  say();
  for (const view of ["login", "forgot", "signup"]) $(view + "-view").hidden = view !== name;
  showCaptcha($(name + "-form"));
}
$("show-forgot").addEventListener("click", () => {
  $("forgot-form").elements.email.value = $("login-form").elements.email.value;
  showGuest("forgot");
});
$("back-to-login").addEventListener("click", () => showGuest("login"));
$("show-signup").addEventListener("click", () => showGuest("signup"));
$("signup-back").addEventListener("click", () => showGuest("login"));

$("forgot-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  say();
  const f = e.target;
  const check = captcha(f);
  if (!check) return;
  const submit = e.submitter;
  submit.disabled = true;
  const { error } = await db.auth.resetPasswordForEmail(f.elements.email.value, {
    redirectTo: location.origin + location.pathname, // back to this site
    captchaToken: check.token,
  });
  resetCaptcha(f);
  submit.disabled = false;
  if (error) return say("Could not send the email: " + error.message);
  say("Reset link sent if the account exists.", true);
});

$("signup-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  say();
  const f = e.target;
  const password = f.elements.password.value;
  if (password !== f.elements.confirm.value) return say("The two passwords don't match.");
  const check = captcha(f);
  if (!check) return;
  const submit = e.submitter;
  submit.disabled = true;
  const { data, error } = await db.auth.signUp({
    email: f.elements.email.value,
    password,
    options: { emailRedirectTo: location.origin + location.pathname, captchaToken: check.token },
  });
  resetCaptcha(f);
  submit.disabled = false;
  if (error) return say("Could not create the account: " + error.message);
  f.reset();
  if (!data.session) {
    showGuest("login");
    say("Check your email to confirm your account.", true);
  }
});

$("delete-account").addEventListener("click", async () => {
  const answer = prompt("This permanently deletes your account, all your payments and their change history. Type DELETE to confirm.");
  if (answer !== "DELETE") return;
  say();
  const { error } = await db.rpc("delete_own_account");
  if (error) return say("Could not delete the account: " + error.message);
  await db.auth.signOut({ scope: "local" });
  say("Your account and records were deleted.", true);
});

$("reset-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  say();
  const f = e.target;
  const password = f.elements.password.value;
  if (password !== f.elements.confirm.value) return say("The two passwords don't match.");
  const submit = e.submitter;
  submit.disabled = true;
  const { error } = await db.auth.updateUser({ password });
  submit.disabled = false;
  if (error) return say("Could not change the password: " + error.message);
  f.reset();
  await db.auth.signOut({ scope: "others" }); // end sessions on other devices
  recovering = false;
  const { data } = await db.auth.getSession();
  showView(data.session);
  say("Your password has been changed.", true);
});

$("cancel-reset").addEventListener("click", async () => {
  await db.auth.signOut({ scope: "local" });
});

$("logout").addEventListener("click", async () => {
  const { error } = await db.auth.signOut();
  if (error) say("Could not log out: " + error.message);
});
$("cancel").addEventListener("click", resetForm);
form.elements.direction.addEventListener("change", updatePartyLabel);
$("export").addEventListener("click", exportCsv);
$("export-excel").addEventListener("click", exportExcel);
$("export-pdf").addEventListener("click", exportPdf);
$("filter-month").addEventListener("input", render);
$("filter-direction").addEventListener("input", render);

function showView(session) {
  if (!session) recovering = false;
  const resetting = !!session && recovering;
  // Payments stay hidden until a new password has been saved.
  const id = resetting ? null : session?.user.id ?? null;
  $("reset-view").hidden = !resetting;
  $("app-view").hidden = !id;
  if (session) guest = "login";
  for (const view of ["login", "forgot", "signup"]) $(view + "-view").hidden = !!session || view !== guest;
  if (!session) showCaptcha($(guest + "-form"));
  if (id === userId) return;
  userId = id;
  payments = [];
  // Don't leave one person's history on screen for the next.
  $("history").close();
  entries = [];
  $("history-list").replaceChildren();
  $("filter-month").value = $("filter-direction").value = "";
  resetForm();
  render();
  say();
  // Deferred: calling Supabase directly inside the auth callback can deadlock.
  if (id) setTimeout(load, 0);
}

// Fires on page load, login, logout and when a reset link is opened.
db.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") recovering = true;
  showView(session);
});

if (linkParams.get("error")) {
  say("Link expired. Please request a new one.");
}