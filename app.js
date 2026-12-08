
const supabaseClient = window.supabase.createClient(
    window.SUPABASE_URL,
    window.SUPABASE_ANON_KEY
);

let currentUser = null;
let orders = [];

const $ = (id) => document.getElementById(id);

async function getCurrentUser() {
    const { data, error } = await supabaseClient.auth.getUser();

    if (error || !data.user) {
        currentUser = null;
        return null;
    }

    currentUser = data.user;
    return currentUser;
}

// LOGIN
async function login() {
    const email = $("loginEmail").value.trim();
    const password = $("loginPassword").value;

    if (!email || !password) {
        alert("Enter email and password.");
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
    await loadOrders();
    showDashboard();
}

// SIGNUP
async function signup() {
    const email = $("signupEmail").value.trim();
    const password = $("signupPassword").value;
    const confirmPassword = $("confirmPassword").value;

    if (!email || !password) {
        alert("Please fill all fields.");
        return;
    }

    if (password.length < 6) {
        alert("Password must be at least 6 characters.");
        return;
    }

    if (password !== confirmPassword) {
        alert("Passwords do not match.");
        return;
    }

    const { data, error } = await supabaseClient.auth.signUp({
        email,
        password
    });

    if (error) {
        alert(error.message);
        return;
    }

    if (data.session) {
        await getCurrentUser();
        await loadOrders();
        showDashboard();
    } else {
        alert("Account created. Please login.");
    }
}

// LOGOUT
async function logout() {
    await supabaseClient.auth.signOut();

    currentUser = null;
    orders = [];

    showLogin();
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
        alert("Could not load orders: " + error.message);
        return;
    }

    orders = data || [];
    renderOrders();
    renderShipmentReport();
}

// CREATE ORDER
async function placeOrder() {
    const user = await getCurrentUser();

    if (!user) {
        alert("Please login first.");
        return;
    }

    const customer = $("customerName").value.trim();
    const orderId = Number($("orderId").value);
    const itemId = $("itemId").value.trim();
    const quantity = Number($("quantity").value);

    if (!customer || !orderId || !itemId || quantity < 1) {
        alert("Please enter valid order information.");
        return;
    }

    const items = [{
        item_id: itemId,
        qty: quantity
    }];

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
        alert("Order creation failed: " + error.message);
        return;
    }

    alert("Order created successfully!");

    $("customerName").value = "";
    $("orderId").value = "";
    $("itemId").value = "";
    $("quantity").value = "";

    await loadOrders();
}

// UPDATE ORDER STATUS
async function updateStatus(orderId) {
    const user = await getCurrentUser();

    if (!user) return;

    const order = orders.find(
        item => Number(item.order_id) === Number(orderId)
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

    const { error } = await supabaseClient
        .from("orders")
        .update({ status: nextStatus })
        .eq("order_id", orderId)
        .eq("user_id", user.id);

    if (error) {
        alert("Status update failed: " + error.message);
        return;
    }

    await loadOrders();
}

// RENDER ORDERS
function renderOrders() {
    const container = $("ordersList");

    if (!container) return;

    container.innerHTML = "";

    const customerFilter = $("searchCustomer")?.value
        .trim().toLowerCase() || "";

    const statusFilter = $("searchStatus")?.value || "";

    const filteredOrders = orders.filter(order => {
        const customerMatch =
            order.customer.toLowerCase().includes(customerFilter);

        const statusMatch =
            !statusFilter || order.status === statusFilter;

        return customerMatch && statusMatch;
    });

    if (filteredOrders.length === 0) {
        container.innerHTML = "<p>No orders found.</p>";
        return;
    }

    filteredOrders.forEach(order => {
        const itemDetails = Array.isArray(order.items)
            ? order.items.map(item =>
                `${item.item_id} (Qty: ${item.qty})`
            ).join(", ")
            : "";

        const div = document.createElement("div");
        div.className = "order-card";

        const heading = document.createElement("h3");
        heading.textContent = `Order #${order.order_id}`;

        const customer = document.createElement("p");
        customer.textContent = `Customer: ${order.customer}`;

        const items = document.createElement("p");
        items.textContent = `Items: ${itemDetails}`;

        const status = document.createElement("p");
        status.textContent = `Status: ${order.status}`;

        div.append(heading, customer, items, status);

        if (order.status !== "Shipped") {
            const button = document.createElement("button");
            button.textContent = "Update Status";
            button.addEventListener("click", () =>
                updateStatus(order.order_id)
            );
            div.appendChild(button);
        }

        container.appendChild(div);
    });

    updateDashboardCounts();
}

// DASHBOARD COUNTS
function updateDashboardCounts() {
    const pending = orders.filter(o => o.status === "Pending").length;
    const packed = orders.filter(o => o.status === "Packed").length;
    const shipped = orders.filter(o => o.status === "Shipped").length;

    if ($("pendingCount")) $("pendingCount").textContent = pending;
    if ($("packedCount")) $("packedCount").textContent = packed;
    if ($("shippedCount")) $("shippedCount").textContent = shipped;
    if ($("totalCount")) $("totalCount").textContent = orders.length;
}

// SHIPMENT REPORT
function renderShipmentReport() {
    const container = $("shipmentReportBody");

    if (!container) return;

    container.innerHTML = "";

    const shippedOrders = orders.filter(
        order => order.status === "Shipped"
    );

    if (shippedOrders.length === 0) {
        container.innerHTML = "<p>No shipped orders found.</p>";
        return;
    }

    shippedOrders.forEach(order => {
        const div = document.createElement("div");
        div.className = "shipment-card";

        const heading = document.createElement("h3");
        heading.textContent = `Order #${order.order_id}`;

        const customer = document.createElement("p");
        customer.textContent = `Customer: ${order.customer}`;

        const status = document.createElement("p");
        status.textContent = "Status: Shipped";

        div.append(heading, customer, status);

        (order.items || []).forEach(item => {
            const itemText = document.createElement("p");
            itemText.textContent =
                `Item: ${item.item_id} | Quantity: ${item.qty}`;
            div.appendChild(itemText);
        });

        container.appendChild(div);
    });
}

// SEARCH
function findNow() {
    renderOrders();
}

// CLEAR SEARCH
function clearSearch() {
    if ($("searchCustomer")) $("searchCustomer").value = "";
    if ($("searchStatus")) $("searchStatus").value = "";

    renderOrders();
}

// SHOW DASHBOARD
function showDashboard() {
    if ($("loginSection")) $("loginSection").style.display = "none";
    if ($("dashboardSection")) $("dashboardSection").style.display = "block";
}

// SHOW LOGIN
function showLogin() {
    if ($("loginSection")) $("loginSection").style.display = "block";
    if ($("dashboardSection")) $("dashboardSection").style.display = "none";
}

// BUTTON EVENTS
function setupEvents() {
    $("loginBtn")?.addEventListener("click", login);
    $("signupBtn")?.addEventListener("click", signup);
    $("logoutBtn")?.addEventListener("click", logout);
    $("placeOrderBtn")?.addEventListener("click", placeOrder);
    $("findNowBtn")?.addEventListener("click", findNow);
    $("clearSearchBtn")?.addEventListener("click", clearSearch);

    $("shipmentReportBtn")?.addEventListener("click", () => {
        renderShipmentReport();

        if ($("shipmentReportPanel")) {
            $("shipmentReportPanel").style.display = "block";
            $("shipmentReportPanel").scrollIntoView({
                behavior: "smooth"
            });
        }
    });
}

// INITIALIZE
async function init() {
    if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) {
        alert("Supabase configuration is missing.");
        return;
    }

    setupEvents();

    const user = await getCurrentUser();

    if (user) {
        await loadOrders();
        showDashboard();
    } else {
        showLogin();
    }

    supabaseClient.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") {
            currentUser = null;
            orders = [];
            showLogin();
        }
    });
}

document.addEventListener("DOMContentLoaded", init);
