
const $ = (id) => document.getElementById(id);

const supabaseReady = window.supabase &&
  window.SUPABASE_URL &&
  !window.SUPABASE_URL.includes("PASTE_") &&
  window.SUPABASE_ANON_KEY &&
  !window.SUPABASE_ANON_KEY.includes("PASTE_");

let db = null;
let orders = [];
let appliedCustomer = "";
let appliedStatus = "";

function message(id, text, type = "") {
  const el = $(id);
  if (!el) return;

  el.textContent = text;
  el.className = `message ${type}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}


/* ADD ITEM ROW */

function addItemRow(itemId = "", qty = "1") {
  const row = document.createElement("div");

  row.className = "item-row";

  row.innerHTML = `
    <label>
      Item ID
      <input class="item-id" type="number"
        min="1" step="1" required
        value="${escapeHtml(itemId)}">
    </label>

    <label>
      Quantity
      <input class="item-qty" type="number"
        min="1" max="255" step="1"
        required value="${escapeHtml(qty)}">
    </label>

    <button type="button" class="remove-btn">
      Remove
    </button>
  `;

  row.querySelector(".remove-btn").addEventListener("click", () => {
    if ($("itemsContainer").children.length > 1) {
      row.remove();
    }
  });

  $("itemsContainer").appendChild(row);
}


/* READ ITEMS */

function readItems() {
  return [...document.querySelectorAll(".item-row")].map(row => ({
    item_id: Number(row.querySelector(".item-id").value),
    quantity: Number(row.querySelector(".item-qty").value)
  }));
}


/* LOGIN UI */

function setSignedIn(user) {
  $("authPanel").classList.toggle("hidden", !!user);
  $("appPanel").classList.toggle("hidden", !user);

  $("logoutBtn").classList.toggle("hidden", !user);
  $("userLabel").classList.toggle("hidden", !user);

  $("userLabel").textContent = user
    ? `👤 ${user.email}`
    : "";
}


/* SIGNUP MODAL */

function openSignup() {
  $("signupModal").classList.remove("hidden");

  $("signupEmail").value = $("email").value.trim();

  $("signupMessage").textContent = "";
  $("signupPassword").value = "";
  $("confirmPassword").value = "";

  $("signupEmail").focus();
}

function closeSignup() {
  $("signupModal").classList.add("hidden");
}


/* LOAD ORDERS FROM DATABASE */

async function loadOrders() {
  if (!db) return;

  message("listMessage", "Loading orders...");

  const { data, error } = await db
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    message("listMessage", error.message, "error");
    return;
  }

  orders = data || [];

  renderOrders();
  renderShipmentReport();

  message(
    "listMessage",
    `${orders.length} order(s) loaded from the online database.`,
    "success"
  );
}


/* DISPLAY ORDERS */

function renderOrders() {

  $("totalCount").textContent = orders.length;

  $("pendingCount").textContent =
    orders.filter(o => o.status === "Pending").length;

  $("packedCount").textContent =
    orders.filter(o => o.status === "Packed").length;

  $("shippedCount").textContent =
    orders.filter(o => o.status === "Shipped").length;


  const filtered = orders.filter(o => {
    const customer = String(o.customer || "").toLowerCase();

    return (
      (!appliedCustomer || customer.includes(appliedCustomer)) &&
      (!appliedStatus || o.status === appliedStatus)
    );
  });


  $("ordersBody").innerHTML = filtered.length
    ? filtered.map(o => {

        const items = Array.isArray(o.items) ? o.items : [];

        const summary = items.map(i =>
          `#${escapeHtml(i.item_id)} × ${escapeHtml(i.quantity)}`
        ).join("<br>");

        const next =
          o.status === "Pending"
            ? "Packed"
            : o.status === "Packed"
              ? "Shipped"
              : "Complete";

        const disabled =
          o.status === "Shipped" ? "disabled" : "";

        return `
          <tr>
            <td><strong>${escapeHtml(o.order_id)}</strong></td>

            <td>${escapeHtml(o.customer)}</td>

            <td class="item-summary">${summary}</td>

            <td>
              <span class="status status-${escapeHtml(o.status)}">
                ${escapeHtml(o.status)}
              </span>
            </td>

            <td>
              <button class="small"
                data-update="${escapeHtml(o.order_id)}"
                ${disabled}>
                ${disabled ? "Shipped" : `Move to ${next}`}
              </button>
            </td>
          </tr>
        `;

      }).join("")
    : `
      <tr>
        <td colspan="5" class="empty">
          No matching orders found.
        </td>
      </tr>
    `;


  document.querySelectorAll("[data-update]").forEach(btn => {
    btn.addEventListener("click", () => {
      updateStatus(Number(btn.dataset.update));
    });
  });
}


/* SHIPMENT REPORT */

function renderShipmentReport() {

  const shippedOrders = orders.filter(
    o => o.status === "Shipped"
  );

  $("shipmentCount").textContent =
    `Total shipped orders: ${shippedOrders.length}`;


  if (!shippedOrders.length) {
    $("shipmentReportBody").innerHTML = `
      <tr>
        <td colspan="5" class="empty">
          No shipped orders found.
        </td>
      </tr>
    `;
    return;
  }


  let rows = "";

  shippedOrders.forEach(order => {

    const items = Array.isArray(order.items)
      ? order.items
      : [];

    if (!items.length) {

      rows += `
        <tr>
          <td>${escapeHtml(order.order_id)}</td>
          <td>${escapeHtml(order.customer)}</td>
          <td>-</td>
          <td>-</td>
          <td>
            <span class="status status-Shipped">Shipped</span>
          </td>
        </tr>
      `;

    } else {

      items.forEach(item => {

        rows += `
          <tr>
            <td>${escapeHtml(order.order_id)}</td>
            <td>${escapeHtml(order.customer)}</td>
            <td>${escapeHtml(item.item_id)}</td>
            <td>${escapeHtml(item.quantity)}</td>
            <td>
              <span class="status status-Shipped">Shipped</span>
            </td>
          </tr>
        `;

      });
    }

  });

  $("shipmentReportBody").innerHTML = rows;
}


/* UPDATE ORDER STATUS */

async function updateStatus(id) {

  const order = orders.find(
    o => Number(o.order_id) === id
  );

  if (!order || order.status === "Shipped") {
    return;
  }

  const next =
    order.status === "Pending"
      ? "Packed"
      : "Shipped";


  const { error } = await db
    .from("orders")
    .update({ status: next })
    .eq("order_id", id);


  if (error) {
    message("listMessage", error.message, "error");
    return;
  }

  message(
    "listMessage",
    `Order ${id}: ${order.status} → ${next}`,
    "success"
  );

  await loadOrders();
}


/* LOGIN */

$("authForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!db) return;

  message("authMessage", "Logging in...");

  const { data, error } = await db.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value
  });


  if (error) {
    message("authMessage", error.message, "error");
    return;
  }

  setSignedIn(data.user);

  await loadOrders();
});


/* OPEN AND CLOSE SIGNUP */

$("openSignupBtn").addEventListener(
  "click",
  openSignup
);

$("closeSignupBtn").addEventListener(
  "click",
  closeSignup
);

$("modalBackdrop").addEventListener(
  "click",
  closeSignup
);


/* CREATE ACCOUNT */

$("signupForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!db) return;

  const email = $("signupEmail").value.trim();

  const password = $("signupPassword").value;

  const confirmPassword = $("confirmPassword").value;


  if (password.length < 6) {
    message(
      "signupMessage",
      "Password must be at least 6 characters.",
      "error"
    );
    return;
  }


  if (password !== confirmPassword) {
    message(
      "signupMessage",
      "Passwords do not match. Please try again.",
      "error"
    );
    return;
  }


  message("signupMessage", "Creating your account...");


  const { data, error } = await db.auth.signUp({
    email,
    password
  });


  if (error) {
    message("signupMessage", error.message, "error");
    return;
  }


  if (data.session && data.user) {

    closeSignup();

    setSignedIn(data.user);

    await loadOrders();

    message(
      "listMessage",
      "Account created successfully. Welcome!",
      "success"
    );

  } else {

    closeSignup();

    $("email").value = email;
    $("password").value = "";

    message(
      "authMessage",
      "Account created. Check your email to confirm, then Login.",
      "success"
    );
  }

});


/* LOGOUT */

$("logoutBtn").addEventListener("click", async () => {

  if (!db) return;

  await db.auth.signOut();

  setSignedIn(null);

  $("password").value = "";
});


/* ADD ITEM BUTTON */

$("addItemBtn").addEventListener("click", () => {

  if ($("itemsContainer").children.length < 10) {
    addItemRow();
  }

});


/* PLACE NEW ORDER */

$("orderForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!db) return;


  const id = Number($("orderId").value);

  const customer = $("customer").value.trim();

  const items = readItems();


  if (!Number.isSafeInteger(id) || id < 1) {

    message(
      "orderMessage",
      "Enter a valid positive Order ID.",
      "error"
    );

    return;
  }


  if (!customer) {

    message(
      "orderMessage",
      "Customer name is required.",
      "error"
    );

    return;
  }


  if (
    items.length < 1 ||
    items.length > 10 ||
    items.some(i =>
      !Number.isSafeInteger(i.item_id) ||
      i.item_id < 1 ||
      !Number.isInteger(i.quantity) ||
      i.quantity < 1 ||
      i.quantity > 255
    )
  ) {

    message(
      "orderMessage",
      "Enter valid Item IDs and quantities (1–255).",
      "error"
    );

    return;
  }


  const { error } = await db
    .from("orders")
    .insert({
      order_id: id,
      customer,
      items,
      status: "Pending"
    });


  if (error) {

    message(
      "orderMessage",
      error.code === "23505"
        ? "This Order ID already exists."
        : error.message,
      "error"
    );

    return;
  }


  $("orderForm").reset();

  $("itemsContainer").innerHTML = "";

  addItemRow();

  message(
    "orderMessage",
    "Order placed successfully. Initial status: Pending.",
    "success"
  );

  await loadOrders();

});


/* FIND NOW */

$("findNowBtn").addEventListener("click", () => {

  appliedCustomer =
    $("searchCustomer").value.trim().toLowerCase();

  appliedStatus =
    $("searchStatus").value;

  renderOrders();

  message(
    "listMessage",
    "Search completed.",
    "success"
  );

});


/* CLEAR FILTERS */

$("clearSearchBtn").addEventListener("click", () => {

  $("searchCustomer").value = "";

  $("searchStatus").value = "";

  appliedCustomer = "";

  appliedStatus = "";

  renderOrders();

  message(
    "listMessage",
    "All filters cleared.",
    "success"
  );

});


/* SHOW SHIPMENT REPORT */

$("shipmentBtn").addEventListener("click", () => {

  $("shipmentReportPanel").classList.remove("hidden");

  renderShipmentReport();

  $("shipmentReportPanel").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

});


/* CLOSE SHIPMENT REPORT */

$("closeReportBtn").addEventListener("click", () => {

  $("shipmentReportPanel").classList.add("hidden");

});


/* REFRESH DATABASE */

$("refreshBtn").addEventListener(
  "click",
  loadOrders
);


/* INITIAL ITEM ROW */

addItemRow();


/* INITIALIZE SUPABASE */

(async function init() {

  if (!supabaseReady) {

    message(
      "authMessage",
      "প্রথমে config.js ফাইলে Supabase Project URL এবং anon public key বসাও।",
      "error"
    );

    return;
  }


  db = window.supabase.createClient(
    window.SUPABASE_URL,
    window.SUPABASE_ANON_KEY
  );


  const {
    data: { session }
  } = await db.auth.getSession();


  setSignedIn(session?.user || null);


  if (session?.user) {
    await loadOrders();
  }


  db.auth.onAuthStateChange((_event, session) => {

    setSignedIn(session?.user || null);

    if (session?.user) {
      loadOrders();
    }

  });

})();
