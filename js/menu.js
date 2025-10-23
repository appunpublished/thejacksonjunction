/**
 * menu.js
 * Loads items from Firestore collection 'menuItems' and renders grouped by category.
 *
 * Each document expected structure:
 * {
 *  name: string,
 *  category: string,
 *  description: string,
 *  price: { full: number, half: number, portion: number },
 *  serves: { full: string, half: string, portion: string },
 *  imageURL: string,
 *  createdAt: timestamp
 * }
 */

function initMenu() {
  if (!window.db) {
    console.warn('Firestore (db) not initialized. Menu cannot load until firebase-init.js runs and config is set.');
    document.getElementById('empty-note').classList.remove('hidden');
    return;
  }

  const menuContainer = document.getElementById('menu-container');
  const emptyNote = document.getElementById('empty-note');

  // Listen for live updates
  db.collection('menuItems')
    .orderBy('category')
    .onSnapshot(snapshot => {
      menuContainer.innerHTML = '';
      if (snapshot.empty) {
        emptyNote.classList.remove('hidden');
        return;
      }
      emptyNote.classList.add('hidden');

      // Group by category
      const grouped = {};
      snapshot.forEach(doc => {
        const data = { id: doc.id, ...doc.data() };
        const cat = data.category || 'Uncategorized';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(data);
      });

      // Render each category section
      Object.keys(grouped).forEach(category => {
        const catHeader = document.createElement('div');
        catHeader.className = 'card';
        catHeader.style.marginBottom = '8px';
        catHeader.innerHTML = `<h3>${escapeHtml(category)}</h3>`;
        menuContainer.appendChild(catHeader);

        grouped[category].forEach(item => {
          const card = document.createElement('div');
          card.className = 'menu-card card';

          const imgSrc = item.imageURL || 'assets/placeholder.png';
          const img = document.createElement('img');
          img.src = imgSrc;
          img.alt = item.name || 'Dish image';

          const md = document.createElement('div');
          md.className = 'meta';

          const title = document.createElement('h4');
          title.textContent = item.name || 'Untitled';

          const desc = document.createElement('p');
          desc.className = 'desc';
          desc.textContent = item.description || '';

          const priceRow = document.createElement('div');
          priceRow.className = 'price-row';

          ['full','half','portion'].forEach(sizeKey => {
            const priceVal = item.price && item.price[sizeKey];
            if (priceVal || priceVal === 0) {
              const pill = document.createElement('div');
              pill.className = 'price-pill';
              pill.textContent = `${capFirst(sizeKey)}: ₹${priceVal}`;
              priceRow.appendChild(pill);
            }
          });

          const serves = document.createElement('p');
          serves.className = 'serves small';
          const sFull = (item.serves && item.serves.full) ? `Full: ${item.serves.full}` : '';
          const sHalf = (item.serves && item.serves.half) ? `Half: ${item.serves.half}` : '';
          const sPortion = (item.serves && item.serves.portion) ? `Portion: ${item.serves.portion}` : '';
          serves.textContent = [sFull, sHalf, sPortion].filter(Boolean).join(' | ');

          md.appendChild(title);
          if (desc.textContent) md.appendChild(desc);
          md.appendChild(priceRow);
          if (serves.textContent) md.appendChild(serves);

          card.appendChild(img);
          card.appendChild(md);
          menuContainer.appendChild(card);
        });
      });

    }, err => {
      console.error('Error loading menu:', err);
      emptyNote.textContent = 'Unable to load menu — check console for details.';
      emptyNote.classList.remove('hidden');
    });
}

// helper
function capFirst(s){ return s ? s.charAt(0).toUpperCase()+s.slice(1) : s; }
function escapeHtml(s){
  if(!s) return '';
  return s.replace(/[&<>"'`=\/]/g, function (c) {return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','/':'&#x2F;','=':'&#x3D;','`':'&#96;'}[c];});
}
