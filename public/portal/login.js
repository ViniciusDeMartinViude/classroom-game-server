document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const errorEl = document.getElementById("loginError");
  errorEl.textContent = "";
  try {
    const res = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      errorEl.textContent = data.error?.message || "Login failed.";
      return;
    }
    window.location.href = "/teacher";
  } catch (err) {
    errorEl.textContent = "Could not reach the server.";
  }
});
