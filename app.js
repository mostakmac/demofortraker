
const supabaseClient = window.supabase.createClient(
    window.SUPABASE_URL,
    window.SUPABASE_ANON_KEY
);

let currentUser = null;
let orders = [];

// GET CURRENT USER
async function getCurrentUser() {
    const { data, error } = await supabaseClient.auth.getUser();

    if (error || !data.user) {
        currentUser = null;
        return null;
    }

    currentUser = data.user;
    return currentUser;
}

// SHOW LOGIN
function showLogin() {
    document.getElementById("authPanel").style.display = "block";
    document.getElementById("appPanel").style.display = "none";
}

// SHOW DASHBOARD
function showDashboard() {
    document.getElementById("authPanel").style.display = "none";
    document.getElementById("appPanel").style.display = "block";

    const label = document.getElementById("userLabel");
    if (label && currentUser) {
        label.textContent = currentUser.email;
    }
}

// LOGIN
async function login(event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !password) {
        alert("Please enter email and password.");
        return;
    }

    const { error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        alert(error.message);
        return;
    }

    await getCurrentUser();
    showDashboard();
    await loadOrders();
}

// SIGNUP
async function signup(event) {
    event.preventDefault();

    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    const message = document.getElementById("signupMessage");

    if (password.length < 6) {
        message.textContent = "Password must be at least 6 characters.";
        return;
    }

    if (password !== confirmPassword) {
        message.textContent = "Passwords do not match.";
        return;
    }

    const { data, error } = await supabaseClient.auth.signUp({
        email,
        password
    });

    if (error) {
        message.textContent = error.message;
        return;
    }

    if (data.session) {
        currentUser = data.user;
        closeSignup();
        showDashboard();
        await loadOrders();
        alert("Account created successfully!");
    } else {
        message.textContent = "Account created. Please login.";
    }
}

// OPEN SIGNUP MODAL
function openSignup() {
    document.getElementById("signupModal").style.display = "flex";
}

// CLOSE SIGNUP MODAL
function closeSignup() {
    document.getElementById("signupModal").style.display = "none";
}

// LOGOUT
async function logout() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    currentUser = null;
    orders = [];
    showLogin();
}

// ADD ITEM ROW
function addItemRow() {
    const container = document.getElementById("itemsContainer");

    const row = document.createElement("div");
    row.className = "item-row";

    row.innerHTML = `
        <input type="text" class="item-id"
            placeholder="Item ID" required>

        <input type="number" class="item-quantity"
            placeholder="Quantity" min="1" value="1" required>

        <button type="button" class="remove-item">Remove</button>
    `;

    container.appendChild(row);
}

// LOAD ONLY CURRENT USER ORDERS
async function loadOrders() {
    const user = await getCurrentUser();

    if (!user) {
        orders = [];
        showLogin();
        return;
    }

    const { data, error } = await supabaseClient
        .from("orders")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);
        document.getElementById("listMessage").textContent =
            "Could not load orders: " + error.message;
        return;
    }

    orders = data || [];

    renderOrders();
    updateDashboardCounts();
    renderShipmentReport();
}

// CREATE ORDER
async function placeOrder(event) {
    event.preventDefault();

    const user = await getCurrentUser();

    if (!user) {
        alert("Please login first.");
        return;
    }

    const orderId = Number(document.getElementById("orderId").value);
    const customer = document.getElementById("customer").value.trim();

    const rows = document.querySelectorAll(
        "#itemsContainer .item-row"
    );

    const items = [];

    rows.forEach(row => {
        const itemId = row.querySelector(".item-id")?.value.trim();
        const quantity = Number(
            row.querySelector(".item-quantity")?.value
        );

        if (itemId && Number.isInteger(quantity) && quantity > 0) {
            items.push({
                item_id: itemId,
                quantity: quantity
            });
        }
    });

    if (!Number.isSafeInteger(orderId) || orderId <= 0 ||
        !customer || items.length === 0) {
        alert("Please enter valid order information.");
        return;
    }

    const { error } = await supabaseClient
        .from("orders")
        .insert([{
            order_id: orderId,
            customer: customer,
            items: items,
            status: "Pending",
            user_id: user.id
        }]);

    if (error) {
        console.error(error);
        alert("Order creation failed: " + error.message);
        return;
    }

    alert("Order created successfully!");

    document.getElementById("orderForm").reset();

    const container = document.getElementById("itemsContainer");
    container.innerHTML = "";

    addItemRow();

    await loadOrders();
}

// UPDATE ORDER STATUS
async function updateStatus(orderId) {
    const user = await getCurrentUser();

    if (!user) return;

    const order = orders.find(
        o => Number(o.order_id) === Number(orderId)
    );

    if (!order) {
        alert("Order not found.");
        return;
    }

    let nextStatus;

    if (order.status === "Pending") {
        nextStatus = "Packed";
    } else if (order.status === "Packed") {
        nextStatus = "Shipped";
    } else {
        alert("Order is already shipped.");
        return;
    }

    const { data, error } = await supabaseClient
        .from("orders")
        .update({ status: nextStatus })
        .eq("order_id", orderId)
        .eq("user_id", user.id)
        .select();

    if (error) {
        alert("Status update failed: " + error.message);
        return;
    }

    if (!data || data.length === 0) {
        alert("Order could not be updated.");
        return;
    }

    await loadOrders();
}

// RENDER ORDERS
function renderOrders() {
    const body = document.getElementById("ordersBody");

    if (!body) return;

    body.innerHTML = "";

    const customerSearch =
        document.getElementById("searchCustomer")?.value
        .trim().toLowerCase() || "";

    const statusSearch =
        document.getElementById("searchStatus")?.value || "";

    const filtered = orders.filter(order => {
        const customerMatch =
            (order.customer || "").toLowerCase()
            .includes(customerSearch);

        const statusMatch =
            !statusSearch || order.status === statusSearch;

        return customerMatch && statusMatch;
    });

    const message = document.getElementById("listMessage");

    if (filtered.length === 0) {
        if (message) message.textContent = "No orders found.";
        return;
    }

    if (message) message.textContent = "";

    filtered.forEach(order => {
        const row = document.createElement("tr");

        const itemDetails = (order.items || []).map(item =>
            `${item.item_id} (Qty: ${item.quantity})`
        ).join(", ");

        row.innerHTML = `
            <td>${escapeHTML(order.order_id)}</td>
            <td>${escapeHTML(order.customer)}</td>
            <td>${escapeHTML(itemDetails)}</td>
            <td>${escapeHTML(order.status)}</td>
            <td></td>
        `;

        const actionCell = row.lastElementChild;

        if (order.status !== "Shipped") {
            const button = document.createElement("button");
            button.textContent = "Update Status";

            button.addEventListener("click", () => {
                updateStatus(order.order_id);
            });

            actionCell.appendChild(button);
        } else {
            actionCell.textContent = "Completed";
        }

        body.appendChild(row);
    });
}

// SAFE HTML TEXT
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

// DASHBOARD COUNTS
function updateDashboardCounts() {
    const total = orders.length;
    const pending = orders.filter(o => o.status === "Pending").length;
    const packed = orders.filter(o => o.status === "Packed").length;
    const shipped = orders.filter(o => o.status === "Shipped").length;

    document.getElementById("totalCount").textContent = total;
    document.getElementById("pendingCount").textContent = pending;
    document.getElementById("packedCount").textContent = packed;
    document.getElementById("shippedCount").textContent = shipped;
}

// FIND NOW
function findNow() {
    renderOrders();
}

// CLEAR FILTERS
function clearSearch() {
    document.getElementById("searchCustomer").value = "";
    document.getElementById("searchStatus").value = "";

    renderOrders();
}

// SHIPMENT REPORT
function renderShipmentReport() {
    const body = document.getElementById("shipmentReportBody");
    if (!body) return;

    body.innerHTML = "";

    const shipped = orders.filter(o => o.status === "Shipped");

    const count = document.getElementById("shipmentCount");
    if (count) count.textContent = shipped.length;

    if (shipped.length === 0) {
        body.textContent = "No shipped orders found.";
        return;
    }

    shipped.forEach(order => {
        const card = document.createElement("div");
        card.className = "shipment-card";

        const title = document.createElement("h3");
        title.textContent = "Order #" + order.order_id;

        const customer = document.createElement("p");
        customer.textContent = "Customer: " + order.customer;

        card.append(title, customer);

        (order.items || []).forEach(item => {
            const line = document.createElement("p");
            line.textContent =
                `Item: ${item.item_id} | Quantity: ${item.quantity}`;
            card.appendChild(line);
        });

        const status = document.createElement("p");
        status.textContent = "Status: Shipped";
        card.appendChild(status);

        body.appendChild(card);
    });
}

// REFRESH
async function refreshOrders() {
    await loadOrders();
}

// INITIALIZE
async function init() {
    if (!window.SUPABASE_URL ||
        !window.SUPABASE_ANON_KEY ||
        !window.supabase) {
        alert("Supabase configuration is missing.");
        return;
    }

    // LOGIN FORM
    document.getElementById("authForm")
        ?.addEventListener("submit", login);

    // SIGNUP
    document.getElementById("openSignupBtn")
        ?.addEventListener("click", openSignup);

    document.getElementById("signupForm")
        ?.addEventListener("submit", signup);

    document.getElementById("closeSignupBtn")
        ?.addEventListener("click", closeSignup);

    // LOGOUT
    document.getElementById("logoutBtn")
        ?.addEventListener("click", logout);

    // ORDER FORM
    document.getElementById("orderForm")
        ?.addEventListener("submit", placeOrder);

    document.getElementById("addItemBtn")
        ?.addEventListener("click", addItemRow);

    document.getElementById("itemsContainer")
        ?.addEventListener("click", event => {
            if (event.target.classList.contains("remove-item")) {
                event.target.closest(".item-row")?.remove();
            }
        });

    // SEARCH
    document.getElementById("findNowBtn")
        ?.addEventListener("click", findNow);

    document.getElementById("clearSearchBtn")
        ?.addEventListener("click", clearSearch);

    // SHIPMENT REPORT
    document.getElementById("shipmentBtn")
        ?.addEventListener("click", () => {
            renderShipmentReport();
            document.getElementById("shipmentReportPanel").style.display = "block";
        });

    document.getElementById("closeReportBtn")
        ?.addEventListener("click", () => {
            document.getElementById("shipmentReportPanel").style.display = "none";
        });

    // REFRESH
    document.getElementById("refreshBtn")
        ?.addEventListener("click", refreshOrders);

    // INITIAL SESSION
    const user = await getCurrentUser();

    if (user) {
        showDashboard();
        await loadOrders();
    } else {
        showLogin();
    }

    // AUTH STATE
    supabaseClient.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT") {
            currentUser = null;
            orders = [];
            showLogin();
        }
    });
}

document.addEventListener("DOMContentLoaded", init);
