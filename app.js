
const WA = '918239282634';

const SUPABASE_URL = 'https://yyobxkybuswhqhlogbzf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_e0KJZl06OCJbK2SVAWqXFg_4vRBkmVW';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);

let products = [];
let cart = {};
let category = 'सभी';
let isAdmin = false;

const adminBox = $('admin');
const adminFields = adminBox.querySelector('.fields');
const adminList = $('adminProducts');
const resetButton = $('resetDemo');

resetButton.style.display = 'none';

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

function message(text) {
  $('loginMessage').textContent = text;
}

async function checkAdmin() {
  const { data: { user } } = await db.auth.getUser();

  if (!user) {
    isAdmin = false;
    adminFields.style.display = 'none';
    adminList.style.display = 'none';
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
    message('इस अकाउंट को Admin अनुमति नहीं मिली है।');
    return;
  }

  isAdmin = true;
  adminFields.style.display = 'flex';
  adminList.style.display = 'block';
  $('adminLogout').style.display = 'block';
  $('adminLogin').style.display = 'none';
  message('Admin Login सफल हुआ।');
  await loadProducts();
}

$('adminLogin').onclick = async () => {
  const email = $('adminEmail').value.trim();
  const password = $('adminPassword').value;

  if (!email || !password) return message('Email और Password भरें।');

  message('Login हो रहा है...');

  const { error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) return message('Login नहीं हुआ: ' + error.message);

  await checkAdmin();
};

$('adminLogout').onclick = async () => {
  await db.auth.signOut();
  isAdmin = false;
  adminFields.style.display = 'none';
  adminList.style.display = 'none';
  $('adminLogout').style.display = 'none';
  $('adminLogin').style.display = 'block';
  message('Logout हो गया।');
};

async function loadProducts() {
  let query = db.from('products').select('*');

  if (!isAdmin) query = query.eq('is_active', true);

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

function render() {
  const cats = ['सभी', ...new Set(products.map(p => p.category))];

  $('categories').innerHTML = cats.map(c =>
    `<button class="cat ${category === c ? 'active' : ''}" data-c="${c}">${c}</button>`
  ).join('');

  document.querySelectorAll('.cat').forEach(b => {
    b.onclick = () => {
      category = b.dataset.c;
      render();
    };
  });

  const q = $('search').value.toLowerCase();

  const shown = products.filter(p =>
    (category === 'सभी' || p.category === category) &&
    p.name.toLowerCase().includes(q)
  );

  $('products').innerHTML = shown.map(p => `
    <article class="product">
      <div class="emoji">🛍️</div>
      <h3>${p.name}</h3>
      <div class="muted">${p.category} · स्टॉक ${p.stock}</div>
      <div class="price">₹${p.price}</div>
      <button onclick="add('${p.id}')" ${p.stock <= 0 ? 'disabled' : ''}>
        Cart में जोड़ें
      </button>
    </article>
  `).join('') || 'अभी सामान उपलब्ध नहीं है।';

  renderCart();

  if (isAdmin) {
    adminList.innerHTML = products.map(p => `
      <div class="adminrow">
        <span>${p.name}<br><small>₹${p.price} · स्टॉक ${p.stock}</small></span>
        <button class="secondary" onclick="removeP('${p.id}')">हटाएँ</button>
      </div>
    `).join('');
  }
}

function add(id) {
  const p = products.find(x => x.id === id);

  if (!p || (cart[id] || 0) >= p.stock) {
    return alert('इतना सामान उपलब्ध नहीं है।');
  }

  cart[id] = (cart[id] || 0) + 1;
  renderCart();
}

function qty(id, d) {
  cart[id] = (cart[id] || 0) + d;
  if (cart[id] <= 0) delete cart[id];
  renderCart();
}

function renderCart() {
  const ids = Object.keys(cart);

  $('cartCount').textContent = ids.reduce((s, id) => s + cart[id], 0);

  $('cartItems').innerHTML = ids.length
    ? ids.map(id => {
        const p = products.find(x => x.id === id);
        if (!p) return '';

        return `
          <div class="cartrow">
            <span>${p.name} × ${cart[id]}</span>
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

async function removeP(id) {
  if (!isAdmin || !confirm('यह सामान हटाना है?')) return;

  const { error } = await db.from('products').delete().eq('id', id);

  if (error) return alert('हटाया नहीं जा सका: ' + error.message);

  delete cart[id];
  await loadProducts();
}

$('adminToggle').onclick = () => {
  adminBox.classList.toggle('hidden');
};

$('search').oninput = render;

$('addProduct').onclick = async () => {
  if (!isAdmin) return alert('पहले Admin Login करें।');

  const name = $('pName').value.trim();
  const price = Number($('pPrice').value);
  const cat = $('pCategory').value.trim();
  const stock = Number($('pStock').value);

  if (!name || !cat || $('pPrice').value === '' ||
      $('pStock').value === '' || price < 0 || stock < 0) {
    return alert('नाम, कीमत, Category और Stock भरें।');
  }

  const { error } = await db.from('products').insert({
    name,
    price,
    category: cat,
    stock,
    is_active: true
  });

  if (error) return alert('सामान सेव नहीं हुआ: ' + error.message);

  ['pName', 'pPrice', 'pCategory', 'pStock'].forEach(id => {
    $(id).value = '';
  });

  await loadProducts();
  alert('सामान ऑनलाइन सेव हो गया।');
};

$('whatsappOrder').onclick = () => {
  const ids = Object.keys(cart);

  if (!ids.length) return alert('पहले Cart में सामान जोड़ें।');

  const name = $('custName').value.trim();
  const phone = $('custPhone').value.trim();
  const addr = $('custAddress').value.trim();

  if (!name || !phone || !addr) {
    return alert('नाम, मोबाइल और पता भरें।');
  }

  const lines = ids.map(id => {
    const p = products.find(x => x.id === id);
    return `${p.name} x ${cart[id]} = ₹${p.price * cart[id]}`;
  }).join('\n');

  const total = $('total').textContent;

  const msg = `Namaste Mahaveer General Store
Order:
${lines}
कुल: ₹${total}
नाम: ${name}
मोबाइल: ${phone}
पता: ${addr}`;

  location.href = `https://wa.me/${WA}?text=${encodeURIComponent(msg)}`;
};

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

(async () => {
  await checkAdmin();
  await loadProducts();
})();
