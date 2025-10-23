/**
 * admin.js
 * - Auth guard & admin UI initialization
 * - CRUD for menuItems (with visible flag)
 * - Logo upload to Cloudinary and save to Firestore 'branding/main'
 * - QR generation + download (uses APP_CONFIG.menuURL by default)
 *
 * IMPORTANT:
 * - Ensure APP_CONFIG.cloudinary exists with cloudName and unsignedUploadPreset
 * - Ensure Firestore rules allow writes only for authenticated users
 */

function requireAuthAndInitAdmin() {
  if (!window.auth) {
    console.warn('Auth not initialized.');
    window.location.href = 'login.html';
    return;
  }

  auth.onAuthStateChanged(user => {
    if (!user) {
      window.location.href = 'login.html';
    } else {
      initAdminUI();
    }
  });
}

function initAdminUI() {
  setupFormHandlers();
  setupLogoHandlers();
  setupQRHandlers();
  loadBrandingForAdmin();
  loadItemsList(); // listens for changes
}

/* ---------------- form handlers ---------------- */
function setupFormHandlers() {
  const form = document.getElementById('item-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await saveItemHandler();
  });

  document.getElementById('resetBtn').addEventListener('click', (e) => {
    resetForm();
  });
}

function resetForm() {
  document.getElementById('item-id').value = '';
  document.getElementById('item-form').reset();
  document.getElementById('form-msg').textContent = '';
  document.getElementById('saveBtn').textContent = 'Save Item';
  document.getElementById('visible-checkbox').checked = true;
}

async function saveItemHandler() {
  const id = document.getElementById('item-id').value.trim();
  const name = document.getElementById('name').value.trim();
  const category = document.getElementById('category').value.trim();
  const description = document.getElementById('description').value.trim();

  const priceFull = Number(document.getElementById('price-full').value || 0);
  const priceHalf = Number(document.getElementById('price-half').value || 0);
  const pricePortion = Number(document.getElementById('price-portion').value || 0);

  const servesFull = document.getElementById('serves-full').value.trim();
  const servesHalf = document.getElementById('serves-half').value.trim();
  const servesPortion = document.getElementById('serves-portion').value.trim();

  const fileInput = document.getElementById('image-file');
  const file = fileInput.files && fileInput.files[0];

  const visible = !!document.getElementById('visible-checkbox').checked;

  if (!name || !category) {
    showFormMsg('Name and Category are required.', true);
    return;
  }

  showFormMsg('Saving...');

  try {
    let imageURL = null;
    if (file) {
      imageURL = await uploadImageToCloudinary(file);
    }

    const payload = {
      name,
      category,
      description,
      price: {
        full: priceFull || null,
        half: priceHalf || null,
        portion: pricePortion || null
      },
      serves: {
        full: servesFull || '',
        half: servesHalf || '',
        portion: servesPortion || ''
      },
      visible: visible,
      imageURL: imageURL || null,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    if (id) {
      await db.collection('menuItems').doc(id).update(payload);
      showFormMsg('Item updated successfully.');
    } else {
      payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection('menuItems').add(payload);
      showFormMsg('Item added successfully.');
    }
    resetForm();
  } catch (err) {
    console.error(err);
    showFormMsg('Error saving item: ' + (err.message || err), true);
  }
}

function showFormMsg(msg, isError = false) {
  const p = document.getElementById('form-msg');
  p.textContent = msg;
  p.style.color = isError ? '#c23' : 'inherit';
}

/* --------------- items list & actions --------------- */
function loadItemsList() {
  const container = document.getElementById('items-container');
  container.innerHTML = '<p class="small">Loading items...</p>';

  db.collection('menuItems').orderBy('category').onSnapshot(snapshot => {
    container.innerHTML = '';
    if (snapshot.empty) {
      container.innerHTML = '<p class="small">No items yet. Add one using the form above.</p>';
      return;
    }

    snapshot.forEach(doc => {
      const data = { id: doc.id, ...doc.data() };
      renderAdminItem(container, data);
    });
  }, err => {
    container.innerHTML = `<p class="small">Error loading items: ${err.message}</p>`;
  });
}

function renderAdminItem(container, data) {
  const card = document.createElement('div');
  card.className = 'item-card card';

  const img = document.createElement('img');
  img.src = data.imageURL || 'assets/placeholder.png';
  img.alt = data.name || 'Dish image';

  const info = document.createElement('div');
  info.style.flex = '1';
  info.innerHTML = `<strong>${escapeHtml(data.name)}</strong>
                    <div class="small">${escapeHtml(data.category || '')}</div>
                    <div class="small">${escapeHtml(data.description || '')}</div>`;

  const statusWrap = document.createElement('div');
  statusWrap.style.display = 'flex';
  statusWrap.style.flexDirection = 'column';
  statusWrap.style.gap = '8px';
  statusWrap.style.marginLeft = '8px';
  statusWrap.style.alignItems = 'flex-end';

  // visibility toggle
  const visBtn = document.createElement('button');
  visBtn.className = 'btn-outline';
  visBtn.textContent = data.visible === false ? 'Show' : 'Hide';
  visBtn.addEventListener('click', async () => {
    try {
      await db.collection('menuItems').doc(data.id).update({ visible: !(data.visible === true) });
      // local update to flip state for UI (optimistic)
      data.visible = !(data.visible === true);
    } catch (err) {
      alert('Failed to update visibility: ' + err.message);
    }
  });

  // edit button
  const editBtn = document.createElement('button');
  editBtn.className = 'btn-outline';
  editBtn.textContent = 'Edit';
  editBtn.addEventListener('click', () => populateFormForEdit(data));

  // delete button
  const delBtn = document.createElement('button');
  delBtn.className = 'btn-outline';
  delBtn.textContent = 'Delete';
  delBtn.addEventListener('click', async () => {
    if (!confirm(`Delete "${data.name}"? This cannot be undone.`)) return;
    try {
      await db.collection('menuItems').doc(data.id).delete();
    } catch (err) {
      alert('Delete failed: ' + err.message);
    }
  });

  // hidden badge
  const badge = document.createElement('div');
  if (data.visible === false) {
    badge.className = 'badge-hidden';
    badge.textContent = 'Hidden';
  }

  const actions = document.createElement('div');
  actions.className = 'item-actions';
  actions.appendChild(editBtn);
  actions.appendChild(delBtn);

  statusWrap.appendChild(badge);
  statusWrap.appendChild(visBtn);
  statusWrap.appendChild(actions);

  card.appendChild(img);
  card.appendChild(info);
  card.appendChild(statusWrap);

  container.appendChild(card);
}

function populateFormForEdit(data) {
  document.getElementById('item-id').value = data.id;
  document.getElementById('name').value = data.name || '';
  document.getElementById('category').value = data.category || '';
  document.getElementById('description').value = data.description || '';
  document.getElementById('price-full').value = (data.price && data.price.full) || '';
  document.getElementById('price-half').value = (data.price && data.price.half) || '';
  document.getElementById('price-portion').value = (data.price && data.price.portion) || '';
  document.getElementById('serves-full').value = (data.serves && data.serves.full) || '';
  document.getElementById('serves-half').value = (data.serves && data.serves.half) || '';
  document.getElementById('serves-portion').value = (data.serves && data.serves.portion) || '';
  document.getElementById('visible-checkbox').checked = (data.visible !== false);
  showFormMsg('Editing item. Choose a new image to replace existing one (optional).');
  document.getElementById('saveBtn').textContent = 'Update Item';
}

/* ------------- Cloudinary upload -------------- */
async function uploadImageToCloudinary(file) {
  if (!window.APP_CONFIG || !window.APP_CONFIG.cloudinary) {
    throw new Error('Cloudinary config not set in js/config.js');
  }
  const cloudName = window.APP_CONFIG.cloudinary.cloudName;
  const uploadPreset = window.APP_CONFIG.cloudinary.unsignedUploadPreset;

  if (!cloudName || !uploadPreset) {
    throw new Error('Cloudinary cloudName or unsignedUploadPreset missing in config.js');
  }

  const url = `https://api.cloudinary.com/v1_1/${cloudName}/upload`;
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);

  const resp = await fetch(url, {
    method: 'POST',
    body: formData
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error('Cloudinary upload failed: ' + txt);
  }

  const data = await resp.json();
  return data.secure_url || data.url;
}

/* --------------- logo upload --------------- */
function setupLogoHandlers() {
  document.getElementById('upload-logo-btn').addEventListener('click', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('logo-file');
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      setLogoMsg('Choose a file first', true);
      return;
    }
    setLogoMsg('Uploading...');
    try {
      const url = await uploadImageToCloudinary(file);
      // save to Firestore branding doc
      await db.collection('branding').doc('main').set({ logoURL: url }, { merge: true });
      document.getElementById('logo-preview').src = url;
      document.getElementById('admin-logo').src = url;
      setLogoMsg('Logo updated');
    } catch (err) {
      console.error(err);
      setLogoMsg('Upload failed: ' + (err.message || err), true);
    }
  });
}

function setLogoMsg(msg, isError = false) {
  const el = document.getElementById('logo-msg');
  el.textContent = msg;
  el.style.color = isError ? '#c23' : 'inherit';
}

async function loadBrandingForAdmin() {
  if (!window.db) return;
  try {
    const snap = await db.collection('branding').doc('main').get();
    if (snap.exists) {
      const data = snap.data();
      if (data && data.logoURL) {
        document.getElementById('logo-preview').src = data.logoURL;
        document.getElementById('admin-logo').src = data.logoURL;
      }
    }
  } catch (err) {
    console.warn('Could not load branding for admin:', err);
  }
}

/* --------------- QR generation --------------- */
function setupQRHandlers() {
  const defaultURL = (window.APP_CONFIG && window.APP_CONFIG.menuURL) ? window.APP_CONFIG.menuURL : '';
  const urlInput = document.getElementById('menu-url');
  if (defaultURL && urlInput.value.trim() === '') urlInput.value = defaultURL;
  if (defaultURL && urlInput.value.trim() !== defaultURL) {
    // keep whatever admin typed, but OK
  }

  const qr = new QRious({
    element: document.getElementById('qr-canvas'),
    size: 160,
    value: urlInput.value
  });

  document.getElementById('generate-qr').addEventListener('click', () => {
    const val = urlInput.value.trim();
    if (!val) return alert('Enter menu URL to generate QR');
    qr.value = val;
  });

  document.getElementById('download-qr').addEventListener('click', () => {
    const canvas = document.getElementById('qr-canvas');
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'jackson-junction-menu-qr.png';
    a.click();
  });
}

/* --------------- utilities --------------- */
function escapeHtml(s){
  if(!s) return '';
  return s.replace(/[&<>"'`=\/]/g, function (c) {return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','/':'&#x2F;','=':'&#x3D;','`':'&#96;'}[c];});
}
