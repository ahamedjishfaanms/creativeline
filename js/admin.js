// Creative Line Travels — Admin Panel logic
import {
  db, auth, collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  setDoc, query, where, orderBy, onSnapshot, serverTimestamp,
  signInWithEmailAndPassword, signOut, onAuthStateChanged
} from "./firebase-init.js";

const $ = (id) => document.getElementById(id);

/* ---------------- Roles ---------------- */
// Which sidebar panels each role is allowed to see/use.
const ROLE_PANELS = {
  leadAdmin: ['dashboard', 'offers', 'testimonials', 'popup', 'video', 'enquiries', 'staff'],
  admin: ['offers', 'testimonials', 'popup'],
  webmaster: ['offers', 'testimonials', 'popup', 'video'],
  accounts: ['dashboard'],
  ticketing: ['enquiries']
};
const ROLE_LABELS = {
  leadAdmin: 'Lead Admin',
  admin: 'Admin',
  webmaster: 'Webmaster',
  accounts: 'Accounts',
  ticketing: 'Ticketing Staff'
};
let currentRole = null;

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

onAuthStateChanged(auth, async (user) => {
  if (user) {
    try {
      const staffSnap = await getDoc(doc(db, 'staff', user.uid));
      if (!staffSnap.exists() || !ROLE_PANELS[staffSnap.data().role]) {
        $('login-error').textContent = 'Your account is signed in but has no assigned role yet. Ask a Lead Admin to add you in Staff Management.';
        await signOut(auth);
        return;
      }
      const staff = staffSnap.data();
      currentRole = staff.role;
      applyRolePermissions(currentRole, staff.name || user.email);
      $('login-wrap').style.display = 'none';
      $('admin-shell').classList.add('active');
      initAllPanels();
    } catch (err) {
      console.error(err);
      $('login-error').textContent = 'Could not verify your account role. Please try again.';
      await signOut(auth);
    }
  } else {
    currentRole = null;
    $('login-wrap').style.display = 'flex';
    $('admin-shell').classList.remove('active');
  }
});

/* Shows/hides sidebar buttons and panels based on the signed-in role, and
   lands the user on the first panel their role can actually see. */
function applyRolePermissions(role, name) {
  const allowed = ROLE_PANELS[role] || [];
  let firstVisible = null;
  document.querySelectorAll('.admin-nav-btn[data-panel]').forEach(btn => {
    const canSee = allowed.includes(btn.dataset.panel);
    btn.style.display = canSee ? '' : 'none';
    btn.classList.remove('active');
    if (canSee && !firstVisible) firstVisible = btn.dataset.panel;
  });
  document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
  if (firstVisible) {
    document.querySelector(`.admin-nav-btn[data-panel="${firstVisible}"]`)?.classList.add('active');
    $(`panel-${firstVisible}`)?.classList.add('active');
  }
  const pill = $('role-pill');
  if (pill) {
    pill.textContent = `${name} · ${ROLE_LABELS[role] || role}`;
    pill.style.display = 'block';
  }
}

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
  const allowed = ROLE_PANELS[currentRole] || [];
  if (allowed.includes('offers')) initOffers();
  if (allowed.includes('testimonials')) initTestimonials();
  if (allowed.includes('popup')) initPopup();
  if (allowed.includes('video')) initVideo();
  if (allowed.includes('dashboard')) initDashboard();
  if (allowed.includes('enquiries')) initEnquiries();
  if (allowed.includes('staff')) initStaff();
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

/* ============================================================
   ENQUIRIES (Ticketing Staff, Lead Admin)
   ============================================================ */
function initEnquiries() {
  const list = $('enquiries-list');

  onSnapshot(query(collection(db, 'enquiries'), orderBy('createdAt', 'desc')), (snap) => {
    if (snap.empty) { list.innerHTML = '<p class="admin-empty">No enquiries yet — they\'ll appear here automatically when a visitor uses the Quick Enquiry or Contact form.</p>'; return; }
    list.innerHTML = '';
    snap.forEach(d => {
      const q = d.data();
      const when = q.createdAt?.toDate ? q.createdAt.toDate().toLocaleString() : '';
      const isHandled = q.status === 'handled';
      const row = document.createElement('div');
      row.className = 'admin-list-item';
      row.innerHTML = `
        <div class="icon-box"><i class="fas ${q.type === 'contact' ? 'fa-envelope' : 'fa-plane-departure'}"></i></div>
        <div class="info">
          <h4>${escapeHtml((q.type || 'enquiry').toUpperCase())} <small style="color:#94a3b8; font-weight:400;">${escapeHtml(when)}</small></h4>
          <p style="white-space:pre-wrap; overflow:visible; text-overflow:clip;">${escapeHtml(q.message || '')}</p>
        </div>
        <span class="badge ${isHandled ? 'inactive' : ''}">${isHandled ? 'Handled' : 'New'}</span>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" data-toggle="${d.id}"><i class="fas fa-check"></i></button>
          <button class="btn btn-danger btn-sm" data-delete="${d.id}"><i class="fas fa-trash"></i></button>
        </div>`;
      list.appendChild(row);
      row.querySelector('[data-toggle]').addEventListener('click', () => toggleEnquiryStatus(d.id, q.status));
      row.querySelector('[data-delete]').addEventListener('click', () => deleteEnquiry(d.id));
    });
  }, (err) => { list.innerHTML = '<p class="admin-empty">Could not load enquiries. Check your Firebase setup.</p>'; console.error(err); });
}

async function toggleEnquiryStatus(id, currentStatus) {
  try { await updateDoc(doc(db, 'enquiries', id), { status: currentStatus === 'handled' ? 'new' : 'handled' }); }
  catch (err) { toast('Could not update: ' + err.message, true); }
}

async function deleteEnquiry(id) {
  if (!confirm('Delete this enquiry permanently?')) return;
  try { await deleteDoc(doc(db, 'enquiries', id)); toast('Enquiry deleted.'); }
  catch (err) { toast('Could not delete: ' + err.message, true); }
}

/* ============================================================
   STAFF MANAGEMENT (Lead Admin only)
   ============================================================ */
function initStaff() {
  const form = $('staff-form');
  const list = $('staff-list');

  onSnapshot(collection(db, 'staff'), (snap) => {
    if (snap.empty) { list.innerHTML = '<p class="admin-empty">No staff records yet — add your first one above.</p>'; return; }
    list.innerHTML = '';
    snap.forEach(d => {
      const s = d.data();
      const row = document.createElement('div');
      row.className = 'admin-list-item';
      row.innerHTML = `
        <div class="icon-box"><i class="fas fa-user"></i></div>
        <div class="info"><h4>${escapeHtml(s.name || 'Unnamed')} <small style="color:#94a3b8;">(${escapeHtml(s.email || '')})</small></h4><p>UID: ${escapeHtml(d.id)}</p></div>
        <span class="badge role-badge">${escapeHtml(ROLE_LABELS[s.role] || s.role || '')}</span>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" data-edit="${d.id}"><i class="fas fa-pen"></i></button>
          <button class="btn btn-danger btn-sm" data-delete="${d.id}"><i class="fas fa-trash"></i></button>
        </div>`;
      list.appendChild(row);
      row.querySelector('[data-edit]').addEventListener('click', () => editStaff(d.id, s));
      row.querySelector('[data-delete]').addEventListener('click', () => deleteStaff(d.id, s.name));
    });
  }, (err) => { list.innerHTML = '<p class="admin-empty">Could not load staff. Check your Firebase setup.</p>'; console.error(err); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const uid = $('s-uid').value.trim();
    if (!uid) { toast('Paste the Firebase User UID first.', true); return; }
    const data = {
      name: $('s-name').value.trim(),
      email: $('s-email').value.trim(),
      role: $('s-role').value,
      updatedAt: serverTimestamp()
    };
    try {
      await setDoc(doc(db, 'staff', uid), data, { merge: true });
      toast('Staff record saved.');
      resetStaffForm();
    } catch (err) {
      toast('Could not save staff record: ' + err.message, true);
    }
  });

  $('staff-cancel-btn').addEventListener('click', resetStaffForm);
}

function editStaff(uid, s) {
  $('s-uid').value = uid;
  $('s-uid').disabled = true;
  $('s-name').value = s.name || '';
  $('s-email').value = s.email || '';
  $('s-role').value = s.role || 'admin';
  $('staff-submit-btn').innerHTML = '<i class="fas fa-save"></i> Save Changes';
  $('staff-cancel-btn').style.display = 'inline-flex';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetStaffForm() {
  $('staff-form').reset();
  $('s-uid').disabled = false;
  $('staff-submit-btn').innerHTML = '<i class="fas fa-plus"></i> Save Staff Record';
  $('staff-cancel-btn').style.display = 'none';
}

async function deleteStaff(uid, name) {
  if (!confirm(`Remove ${name || 'this staff member'}'s access? This only removes their role record here — if they're leaving for good, also delete their login in Firebase Console → Authentication.`)) return;
  try { await deleteDoc(doc(db, 'staff', uid)); toast('Staff record removed.'); }
  catch (err) { toast('Could not remove: ' + err.message, true); }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
