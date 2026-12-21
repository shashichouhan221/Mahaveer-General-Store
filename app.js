/* =========================================
   MAHAVEER GENERAL STORE
   COMPLETE APP.JS
========================================= */

const WA = '918239282634';

const SUPABASE_URL = 'https://yyobxkybuswhqhlogbzf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_e0KJZl06OCJbK2SVAWqXFg_4vRBkmVW';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);

let products = [];
let cart = [];
let currentUser = null;
let isAdmin = false;
let selectedCategory = 'सभी';
let customerLatitude = null;
let customerLongitude = null;
let orderSubmitting = false;

function money(amount) {
  return Number(amount || 0).toLocaleString('en-IN');
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[ch]);
}

function notify(message) {
  alert(message);
}

/* =========================================
   ADMIN LOGIN
========================================= */

function setupAdminLogin() {
  const adminBox = $('admin');
  if (!adminBox) return;

  const adminFields = $('pName')?.closest('.fields');
  if (!adminFields) return;

  const loginBox = document.createElement('div');
  loginBox.id = 'adminLoginBox';
  loginBox.className = 'fields';

  loginBox.innerHTML = `
    <h3>Admin Login</h3>
    <label>Email
      <input id="adminEmail" type="email"
        placeholder="Admin Email">
    </label>
    <label>Password
      <input id="adminPassword" type="password"
        placeholder="Password">
    </label>
    <button id="adminLoginBtn" type="button">Login</button>
    <p id="adminLoginMessage"></p>
  `;

  adminBox.insertBefore(loginBox, adminFields);

  adminFields.style.display = 'none';

  if ($('adminProducts')) {
    $('adminProducts').style.display = 'none';
  }

  if ($('resetDemo')) {
    $('resetDemo').style.display = 'none';
  }

  $('adminLoginBtn').addEventListener('click', adminLogin);

  $('adminPassword').addEventListener('keydown', event => {
    if (event.key === 'Enter') adminLogin();
  });
}

async function adminLogin() {
  const email = $('adminEmail').value.trim();
  const password = $('adminPassword').value;
  const message = $('adminLoginMessage');

  if (!email || !password) {
    message.textContent = 'Email और Password भरें।';
    return;
  }

  message.textContent = 'Login हो रहा है...';
  $('adminLoginBtn').disabled = true;

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error || !data.user) {
      message.textContent = 'Login नहीं हुआ। Email या Password जाँचें।';
      return;
    }

    const { data: adminRecord, error: adminError } = await db
      .from('admin_users')
      .select('user_id')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (adminError || !adminRecord) {
      await db.auth.signOut();
      message.textContent = 'इस अकाउंट को Admin अनुमति नहीं है।';
      return;
    }

    currentUser = data.user;
    isAdmin = true;

    showAdminDashboard();

    await loadProducts();
    await loadOrders();

    notify('Admin Login सफल हुआ।');

  } catch (error) {
    console.error(error);
    message.textContent = 'Login में समस्या हुई। दोबारा कोशिश करें।';
  } finally {
    $('adminLoginBtn').disabled = false;
  }
}

function showAdminDashboard() {
  const loginBox = $('adminLoginBox');
  if (loginBox) loginBox.style.display = 'none';

  const adminFields = $('pName')?.closest('.fields');
  if (adminFields) adminFields.style.display = 'grid';

  if ($('adminProducts')) {
    $('adminProducts').style.display = 'block';
  }

  if ($('resetDemo')) {
    $('resetDemo').style.display = 'none';
  }

  let logoutButton = $('adminLogoutBtn');

  if (!logoutButton) {
    logoutButton = document.createElement('button');
    logoutButton.id = 'adminLogoutBtn';
    logoutButton.className = 'secondary';
    logoutButton.type = 'button';
    logoutButton.textContent = 'Logout';

    $('admin').insertBefore(logoutButton, $('admin').children[1]);

    logoutButton.addEventListener('click', adminLogout);
  }

  logoutButton.style.display = 'block';
}

async function adminLogout() {
  await db.auth.signOut();
  currentUser = null;
  isAdmin = false;
  location.reload();
}

async function checkExistingAdminSession() {
  const { data } = await db.auth.getSession();

  if (!data?.session?.user) return;

  const user = data.session.user;

  const { data: adminRecord, error } = await db
    .from('admin_users')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || !adminRecord) {
    await db.auth.signOut();
    return;
  }

  currentUser = user;
  isAdmin = true;

  showAdminDashboard();
  await loadProducts();
  await loadOrders();
}

/* =========================================
   PRODUCTS
========================================= */

async function loadProducts() {
  let query = db
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });

  if (!isAdmin) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;

  if (error) {
    console.error(error);
    notify('Product लोड नहीं हो पाए।');
    return;
  }

  products = data || [];

  renderCategories();
  renderProducts();
  renderAdminProducts();
}

function renderCategories() {
  const box = $('categories');
  if (!box) return;

  const names = [
    'सभी',
    ...new Set(
      products
        .filter(p => isAdmin || p.is_active)
        .map(p => p.category)
        .filter(Boolean)
    )
  ];

  if (!names.includes(selectedCategory)) {
    selectedCategory = 'सभी';
  }

  box.innerHTML = names.map(name => `
    <button type="button"
      class="cat ${selectedCategory === name ? 'active' : ''}"
      data-category="${esc(name)}">
      ${esc(name)}
    </button>
  `).join('');

  box.querySelectorAll('[data-category]').forEach(button => {
    button.addEventListener('click', () => {
      selectedCategory = button.dataset.category;
      renderCategories();
      renderProducts();
    });
  });
}

function renderProducts() {
  const box = $('products');
  if (!box) return;

  const search = ($('search')?.value || '').trim().toLowerCase();

  const filtered = products.filter(product => {
    if (!isAdmin && !product.is_active) return false;

    const categoryMatch =
      selectedCategory === 'सभी' ||
      product.category === selectedCategory;

    const searchMatch =
      String(product.name || '').toLowerCase().includes(search) ||
      String(product.category || '').toLowerCase().includes(search);

    return categoryMatch && searchMatch;
  });

  if (!filtered.length) {
    box.innerHTML = '<p>कोई सामान नहीं मिला।</p>';
    return;
  }

  box.innerHTML = filtered.map(product => {
    const image = product.image_url
      ? `<img src="${esc(product.image_url)}"
          alt="${esc(product.name)}"
          loading="lazy"
          onerror="this.style.display='none'">`
      : '<span class="emoji">🛍️</span>';

    return `
      <article class="product">
        ${image}
        <h3>${esc(product.name)}</h3>
        <p class="muted">${esc(product.category || '')}</p>
        <div class="price">₹${money(product.price)}</div>
        <p class="muted">
          ${Number(product.stock) > 0
            ? 'उपलब्ध'
            : 'Stock उपलब्ध नहीं'}
        </p>
        <button type="button"
          data-add="${esc(product.id)}"
          ${Number(product.stock) <= 0 ? 'disabled' : ''}>
          Cart में जोड़ें
        </button>
      </article>
    `;
  }).join('');

  box.querySelectorAll('[data-add]').forEach(button => {
    button.addEventListener('click', () => {
      addToCart(button.dataset.add);
    });
  });
}

/* =========================================
   CART
========================================= */

function addToCart(productId) {
  const product = products.find(p => p.id === productId);

  if (!product || Number(product.stock) <= 0) {
    notify('यह सामान अभी उपलब्ध नहीं है।');
    return;
  }

  const existing = cart.find(item => item.id === productId);

  if (existing) {
    if (existing.quantity >= Number(product.stock)) {
      notify('उपलब्ध Stock से ज्यादा सामान नहीं जोड़ सकते।');
      return;
    }

    existing.quantity++;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      quantity: 1
    });
  }

  renderCart();
}

function changeQuantity(productId, change) {
  const item = cart.find(p => p.id === productId);
  const product = products.find(p => p.id === productId);

  if (!item || !product) return;

  const nextQuantity = item.quantity + change;

  if (nextQuantity <= 0) {
    cart = cart.filter(p => p.id !== productId);
  } else if (nextQuantity <= Number(product.stock)) {
    item.quantity = nextQuantity;
  } else {
    notify('उपलब्ध Stock से ज्यादा मात्रा नहीं है।');
  }

  renderCart();
}

function renderCart() {
  const box = $('cartItems');
  if (!box) return;

  if (!cart.length) {
    box.innerHTML = 'अभी Cart खाली है।';
  } else {
    box.innerHTML = cart.map(item => `
      <div class="cartrow">
        <div>
          <strong>${esc(item.name)}</strong>
          <div>₹${money(item.price)} × ${item.quantity}</div>
        </div>
        <div class="qty">
          <button type="button"
            data-minus="${esc(item.id)}">−</button>
          <strong>${item.quantity}</strong>
          <button type="button"
            data-plus="${esc(item.id)}">+</button>
        </div>
        <strong>₹${money(item.price * item.quantity)}</strong>
      </div>
    `).join('');
  }

  box.querySelectorAll('[data-minus]').forEach(button => {
    button.addEventListener('click', () => {
      changeQuantity(button.dataset.minus, -1);
    });
  });

  box.querySelectorAll('[data-plus]').forEach(button => {
    button.addEventListener('click', () => {
      changeQuantity(button.dataset.plus, 1);
    });
  });

  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  if ($('total')) $('total').textContent = money(total);

  if ($('cartCount')) {
    $('cartCount').textContent =
      cart.reduce((sum, item) => sum + item.quantity, 0);
  }
}

/* =========================================
   ADMIN PRODUCT MANAGEMENT
========================================= */

function renderAdminProducts() {
  const box = $('adminProducts');
  if (!box || !isAdmin) return;

  if (!products.length) {
    box.innerHTML = '<p>अभी कोई Product नहीं है।</p>';
    return;
  }

  box.innerHTML = `
    <h3>सामान की सूची</h3>
    ${products.map(product => `
      <div class="adminrow">
        <div>
          <strong>${esc(product.name)}</strong>
          <div>₹${money(product.price)} |
            Stock: ${Number(product.stock)}
          </div>
          <small>${esc(product.category || '')}</small>
          <small>${product.is_active ? 'Active' : 'Hidden'}</small>
        </div>
        <div>
          <button type="button"
            data-edit="${esc(product.id)}">Edit</button>
          <button type="button"
            class="secondary"
            data-hide="${esc(product.id)}">
            ${product.is_active ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>
    `).join('')}
  `;

  box.querySelectorAll('[data-edit]').forEach(button => {
    button.addEventListener('click', () => {
      editProduct(button.dataset.edit);
    });
  });

  box.querySelectorAll('[data-hide]').forEach(button => {
    button.addEventListener('click', () => {
      toggleProduct(button.dataset.hide);
    });
  });
}

async function addProduct() {
  if (!isAdmin) return;

  const name = $('pName').value.trim();
  const priceText = $('pPrice').value;
  const category = $('pCategory').value.trim();
  const stockText = $('pStock').value;

  const price = Number(priceText);
  const stock = Number(stockText);

  if (
    !name || !category ||
    priceText === '' || stockText === '' ||
    !Number.isFinite(price) || price < 0 ||
    !Number.isFinite(stock) || stock < 0
  ) {
    notify('Product की सभी जानकारी सही भरें।');
    return;
  }

  const { error } = await db.from('products').insert({
    name,
    price,
    category,
    stock,
    is_active: true
  });

  if (error) {
    console.error(error);
    notify('Product जोड़ने में समस्या हुई।');
    return;
  }

  $('pName').value = '';
  $('pPrice').value = '';
  $('pCategory').value = '';
  $('pStock').value = '';

  notify('Product सफलतापूर्वक जुड़ गया।');
  await loadProducts();
}

async function editProduct(productId) {
  if (!isAdmin) return;

  const product = products.find(p => p.id === productId);
  if (!product) return;

  const name = prompt('Product का नाम:', product.name);
  if (name === null) return;

  const priceText = prompt('कीमत ₹:', product.price);
  if (priceText === null) return;

  const category = prompt('Category:', product.category || '');
  if (category === null) return;

  const stockText = prompt('Stock:', product.stock);
  if (stockText === null) return;

  const price = Number(priceText);
  const stock = Number(stockText);

  if (
    !name.trim() || !category.trim() ||
    priceText.trim() === '' || stockText.trim() === '' ||
    !Number.isFinite(price) || price < 0 ||
    !Number.isFinite(stock) || stock < 0
  ) {
    notify('जानकारी सही नहीं है।');
    return;
  }

  const { error } = await db
    .from('products')
    .update({
      name: name.trim(),
      price,
      category: category.trim(),
      stock
    })
    .eq('id', productId);

  if (error) {
    console.error(error);
    notify('Product Update नहीं हुआ।');
    return;
  }

  notify('Product Update हो गया।');
  await loadProducts();
}

async function toggleProduct(productId) {
  if (!isAdmin) return;

  const product = products.find(p => p.id === productId);
  if (!product) return;

  const { error } = await db
    .from('products')
    .update({ is_active: !product.is_active })
    .eq('id', productId);

  if (error) {
    console.error(error);
    notify('Product Status नहीं बदला।');
    return;
  }

  notify('Product Status Update हो गया।');
  await loadProducts();
}
    .update({ is_active: !product.is_active })
    .eq('id', productId);

  if (error) {
    console.error(error);
    notify('Product का Status नहीं बदला।');
    return;
  }

  await loadProducts();
}

/* =========================================
   CUSTOMER GPS LOCATION
========================================= */

function setupCustomerLocation() {
  const address = $('custAddress');
  if (!address) return;

  if ($('getLocation')) return;

  const locationBox = document.createElement('div');
  locationBox.id = 'locationBox';

  locationBox.innerHTML = `
    <button type="button" id="getLocation" class="secondary">
      📍 मेरी Current Location चुनें
    </button>
    <p id="locationMessage"></p>
  `;

  address.insertAdjacentElement('afterend', locationBox);

  $('getLocation').addEventListener('click', getCustomerLocation);
}

function getCustomerLocation() {
  const message = $('locationMessage');

  if (!navigator.geolocation) {
    message.textContent = 'आपके Browser में GPS उपलब्ध नहीं है।';
    return;
  }

  message.textContent = 'Location प्राप्त हो रही है...';
  $('getLocation').disabled = true;

  navigator.geolocation.getCurrentPosition(
    position => {
      customerLatitude = position.coords.latitude;
      customerLongitude = position.coords.longitude;

      message.textContent = '✓ Current Location सफलतापूर्वक जुड़ गई।';
      $('getLocation').disabled = false;
    },
    error => {
      customerLatitude = null;
      customerLongitude = null;

      message.textContent =
        'Location नहीं मिली। आप अपना पता लिखकर Order कर सकते हैं।';

      $('getLocation').disabled = false;
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    }
  );
}

/* =========================================
   CUSTOMER ORDER
========================================= */

function setupOrderButton() {
  const oldButton = $('whatsappOrder');
  if (!oldButton || $('directOrder')) return;

  oldButton.style.display = 'none';

  const button = document.createElement('button');
  button.id = 'directOrder';
  button.type = 'button';
  button.textContent = 'Order Confirm करें और WhatsApp भेजें';

  oldButton.insertAdjacentElement('afterend', button);

  button.addEventListener('click', placeCustomerOrder);
}

async function placeCustomerOrder() {
  if (orderSubmitting) return;

  if (!cart.length) {
    notify('पहले Cart में सामान जोड़ें।');
    return;
  }

  const name = $('custName').value.trim();
  const phone = $('custPhone').value.trim();
  const address = $('custAddress').value.trim();

  if (!name || !phone || !address) {
    notify('नाम, मोबाइल नंबर और पूरा पता भरना जरूरी है।');
    return;
  }

  if (!/^[6-9]\d{9}$/.test(phone)) {
    notify('सही 10 अंकों का मोबाइल नंबर डालें।');
    return;
  }

  const button = $('directOrder');
  orderSubmitting = true;
  button.disabled = true;
  button.textContent = 'Order Save हो रहा है...';

  try {
    // RPC में केवल product_id और quantity भेजना है।
    const items = cart.map(item => ({
      product_id: item.id,
      quantity: item.quantity
    }));

    const { data, error } = await db.rpc('place_order', {
      p_customer_name: name,
      p_phone: phone,
      p_address: address,
      p_items: items,
      p_latitude: customerLatitude,
      p_longitude: customerLongitude
    });

    if (error) {
      console.error(error);
      notify('Order Save नहीं हुआ। कृपया दोबारा कोशिश करें।');
      return;
    }

    // place_order का return type UUID है।
    const orderId = typeof data === 'string'
      ? data
      : Array.isArray(data)
        ? data[0]
        : data?.order_id || data?.id || '';

    if (!orderId) {
      notify('Order Save हुआ या नहीं, इसकी पुष्टि नहीं हो पाई। Admin से जाँचें।');
      return;
    }

    const total = cart.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    const itemText = cart.map(item =>
      `${item.name} × ${item.quantity} = ₹${item.price * item.quantity}`
    ).join('\n');

    const mapLink =
      customerLatitude !== null && customerLongitude !== null
        ? `https://www.google.com/maps?q=${customerLatitude},${customerLongitude}`
        : 'Location उपलब्ध नहीं';

    const message = `
🛒 *NEW ORDER - MAHAVEER GENERAL STORE*

Order ID: ${orderId}

ग्राहक: ${name}
मोबाइल: ${phone}
पता: ${address}

📍 Current Location:
${mapLink}

*सामान:*
${itemText}

कुल बिल: ₹${total}

Payment: Cash on Delivery
`;

    const whatsappURL =
      `https://wa.me/${WA}?text=${encodeURIComponent(message)}`;

    cart = [];
    renderCart();

    $('custName').value = '';
    $('custPhone').value = '';
    $('custAddress').value = '';

    customerLatitude = null;
    customerLongitude = null;

    if ($('locationMessage')) {
      $('locationMessage').textContent = '';
    }

    notify('Order Save हो गया है। अब WhatsApp में Send दबाएँ।');

    window.location.href = whatsappURL;

  } catch (error) {
    console.error(error);
    notify('कुछ समस्या हुई। कृपया Admin से Order की स्थिति जाँचें।');
  } finally {
    orderSubmitting = false;
    button.disabled = false;
    button.textContent = 'Order Confirm करें और WhatsApp भेजें';
  }
}

/* =========================================
   ADMIN ORDERS
========================================= */

function setupAdminOrders() {
  if ($('adminOrders')) return;

  const box = document.createElement('div');
  box.id = 'adminOrders';

  box.innerHTML = `
    <h3>📦 Customer Orders</h3>
    <div id="ordersList">Orders लोड हो रहे हैं...</div>
  `;

  $('admin').appendChild(box);
}

async function loadOrders() {
  if (!isAdmin) return;

  setupAdminOrders();

  const list = $('ordersList');
  list.innerHTML = 'Orders लोड हो रहे हैं...';

  const { data: orders, error } = await db
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    list.innerHTML = 'Orders लोड नहीं हुए।';
    return;
  }

  if (!orders || !orders.length) {
        list.innerHTML = 'अभी कोई Order नहीं है।';
    return;
  }

  list.innerHTML = orders.map(order => {
    const items = order.order_items || [];
    const itemHTML = items.map(item => `
      <li>
        ${esc(item.product_name)} × ${item.quantity}
        = ₹${Number(item.unit_price) * Number(item.quantity)}
      </li>
    `).join('');

    const gpsHTML = order.delivery_latitude && order.delivery_longitude
      ? `<a href="https://www.google.com/maps?q=${order.delivery_latitude},${order.delivery_longitude}" target="_blank">📍 Customer Location देखें</a>`
      : 'Location उपलब्ध नहीं है';

    return `
      <div class="order-card">
        <h3>Order #${esc(String(order.id).slice(0, 8))}</h3>

        <p><b>ग्राहक:</b> ${esc(order.customer_name)}</p>
        <p><b>मोबाइल:</b> ${esc(order.phone)}</p>
        <p><b>पता:</b> ${esc(order.address)}</p>
        <p>${gpsHTML}</p>

        <b>सामान:</b>
        <ul>${itemHTML}</ul>

        <p><b>Total:</b> ₹${Number(order.total_amount)}</p>
        <p><b>Order Date:</b> ${new Date(order.created_at).toLocaleString('en-IN')}</p>

        <label>Order Status</label>
        <select id="status-${order.id}">
          <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="confirmed" ${order.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
          <option value="delivered" ${order.status === 'delivered' ? 'selected' : ''}>Delivered</option>
          <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>

        <label>Delivery Date & Time</label>
        <input type="datetime-local" id="delivery-${order.id}">

        <button onclick="confirmAndWhatsApp('${order.id}')">
          Confirm Order & WhatsApp
        </button>

        <button onclick="updateDeliveryAndWhatsApp('${order.id}')">
          Delivery Time भेजें
        </button>

        <button onclick="updateOrderStatus('${order.id}')">
          केवल Status Update करें
        </button>
      </div>
    `;
  }).join('');
}

async function updateOrderStatus(orderId) {
  const status = $(`status-${orderId}`).value;

  const { error } = await db
    .from('orders')
    .update({ status })
    .eq('id', orderId);

  if (error) {
    alert('Status update नहीं हुआ: ' + error.message);
    return;
  }

  alert('Order Status Update हो गया।');
  loadOrders();
}

function getOrderForWhatsApp(orderId) {
  return db
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .single();
}

async function confirmAndWhatsApp(orderId) {
  const { data: order, error } = await getOrderForWhatsApp(orderId);

  if (error || !order) {
    alert('Order की जानकारी नहीं मिली।');
    return;
  }

  const deliveryInput = $(`delivery-${orderId}`).value;

  if (!deliveryInput) {
    alert('पहले Delivery Date और Time चुनें।');
    return;
  }

  const deliveryDate = new Date(deliveryInput);

  const deliveryText = deliveryDate.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  const { error: updateError } = await db
    .from('orders')
    .update({
      status: 'confirmed',
      delivery_estimate: deliveryText
    })
    .eq('id', orderId);

  if (updateError) {
    alert('Order update नहीं हुआ: ' + updateError.message);
    return;
  }

  const message = `
नमस्ते ${order.customer_name} जी,

आपका Mahaveer General Store का Order Confirm हो गया है।

Order ID: ${order.id}

सामान:
${(order.order_items || []).map(i =>
    `${i.product_name} × ${i.quantity} = ₹${Number(i.unit_price) * Number(i.quantity)}`
  ).join('\n')}

कुल राशि: ₹${order.total_amount}

Delivery का अनुमानित समय: ${deliveryText}

पता: ${order.address}

धन्यवाद।
Mahaveer General Store
`;

  window.open(
    `https://wa.me/91${order.phone}?text=${encodeURIComponent(message)}`,
    '_blank'
  );

  loadOrders();
}

async function updateDeliveryAndWhatsApp(orderId) {
  const { data: order, error } = await getOrderForWhatsApp(orderId);

  if (error || !order) {
    alert('Order की जानकारी नहीं मिली।');
    return;
  }

  const deliveryInput = $(`delivery-${orderId}`).value;

  if (!deliveryInput) {
    alert('पहले Delivery Date और Time चुनें।');
    return;
  }

  const deliveryDate = new Date(deliveryInput);

  const deliveryText = deliveryDate.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  const { error: updateError } = await db
    .from('orders')
    .update({ delivery_estimate: deliveryText })
    .eq('id', orderId);

  if (updateError) {
    alert('Delivery Time update नहीं हुआ: ' + updateError.message);
    return;
  }

  const message = `
नमस्ते ${order.customer_name} जी,

आपके Mahaveer General Store Order की Delivery का अनुमानित समय:

${deliveryText}

Order ID: ${order.id}

धन्यवाद।
Mahaveer General Store
`;

  window.open(
    `https://wa.me/91${order.phone}?text=${encodeURIComponent(message)}`,
    '_blank'
  );

  loadOrders();
}

function sendCustomerOrderWhatsApp(message) {
  window.open(
    `https://wa.me/${WA}?text=${encodeURIComponent(message)}`,
    '_blank'
  );
}

document.addEventListener('DOMContentLoaded', () => {
  start();
});
/* =========================================
   START MAHAVEER GENERAL STORE APP
========================================= */

async function start() {
  try {
    // Admin Login तैयार करें
    setupAdminLogin();

    // Customer Location Button
    setupCustomerLocation();

    // Customer Order Button
    setupOrderButton();

    // Cart तैयार करें
    renderCart();

    // Admin Panel खोलने का Button
    const adminToggle = $('adminToggle');

    if (adminToggle) {
      adminToggle.addEventListener('click', () => {
        const panel = $('admin');

        if (panel) {
          panel.classList.toggle('hidden');
          panel.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
          });
        }
      });
    }

    // Product Search
    const search = $('search');

    if (search) {
      search.addEventListener('input', renderProducts);
    }

    // Customer Products Load
    await loadProducts();

    // Existing Admin Login Check
    await checkExistingAdminSession();

  } catch (error) {
    console.error('App Start Error:', error);
    alert('App शुरू करने में समस्या हुई।');
  }
}
/* =========================================
   MAHAVEER STORE - ADMIN DASHBOARD
   ADDITIONAL DASHBOARD FUNCTIONS
========================================= */

// ADMIN LOGIN BOX
function setupAdminLogin() {
  const adminBox = $('admin');
  if (!adminBox || $('adminLoginBox')) return;

  const loginBox = document.createElement('div');
  loginBox.id = 'adminLoginBox';
  loginBox.className = 'fields';

  loginBox.innerHTML = `
    <h3>Admin Login</h3>
    <label>Email
      <input id="adminEmail" type="email" placeholder="Admin Email">
    </label>
    <label>Password
      <input id="adminPassword" type="password" placeholder="Password">
    </label>
    <button id="adminLoginBtn" type="button">Login</button>
    <p id="adminLoginMessage"></p>
  `;

  adminBox.insertBefore(loginBox, $('adminDashboard'));

  $('adminLoginBtn').addEventListener('click', adminLogin);

  $('adminPassword').addEventListener('keydown', event => {
    if (event.key === 'Enter') adminLogin();
  });
}

// SHOW DASHBOARD AFTER LOGIN
function showAdminDashboard() {
  if ($('adminLoginBox')) $('adminLoginBox').style.display = 'none';

  if ($('adminDashboard')) {
    $('adminDashboard').classList.remove('hidden');
  }

  document.querySelectorAll('.admin-subpage').forEach(page => {
    page.classList.add('hidden');
  });

  if ($('adminOrders')) $('adminOrders').style.display = 'none';

  if ($('adminLogout')) $('adminLogout').style.display = 'block';
}

// DASHBOARD NAVIGATION
function setupDashboardControls() {
  const addButton = $('addProduct');
  if (addButton && !addButton.dataset.ready) {
    addButton.dataset.ready = 'yes';
    addButton.addEventListener('click', addProduct);
  }

  const logout = $('adminLogout');
  if (logout && !logout.dataset.ready) {
    logout.dataset.ready = 'yes';
    logout.addEventListener('click', adminLogout);
  }
  
  document.querySelectorAll('[data-admin-page]').forEach(button => {
    if (button.dataset.ready) return;
    button.dataset.ready = 'yes';

    button.addEventListener('click', () => {
      if (!isAdmin) return;

      document.querySelectorAll('.admin-subpage').forEach(page => {
        page.classList.add('hidden');
      });

      if ($('adminDashboard')) {
        $('adminDashboard').classList.add('hidden');
      }

      const page = $(button.dataset.adminPage);
      if (page) page.classList.remove('hidden');

      if ($('adminOrders')) $('adminOrders').style.display = 'none';

      if (button.dataset.adminPage === 'stockPage') {
        renderStockProducts();
      }

      if (button.dataset.adminPage === 'orderSummaryPage') {
        loadOrders();
      }

      if (button.dataset.adminPage === 'orderBusinessPage') {
        loadOrders();
      }

      page?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.querySelectorAll('.admin-back').forEach(button => {
    if (button.dataset.ready) return;
    button.dataset.ready = 'yes';

    button.addEventListener('click', () => {
      document.querySelectorAll('.admin-subpage').forEach(page => {
        page.classList.add('hidden');
      });

      if ($('adminDashboard')) {
        $('adminDashboard').classList.remove('hidden');
      }

      if ($('adminOrders')) $('adminOrders').style.display = 'none';

      $('adminDashboard')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    });
  });

  document.querySelectorAll('[data-order-filter]').forEach(button => {
    if (button.dataset.ready) return;
    button.dataset.ready = 'yes';

    button.addEventListener('click', () => {
      const status = button.dataset.orderFilter;

      document.querySelectorAll('.order-summary-list').forEach(box => {
        box.classList.add('hidden');
      });

      const target = $(`${status}Orders`);
      if (target) target.classList.remove('hidden');
    });
  });
}

// STOCK PAGE
function renderStockProducts() {
  const box = $('stockProducts');
  if (!box) return;

  if (!products.length) {
    box.innerHTML = '<p>अभी कोई सामान उपलब्ध नहीं है।</p>';
    return;
  }

  box.innerHTML = products.map(product => `
    <div class="adminrow">
      <div>
        <strong>${esc(product.name)}</strong>
        <p>Category: ${esc(product.category || '')}</p>
        <p>कीमत: ₹${money(product.price)}</p>
        <p>Stock: ${Number(product.stock)}</p>
        <small>${product.is_active ? 'Active' : 'Hidden'}</small>
      </div>
      <div>
        <button type="button" data-stock="${esc(product.id)}">
          Stock Update
        </button>
        <button type="button" data-rate="${esc(product.id)}">
          Rate Update
        </button>
      </div>
    </div>
  `).join('');

  box.querySelectorAll('[data-stock]').forEach(button => {
    button.addEventListener('click', async () => {
      const product = products.find(p => p.id === button.dataset.stock);
      if (!product) return;

      const value = prompt('नया Stock डालें:', product.stock);
      if (value === null) return;

      if (value.trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
        notify('सही Stock संख्या डालें।');
        return;
      }

      const { error } = await db.from('products')
        .update({ stock: Number(value) })
        .eq('id', product.id);

      if (error) {
        console.error(error);
        notify('Stock Update नहीं हुआ।');
        return;
      }

      notify('Stock Update हो गया।');
      await loadProducts();
      renderStockProducts();
    });
  });

  box.querySelectorAll('[data-rate]').forEach(button => {
    button.addEventListener('click', async () => {
      const product = products.find(p => p.id === button.dataset.rate);
      if (!product) return;

      const value = prompt('नई कीमत ₹ डालें:', product.price);
      if (value === null) return;

      if (value.trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
        notify('सही कीमत डालें।');
        return;
      }

      const { error } = await db.from('products')
        .update({ price: Number(value) })
        .eq('id', product.id);

      if (error) {
        console.error(error);
        notify('Rate Update नहीं हुआ।');
        return;
      }

      notify('Rate Update हो गया।');
      await loadProducts();
      renderStockProducts();
    });
  });
}

// ORDER SUMMARY TABLE
function makeOrderSummaryTable(orders) {
  if (!orders.length) return '<p>इस Category में कोई Order नहीं है।</p>';

  return `
    <div style="overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th>क्र.</th>
            <th>Order No.</th>
            <th>ग्राहक</th>
            <th>मोबाइल</th>
            <th>बिल राशि</th>
          </tr>
        </thead>
        <tbody>
          ${orders.map((order, index) => `
            <tr>
              <td>${index + 1}</td>
              <td>${esc(String(order.id).slice(0, 8))}</td>
              <td>${esc(order.customer_name)}</td>
              <td>${esc(order.phone)}</td>
              <td>₹${money(order.total_amount)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// BUSINESS SUMMARY
function renderOrderBusiness(orders) {
  const groups = {
    cancelled: { count: 0, amount: 0 },
    pending: { count: 0, amount: 0 },
    confirmed: { count: 0, amount: 0 },
    delivered: { count: 0, amount: 0 }
  };

  orders.forEach(order => {
    const status = groups[order.status] ? order.status : 'pending';
    groups[status].count++;
    groups[status].amount += Number(order.total_amount || 0);
  });

  const values = [
    ['Cancelled', 'businessCancelledCount', 'businessCancelledAmount'],
    ['Pending', 'businessPendingCount', 'businessPendingAmount'],
    ['Confirmed', 'businessConfirmedCount', 'businessConfirmedAmount'],
    ['Delivered', 'businessDeliveredCount', 'businessDeliveredAmount']
  ];

  const keys = ['cancelled', 'pending', 'confirmed', 'delivered'];

  values.forEach((item, index) => {
    const group = groups[keys[index]];
    if ($(item[1])) $(item[1]).textContent = `${group.count} Orders`;
    if ($(item[2])) $(item[2]).textContent = `₹${money(group.amount)}`;
  });
}

// UPDATED ORDER LOADING
async function loadOrders() {
  if (!isAdmin) return;

  const list = $('ordersList');

  if (list) list.innerHTML = 'Orders लोड हो रहे हैं...';

  const { data: orders, error } = await db
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    if (list) list.innerHTML = 'Orders लोड नहीं हुए।';
    notify('Orders लोड करने में समस्या हुई।');
    return;
  }

  const allOrders = orders || [];

  // Four separate order lists
  const statusNames = ['cancelled', 'pending', 'confirmed', 'delivered'];

  statusNames.forEach(status => {
    const target = $(`${status}OrdersTable`);
    if (!target) return;

    const filtered = allOrders.filter(order => order.status === status);
    target.innerHTML = makeOrderSummaryTable(filtered);
  });

  // Business count and amount
  renderOrderBusiness(allOrders);

  // Detailed existing admin orders
  if (!list) return;

  if (!allOrders.length) {
    list.innerHTML = 'अभी कोई Order नहीं है।';
    return;
  }

  list.innerHTML = allOrders.map(order => {
    const items = order.order_items || [];

    const itemHTML = items.map(item => `
      <li>
        ${esc(item.product_name)} × ${item.quantity}
        = ₹${Number(item.unit_price) * Number(item.quantity)}
      </li>
    `).join('');

    const gpsHTML =
      order.delivery_latitude != null && order.delivery_longitude != null
        ? `<a href="https://www.google.com/maps?q=${order.delivery_latitude},${order.delivery_longitude}" target="_blank" rel="noopener">📍 Customer Location देखें</a>`
        : 'Location उपलब्ध नहीं है';

    return `
      <div class="order-card">
        <h3>Order #${esc(String(order.id).slice(0, 8))}</h3>
        <p><b>ग्राहक:</b> ${esc(order.customer_name)}</p>
        <p><b>मोबाइल:</b> ${esc(order.phone)}</p>
        <p><b>पता:</b> ${esc(order.address)}</p>
        <p>${gpsHTML}</p>
        <b>सामान:</b>
        <ul>${itemHTML}</ul>
        <p><b>Total:</b> ₹${money(order.total_amount)}</p>
        <p><b>Order Date:</b> ${new Date(order.created_at).toLocaleString('en-IN')}</p>

        <label>Order Status</label>
        <select id="status-${order.id}">
          <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="confirmed" ${order.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
          <option value="delivered" ${order.status === 'delivered' ? 'selected' : ''}>Delivered</option>
          <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>

        <label>Delivery Date & Time</label>
        <input type="datetime-local" id="delivery-${order.id}">

        <button type="button" onclick="confirmAndWhatsApp('${order.id}')">
          Confirm Order & WhatsApp
        </button>

        <button type="button" onclick="updateDeliveryAndWhatsApp('${order.id}')">
          Delivery Time भेजें
        </button>

        <button type="button" onclick="updateOrderStatus('${order.id}')">
          केवल Status Update करें
        </button>
      </div>
    `;
  }).join('');
}

// REFRESH ORDER AFTER STATUS CHANGE
async function updateOrderStatus(orderId) {
  const statusInput = $(`status-${orderId}`);
  if (!statusInput) return;

  const status = statusInput.value;

  const { error } = await db
    .from('orders')
    .update({ status })
    .eq('id', orderId);

  if (error) {
    console.error(error);
    notify('Status Update नहीं हुआ: ' + error.message);
    return;
  }

  notify('Order Status Update हो गया।');
  await loadOrders();
}

// INITIALIZE DASHBOARD CONTROLS
document.addEventListener('DOMContentLoaded', () => {
  setupDashboardControls();

  // नए Order और Status बदलाव देखने के लिए हर 10 सेकंड में Refresh
  setInterval(() => {
    if (isAdmin) loadOrders();
  }, 10000);
});
// ========================================
// ORDER SUMMARY - OLD ORDER MANAGEMENT FIX
// ========================================

// Order details के लिए जगह तैयार करना
const dashboardLoadOrdersWithTables = loadOrders;

loadOrders = async function () {
    const box = $('adminOrders');

    if (box && !$('ordersList')) {
        box.innerHTML = `
            <h3>📦 Customer Orders</h3>
            <div id="ordersList">Orders लोड हो रहे हैं...</div>
        `;
    }

    return dashboardLoadOrdersWithTables();
};

// Order Summary खोलने पर पुराने order controls भी दिखेंगे
document.querySelectorAll(
    '[data-admin-page="orderSummaryPage"]'
).forEach(button => {
    button.addEventListener('click', () => {
        if ($('adminOrders')) {
            $('adminOrders').style.display = 'block';
        }
        loadOrders();
    });
});

/* =========================================
   FINAL ORDER MANAGEMENT SYSTEM
========================================= */

// ऑर्डर लोड और सभी स्टेटस अपडेट
loadOrders = async function (silent = false) {
  if (!isAdmin) return;

  setupAdminOrders();

  const list = $('ordersList');
  if (!list) return;

  if (!silent) list.innerHTML = 'Orders लोड हो रहे हैं...';

  const { data: orders, error } = await db
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    if (!silent) list.innerHTML = 'Orders लोड नहीं हुए।';
    return;
  }

  adminOrdersCache = orders || [];

  renderOrderSummary();
  renderOrderBusiness();

  // स्टेटस टैब का क्रम
  const tabBox = document.querySelector('#adminPortal .order-tabs');
  if (tabBox) {
    ['pending', 'cancelled', 'confirmed', 'delivered'].forEach(status => {
      const button = tabBox.querySelector(
        `[data-order-status="${status}"]`
      );
      if (button) tabBox.appendChild(button);
    });
  }

  if (!adminOrdersCache.length) {
    list.innerHTML = 'अभी कोई Order नहीं है।';
    return;
  }

  list.innerHTML = `
    <h3>📦 Order Management</h3>
    ${adminOrdersCache.map(order => {
      const status = order.status;

      const items = (order.order_items || []).map(item =>
        `<li>${esc(item.product_name)} × ${item.quantity}
        = ₹${money(Number(item.unit_price) * Number(item.quantity))}</li>`
      ).join('');

      const gps = order.delivery_latitude && order.delivery_longitude
        ? `<a target="_blank" href="https://www.google.com/maps?q=${order.delivery_latitude},${order.delivery_longitude}">📍 Location देखें</a>`
        : 'Location उपलब्ध नहीं';

      let actions = '';

      if (status === 'pending') {
        actions = `
          <details>
            <summary>Manage Order ▼</summary>
            <div class="order-actions">
              <button data-order-action="confirmed" data-order-id="${esc(order.id)}">Confirm</button>
              <button data-order-action="cancelled" data-order-id="${esc(order.id)}">Cancel</button>
              <button data-order-action="delivered" data-order-id="${esc(order.id)}">Delivered</button>
            </div>
          </details>
        `;
      }

      if (status === 'confirmed') {
        actions = `
          <details>
            <summary>Manage Order ▼</summary>
            <div class="order-actions">
              <button data-order-action="pending" data-order-id="${esc(order.id)}">Pending</button>
              <button data-order-action="cancelled" data-order-id="${esc(order.id)}">Cancel</button>
              <button data-order-action="delivered" data-order-id="${esc(order.id)}">Delivered</button>

              <hr>
              <h4>Expected Delivery Time (Optional)</h4>
              <input type="datetime-local" id="new-delivery-${esc(order.id)}">
              <textarea id="new-message-${esc(order.id)}" placeholder="Customer के लिए Optional Message"></textarea>
              <button data-send-order-message="${esc(order.id)}">WhatsApp Message भेजें</button>
            </div>
          </details>
        `;
      }

      if (status === 'cancelled') {
        actions = `
          <details>
            <summary>Manage Order ▼</summary>
            <button data-order-action="pending" data-order-id="${esc(order.id)}">
              Restore to Pending
            </button>
          </details>
        `;
      }

      if (status === 'delivered') {
        actions = '<p>✓ Delivered — Order पूरा हो गया।</p>';
      }

      return `
        <div class="order-card">
          <h3>Order #${esc(String(order.id).slice(0, 8))}</h3>
          <p><b>ग्राहक:</b> ${esc(order.customer_name)}</p>
          <p><b>मोबाइल:</b> ${esc(order.phone)}</p>
          <p><b>पता:</b> ${esc(order.address)}</p>
          <p>${gps}</p>
          <b>सामान:</b>
          <ul>${items}</ul>
          <p><b>Total:</b> ₹${money(order.total_amount)}</p>
          <p><b>Order Date:</b> ${new Date(order.created_at).toLocaleString('en-IN')}</p>
          <p><b>Status:</b> ${status.toUpperCase()}</p>
          ${actions}
        </div>
      `;
    }).join('')}
  `;

  // Status बदलने के बटन
  list.querySelectorAll('[data-order-action]').forEach(button => {
    button.addEventListener('click', () => {
      updateOrderStatus(
        button.dataset.orderId,
        button.dataset.orderAction
      );
    });
  });

  // Optional WhatsApp Message
  list.querySelectorAll('[data-send-order-message]').forEach(button => {
    button.addEventListener('click', () => {
      sendOptionalOrderMessage(button.dataset.sendOrderMessage);
    });
  });
};


// स्टेटस बदलने से पहले पुष्टि
updateOrderStatus = async function (orderId, status) {
  if (!isAdmin) return;

  const order = adminOrdersCache.find(item => item.id === orderId);
  if (!order || order.status === 'delivered') return;

  const labels = {
    pending: 'Pending',
    cancelled: 'Cancel',
    confirmed: 'Confirm',
    delivered: 'Delivered'
  };

  if (order.status === 'cancelled' && status !== 'pending') return;
  if (order.status === 'pending' &&
      !['confirmed', 'cancelled', 'delivered'].includes(status)) return;
  if (order.status === 'confirmed' &&
      !['pending', 'cancelled', 'delivered'].includes(status)) return;

  const message = status === 'pending'
    ? 'क्या आप इस Order को वापस Pending में भेजना चाहते हैं?'
    : `क्या आप यह Order ${labels[status]} करना चाहते हैं?`;

  if (!confirm(message)) return;

  const { error } = await db
    .from('orders')
    .update({ status })
    .eq('id', orderId);

  if (error) {
    console.error(error);
    alert('Status Update नहीं हुआ: ' + error.message);
    return;
  }

  alert('Order Status Update हो गया।');
  await loadOrders(true);
};


// Expected Delivery Time और Optional Message
async function sendOptionalOrderMessage(orderId) {
  if (!isAdmin) return;

  const { data: order, error } = await getOrderForWhatsApp(orderId);

  if (error || !order) {
    alert('Order की जानकारी नहीं मिली।');
    return;
  }
  
  const deliveryInput = $(`new-delivery-${orderId}`).value;
  const customMessage = $(`new-message-${orderId}`).value.trim();

  if (!deliveryInput && !customMessage) {
    alert('Delivery Time या Message में से कम से कम एक भरें।');
    return;
  }

  let deliveryText = '';

  if (deliveryInput) {
    const date = new Date(deliveryInput);

    if (isNaN(date.getTime())) {
      alert('सही Delivery Time चुनें।');
      return;
    }

    deliveryText = date.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });

    const { error: updateError } = await db
      .from('orders')
      .update({ delivery_estimate: deliveryText })
      .eq('id', orderId);

    if (updateError) {
      alert('Delivery Time Save नहीं हुआ: ' + updateError.message);
      return;
    }
  }

  const message = `
नमस्ते ${order.customer_name} जी,

Mahaveer General Store की तरफ से आपके Order के संबंध में संदेश।

Order ID: ${order.id}
${deliveryText ? `Expected Delivery Time: ${deliveryText}` : ''}

${customMessage}

धन्यवाद।
Mahaveer General Store
`;

  window.open(
    `https://wa.me/91${order.phone}?text=${encodeURIComponent(message)}`,
    '_blank'
  );

  await loadOrders(true);
}

// ORDER LIST CONTAINER FIX
const previousOrderLoader = loadOrders;

loadOrders = async function (silent = false) {
  setupAdminOrders();

  if (!$('ordersList')) {
    const parent =
      $('adminOrderManagement') ||
      $('adminOrders') ||
      $('admin');

    const list = document.createElement('div');
    list.id = 'ordersList';
    parent.appendChild(list);
  }

  return previousOrderLoader(silent);
};
/* =========================================
   FINAL ORDER SUMMARY + BUSINESS FIX
========================================= */

renderOrderSummary = function () {
  const orders = adminOrdersCache || [];

  const statusNames = [
    'cancelled',
    'pending',
    'confirmed',
    'delivered'
  ];

  statusNames.forEach(status => {
    const target = $(`${status}OrdersTable`);
    if (!target) return;

    const filtered = orders.filter(
      order => order.status === status
    );

    target.innerHTML = makeOrderSummaryTable(filtered);
  });
};

renderOrderBusiness = function () {
  const orders = adminOrdersCache || [];

  const groups = {
    cancelled: { count: 0, amount: 0 },
    pending: { count: 0, amount: 0 },
    confirmed: { count: 0, amount: 0 },
    delivered: { count: 0, amount: 0 }
  };

  orders.forEach(order => {
    const status = groups[order.status]
      ? order.status
      : 'pending';

    groups[status].count++;
    groups[status].amount += Number(order.total_amount || 0);
  });

  const values = [
    ['cancelled', 'businessCancelledCount', 'businessCancelledAmount'],
    ['pending', 'businessPendingCount', 'businessPendingAmount'],
    ['confirmed', 'businessConfirmedCount', 'businessConfirmedAmount'],
    ['delivered', 'businessDeliveredCount', 'businessDeliveredAmount']
  ];

  values.forEach(([status, countId, amountId]) => {
    if ($(countId)) {
      $(countId).textContent =
        `${groups[status].count} Orders`;
    }

    if ($(amountId)) {
      $(amountId).textContent =
        `₹${money(groups[status].amount)}`;
    }
  });
};
/* =========================================
   FINAL ORDER SUMMARY ACTION BUTTONS
========================================= */

async function changeSummaryOrderStatus(orderId, newStatus) {
  const statusNames = {
    pending: 'Pending',
    confirmed: 'Confirmed',
    cancelled: 'Cancelled',
    delivered: 'Delivered'
  };

  const message =
    `क्या आप इस Order का Status ${statusNames[newStatus]} करना चाहते हैं?`;

  if (!confirm(message)) return;

  const { error } = await db
    .from('orders')
    .update({ status: newStatus })
    .eq('id', orderId);

  if (error) {
    alert('Status Update नहीं हुआ: ' + error.message);
    return;
  }

  alert('Order Status सफलतापूर्वक Update हो गया।');

  await loadOrders();
}

makeOrderSummaryTable = function (orders) {
  if (!orders.length) {
    return '<p>इस Category में कोई Order नहीं है।</p>';
  }

  return `
    <div style="overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th>क्र.</th>
            <th>Order No.</th>
            <th>ग्राहक</th>
            <th>मोबाइल</th>
            <th>बिल राशि</th>
            <th>Action</th>
          </tr>
        </thead>

        <tbody>
          ${orders.map((order, index) => `
            <tr>
              <td>${index + 1}</td>
              <td>${esc(String(order.id).slice(0, 8))}</td>
              <td>${esc(order.customer_name)}</td>
              <td>${esc(order.phone)}</td>
              <td>₹${money(order.total_amount)}</td>

              <td>
                ${
                  order.status === 'pending'
                    ? `
                      <button onclick="changeSummaryOrderStatus('${order.id}', 'confirmed')">
                        Confirm
                      </button>
                      <button onclick="changeSummaryOrderStatus('${order.id}', 'cancelled')">
                        Cancel
                      </button>
                      <button onclick="changeSummaryOrderStatus('${order.id}', 'delivered')">
                        Delivered
                      </button>
                    `
                    : order.status === 'confirmed'
                    ? `
                      <button onclick="changeSummaryOrderStatus('${order.id}', 'pending')">
                        Pending
                      </button>
                      <button onclick="changeSummaryOrderStatus('${order.id}', 'cancelled')">
                        Cancel
                      </button>
                      <button onclick="changeSummaryOrderStatus('${order.id}', 'delivered')">
                        Delivered
                      </button>
                    `
                    : order.status === 'cancelled'
                    ? `
                      <button onclick="changeSummaryOrderStatus('${order.id}', 'pending')">
                        Restore Pending
                      </button>
                    `
                    : 'Complete'
                }
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
};

/* =====================================================
   MAHAVEER GENERAL STORE - SAFE ORDER REVIEW UPDATE
   Built on the original app.js; existing customer,
   product, login, stock and dashboard code is retained.
===================================================== */

let adminOrdersCache = [];

function orderMoney(order) {
  const amount = (order.status === 'confirmed' || order.status === 'delivered') &&
    order.final_amount !== null && order.final_amount !== undefined
      ? order.final_amount
      : order.total_amount;
  return Number(amount || 0);
}

function orderItemAmount(item, order) {
  const qty = (order.status === 'confirmed' || order.status === 'delivered') &&
    item.is_reviewed && item.confirmed_quantity !== null
      ? Number(item.confirmed_quantity)
      : Number(item.quantity || 0);
  return Number(item.unit_price || 0) * qty;
}

function renderOrderItemRows(order, reviewMode) {
  return (order.order_items || []).map(item => {
    const quantity = Number(item.quantity || 0);
    const reviewed = item.is_reviewed === true;
    const confirmed = reviewed && item.confirmed_quantity !== null
      ? Number(item.confirmed_quantity)
      : quantity;

    if (reviewMode) {
      return `
        <div class="order-review-item" style="border:1px solid #ddd;border-radius:10px;padding:10px;margin:8px 0">
          <strong>${esc(item.product_name || 'सामान')}</strong>
          <p>माँगी गई मात्रा: ${quantity} | कीमत: ₹${money(item.unit_price)}</p>
          <label>उपलब्ध सामान?
            <select class="review-choice" data-item-id="${esc(item.id)}" data-quantity="${quantity}">
              <option value="yes">हाँ, उपलब्ध है</option>
              <option value="no">नहीं, उपलब्ध नहीं है</option>
              <option value="partial">कुछ मात्रा उपलब्ध है</option>
            </select>
          </label>
          <label>Confirm मात्रा
            <input class="review-quantity" data-item-id="${esc(item.id)}" type="number" min="0" max="${quantity}" value="${quantity}" inputmode="numeric" style="width:100%">
          </label>
        </div>`;
    }

    const shownQty = reviewed ? confirmed : quantity;
    const unavailable = reviewed ? Number(item.unavailable_quantity || 0) : 0;
    return `<li>${esc(item.product_name || 'सामान')} × ${shownQty} = ₹${money(Number(item.unit_price || 0) * shownQty)}${unavailable ? ` <span>( ${unavailable} उपलब्ध नहीं )</span>` : ''}</li>`;
  }).join('');
}

function openOrderReview(orderId) {
  const order = adminOrdersCache.find(item => item.id === orderId);
  if (!order || order.status !== 'pending') return;

  const card = document.getElementById(`review-box-${orderId}`);
  if (!card) return;

  card.innerHTML = `
    <h4>सामान की उपलब्धता जाँचें</h4>
    <p>हर सामान के सामने उपलब्ध मात्रा चुनें। जितनी मात्रा Confirm होगी, उतने का ही बिल बनेगा और उतना ही Stock कम होगा।</p>
    ${renderOrderItemRows(order, true)}
    <button type="button" data-submit-review="${esc(orderId)}">सामान Confirm करें</button>
    <button type="button" class="secondary" data-close-review="${esc(orderId)}">वापस</button>
  `;

  card.querySelectorAll('.review-choice').forEach(select => {
    select.addEventListener('change', () => {
      const itemId = select.dataset.itemId;
      const qtyInput = card.querySelector(`.review-quantity[data-item-id="${itemId}"]`);
      const max = Number(select.dataset.quantity);
      if (select.value === 'no') qtyInput.value = 0;
      else if (select.value === 'yes') qtyInput.value = max;
      else qtyInput.value = Math.max(1, Math.floor(max / 2));
    });
  });

  card.querySelectorAll('.review-quantity').forEach(input => {
    input.addEventListener('input', () => {
      const max = Number(input.max);
      let value = Number(input.value);
      if (!Number.isFinite(value)) value = 0;
      input.value = Math.min(max, Math.max(0, Math.floor(value)));
    });
  });

  card.querySelector('[data-submit-review]').addEventListener('click', () => {
    confirmReviewedOrder(orderId, card);
  });
  card.querySelector('[data-close-review]').addEventListener('click', () => {
    card.innerHTML = '';
  });
}

async function confirmReviewedOrder(orderId, card) {
  if (!isAdmin) return;
  const inputs = [...card.querySelectorAll('.review-quantity')];
  if (!inputs.length) {
    alert('Order में सामान नहीं मिला।');
    return;
  }

  const decisions = inputs.map(input => ({
    item_id: input.dataset.itemId,
    confirmed_quantity: Number(input.value)
  }));

  if (decisions.some(item => !Number.isInteger(item.confirmed_quantity) || item.confirmed_quantity < 0)) {
    alert('हर सामान की सही मात्रा डालें।');
    return;
  }

  const button = card.querySelector('[data-submit-review]');
  button.disabled = true;
  button.textContent = 'Confirm हो रहा है...';

  const { data, error } = await db.rpc('confirm_order_with_items', {
    p_order_id: orderId,
    p_decisions: decisions
  });

  if (error) {
    console.error(error);
    alert('Order Confirm नहीं हुआ: ' + error.message);
    button.disabled = false;
    button.textContent = 'सामान Confirm करें';
    return;
  }

  alert(`Order Confirm हो गया। Final Bill: ₹${money(data)}`);
  await loadOrders(true);
  await loadProducts();
}

async function sendFinalBillWhatsApp(orderId) {
  const { data: order, error } = await getOrderForWhatsApp(orderId);
  if (error || !order) {
    alert('Order की जानकारी नहीं मिली।');
    return;
  }

  const lines = (order.order_items || []).map(item => {
    const qty = item.is_reviewed && item.confirmed_quantity !== null
      ? Number(item.confirmed_quantity)
      : Number(item.quantity || 0);
    return `${item.product_name} × ${qty} = ₹${money(Number(item.unit_price || 0) * qty)}`;
  }).filter((line, index) => {
    const item = (order.order_items || [])[index];
    return !item.is_reviewed || Number(item.confirmed_quantity || 0) > 0;
  }).join('\n');

  const total = orderMoney(order);
  const message = `नमस्ते ${order.customer_name} जी,\n\nआपका Mahaveer General Store Order Confirm हो गया है।\n\nOrder ID: ${order.id}\n\nFinal सामान:\n${lines}\n\nFinal Bill: ₹${money(total)}\nPayment: Cash on Delivery\n\nधन्यवाद।\nMahaveer General Store`;
  window.open(`https://wa.me/91${String(order.phone).replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(message)}`, '_blank');
}

async function safeOrderStatusChange(orderId, newStatus) {
  if (!isAdmin) return;
  const order = adminOrdersCache.find(item => item.id === orderId);
  if (!order) return;

  const allowed = {
    pending: ['cancelled'],
    cancelled: ['pending'],
    confirmed: ['delivered'],
    delivered: []
  };
  if (!(allowed[order.status] || []).includes(newStatus)) {
    alert('इस Order का यह Status Change नहीं किया जा सकता।');
    return;
  }

  const names = { pending: 'Pending', cancelled: 'Cancel', confirmed: 'Confirm', delivered: 'Delivered' };
  if (!confirm(`क्या आप यह Order ${names[newStatus]} करना चाहते हैं?`)) return;

  const { error } = await db.from('orders').update({ status: newStatus }).eq('id', orderId);
  if (error) {
    console.error(error);
    alert('Status Update नहीं हुआ: ' + error.message);
    return;
  }
  await loadOrders(true);
}

// Override legacy status handler: confirmation must go through item review.
updateOrderStatus = async function (orderId, status) {
  const order = adminOrdersCache.find(item => item.id === orderId);
  if (!order) return;
  if (status === 'confirmed' && order.status === 'pending') {
    openOrderReview(orderId);
    return;
  }
  return safeOrderStatusChange(orderId, status);
};

changeSummaryOrderStatus = async function (orderId, newStatus) {
  const order = adminOrdersCache.find(item => item.id === orderId);
  if (!order) return;
  if (newStatus === 'confirmed' && order.status === 'pending') {
    openOrderReview(orderId);
    return;
  }
  return safeOrderStatusChange(orderId, newStatus);
};

makeOrderSummaryTable = function (orders) {
  if (!orders.length) return '<p>इस Category में कोई Order नहीं है।</p>';
  return `
    <div style="overflow-x:auto"><table><thead><tr>
      <th>क्र.</th><th>Order No.</th><th>ग्राहक</th><th>मोबाइल</th><th>बिल राशि</th><th>Action</th>
    </tr></thead><tbody>
    ${orders.map((order, index) => `
      <tr><td>${index + 1}</td><td>${esc(String(order.id).slice(0, 8))}</td>
      <td>${esc(order.customer_name)}</td><td>${esc(order.phone)}</td>
      <td>₹${money(orderMoney(order))}</td><td>
      ${order.status === 'pending' ? `<button type="button" onclick="changeSummaryOrderStatus('${esc(order.id)}','confirmed')">Review / Confirm</button><button type="button" onclick="changeSummaryOrderStatus('${esc(order.id)}','cancelled')">Cancel</button>` : ''}
      ${order.status === 'cancelled' ? `<button type="button" onclick="changeSummaryOrderStatus('${esc(order.id)}','pending')">Restore Pending</button>` : ''}
      ${order.status === 'confirmed' ? `<button type="button" onclick="changeSummaryOrderStatus('${esc(order.id)}','delivered')">Delivered</button>` : ''}
      ${order.status === 'delivered' ? 'Complete' : ''}
      </td></tr>`).join('')}
    </tbody></table></div>`;
};

renderOrderBusiness = function () {
  const groups = {
    cancelled: { count: 0, amount: 0 }, pending: { count: 0, amount: 0 },
    confirmed: { count: 0, amount: 0 }, delivered: { count: 0, amount: 0 }
  };
  (adminOrdersCache || []).forEach(order => {
    if (!groups[order.status]) return;
    groups[order.status].count++;
    groups[order.status].amount += orderMoney(order);
  });
  const ids = [
    ['cancelled', 'businessCancelledCount', 'businessCancelledAmount'],
    ['pending', 'businessPendingCount', 'businessPendingAmount'],
    ['confirmed', 'businessConfirmedCount', 'businessConfirmedAmount'],
    ['delivered', 'businessDeliveredCount', 'businessDeliveredAmount']
  ];
  ids.forEach(([status, countId, amountId]) => {
    if ($(countId)) $(countId).textContent = `${groups[status].count} Orders`;
    if ($(amountId)) $(amountId).textContent = `₹${money(groups[status].amount)}`;
  });
};

renderOrderSummary = function () {
  const orders = adminOrdersCache || [];
  ['cancelled', 'pending', 'confirmed', 'delivered'].forEach(status => {
    const target = $(`${status}OrdersTable`);
    if (target) target.innerHTML = makeOrderSummaryTable(orders.filter(order => order.status === status));
  });
};

loadOrders = async function (silent = false) {
  if (!isAdmin) return;
  setupAdminOrders();
  let list = $('ordersList');
  if (!list) {
    const parent = $('adminOrders') || $('admin');
    if (!parent) return;
    list = document.createElement('div');
    list.id = 'ordersList';
    parent.appendChild(list);
  }
  if (!silent) list.innerHTML = 'Orders लोड हो रहे हैं...';

  const { data: orders, error } = await db.from('orders')
    .select('*, order_items(*)').order('created_at', { ascending: false });
  if (error) {
    console.error(error);
    if (!silent) list.innerHTML = 'Orders लोड नहीं हुए।';
    return;
  }

  adminOrdersCache = orders || [];
  renderOrderSummary();
  renderOrderBusiness();

  if (!adminOrdersCache.length) {
    list.innerHTML = 'अभी कोई Order नहीं है।';
    return;
  }

  list.innerHTML = `<h3>📦 Order Management</h3>${adminOrdersCache.map(order => {
    const status = order.status;
    const items = renderOrderItemRows(order, false);
    const gps = order.delivery_latitude != null && order.delivery_longitude != null
      ? `<a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${order.delivery_latitude},${order.delivery_longitude}">📍 Customer Location देखें</a>`
      : 'Location उपलब्ध नहीं';
    let actions = '';
    if (status === 'pending') {
      actions = `<button type="button" data-review-order="${esc(order.id)}">सामान जाँचें और Confirm करें</button><button type="button" data-order-action="cancelled" data-order-id="${esc(order.id)}">Cancel Order</button><div id="review-box-${esc(order.id)}"></div>`;
    } else if (status === 'confirmed') {
      actions = `<button type="button" data-final-bill="${esc(order.id)}">Final Bill WhatsApp भेजें</button><button type="button" data-order-action="delivered" data-order-id="${esc(order.id)}">Delivered करें</button>
        <details><summary>Expected Delivery Time / Optional Message</summary>
        <label>Delivery Date & Time (Optional)<input type="datetime-local" id="new-delivery-${esc(order.id)}"></label>
        <label>Customer Message (Optional)<textarea id="new-message-${esc(order.id)}" placeholder="Customer के लिए संदेश"></textarea></label>
        <button type="button" data-send-order-message="${esc(order.id)}">WhatsApp Message भेजें</button></details>`;
    } else if (status === 'cancelled') {
      actions = `<button type="button" data-order-action="pending" data-order-id="${esc(order.id)}">Restore to Pending</button>`;
    } else {
      actions = '<p>✓ Delivered — Order पूरा हो गया।</p>';
    }
    return `<div class="order-card"><h3>Order #${esc(String(order.id).slice(0, 8))}</h3>
      <p><b>ग्राहक:</b> ${esc(order.customer_name)}</p><p><b>मोबाइल:</b> ${esc(order.phone)}</p>
      <p><b>पता:</b> ${esc(order.address)}</p><p>${gps}</p><b>सामान:</b><ul>${items}</ul>
      <p><b>${status === 'confirmed' || status === 'delivered' ? 'Final Bill' : 'Order Amount'}:</b> ₹${money(orderMoney(order))}</p>
      <p><b>Order Date:</b> ${new Date(order.created_at).toLocaleString('en-IN')}</p>
      <p><b>Status:</b> ${esc(status.toUpperCase())}</p>${actions}</div>`;
  }).join('')}`;

  list.querySelectorAll('[data-review-order]').forEach(button => button.addEventListener('click', () => openOrderReview(button.dataset.reviewOrder)));
  list.querySelectorAll('[data-order-action]').forEach(button => bu
                                                       
  list.querySelectorAll('[data-final-bill]').forEach(button => button.addEventListener('click', () => sendFinalBillWhatsApp(button.dataset.finalBill)));
  list.querySelectorAll('[data-send-order-message]').forEach(button => button.addEventListener('click', () => sendOptionalOrderMessage(button.dataset.sendOrderMessage)));
};
