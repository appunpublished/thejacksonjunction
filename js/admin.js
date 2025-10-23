/**
 * admin.js
 * - Ensures only authenticated users can manage items
 * - Hooks up add/edit/delete operations
 * - Uploads images to Cloudinary unsigned preset (client-side)
 *
 * IMPORTANT:
 * - Ensure APP_CONFIG.cloudinary has cloudName and unsignedUploadPreset
 * - Ensure Firestore rules require authentication for writes:
 *   match /menuItems/{item} { allow read: if true; allow write: if request.auth != null; }
 */

function requireAuthAndInitAdmin() {
  if (!window.auth) {
    console.warn('Auth not initialized.');
    window.location.href = 'login.html';
    return;
  }

  // redirect to login if not signed in
  auth.onAuthStateChanged(user => {
    if (!user) {
      window.location.href = 'login.html';
    } else {
      // user signed in, init admin UI
      initAdminUI();
    }
  });
}

function initAdminUI() {
  setupFormHandlers();
  loadItemsList();
}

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
      imageURL: imageURL || null,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    if (id) {
      // update existing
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
    showFormMsg('Error saving item: ' + err.message, true);
  }
}

function showFormMsg(msg, isError = false) {
  const p = document.getElementById('form-msg');
  p.textContent = msg;
  p.style.color = isError ? '#c23' : 'inherit';
}

/* Load list of items for admin */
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

      const actions = document.createElement('div');
      actions.className = 'item-actions';

      const editBtn = document.createElement('button');
      editBtn.className = 'btn-outline';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => populateFormForEdit(data));

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-outline';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Delete "${data.name}"? This cannot be undone.`)) return;
        try {
          await db.collection('menuItems').doc(data.id).delete();
          // optionally remove image from Cloudinary via server-side or unsigned delete not available
        } catch (err) {
          alert('Delete failed: ' + err.message);
        }
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      card.appendChild(img);
      card.appendChild(info);
      card.appendChild(actions);

      container.appendChild(card);
    });
  });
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
  // image file input can't be prefilled; show note
  showFormMsg('Editing item. Choose a new image to replace existing one (optional).');
  document.getElementById('saveBtn').textContent = 'Update Item';
}

/* Cloudinary unsigned upload (client-side)
 * Requires:
 *  - APP_CONFIG.cloudinary.cloudName
 *  - APP_CONFIG.cloudinary.unsignedUploadPreset
 */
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

// utils
function escapeHtml(s){
  if(!s) return '';
  return s.replace(/[&<>"'`=\/]/g, function (c) {return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','/':'&#x2F;','=':'&#x3D;','`':'&#96;'}[c];});
}
