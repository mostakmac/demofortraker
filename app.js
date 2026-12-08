const $ = (id) => document.getElementById(id);
const supabaseReady = window.supabase &&
  window.SUPABASE_URL && !window.SUPABASE_URL.includes("PASTE_") &&
  window.SUPABASE_ANON_KEY && !window.SUPABASE_ANON_KEY.includes("PASTE_");
let db = null;
let orders = [];
let showOnlyShipped = false;

function message(id, text, type="") {
  const el = $(id); el.textContent = text; el.className = `message ${type}`;
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function addItemRow(itemId="", qty="1") {
  const row = document.createElement("div");
  row.className = "item-row";
  row.innerHTML = `<label>Item ID<input class="item-id" type="number" min="1" step="1" required value="${escapeHtml(itemId)}"></label>
    <label>Quantity<input class="item-qty" type="number" min="1" max="255" step="1" required value="${escapeHtml(qty)}"></label>
    <button type="button" class="remove-btn">Remove</button>`;
  row.querySelector(".remove-btn").addEventListener("click", () => {
    if ($("itemsContainer").children.length > 1) row.remove();
  });
  $("itemsContainer").appendChild(row);
}
function readItems() {
  return [...document.querySelectorAll(".item-row")].map(row => ({
    item_id: Number(row.querySelector(".item-id").value),
    quantity: Number(row.querySelector(".item-qty").value)
  }));
}
function setSignedIn(user) {
  $("authPanel").classList.toggle("hidden", !!user);
  $("appPanel").classList.toggle("hidden", !user);
  $("logoutBtn").classList.toggle("hidden", !user);
  $("userLabel").textContent = user ? user.email : "Not signed in";
}
async function loadOrders() {
  if (!db) return;
  message("listMessage", "Loading...");
  const {data, error} = await db.from("orders").select("*").order("created_at", {ascending:false});
  if (error) { message("listMessage", error.message, "error"); return; }
  orders = data || [];
  renderOrders();
  message("listMessage", `${orders.length} order(s) loaded from the online database.`, "success");
}
function renderOrders() {
  $("totalCount").textContent = orders.length;
  $("pendingCount").textContent = orders.filter(o=>o.status==="Pending").length;
  $("packedCount").textContent = orders.filter(o=>o.status==="Packed").length;
  $("shippedCount").textContent = orders.filter(o=>o.status==="Shipped").length;
  const customer = $("searchCustomer").value.trim().toLowerCase();
  const status = $("searchStatus").value;
  let filtered = orders.filter(o => (!customer || o.customer.toLowerCase().includes(customer)) && (!status || o.status===status));
  if (showOnlyShipped) filtered = filtered.filter(o=>o.status==="Shipped");
  $("ordersBody").innerHTML = filtered.length ? filtered.map(o => {
    const items = Array.isArray(o.items) ? o.items : [];
    const summary = items.map(i=>`#${escapeHtml(i.item_id)} × ${escapeHtml(i.quantity)}`).join("<br>");
    const next = o.status==="Pending" ? "Packed" : o.status==="Packed" ? "Shipped" : "Complete";
    const disabled = o.status==="Shipped" ? "disabled" : "";
    return `<tr><td><strong>${escapeHtml(o.order_id)}</strong></td><td>${escapeHtml(o.customer)}</td>
      <td class="item-summary">${summary}</td><td><span class="status status-${o.status}">${o.status}</span></td>
      <td><button class="small" data-update="${escapeHtml(o.order_id)}" ${disabled}>${disabled ? "Shipped" : `Move to ${next}`}</button></td></tr>`;
  }).join("") : `<tr><td colspan="5" class="empty">No matching orders found.</td></tr>`;
  document.querySelectorAll("[data-update]").forEach(btn => btn.addEventListener("click", () => updateStatus(Number(btn.dataset.update))));
}
async function updateStatus(id) {
  const order = orders.find(o=>Number(o.order_id)===id);
  if (!order || order.status==="Shipped") return;
  const next = order.status==="Pending" ? "Packed" : "Shipped";
  const {error} = await db.from("orders").update({status:next}).eq("order_id",id);
  if (error) { message("listMessage", error.message, "error"); return; }
  message("listMessage", `Order ${id}: ${order.status} → ${next}`, "success");
  await loadOrders();
}
$("authForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!db) return;
  message("authMessage","Signing in...");
  const {data,error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
  if(error){message("authMessage",error.message,"error");return;}
  setSignedIn(data.user); await loadOrders();
});
$("signupBtn").addEventListener("click", async () => {
  if (!db) return;
  message("authMessage","Creating account...");
  const {data,error}=await db.auth.signUp({email:$("email").value.trim(),password:$("password").value});
  if(error){message("authMessage",error.message,"error");return;}
  message("authMessage",data.session ? "Account created. You are signed in." : "Account created. Check your email to confirm, then sign in.","success");
  if(data.session){setSignedIn(data.user);await loadOrders();}
});
$("logoutBtn").addEventListener("click", async()=>{await db.auth.signOut();setSignedIn(null);});
$("addItemBtn").addEventListener("click",()=>{if($("itemsContainer").children.length<10)addItemRow();});
$("orderForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const id=Number($("orderId").value), customer=$("customer").value.trim(), items=readItems();
  if(!Number.isSafeInteger(id)||id<1){message("orderMessage","Enter a valid positive Order ID.","error");return;}
  if(!customer){message("orderMessage","Customer name is required.","error");return;}
  if(items.length<1||items.length>10||items.some(i=>!Number.isSafeInteger(i.item_id)||i.item_id<1||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>255)){message("orderMessage","Enter valid Item IDs and quantities (1–255).","error");return;}
  const {error}=await db.from("orders").insert({order_id:id,customer,items,status:"Pending"});
  if(error){message("orderMessage",error.code==="23505"?"This Order ID already exists.":error.message,"error");return;}
  $("orderForm").reset(); $("itemsContainer").innerHTML=""; addItemRow();
  message("orderMessage","Order placed successfully. Initial status: Pending.","success"); await loadOrders();
});
$("searchCustomer").addEventListener("input",renderOrders);
$("searchStatus").addEventListener("change",()=>{showOnlyShipped=false;renderOrders();});
$("clearSearchBtn").addEventListener("click",()=>{$("searchCustomer").value="";$("searchStatus").value="";showOnlyShipped=false;renderOrders();});
$("shipmentBtn").addEventListener("click",()=>{showOnlyShipped=true;$("searchStatus").value="Shipped";renderOrders();});
$("refreshBtn").addEventListener("click",loadOrders);
addItemRow();

(async function init(){
  if(!supabaseReady){message("authMessage","প্রথমে config.js ফাইলে Supabase Project URL এবং anon public key বসাও।","error");return;}
  db=window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_ANON_KEY);
  const {data:{session}}=await db.auth.getSession();
  setSignedIn(session?.user || null);
  if(session?.user) await loadOrders();
  db.auth.onAuthStateChange((_event,session)=>{setSignedIn(session?.user || null);if(session?.user)loadOrders();});
})();
