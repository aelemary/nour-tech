(() => {
  // Take the token out of the address bar before anything else can read the URL.
  const token = location.hash.slice(1);
  if (token) history.replaceState(null, "", location.pathname);
  const status = (message, error = false) => {
    const box = document.getElementById("password-status");
    box.className = `order-status toast${error ? " error" : ""}`;
    box.textContent = message;
  };
  async function send(path, body, form) {
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      return true;
    } catch (error) {
      status(error instanceof TypeError ? "Couldn’t connect. Check your internet and try again." : error.message, true);
      return false;
    } finally { button.disabled = false; }
  }
  document.getElementById("forgot-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (await send("/api/auth/forgot", { username: form.elements.username.value }, form)) {
      status("If there’s an account with this email, the link is on its way. It works for one hour.");
    }
  });
  const reset = document.getElementById("reset-form");
  if (reset && !token) { reset.hidden = true; reset.after(Object.assign(document.createElement("p"), { textContent: "This page needs a reset link. Ask for a new one below." })); }
  reset?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (await send("/api/auth/reset", { token, password: reset.elements.password.value }, reset)) location.href = "/login.html?reset=1";
  });
})();
