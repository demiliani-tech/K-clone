(() => {
  const $ = (id) => document.getElementById(id);

  let cart = {}; // { itemId: qty }
  let mode = "login"; // or "signup"

  // ------- View routing -------
  const VIEWS = ["auth", "menu", "cart", "loyalty"];

  function show(view) {
    VIEWS.forEach((v) => {
      const el = $(v + "-view");
      if (el) el.classList.toggle("hidden", v !== view);
    });
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === view);
    });
    if (view === "cart") renderCart();
    if (view === "loyalty") renderLoyalty();
  }

  // ------- Auth UI -------
  function setMode(next) {
    mode = next;
    const isSignup = mode === "signup";
    $("auth-title").textContent = isSignup ? "Create your account" : "Welcome back";
    $("auth-subtitle").textContent = isSignup
      ? "Sign up to order coffee and earn rewards."
      : "Sign in to order and earn rewards.";
    $("auth-submit").textContent = isSignup ? "Sign up" : "Log in";
    $("auth-toggle-text").textContent = isSignup ? "Already have an account?" : "New here?";
    $("auth-toggle").textContent = isSignup ? "Log in" : "Create an account";
    $("auth-name").parentElement.style.display = isSignup ? "" : "none";
    $("auth-password").autocomplete = isSignup ? "new-password" : "current-password";
    hideError();
  }

  function showError(msg) {
    const el = $("auth-error");
    el.textContent = msg;
    el.classList.remove("hidden");
  }
  function hideError() {
    $("auth-error").classList.add("hidden");
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    hideError();
    const email = $("auth-email").value;
    const password = $("auth-password").value;
    const name = $("auth-name").value;
    try {
      if (mode === "signup") {
        await Auth.signup(name, email, password);
      } else {
        await Auth.login(email, password);
      }
      enterApp();
    } catch (err) {
      showError(err.message || "Something went wrong.");
    }
  }

  // ------- App entry / exit -------
  function enterApp() {
    const user = Auth.currentUser();
    if (!user) return showAuth();
    $("nav").classList.remove("hidden");
    $("user-name").textContent = user.name;
    $("auth-form").reset();
    cart = {};
    updateCartCount();
    renderMenu();
    show("menu");
  }

  function showAuth() {
    $("nav").classList.add("hidden");
    setMode("login");
    show("auth");
  }

  function handleLogout() {
    Auth.logout();
    showAuth();
  }

  // ------- Menu -------
  function renderMenu() {
    const grid = $("menu-grid");
    grid.innerHTML = "";
    MENU.forEach((item) => {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <div class="emoji">${item.emoji}</div>
        <h3>${item.name}</h3>
        <div class="desc">${item.desc}</div>
        <div class="price-row">
          <span class="price">$${item.price.toFixed(2)}</span>
          <button class="btn primary" data-add="${item.id}">Add</button>
        </div>
      `;
      grid.appendChild(card);
    });
    grid.querySelectorAll("[data-add]").forEach((btn) => {
      btn.addEventListener("click", () => addToCart(btn.dataset.add));
    });
  }

  // ------- Cart -------
  function addToCart(id) {
    cart[id] = (cart[id] || 0) + 1;
    updateCartCount();
    const item = MENU.find((m) => m.id === id);
    toast(`Added ${item.name} to cart`);
  }

  function changeQty(id, delta) {
    cart[id] = (cart[id] || 0) + delta;
    if (cart[id] <= 0) delete cart[id];
    updateCartCount();
    renderCart();
  }

  function updateCartCount() {
    const total = Object.values(cart).reduce((a, b) => a + b, 0);
    $("cart-count").textContent = total;
  }

  function cartTotals() {
    let subtotal = 0;
    Object.entries(cart).forEach(([id, qty]) => {
      const item = MENU.find((m) => m.id === id);
      if (item) subtotal += item.price * qty;
    });
    const tax = subtotal * TAX_RATE;
    return { subtotal, tax, total: subtotal + tax };
  }

  function renderCart() {
    const wrap = $("cart-items");
    wrap.innerHTML = "";
    const ids = Object.keys(cart);
    if (ids.length === 0) {
      $("cart-summary").classList.add("hidden");
      $("cart-empty").classList.remove("hidden");
      return;
    }
    $("cart-empty").classList.add("hidden");
    $("cart-summary").classList.remove("hidden");

    ids.forEach((id) => {
      const item = MENU.find((m) => m.id === id);
      if (!item) return;
      const qty = cart[id];
      const row = document.createElement("div");
      row.className = "cart-row";
      row.innerHTML = `
        <div class="emoji">${item.emoji}</div>
        <div>
          <div class="name">${item.name}</div>
          <div class="muted">$${item.price.toFixed(2)} each</div>
        </div>
        <div class="qty">
          <button data-dec="${id}" aria-label="Decrease">−</button>
          <span>${qty}</span>
          <button data-inc="${id}" aria-label="Increase">+</button>
        </div>
        <div><strong>$${(item.price * qty).toFixed(2)}</strong></div>
      `;
      wrap.appendChild(row);
    });

    wrap.querySelectorAll("[data-inc]").forEach((b) =>
      b.addEventListener("click", () => changeQty(b.dataset.inc, 1))
    );
    wrap.querySelectorAll("[data-dec]").forEach((b) =>
      b.addEventListener("click", () => changeQty(b.dataset.dec, -1))
    );

    const { subtotal, tax, total } = cartTotals();
    $("cart-subtotal").textContent = `$${subtotal.toFixed(2)}`;
    $("cart-tax").textContent = `$${tax.toFixed(2)}`;
    $("cart-total").textContent = `$${total.toFixed(2)}`;
  }

  // ------- Checkout -------
  function checkout() {
    const user = Auth.currentUser();
    if (!user) return showAuth();
    const ids = Object.keys(cart);
    if (ids.length === 0) return;

    const items = ids.map((id) => {
      const item = MENU.find((m) => m.id === id);
      return { id, name: item.name, qty: cart[id], price: item.price };
    });
    const { total } = cartTotals();
    const drinkCount = items.reduce((sum, i) => sum + i.qty, 0);

    let loyalty = user.loyalty || 0;
    let freeDrinks = 0;
    loyalty += drinkCount;
    while (loyalty >= REWARD_THRESHOLD) {
      loyalty -= REWARD_THRESHOLD;
      freeDrinks += 1;
    }

    const orders = user.orders || [];
    orders.push({
      at: new Date().toISOString(),
      items,
      total: Number(total.toFixed(2)),
    });

    Auth.updateCurrent({ loyalty, orders });

    cart = {};
    updateCartCount();
    renderCart();

    let msg = `Order placed! $${total.toFixed(2)} charged.`;
    if (freeDrinks > 0) {
      msg += ` 🎉 You earned ${freeDrinks} free drink${freeDrinks > 1 ? "s" : ""}!`;
    }
    toast(msg);
    show("loyalty");
  }

  // ------- Loyalty -------
  function renderLoyalty() {
    const user = Auth.currentUser();
    if (!user) return;
    const filled = user.loyalty || 0;
    const card = $("punch-card");
    card.innerHTML = "";
    for (let i = 0; i < REWARD_THRESHOLD; i++) {
      const dot = document.createElement("div");
      dot.className = "punch" + (i < filled ? " filled" : "");
      dot.textContent = i < filled ? "☕" : i + 1;
      card.appendChild(dot);
    }
    const remaining = REWARD_THRESHOLD - filled;
    $("rewards-msg").textContent =
      remaining === 0
        ? "Your next coffee is on us!"
        : `${remaining} more drink${remaining > 1 ? "s" : ""} until your next free coffee.`;
  }

  // ------- Toast -------
  let toastTimer = null;
  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    requestAnimationFrame(() => el.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("show");
      setTimeout(() => el.classList.add("hidden"), 200);
    }, 2200);
  }

  // ------- Wire up -------
  function init() {
    $("auth-form").addEventListener("submit", handleAuthSubmit);
    $("auth-toggle").addEventListener("click", () => setMode(mode === "login" ? "signup" : "login"));
    $("logout-btn").addEventListener("click", handleLogout);
    $("checkout-btn").addEventListener("click", checkout);
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.addEventListener("click", () => show(b.dataset.view));
    });
    if (Auth.currentUser()) {
      enterApp();
    } else {
      showAuth();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
