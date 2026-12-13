
// Detect a password-recovery link (Supabase puts tokens in the URL hash).
const initialHash = window.location.hash || "";
let recoveryMode = initialHash.includes("type=recovery");
const recoveryLinkError = initialHash.includes("error_code=")
    ? "This reset link is invalid or has expired. Please request a new one."
    : "";

const supabaseClient = window.supabase.createClient(
    window.SUPABASE_URL,
    window.SUPABASE_ANON_KEY
);

let currentUser = null;
let orders = [];

// ==============================
// HELPER FUNCTIONS
// ==============================

function el(id) {
    return document.getElementById(id);
}

function showMessage(id, message, isError = false) {
    const element = el(id);
    if (!element) return;

    element.textContent = message;
    element.classList.toggle("error", isError);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

// ==============================
// SHOW LOGIN / DASHBOARD
// ==============================

function showLogin() {
    el("authPanel").hidden = false;
    el("appPanel").hidden = true;

    el("logoutBtn").hidden = true;
    el("userLabel").hidden = true;

    el("shipmentReportPanel").hidden = true;

    window.scrollTo(0, 0);
}

function showDashboard() {
    el("authPanel").hidden = true;
    el("appPanel").hidden = false;

    el("logoutBtn").hidden = false;
    el("userLabel").hidden = false;

    el("userLabel").textContent = currentUser?.email || "";

    window.scrollTo(0, 0);
}

// ==============================
// GET CURRENT USER
// ==============================

async function getCurrentUser() {
    const { data, error } = await supabaseClient.auth.getUser();

    if (error || !data.user) {
        currentUser = null;
        return null;
    }

    currentUser = data.user;
    return currentUser;
}

// ==============================
// LOGIN
// ==============================

async function login(event) {
    event.preventDefault();

    const email = el("email").value.trim();
    const password = el("password").value;

    if (!email || !password) {
        showMessage("authMessage", "Enter email and password.", true);
        return;
    }

    const button = el("authForm").querySelector('button[type="submit"]');
    button.disabled = true;

    showMessage("authMessage", "Logging in...");

    try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        currentUser = data.user;

        if (!currentUser) {
            throw new Error("Could not verify your account.");
        }

        showDashboard();
        await loadOrders();

        showMessage("authMessage", "");

    } catch (error) {
        console.error("Login error:", error);
        showMessage("authMessage", friendlyAuthError(error), true);

    } finally {
        button.disabled = false;
    }
}

// ==============================
// SIGNUP
// ==============================

function openSignup() {
    el("signupModal").hidden = false;
    showMessage("signupMessage", "");
}

function closeSignup() {
    el("signupModal").hidden = true;
}

async function signup(event) {
    event.preventDefault();

    const email = el("signupEmail").value.trim();
    const password = el("signupPassword").value;
    const confirmPassword = el("confirmPassword").value;

    if (password.length < 8) {
        showMessage("signupMessage", "Password must be at least 8 characters.", true);
        return;
    }

    if (password !== confirmPassword) {
        showMessage("signupMessage", "Passwords do not match.", true);
        return;
    }

    const button = el("signupForm").querySelector('button[type="submit"]');
    button.disabled = true;

    showMessage("signupMessage", "Creating account...");

    try {
        const { data, error } = await supabaseClient.auth.signUp({
            email,
            password
        });

        if (error) throw error;

        if (data.session && data.user) {
            currentUser = data.user;

            closeSignup();
            showDashboard();
            await loadOrders();

            alert("Account created successfully!");

        } else {
            showMessage(
                "signupMessage",
                "Account created. Please login after completing email confirmation if required."
            );
        }

    } catch (error) {
        console.error("Signup error:", error);
        showMessage("signupMessage", error.message, true);

    } finally {
        button.disabled = false;
    }
}

// ==============================
// FORGOT / RESET PASSWORD
// ==============================

let resetCooldownTimer = null;

function friendlyAuthError(error) {
    const message = String(error?.message || "");

    if (/invalid login credentials/i.test(message)) {
        return "Incorrect email or password.";
    }
    if (/email not confirmed/i.test(message)) {
        return "Please confirm your email before logging in.";
    }
    if (/rate limit|too many/i.test(message)) {
        return "Too many attempts. Please wait a little and try again.";
    }
    return message || "Something went wrong. Please try again.";
}

function openForgot() {
    el("forgotEmail").value = el("email").value.trim();
    showMessage("forgotMessage", "");
    el("forgotModal").hidden = false;
    el("forgotEmail").focus();
}

function closeForgot() {
    el("forgotModal").hidden = true;
}

async function sendResetLink(event) {
    event.preventDefault();

    const email = el("forgotEmail").value.trim();

    if (!email) {
        showMessage("forgotMessage", "Enter your email address.", true);
        return;
    }

    const button = el("forgotForm").querySelector('button[type="submit"]');
    button.disabled = true;

    showMessage("forgotMessage", "Sending...");

    try {
        const redirectTo = window.location.origin + window.location.pathname;

        const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
            redirectTo
        });

        // Only report rate-limit problems. For everything else show the same
        // message, so nobody can use this form to find out which emails exist.
        if (error && /rate limit|too many/i.test(String(error.message))) {
            throw error;
        }

        if (error) {
            console.error("Reset email error:", error);
        }

        showMessage(
            "forgotMessage",
            "If an account exists for that email, a reset link is on its way. Check your inbox and spam folder."
        );

        startResetCooldown(button, 60);

    } catch (error) {
        console.error("Reset email error:", error);
        showMessage("forgotMessage", friendlyAuthError(error), true);
        button.disabled = false;
    }
}

function startResetCooldown(button, seconds) {
    clearInterval(resetCooldownTimer);

    const label = 'Send reset link <span>→</span>';
    let remaining = seconds;

    button.disabled = true;
    button.textContent = "Resend in " + remaining + "s";

    resetCooldownTimer = setInterval(() => {
        remaining -= 1;

        if (remaining <= 0) {
            clearInterval(resetCooldownTimer);
            button.disabled = false;
            button.innerHTML = label;
            return;
        }

        button.textContent = "Resend in " + remaining + "s";
    }, 1000);
}

function showResetModal() {
    el("authPanel").hidden = true;
    el("appPanel").hidden = true;
    closeForgot();
    closeSignup();
    showMessage("resetMessage", "");
    el("resetModal").hidden = false;
    el("newPassword").focus();
}

async function updatePassword(event) {
    event.preventDefault();

    const password = el("newPassword").value;
    const confirm = el("confirmNewPassword").value;

    if (password.length < 8) {
        showMessage("resetMessage", "Password must be at least 8 characters.", true);
        return;
    }

    if (password !== confirm) {
        showMessage("resetMessage", "Passwords do not match.", true);
        return;
    }

    const button = el("resetForm").querySelector('button[type="submit"]');
    button.disabled = true;

    showMessage("resetMessage", "Updating password...");

    try {
        const { error } = await supabaseClient.auth.updateUser({ password });

        if (error) throw error;

        // Sign out of the temporary recovery session so the user logs in
        // again with the new password.
        await supabaseClient.auth.signOut();

        recoveryMode = false;
        currentUser = null;
        orders = [];

        el("resetForm").reset();
        el("resetModal").hidden = true;

        // Remove the leftover tokens from the address bar.
        history.replaceState(null, "", window.location.pathname + window.location.search);

        showLogin();
        showMessage("authMessage", "Password updated. Please log in with your new password.");

    } catch (error) {
        console.error("Update password error:", error);
        showMessage("resetMessage", friendlyAuthError(error), true);

    } finally {
        button.disabled = false;
    }
}

// ==============================
// LOGOUT
// ==============================

async function logout() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    currentUser = null;
    orders = [];

    el("ordersBody").innerHTML =
        '<tr><td colspan="5" class="empty">No orders yet.</td></tr>';

    el("shipmentReportBody").innerHTML =
        '<tr><td colspan="5" class="empty">No shipped orders yet.</td></tr>';

    updateDashboardCounts();
    closeSignup();
    showLogin();
}

// ==============================
// ADD ORDER ITEM
// ==============================

function addItemRow() {
    const container = el("itemsContainer");

    const row = document.createElement("div");
    row.className = "item-row";

    const itemInput = document.createElement("input");
    itemInput.type = "text";
    itemInput.className = "item-id";
    itemInput.placeholder = "Item ID";
    itemInput.required = true;

    const quantityInput = document.createElement("input");
    quantityInput.type = "number";
    quantityInput.className = "item-quantity";
    quantityInput.placeholder = "Quantity";
    quantityInput.min = "1";
    quantityInput.value = "1";
    quantityInput.required = true;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-btn";
    removeButton.textContent = "Remove";

    row.append(itemInput, quantityInput, removeButton);
    container.appendChild(row);
}

// ==============================
// LOAD USER ORDERS
// ==============================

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
        console.error("Load orders error:", error);

        showMessage(
            "listMessage",
            "Could not load orders: " + error.message,
            true
        );

        return;
    }

    orders = data || [];

    renderOrders();
    updateDashboardCounts();
    renderShipmentReport();
}

// ==============================
// PLACE NEW ORDER
// ==============================

async function placeOrder(event) {
    event.preventDefault();

    const user = await getCurrentUser();

    if (!user) {
        alert("Please login first.");
        showLogin();
        return;
    }

    const orderId = Number(el("orderId").value);
    const customer = el("customer").value.trim();

    const rows = document.querySelectorAll("#itemsContainer .item-row");
    const items = [];

    for (const row of rows) {
        const itemId = row.querySelector(".item-id").value.trim();
        const quantity = Number(row.querySelector(".item-quantity").value);

        if (!itemId || !Number.isInteger(quantity) || quantity <= 0) {
            showMessage("orderMessage", "Enter a valid item ID and quantity.", true);
            return;
        }

        items.push({
            item_id: itemId,
            quantity: quantity
        });
    }

    if (
        !Number.isSafeInteger(orderId) ||
        orderId <= 0 ||
        !customer ||
        items.length === 0
    ) {
        showMessage("orderMessage", "Please complete all order information.", true);
        return;
    }

    const button = el("orderForm").querySelector('button[type="submit"]');
    button.disabled = true;

    showMessage("orderMessage", "Saving order...");

    try {
        const { error } = await supabaseClient
            .from("orders")
            .insert([{
                order_id: orderId,
                customer: customer,
                items: items,
                status: "Pending",
                user_id: user.id
            }]);

        if (error) throw error;

        el("orderForm").reset();
        el("itemsContainer").innerHTML = "";
        addItemRow();

        showMessage("orderMessage", "Order created successfully!");

        await loadOrders();

    } catch (error) {
        console.error("Order creation error:", error);

        const duplicate = error.code === "23505" || /duplicate key/i.test(error.message || "");

        showMessage(
            "orderMessage",
            duplicate
                ? "This Order ID is already used. Please choose a different one."
                : "Order creation failed: " + error.message,
            true
        );

    } finally {
        button.disabled = false;
    }
}

// ==============================
// UPDATE ORDER STATUS
// ==============================

async function updateStatus(orderId) {
    const user = await getCurrentUser();

    if (!user) {
        alert("Please login first.");
        return;
    }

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

// ==============================
// RENDER ORDERS
// ==============================

function renderOrders() {
    const body = el("ordersBody");

    const customerSearch = el("searchCustomer").value.trim().toLowerCase();
    const statusSearch = el("searchStatus").value;

    const filtered = orders.filter(order => {
        const customerMatch = (order.customer || "")
            .toLowerCase()
            .includes(customerSearch);

        const statusMatch = !statusSearch || order.status === statusSearch;

        return customerMatch && statusMatch;
    });

    body.innerHTML = "";

    if (filtered.length === 0) {
        body.innerHTML =
            '<tr><td colspan="5" class="empty">No orders found.</td></tr>';
        return;
    }

    filtered.forEach(order => {
        const row = document.createElement("tr");

        const itemDetails = (order.items || []).map(item => {
            return `${escapeHTML(item.item_id)} (Qty: ${escapeHTML(item.quantity)})`;
        }).join("<br>");

        row.innerHTML = `
            <td><strong>${escapeHTML(order.order_id)}</strong></td>
            <td>${escapeHTML(order.customer)}</td>
            <td class="item-summary">${itemDetails}</td>
            <td>
                <span class="status status-${escapeHTML(order.status)}">
                    ${escapeHTML(order.status)}
                </span>
            </td>
            <td></td>
        `;

        const actionCell = row.lastElementChild;
        const button = document.createElement("button");

        button.className = "small";

        if (order.status === "Pending") {
            button.textContent = "Mark Packed";
        } else if (order.status === "Packed") {
            button.textContent = "Mark Shipped";
        } else {
            button.textContent = "Completed";
            button.disabled = true;
        }

        if (order.status !== "Shipped") {
            button.addEventListener("click", () => {
                updateStatus(order.order_id);
            });
        }

        actionCell.appendChild(button);
        body.appendChild(row);
    });
}

// ==============================
// DASHBOARD COUNTS
// ==============================

function updateDashboardCounts() {
    el("totalCount").textContent = orders.length;

    el("pendingCount").textContent =
        orders.filter(o => o.status === "Pending").length;

    el("packedCount").textContent =
        orders.filter(o => o.status === "Packed").length;

    el("shippedCount").textContent =
        orders.filter(o => o.status === "Shipped").length;
}

// ==============================
// SEARCH
// ==============================

function findNow() {
    renderOrders();
}

function clearSearch() {
    el("searchCustomer").value = "";
    el("searchStatus").value = "";
    renderOrders();
}

// ==============================
// SHIPMENT REPORT
// ==============================

function renderShipmentReport() {
    const body = el("shipmentReportBody");

    const shipped = orders.filter(order => order.status === "Shipped");

    el("shipmentCount").textContent =
        "Total shipped orders: " + shipped.length;

    body.innerHTML = "";

    if (shipped.length === 0) {
        body.innerHTML =
            '<tr><td colspan="5" class="empty">No shipped orders yet.</td></tr>';
        return;
    }

    shipped.forEach(order => {
        (order.items || []).forEach(item => {
            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${escapeHTML(order.order_id)}</td>
                <td>${escapeHTML(order.customer)}</td>
                <td>${escapeHTML(item.item_id)}</td>
                <td>${escapeHTML(item.quantity)}</td>
                <td><span class="status status-Shipped">Shipped</span></td>
            `;

            body.appendChild(row);
        });
    });
}

// ==============================
// REFRESH
// ==============================

async function refreshOrders() {
    await loadOrders();
}

// ==============================
// INITIALIZE APPLICATION
// ==============================

async function init() {
    // Hide panels while checking the login session.
    el("authPanel").hidden = true;
    el("appPanel").hidden = true;

    if (
        !window.supabase ||
        !window.SUPABASE_URL ||
        !window.SUPABASE_ANON_KEY
    ) {
        alert("Supabase configuration is missing. Check config.js.");
        return;
    }

    // Login
    el("authForm").addEventListener("submit", login);

    // Signup
    el("openSignupBtn").addEventListener("click", openSignup);
    el("signupForm").addEventListener("submit", signup);
    el("closeSignupBtn").addEventListener("click", closeSignup);
    el("modalBackdrop").addEventListener("click", closeSignup);

    // Forgot password
    el("openForgotBtn").addEventListener("click", openForgot);
    el("closeForgotBtn").addEventListener("click", closeForgot);
    el("forgotBackdrop").addEventListener("click", closeForgot);
    el("forgotForm").addEventListener("submit", sendResetLink);
    el("resetForm").addEventListener("submit", updatePassword);

    // Opens the "new password" form when the user arrives from the email link.
    supabaseClient.auth.onAuthStateChange(event => {
        if (event === "PASSWORD_RECOVERY") {
            recoveryMode = true;
            showResetModal();
        }
    });

    // Show / hide password buttons
    document.querySelectorAll("[data-toggle-password]").forEach(button => {
        button.addEventListener("click", () => {
            const input = el(button.dataset.togglePassword);
            const reveal = input.type === "password";

            input.type = reveal ? "text" : "password";
            input.classList.toggle("is-revealed", reveal);
            button.textContent = reveal ? "Hide" : "Show";
        });
    });

    // Escape closes the signup and forgot-password popups
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;

        if (!el("signupModal").hidden) closeSignup();
        if (!el("forgotModal").hidden) closeForgot();
    });

    // Search while typing
    el("searchCustomer").addEventListener("input", renderOrders);
    el("searchStatus").addEventListener("change", renderOrders);

    // Logout
    el("logoutBtn").addEventListener("click", logout);

    // Place order
    el("orderForm").addEventListener("submit", placeOrder);
    el("addItemBtn").addEventListener("click", addItemRow);

    // Remove item
    el("itemsContainer").addEventListener("click", event => {
        if (event.target.classList.contains("remove-btn")) {
            const rows = document.querySelectorAll("#itemsContainer .item-row");

            if (rows.length > 1) {
                event.target.closest(".item-row").remove();
            } else {
                alert("At least one item is required.");
            }
        }
    });

    // Search
    el("findNowBtn").addEventListener("click", findNow);
    el("clearSearchBtn").addEventListener("click", clearSearch);

    // Shipment report
    el("shipmentBtn").addEventListener("click", () => {
        renderShipmentReport();

        el("shipmentReportPanel").hidden = false;

        el("shipmentReportPanel").scrollIntoView({
            behavior: "smooth"
        });
    });

    el("closeReportBtn").addEventListener("click", () => {
        el("shipmentReportPanel").hidden = true;
    });

    // Refresh
    el("refreshBtn").addEventListener("click", refreshOrders);

    // Initial item row
    addItemRow();

    // Restore login session
    try {
        if (recoveryMode) {
            showResetModal();
            return;
        }

        const user = await getCurrentUser();

        if (user) {
            showDashboard();
            await loadOrders();
        } else {
            showLogin();

            if (recoveryLinkError) {
                showMessage("authMessage", recoveryLinkError, true);
            }
        }
    } catch (error) {
        console.error("Initialization error:", error);
        showLogin();
    }
}

document.addEventListener("DOMContentLoaded", init);
