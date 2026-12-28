// Demo only: a stand-in for Supabase that keeps made-up data in this browser tab.
// Nothing is sent anywhere, and reloading the page starts again.
window.supabase = { createClient() {
  const daysAgo = (n) => {
    const d = new Date(Date.now() - n * 86400000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };
  let nextId = 1;
  const payments = [
    [1, "in", "Sample Client A", "Website design deposit", 25000],
    [4, "out", "Office Supplies Shop", "Printer paper and ink", 3450],
    [7, "in", "Sample Client B", "Monthly maintenance", 8000],
    [9, "out", "Internet Provider", "Monthly internet", 4500],
    [13, "in", "Sample Client C", "Logo design", 12000],
    [18, "out", "Landlord", "Workspace rent", 15000],
    [22, "in", "Sample Client A", "Website balance", 30000],
    [25, "out", "Hosting Company", "Domain and hosting", 2600],
  ].map(([ago, direction, party, description, amount]) =>
    ({ id: nextId++, paid_on: daysAgo(ago), direction, party, description, amount }));

  const history = [];
  const log = (action, old_data, new_data) => history.unshift({
    id: history.length + 1, action, changed_at: new Date().toISOString(),
    old_data: old_data && { ...old_data }, new_data: new_data && { ...new_data },
  });
  payments.forEach((p) => log("added", null, p));

  const done = (data = null) => Promise.resolve({ data, error: null });

  function from(table) {
    let start = 0, before = null;
    const read = () => table === "payments"
      ? [...payments].sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id - a.id).slice(start)
      : history.filter((h) => !before || h.id < before).slice(0, 100);
    const query = {
      select: () => query,
      order: () => query,
      limit: () => query,
      range: (first) => { start = first; return query; },
      lt: (column, value) => { before = value; return query; },
      then: (resolve, reject) => done(read()).then(resolve, reject),
      insert(record) {
        const row = { id: nextId++, ...record };
        payments.push(row);
        log("added", null, row);
        return done();
      },
      update: (record) => ({ eq: (column, id) => {
        const row = payments.find((p) => p.id === id);
        const old = { ...row };
        Object.assign(row, record);
        log("edited", old, row);
        return done();
      } }),
      delete: () => ({ eq: (column, id) => {
        const [old] = payments.splice(payments.findIndex((p) => p.id === id), 1);
        log("deleted", old, null);
        return done();
      } }),
    };
    return query;
  }

  return {
    from,
    auth: {
      onAuthStateChange(callback) { setTimeout(() => callback("SIGNED_IN", { user: { id: "demo" } })); },
      async signOut() { location.href = "./"; return { error: null }; },
    },
  };
} };

document.addEventListener("DOMContentLoaded", () => {
  const note = document.createElement("p");
  note.textContent = "Demo with made-up data. Try anything: changes disappear when you reload.";
  note.style.cssText = "background:var(--primary-tint);color:var(--accent);text-align:center;padding:8px 16px;font-weight:700";
  document.querySelector("#app-view header").after(note);
  document.getElementById("logout").lastChild.textContent = " Exit demo";
  document.getElementById("delete-account").hidden = true;
});