const Auth = (() => {
  const USERS_KEY = "bb_users";
  const SESSION_KEY = "bb_session";

  function loadUsers() {
    try {
      return JSON.parse(localStorage.getItem(USERS_KEY)) || {};
    } catch {
      return {};
    }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  // Lightweight password hash so we don't store plaintext in localStorage.
  // Not real security — just basic obfuscation for a demo app.
  async function hash(text) {
    const buf = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function currentEmail() {
    return localStorage.getItem(SESSION_KEY);
  }

  function currentUser() {
    const email = currentEmail();
    if (!email) return null;
    const user = loadUsers()[email];
    return user ? { email, ...user } : null;
  }

  async function signup(name, email, password) {
    email = email.trim().toLowerCase();
    if (!email || !password) throw new Error("Email and password are required.");
    if (password.length < 6) throw new Error("Password must be at least 6 characters.");
    const users = loadUsers();
    if (users[email]) throw new Error("An account with that email already exists.");
    users[email] = {
      name: (name || email.split("@")[0]).trim(),
      pw: await hash(password),
      loyalty: 0,
      orders: [],
    };
    saveUsers(users);
    localStorage.setItem(SESSION_KEY, email);
    return { email, ...users[email] };
  }

  async function login(email, password) {
    email = email.trim().toLowerCase();
    const users = loadUsers();
    const user = users[email];
    if (!user) throw new Error("No account found for that email.");
    const pw = await hash(password);
    if (pw !== user.pw) throw new Error("Incorrect password.");
    localStorage.setItem(SESSION_KEY, email);
    return { email, ...user };
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  function updateCurrent(patch) {
    const email = currentEmail();
    if (!email) return null;
    const users = loadUsers();
    if (!users[email]) return null;
    users[email] = { ...users[email], ...patch };
    saveUsers(users);
    return { email, ...users[email] };
  }

  return { signup, login, logout, currentUser, updateCurrent };
})();
