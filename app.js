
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

// LOGIN
async function login() {
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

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
    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    if (!email || !password || !confirmPassword) {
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
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    currentUser = null;
    orders = [];

    showLogin();
}

// LOAD ONLY OWN ORDERS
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
    updateDashboardCounts();
}

// CREATE ORDER
async function placeOrder() {
    const user = await getCurrentUser();

    if (!user) {
        alert("Please login first.");
        return;
    }

    const customer = document.getElementById("customerName").value.trim();
    const orderId = Number(document.getElementById("orderId").value);
    const itemId = document.getElementById("itemId").value.trim();
    const quantity = Number(document.getElementById("quantity").value);

    if (!customer || !Number.isSafeInteger(orderId) ||
        orderId <= 0 || !itemId ||
        !Number.isInteger(quantity) || quantity <= 0) {
        alert("Please enter valid order information.");
        return;
    }

    const orderData = {
        order_id: orderId,
        customer: customer,
        items: [{
            item_id: itemId,
            qty: quantity
        }],
        status: "Pending",
        user_id: user.id
    };

    const { error } = await supabaseClient
        .from("orders")
        .insert([orderData]);

    if (error) {
        console.error("Order creation error:", error);
        alert("Order creation failed: " + error.message);
        return;
    }

    alert("Order created successfully!");

    document.getElementById("customerName").value = "";
    document.getElementById("orderId").value = "";
    document.getElementById("itemId").value = "";
    document.getElementById("quantity").value = "";

    await loadOrders();
}

// UPDATE STATUS
async function updateStatus(orderId) {
    const user = await getCurrentUser();

    if (!user) {
        alert("Please login first.");
        return;
    }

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
        alert("Update failed: " + error.message);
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
    const container = document.getElementById("ordersList");

    if (!container) return;

    container.innerHTML = "";

    const customerFilter =
        document.getElementById("searchCustomer")?.value
        .trim().toLowerCase() || "";

    const statusFilter =
        document.getElementById("searchStatus")?.value || "";

    const filteredOrders = orders.filter(order => {
        const customerMatch =
            (order.customer || "").toLowerCase()
            .includes(customerFilter);

        const statusMatch =
            !statusFilter || order.status === statusFilter;

        return customerMatch && statusMatch;
    });

    if (filteredOrders.length === 0) {
        container.textContent = "No orders found.";
        return;
    }

    filteredOrders.forEach(order => {
        const div = document.createElement("div");
        div.className = "order-card";

        const title = document.createElement("h3");
        title.textContent = "Order #" + order.order_id;

        const customer = document.createElement("p");
        customer.textContent = "Customer: " + order.customer;

        const status = document.createElement("p");
        status.textContent = "Status: " + order.status;

        div.append(title, customer);

        (order.items || []).forEach(item => {
            const itemText = document.createElement("p");
            itemText.textContent =
                "Item: " + item.item_id + " | Quantity: " + item.qty;

            div.appendChild(itemText);
        });

        div.appendChild(status);

        if (order.status !== "Shipped") {
            const button = document.createElement("button");
            button.textContent = "Update Status";

            button.addEventListener("click", () => {
                updateStatus(order.order_id);
            });

            div.appendChild(button);
        }

        container.appendChild(div);
    });
}

// DASHBOARD COUNTS
function updateDashboardCounts() {
    const pending = orders.filter(o => o.status === "Pending").length;
    const packed = orders.filter(o => o.status === "Packed").length;
    const shipped = orders.filter(o => o.status === "Shipped").length;

    if (document.getElementById("pendingCount"))
        document.getElementById("pendingCount").textContent = pending;

    if (document.getElementById("packedCount"))
        document.getElementById("packedCount").textContent = packed;

    if (document.getElementById("shippedCount"))
        document.getElementById("shippedCount").textContent = shipped;

    if (document.getElementById("totalCount"))
        document.getElementById("totalCount").textContent = orders.length;
}

// SHIPMENT REPORT
function renderShipmentReport() {
    const container = document.getElementById("shipmentReportBody");

    if (!container) return;

    container.innerHTML = "";

    const shippedOrders = orders.filter(
        order => order.status === "Shipped"
    );

    if (shippedOrders.length === 0) {
        container.textContent = "No shipped orders found.";
        return;
    }

    shippedOrders.forEach(order => {
        const div = document.createElement("div");
        div.className = "shipment-card";

        const title = document.createElement("h3");
        title.textContent = "Order #" + order.order_id;

        const customer = document.createElement("p");
        customer.textContent = "Customer: " + order.customer;

        const status = document.createElement("p");
        status.textContent = "Status: Shipped";

        div.append(title, customer, status);

        (order.items || []).forEach(item => {
            const itemText = document.createElement("p");
            itemText.textContent =
                "Item: " + item.item_id + " | Quantity: " + item.qty;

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
    if (document.getElementById("searchCustomer"))
        document.getElementById("searchCustomer").value = "";

    if (document.getElementById("searchStatus"))
        document.getElementById("searchStatus").value = "";

    renderOrders();
}

// SHOW DASHBOARD
function showDashboard() {
    if (document.getElementById("loginSection"))
        document.getElementById("loginSection").style.display = "none";

    if (document.getElementById("dashboardSection"))
        document.getElementById("dashboardSection").style.display = "block";
}

// SHOW LOGIN
function showLogin() {
    if (document.getElementById("loginSection"))
        document.getElementById("loginSection").style.display = "block";

    if (document.getElementById("dashboardSection"))
        document.getElementById("dashboardSection").style.display = "none";
}

// EVENT LISTENERS
function setupEvents() {
    document.getElementById("loginBtn")
        ?.addEventListener("click", login);

    document.getElementById("signupBtn")
        ?.addEventListener("click", signup);

    document.getElementById("logoutBtn")
        ?.addEventListener("click", logout);

    document.getElementById("placeOrderBtn")
        ?.addEventListener("click", placeOrder);

    document.getElementById("findNowBtn")
        ?.addEventListener("click", findNow);

    document.getElementById("clearSearchBtn")
        ?.addEventListener("click", clearSearch);

    document.getElementById("shipmentReportBtn")
        ?.addEventListener("click", () => {
            renderShipmentReport();

            const panel = document.getElementById("shipmentReportPanel");

            if (panel) {
                panel.style.display = "block";
                panel.scrollIntoView({ behavior: "smooth" });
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

    supabaseClient.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT") {
            currentUser = null;
            orders = [];
            showLogin();
        }
    });
}

document.addEventListener("DOMContentLoaded", init);
