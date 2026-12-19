const SUPABASE_URL = 'https://yyobxkybuswhqhlogbzf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_e0KJZl06OCJbK2SVAWqXFg_4vRBkmVW';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);

let products = [];
let cart = {};
let category = 'सभी';
let isAdmin = false;
let adminOrdersCache = [];
let adminItemsCache = [];

let customerLatitude = null;
let customerLongitude = null;

let photoResults = [];
let selectedImageUrl = '';

const adminBox = $('admin');
const adminFields = adminBox.querySelector('.fields');
const adminList = $('adminProducts');

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}

function safeImageURL(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

// Admin Login
const loginBox = document.createElement('div');
loginBox.className = 'fields';
loginBox.innerHTML = `
  <h3>Admin Login</h3>
  <input id="adminEmail" type="email" placeholder="Admin Email">
  <input id="adminPassword" type="password" placeholder="Password">
  <button id="adminLogin">Login</button>
  <button id="adminLogout" class="secondary" style="display:none">Logout</button>
  <p id="loginMessage"></p>
`;
adminBox.insertBefore(loginBox, adminFields);

adminFields.style.display = 'none';
adminList.style.display = 'none';

// Product Photo Search and Pack Size
const photoTools = document.createElement('div');
photoTools.id = 'photoTools';
photoTools.style.width = '100%';

photoTools.innerHTML = `
  <h3>सामान की जानकारी और फोटो</h3>

  <input
    id="pPack"
    type="text"
    placeholder="पैक / साइज: जैसे 10 रुपये वाला, 500 ग्राम"
  >

  <button type="button" id="searchProductPhotos" class="secondary">
    🔍 सामान की फोटो खोजें
  </button>

  <p id="photoSearchMessage" style="font-size:13px"></p>

  <div id="photoChoices"
    style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
  </div>

  <div id="selectedPhotoPreview" style="display:none;padding:10px;margin:10px 0">
    <p>✓ चुनी गई फोटो</p>
    <img id="selectedPhotoImage"
      style="width:100%;max-width:150px;height:110px;object-fit:contain">
    <button type="button" id="removeSelectedPhoto" class="secondary">
      फोटो हटाएँ
    </button>
  </div>
`;

adminFields.insertBefore(photoTools, $('addProduct'));

function resetPhotoSelection() {
  selectedImageUrl = '';
  $('selectedPhotoPreview').style.display = 'none';
  $('photoChoices').innerHTML = '';
  $('photoSearchMessage').textContent = '';
}

$('pName').addEventListener('input', resetPhotoSelection);
$('pPack').addEventListener('input', resetPhotoSelection);

$('removeSelectedPhoto').onclick = () => {
  selectedImageUrl = '';
  $('selectedPhotoPreview').style.display = 'none';
  document.querySelectorAll('.photoChoice').forEach(el => {
    el.style.border = '1px solid #ddd';
  });
  $('photoSearchMessage').textContent = 'फोटो हटा दी गई।';
};

// Search product photos using Openverse
$('searchProductPhotos').onclick = async () => {
  if (!isAdmin) {
    return alert('पहले Admin Login करें।');
  }

  const name = $('pName').value.trim();
  const pack = $('pPack').value.trim();

  if (!name) {
    return alert('पहले सामान का नाम लिखें।');
  }

  const query = `${name} ${pack}`.trim();

  const button = $('searchProductPhotos');
  const messageBox = $('photoSearchMessage');

  button.disabled = true;
  button.textContent = 'फोटो खोजी जा रही हैं...';
  messageBox.textContent = 'कृपया थोड़ा इंतजार करें...';
  $('photoChoices').innerHTML = '';
  selectedImageUrl = '';
  $('selectedPhotoPreview').style.display = 'none';

  try {
    const url =
      'https://api.openverse.org/v1/images/?q=' +
      encodeURIComponent(query) +
      '&page_size=12&license_type=commercial';

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error('फोटो सेवा अभी उपलब्ध नहीं है।');
    }

    const result = await response.json();
    photoResults = result.results || [];

    if (!photoResults.length) {
      messageBox.textContent =
        'इस सामान की फोटो नहीं मिली। दूसरा नाम लिखकर कोशिश करें।';
      return;
    }

    messageBox.textContent =
      `${photoResults.length} फोटो मिलीं। अपनी पसंद की फोटो चुनें।`;

    $('photoChoices').innerHTML = photoResults.map((photo, index) => {
      const image = safeImageURL(photo.thumbnail || photo.url);

      if (!image) return '';

      return `
        <button
          type="button"
          class="photoChoice"
          data-index="${index}"
          style="padding:5px;background:white;border:1px solid #ddd;border-radius:8px"
        >
          <img
            src="${esc(image)}"
            alt="${esc(photo.title || 'Product photo')}"
            loading="lazy"
            style="width:100%;height:90px;object-fit:contain"
          >
          <small>फोटो ${index + 1}</small>
        </button>
      `;
    }).join('');

    document.querySelectorAll('.photoChoice').forEach(button => {
      button.onclick = () => {
        selectProductPhoto(Number(button.dataset.index));
      };
    });

  } catch (error) {
    messageBox.textContent =
      'फोटो खोजने में समस्या आई: ' + error.message;
  } finally {
    button.disabled = false;
    button.textContent = '🔍 सामान की फोटो खोजें';
  }
};

function selectProductPhoto(index) {
  const photo = photoResults[index];
  if (!photo) return;

  const image = safeImageURL(photo.thumbnail || photo.url);

  if (!image) {
    return alert('यह फोटो इस्तेमाल नहीं की जा सकती।');
  }

  selectedImageUrl = safeImageURL(photo.url) || image;

  $('selectedPhotoImage').src = image;
  $('selectedPhotoPreview').style.display = 'block';
  $('photoSearchMessage').textContent = '✓ फोटो चुन ली गई है।';

  document.querySelectorAll('.photoChoice').forEach((button, i) => {
    button.style.border =
      i === index ? '2px solid #1686c4' : '1px solid #ddd';
  });
}

// Customer Location
const addressField = $('custAddress');

const locationBox = document.createElement('div');
locationBox.innerHTML = `
  <button type="button" id="getLocation" class="secondary">
    📍 मेरी Current Location चुनें
  </button>
  <p id="locationMessage" style="font-size:13px;color:#176b45">
    GPS Location वैकल्पिक है।
  </p>
`;
addressField.insertAdjacentElement('afterend', locationBox);

$('getLocation').onclick = () => {
  if (!navigator.geolocation) {
    $('locationMessage').textContent =
      'इस फोन में GPS Location सुविधा उपलब्ध नहीं है।';
    return;
  }

  $('getLocation').disabled = true;
  $('getLocation').textContent = 'Location प्राप्त हो रही है...';

  navigator.geolocation.getCurrentPosition(
    position => {
      customerLatitude = position.coords.latitude;
      customerLongitude = position.coords.longitude;

      $('locationMessage').textContent =
        '✓ Current Location सफलतापूर्वक चुन ली गई।';

      $('getLocation').textContent = '✓ Location Selected';
      $('getLocation').disabled = false;
    },
    () => {
      customerLatitude = null;
      customerLongitude = null;

      $('getLocation').textContent =
        '📍 मेरी Current Location चुनें';

      $('getLocation').disabled = false;

      $('locationMessage').textContent =
        'Location नहीं मिली। आप पूरा पता लिखकर ऑर्डर कर सकते हैं।';
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    }
  );
};

// Customer Order Button
const oldWhatsAppButton = $('whatsappOrder');
oldWhatsAppButton.style.display = 'none';

const directButton = document.createElement('button');
directButton.id = 'directOrder';
directButton.textContent = 'Order करें';
oldWhatsAppButton.insertAdjacentElement('afterend', directButton);

// Admin Orders Section
const ordersBox = document.createElement('section');
ordersBox.className = 'panel';
ordersBox.innerHTML = `
  <h2>ग्राहकों के Orders</h2>
  <div id="adminOrders">अभी कोई ऑर्डर नहीं।</div>
`;
adminBox.appendChild(ordersBox);
ordersBox.style.display = 'none';

function message(text) {
  $('loginMessage').textContent = text;
}

// Check Admin
async function checkAdmin() {
  const { data: { user } } = await db.auth.getUser();

  if (!user) {
    isAdmin = false;
    adminFields.style.display = 'none';
    adminList.style.display = 'none';
    ordersBox.style.display = 'none';
    $('adminLogout').style.display = 'none';
    $('adminLogin').style.display = 'block';
    return;
  }

  const { data, error } = await db
    .from('admin_users')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || !data) {
    isAdmin = false;
    await db.auth.signOut();
    message('इस अकाउंट को Admin अनुमति नहीं मिली।');
    return;
  }

  isAdmin = true;
  adminFields.style.display = 'flex';
  adminList.style.display = 'block';
  ordersBox.style.display = 'block';
  $('adminLogout').style.display = 'block';
  $('adminLogin').style.display = 'none';

  message('Admin Login सफल हुआ।');
}

// Admin Login
$('adminLogin').onclick = async () => {
  const email = $('adminEmail').value.trim();
  const password = $('adminPassword').value;

  if (!email || !password) {
    return message('Email और Password भरें।');
  }

  message('Login हो रहा है...');

  const { error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    return message('Login Error: ' + error.message);
  }

  await checkAdmin();
  await loadProducts();
  await loadOrders();
};

// Admin Logout
$('adminLogout').onclick = async () => {
  await db.auth.signOut();

  isAdmin = false;
  adminFields.style.display = 'none';
  adminList.style.display = 'none';
  ordersBox.style.display = 'none';

  $('adminLogout').style.display = 'none';
  $('adminLogin').style.display = 'block';

  message('Logout हो गया।');

  await loadProducts();
};

// Load Products
async function loadProducts() {
  let query = db.from('products').select('*');

  if (!isAdmin) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query.order('created_at', {
    ascending: false
  });

  if (error) {
    alert('सामान लोड नहीं हुआ: ' + error.message);
    return;
  }

  products = data || [];
  render();
}

// Display Products
function render() {
  const cats = ['सभी', ...new Set(products.map(p => p.category))];

  $('categories').innerHTML = cats.map(c => `
    <button class="cat ${category === c ? 'active' : ''}"
      data-c="${esc(c)}">${esc(c)}</button>
  `).join('');

  document.querySelectorAll('.cat').forEach(b => {
    b.onclick = () => {
      category = b.dataset.c;
      render();
    };
  });

  const q = $('search').value.toLowerCase();

  const shown = products.filter(p =>
    (category === 'सभी' || p.category === category) &&
    p.name.toLowerCase().includes(q) &&
    (isAdmin || p.is_active)
  );

  $('products').innerHTML = shown.map(p => {
    const image = safeImageURL(p.image_url);

    return `
      <article class="product">
        ${
          image
            ? `<img class="product-image"
                src="${esc(image)}"
                alt="${esc(p.name)}"
                loading="lazy"
                onerror="this.style.display='none';this.nextElementSibling.style.display='block'">`
            : ''
        }
        <div class="emoji" ${image ? 'style="display:none"' : ''}>🛍️</div>
        <h3>${esc(p.name)}</h3>
        <div class="muted">
          ${esc(p.category)} · स्टॉक ${p.stock}
        </div>
        <div class="price">₹${p.price}</div>
        <button onclick="add('${p.id}')"
          ${p.stock <= 0 ? 'disabled' : ''}>
          Cart में जोड़ें
        </button>
      </article>
    `;
  }).join('') || 'अभी सामान उपलब्ध नहीं है।';

  renderCart();

  if (isAdmin) {
    adminList.innerHTML = products.map(p => `
      <div class="adminrow">
        <span>
          ${esc(p.name)}<br>
          <small>₹${p.price} · स्टॉक ${p.stock}</small>
        </span>
        <button class="secondary"
          onclick="removeP('${p.id}')">हटाएँ</button>
      </div>
    `).join('');
  }
}

// Add to Cart
function add(id) {
  const p = products.find(x => x.id === id);

  if (!p || (cart[id] || 0) >= p.stock) {
    return alert('इतना सामान उपलब्ध नहीं है।');
  }

  cart[id] = (cart[id] || 0) + 1;
  renderCart();
}

// Change Quantity
function qty(id, d) {
  const p = products.find(x => x.id === id);
  if (!p) return;

  const next = (cart[id] || 0) + d;

  if (next > p.stock) {
    return alert('इतना स्टॉक उपलब्ध नहीं है।');
  }

  if (next <= 0) {
    delete cart[id];
  } else {
    cart[id] = next;
  }

  renderCart();
}

// Cart Display
function renderCart() {
  const ids = Object.keys(cart);

  $('cartCount').textContent =
    ids.reduce((s, id) => s + cart[id], 0);

  $('cartItems').innerHTML = ids.length
    ? ids.map(id => {
        const p = products.find(x => x.id === id);
        if (!p) return '';

        return `
          <div class="cartrow">
            <span>${esc(p.name)} × ${cart[id]}</span>
            <span class="qty">
              <button onclick="qty('${id}',-1)">−</button>
              <button onclick="qty('${id}',1)">+</button>
            </span>
            <b>₹${p.price * cart[id]}</b>
          </div>
        `;
      }).join('')
    : 'अभी cart खाली है।';

  $('total').textContent = ids.reduce((s, id) => {
    const p = products.find(x => x.id === id);
    return s + (p ? p.price * cart[id] : 0);
  }, 0);
}

// Hide Product
async function removeP(id) {
  if (!isAdmin || !confirm('यह सामान सूची से हटाना है?')) return;

  const { error } = await db.from('products')
    .update({ is_active: false })
    .eq('id', id);

  if (error) {
    return alert('हटाया नहीं जा सका: ' + error.message);
  }

  delete cart[id];
  await loadProducts();
}

// Admin Panel Open/Close
$('adminToggle').onclick = () => {
  adminBox.classList.toggle('hidden');
};

$('search').oninput = render;

// Add New Product
$('addProduct').onclick = async () => {
  if (!isAdmin) {
    return alert('पहले Admin Login करें।');
  }

  const baseName = $('pName').value.trim();
  const pack = $('pPack').value.trim();
  const name = pack ? `${baseName} - ${pack}` : baseName;

  const price = Number($('pPrice').value);
  const cat = $('pCategory').value.trim();
  const stock = Number($('pStock').value);

  if (!baseName || !cat || $('pPrice').value === '' ||
      $('pStock').value === '' || price < 0 ||
      stock < 0 || !Number.isFinite(price) ||
      !Number.isInteger(stock)) {
    return alert('सही नाम, कीमत, Category और Stock भरें।');
  }

  const { error } = await db.from('products').insert({
    name,
    price,
    category: cat,
    stock,
    image_url: selectedImageUrl || null,
    is_active: true
  });

  if (error) {
    return alert('सामान सेव नहीं हुआ: ' + error.message);
  }

  ['pName', 'pPack', 'pPrice', 'pCategory', 'pStock'].forEach(id => {
    $(id).value = '';
  });

  selectedImageUrl = '';
  photoResults = [];
  $('photoChoices').innerHTML = '';
  $('selectedPhotoPreview').style.display = 'none';
  $('photoSearchMessage').textContent = '';

  await loadProducts();
  alert('सामान ऑनलाइन सेव हो गया।');
};

// Customer Order + WhatsApp
directButton.onclick = async () => {
  const ids = Object.keys(cart);

  if (!ids.length) {
    return alert('पहले Cart में सामान जोड़ें।');
  }

  const name = $('custName').value.trim();
  const phone = $('custPhone').value.trim();
  const address = $('custAddress').value.trim();

  if (!name || !phone || !address) {
    return alert('नाम, मोबाइल और पूरा पता भरें।');
  }

  if (!/^[6-9]\d{9}$/.test(phone)) {
    return alert('सही 10 अंकों का मोबाइल नंबर भरें।');
  }

  const items = ids.map(id => ({
    product_id: id,
    quantity: cart[id]
  }));

  const orderLines = ids.map(id => {
    const p = products.find(x => x.id === id);
    return `${p.name} x ${cart[id]} = ₹${p.price * cart[id]}`;
  }).join('\n');

  const orderTotal = ids.reduce((sum, id) => {
    const p = products.find(x => x.id === id);
    return sum + (p ? p.price * cart[id] : 0);
  }, 0);

  const whatsappTab = window.open('about:blank', '_blank');

  directButton.disabled = true;
  directButton.textContent = 'ऑर्डर भेजा जा रहा है...';

  const { data, error } = await db.rpc('place_order', {
    p_customer_name: name,
    p_phone: phone,
    p_address: address,
    p_items: items,
    p_latitude: customerLatitude,
    p_longitude: customerLongitude
  });

  directButton.disabled = false;
  directButton.textContent = 'Order करें';

  if (error) {
    if (whatsappTab) whatsappTab.close();
    alert('ऑर्डर नहीं हुआ: ' + error.message);
    await loadProducts();
    return;
  }

  let locationText = 'GPS Location नहीं दी गई।';

  if (customerLatitude !== null && customerLongitude !== null) {
    locationText =
      `ग्राहक की Current Location:\nhttps://www.google.com/maps?q=${customerLatitude},${customerLongitude}`;
  }

  const orderMessage = `🛒 नया ऑर्डर - Mahaveer General Store

Order ID: ${data}

ग्राहक का नाम: ${name}
मोबाइल नंबर: ${phone}
पूरा पता: ${address}

ऑर्डर का सामान:
${orderLines}

कुल बिल: ₹${orderTotal}

${locationText}

Payment: Cash on Delivery`;

  const whatsappURL =
    'https://wa.me/918239282634?text=' +
    encodeURIComponent(orderMessage);

  cart = {};
  customerLatitude = null;
  customerLongitude = null;

  renderCart();
  await loadProducts();

  $('custName').value = '';
  $('custPhone').value = '';
  $('custAddress').value = '';

  $('locationMessage').textContent = 'GPS Location वैकल्पिक है।';
  $('getLocation').textContent = '📍 मेरी Current Location चुनें';

  alert('Order Successfully Done! WhatsApp में Send दबाकर ऑर्डर भेजें।');

  if (whatsappTab) {
    whatsappTab.location.href = whatsappURL;
  } else {
    window.location.href = whatsappURL;
  }
};

// Format Delivery Time
function formatDelivery(value) {
  if (!value) return 'डिलीवरी समय अभी तय नहीं हुआ है।';

  const d = new Date(value);

  if (isNaN(d.getTime())) return value;

  return d.toLocaleString('hi-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

// Admin: Load Customer Orders
async function loadOrders() {
  if (!isAdmin) return;

  const box = $('adminOrders');
  box.textContent = 'ऑर्डर लोड हो रहे हैं...';

  const { data: orders, error } = await db
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    box.textContent = 'ऑर्डर लोड नहीं हुए: ' + error.message;
    return;
  }

  if (!orders || !orders.length) {
    box.textContent = 'अभी कोई ऑर्डर नहीं आया है।';
    return;
  }

  const ids = orders.map(o => o.id);

  const { data: allItems, error: itemError } = await db
    .from('order_items')
    .select('*')
    .in('order_id', ids);

  if (itemError) {
    box.textContent = 'Order Items नहीं मिले: ' + itemError.message;
    return;
  }

  adminOrdersCache = orders;
  adminItemsCache = allItems || [];

  box.innerHTML = orders.map(o => {
    const items = adminItemsCache.filter(i => i.order_id === o.id);

    const locationHTML =
      o.delivery_latitude != null && o.delivery_longitude != null
        ? `<a href="https://www.google.com/maps?q=${o.delivery_latitude},${o.delivery_longitude}" target="_blank" rel="noopener">📍 Google Maps में Location देखें</a>`
        : 'ग्राहक ने GPS Location नहीं भेजी।';

    return `
      <div class="adminrow"
        style="display:block;padding:12px;margin:10px 0">

        <b>Order ID:</b> ${esc(o.id)}<br>
        <b>ग्राहक:</b> ${esc(o.customer_name)}<br>
        <b>मोबाइल:</b> ${esc(o.phone)}<br>
        <b>पता:</b> ${esc(o.address)}<br>

        <b>Current Location:</b><br>
        ${locationHTML}<br><br>

        <b>सामान:</b>
        <ul>
          ${items.map(i => `
            <li>
              ${esc(i.product_name)} × ${i.quantity}
              = ₹${i.unit_price * i.quantity}
            <
