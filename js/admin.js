// Creative Line Travels — Admin Panel logic
import {
  db, auth, collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  setDoc, query, where, orderBy, onSnapshot, serverTimestamp,
  signInWithEmailAndPassword, signOut, onAuthStateChanged
} from "./firebase-init.js";

const $ = (id) => document.getElementById(id);

/* ---------------- Toast ---------------- */
let toastTimer;
function toast(msg, isError = false) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.toggle('error', isError);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

/* ---------------- Auth ---------------- */
$('login-btn').addEventListener('click', async () => {
  const email = $('login-email').value.trim();
  const password = $('login-password').value;
  $('login-error').textContent = '';
  if (!email || !password) { $('login-error').textContent = 'Enter your email and password.'; return; }
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    $('login-error').textContent = 'Sign-in failed. Check your email/password, or confirm this user exists in Firebase Authentication.';
  }
});

$('login-password').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('login-btn').click(); });

$('logout-btn').addEventListener('click', () => signOut(auth));

onAuthStateChanged(auth, (user) => {
  if (user) {
    $('login-wrap').style.display = 'none';
    $('admin-shell').classList.add('active');
    initAllPanels();
  } else {
    $('login-wrap').style.display = 'flex';
    $('admin-shell').classList.remove('active');
  }
});

/* ---------------- Sidebar nav ---------------- */
document.querySelectorAll('.admin-nav-btn[data-panel]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.admin-nav-btn[data-panel]').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    $(`panel-${btn.dataset.panel}`).classList.add('active');
  });
});

let panelsInitialized = false;
function initAllPanels() {
  if (panelsInitialized) return;
  panelsInitialized = true;
  initOffers();
  initTestimonials();
  initPopup();
  initVideo();
  initDashboard();
}

/* ============================================================
   SPECIAL OFFERS
   ============================================================ */
let editingOfferId = null;

function initOffers() {
  const form = $('offer-form');
  const list = $('offers-list');

  onSnapshot(query(collection(db, 'offers'), orderBy('order', 'asc')), (snap) => {
    if (snap.empty) { list.innerHTML = '<p class="admin-empty">No offers yet — add your first one above.</p>'; return; }
    list.innerHTML = '';
    snap.forEach(d => {
      const o = d.data();
      const row = document.createElement('div');
      row.className = 'admin-list-item';
      row.innerHTML = `
        <img src="${o.imageUrl || ''}" onerror="this.style.visibility='hidden'" alt="">
        <div class="info"><h4>${escapeHtml(o.title || 'Untitled')} ${o.discount ? `— ${escapeHtml(o.discount)}` : ''}</h4><p>${escapeHtml(o.description || '')}</p></div>
        <span class="badge ${o.active ? '' : 'inactive'}">${o.active ? 'Active' : 'Hidden'}</span>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" data-edit="${d.id}"><i class="fas fa-pen"></i></button>
          <button class="btn btn-danger btn-sm" data-delete="${d.id}"><i class="fas fa-trash"></i></button>
        </div>`;
      list.appendChild(row);
      row.querySelector('[data-edit]').addEventListener('click', () => editOffer(d.id, o));
      row.querySelector('[data-delete]').addEventListener('click', () => deleteOffer(d.id));
    });
  }, (err) => { list.innerHTML = '<p class="admin-empty">Could not load offers. Check your Firebase setup.</p>'; console.error(err); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      title: $('offer-title').value.trim(),
      discount: $('offer-discount').value.trim(),
      description: $('offer-description').value.trim(),
      price: $('offer-price').value.trim(),
      oldPrice: $('offer-oldprice').value.trim(),
      imageUrl: $('offer-image').value.trim(),
      ctaLink: $('offer-link').value.trim(),
      order: Number($('offer-order').value) || 1,
      active: $('offer-active').checked,
      updatedAt: serverTimestamp()
    };
    try {
      if (editingOfferId) {
        await updateDoc(doc(db, 'offers', editingOfferId), data);
        toast('Offer updated.');
      } else {
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, 'offers'), data);
        toast('Offer added.');
      }
      resetOfferForm();
    } catch (err) {
      toast('Could not save offer: ' + err.message, true);
    }
  });

  $('offer-cancel-btn').addEventListener('click', resetOfferForm);
}

function editOffer(id, o) {
  editingOfferId = id;
  $('offer-title').value = o.title || '';
  $('offer-discount').value = o.discount || '';
  $('offer-description').value = o.description || '';
  $('offer-price').value = o.price || '';
  $('offer-oldprice').value = o.oldPrice || '';
  $('offer-image').value = o.imageUrl || '';
  $('offer-link').value = o.ctaLink || '';
  $('offer-order').value = o.order || 1;
  $('offer-active').checked = !!o.active;
  $('offer-submit-btn').innerHTML = '<i class="fas fa-save"></i> Save Changes';
  $('offer-cancel-btn').style.display = 'inline-flex';
  document.querySelector('[data-panel="offers"]').click();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetOfferForm() {
  editingOfferId = null;
  $('offer-form').reset();
  $('offer-active').checked = true;
  $('offer-submit-btn').innerHTML = '<i class="fas fa-plus"></i> Add Offer';
  $('offer-cancel-btn').style.display = 'none';
}

async function deleteOffer(id) {
  if (!confirm('Delete this offer permanently?')) return;
  try { await deleteDoc(doc(db, 'offers', id)); toast('Offer deleted.'); }
  catch (err) { toast('Could not delete: ' + err.message, true); }
}

/* ============================================================
   TESTIMONIALS
   ============================================================ */
let editingTestimonialId = null;

function initTestimonials() {
  const form = $('testimonial-form');
  const list = $('testimonials-list');

  onSnapshot(query(collection(db, 'testimonials'), orderBy('order', 'asc')), (snap) => {
    if (snap.empty) { list.innerHTML = '<p class="admin-empty">No testimonials yet — add your first one above.</p>'; return; }
    list.innerHTML = '';
    snap.forEach(d => {
      const t = d.data();
      const row = document.createElement('div');
      row.className = 'admin-list-item';
      row.innerHTML = `
        <img src="${t.imageUrl || ''}" onerror="this.style.visibility='hidden'" alt="">
        <div class="info"><h4>${escapeHtml(t.name || 'Unnamed')} <small style="color:#94a3b8;">(${escapeHtml(t.page || 'home')})</small></h4><p>${escapeHtml(t.quote || '')}</p></div>
        <span class="badge ${t.active ? '' : 'inactive'}">${t.active ? 'Active' : 'Hidden'}</span>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" data-edit="${d.id}"><i class="fas fa-pen"></i></button>
          <button class="btn btn-danger btn-sm" data-delete="${d.id}"><i class="fas fa-trash"></i></button>
        </div>`;
      list.appendChild(row);
      row.querySelector('[data-edit]').addEventListener('click', () => editTestimonial(d.id, t));
      row.querySelector('[data-delete]').addEventListener('click', () => deleteTestimonial(d.id));
    });
  }, (err) => { list.innerHTML = '<p class="admin-empty">Could not load testimonials. Check your Firebase setup.</p>'; console.error(err); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      name: $('t-name').value.trim(),
      package: $('t-package').value.trim(),
      quote: $('t-quote').value.trim(),
      imageUrl: $('t-image').value.trim(),
      rating: Number($('t-rating').value) || 5,
      page: $('t-page').value,
      order: Number($('t-order').value) || 1,
      active: $('t-active').checked,
      updatedAt: serverTimestamp()
    };
    try {
      if (editingTestimonialId) {
        await updateDoc(doc(db, 'testimonials', editingTestimonialId), data);
        toast('Testimonial updated.');
      } else {
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, 'testimonials'), data);
        toast('Testimonial added.');
      }
      resetTestimonialForm();
    } catch (err) {
      toast('Could not save testimonial: ' + err.message, true);
    }
  });

  $('t-cancel-btn').addEventListener('click', resetTestimonialForm);
}

function editTestimonial(id, t) {
  editingTestimonialId = id;
  $('t-name').value = t.name || '';
  $('t-package').value = t.package || '';
  $('t-quote').value = t.quote || '';
  $('t-image').value = t.imageUrl || '';
  $('t-rating').value = t.rating || 5;
  $('t-page').value = t.page || 'home';
  $('t-order').value = t.order || 1;
  $('t-active').checked = !!t.active;
  $('t-submit-btn').innerHTML = '<i class="fas fa-save"></i> Save Changes';
  $('t-cancel-btn').style.display = 'inline-flex';
  document.querySelector('[data-panel="testimonials"]').click();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetTestimonialForm() {
  editingTestimonialId = null;
  $('testimonial-form').reset();
  $('t-active').checked = true;
  $('t-rating').value = 5;
  $('t-submit-btn').innerHTML = '<i class="fas fa-plus"></i> Add Testimonial';
  $('t-cancel-btn').style.display = 'none';
}

async function deleteTestimonial(id) {
  if (!confirm('Delete this testimonial permanently?')) return;
  try { await deleteDoc(doc(db, 'testimonials', id)); toast('Testimonial deleted.'); }
  catch (err) { toast('Could not delete: ' + err.message, true); }
}

/* ============================================================
   POPUP BANNER SETTINGS
   ============================================================ */
function initPopup() {
  const form = $('popup-form');
  getDoc(doc(db, 'settings', 'popupBanner')).then(snap => {
    if (!snap.exists()) return;
    const p = snap.data();
    $('p-enabled').checked = !!p.enabled;
    $('p-once').checked = p.showOncePerSession !== false;
    $('p-title').value = p.title || '';
    $('p-message').value = p.message || '';
    $('p-image').value = p.imageUrl || '';
    $('p-cta-text').value = p.ctaText || '';
    $('p-cta-link').value = p.ctaLink || '';
  }).catch(err => console.warn(err));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'popupBanner'), {
        enabled: $('p-enabled').checked,
        showOncePerSession: $('p-once').checked,
        title: $('p-title').value.trim(),
        message: $('p-message').value.trim(),
        imageUrl: $('p-image').value.trim(),
        ctaText: $('p-cta-text').value.trim(),
        ctaLink: $('p-cta-link').value.trim(),
        updatedAt: serverTimestamp()
      }, { merge: true });
      toast('Popup banner settings saved.');
    } catch (err) {
      toast('Could not save: ' + err.message, true);
    }
  });
}

/* ============================================================
   VIDEO BACKGROUND SETTINGS
   ============================================================ */
function initVideo() {
  const form = $('video-form');
  getDoc(doc(db, 'settings', 'videoBackground')).then(snap => {
    if (!snap.exists()) return;
    const v = snap.data();
    $('v-home').value = v.homeUrl || '';
    $('v-about').value = v.aboutUrl || '';
    $('v-poster').value = v.posterUrl || '';
  }).catch(err => console.warn(err));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'videoBackground'), {
        homeUrl: $('v-home').value.trim(),
        aboutUrl: $('v-about').value.trim(),
        posterUrl: $('v-poster').value.trim(),
        updatedAt: serverTimestamp()
      }, { merge: true });
      toast('Video settings saved.');
    } catch (err) {
      toast('Could not save: ' + err.message, true);
    }
  });
}

/* ============================================================
   DASHBOARD / ANALYTICS
   ============================================================ */
async function initDashboard() {
  try {
    const [offersSnap, testimonialsSnap, popupSnap, analyticsSnap] = await Promise.all([
      getDocs(query(collection(db, 'offers'), where('active', '==', true))),
      getDocs(query(collection(db, 'testimonials'), where('active', '==', true))),
      getDoc(doc(db, 'settings', 'popupBanner')),
      getDocs(collection(db, 'analytics'))
    ]);

    $('stat-offers').textContent = offersSnap.size;
    $('stat-testimonials').textContent = testimonialsSnap.size;
    $('stat-popup').textContent = popupSnap.exists() && popupSnap.data().enabled ? 'ON' : 'OFF';

    let total = 0;
    const pages = [];
    analyticsSnap.forEach(d => {
      const v = d.data().views || 0;
      total += v;
      pages.push({ page: d.id, views: v });
    });
    $('stat-total').textContent = total.toLocaleString();

    pages.sort((a, b) => b.views - a.views);
    const maxViews = pages.length ? pages[0].views : 1;
    const chart = $('views-chart');
    if (!pages.length) {
      chart.innerHTML = '<p class="admin-empty">No page views recorded yet. Views appear here automatically once your site is live.</p>';
    } else {
      chart.innerHTML = pages.map(p => `
        <div class="bar-row">
          <div class="bar-label">${escapeHtml(p.page)}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, (p.views / maxViews) * 100)}%"></div></div>
          <div class="bar-count">${p.views}</div>
        </div>`).join('');
    }
  } catch (err) {
    $('views-chart').innerHTML = '<p class="admin-empty">Could not load analytics.</p>';
    console.error(err);
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
