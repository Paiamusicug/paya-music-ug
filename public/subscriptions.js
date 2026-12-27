/* Free Paya Music UG subscription button. No billing or payment collection. */
(() => {
  const button = document.getElementById("payaSubscribeButton");
  const countLabel = document.getElementById("payaSubscriberCount");
  if (!button) return;
  const endpoint = "/api/subscriptions/paya";
  const token = () => localStorage.getItem("paya_token") || "";
  async function refresh() {
    const headers = token() ? { Authorization: "Bearer " + token() } : {};
    const response = await fetch(endpoint + "/status", { headers, cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Subscription status unavailable");
    button.textContent = data.subscribed ? "Subscribed to Paya ✓" : "Subscribe to Paya — Free";
    button.classList.toggle("subscribed", !!data.subscribed);
    button.dataset.subscribed = data.subscribed ? "true" : "false";
    if (countLabel) countLabel.textContent = Number(data.count || 0).toLocaleString() + " subscribers";
  }
  button.addEventListener("click", async () => {
    if (!token()) { alert("Please sign in to subscribe to Paya for free."); return; }
    button.disabled = true;
    try {
      const subscribed = button.dataset.subscribed === "true";
      const response = await fetch(endpoint, {
        method: subscribed ? "DELETE" : "POST",
        headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update subscription.");
      await refresh();
    } catch (error) { alert(error.message || "Please try again."); }
    finally { button.disabled = false; }
  });
  refresh().catch(() => {
    if (countLabel) countLabel.textContent = "Sign in to subscribe for free";
  });
})();
