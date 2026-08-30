// Creative Line Travels — Admin Panel logic
import {
  db, auth, collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  setDoc, query, where, orderBy, limit, onSnapshot, serverTimestamp,
  arrayUnion, arrayRemove,
  signInWithEmailAndPassword, signOut, onAuthStateChanged
} from "./firebase-init.js";

const $ = (id) => document.getElementById(id);
let currentUser = null;

/* ---------------- Roles ---------------- */
// Which sidebar panels each role is allowed to see/use.
// "messages" and "profile" are available to every role — they're personal/
// team-communication tools, not content permissions.
const ROLE_PANELS = {
  leadAdmin: ['dashboard', 'offers', 'testimonials', 'popup', 'video', 'enquiries', 'staff', 'messages', 'profile'],
  admin: ['offers', 'testimonials', 'popup', 'messages', 'profile'],
  webmaster: ['dashboard', 'offers', 'testimonials', 'popup', 'video', 'messages', 'profile'],
  accounts: ['dashboard', 'messages', 'profile'],
  ticketing: ['dashboard', 'enquiries', 'messages', 'profile']
};
const ROLE_LABELS = {
  leadAdmin: 'Lead Admin',
  admin: 'Admin',
  webmaster: 'Webmaster',
  accounts: 'Accounts',
  ticketing: 'Ticketing Staff'
};
// Roles that may be picked as the "attended by / follow-up person" on an
// enquiry. Webmaster is deliberately excluded, per how the team is set up.
const ASSIGNABLE_ROLES = ['leadAdmin', 'admin', 'accounts', 'ticketing'];
// Roles that may add/remove staff from a group's membership.
const GROUP_MANAGER_ROLES = ['leadAdmin', 'admin'];
// A staff member can now hold more than one role at once — their access is
// the UNION of every role they've been given. currentRoles is always an
// array (even for a single-role account).
let currentRoles = [];

// Reads a staff record's roles, supporting both the current multi-role
// array field and older single-role records saved before this feature
// existed (staff.role) — so nothing needs to be re-entered in Firestore
// for accounts that already existed.
function getStaffRoles(s) {
  if (!s) return [];
  if (Array.isArray(s.roles) && s.roles.length) return s.roles;
  if (s.role) return [s.role];
  return [];
}
// Union of every panel any of the given roles can see.
function getAllowedPanels(roles) {
  const allowed = new Set();
  roles.forEach(r => (ROLE_PANELS[r] || []).forEach(p => allowed.add(p)));
  return allowed;
}
function roleLabels(roles) {
  return roles.map(r => ROLE_LABELS[r] || r).join(', ') || 'No role';
}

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

$('logout-btn').addEventListener('click', async () => {
  await setOnlineStatus(false);
  signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  if (user) {
    try {
      const staffSnap = await getDoc(doc(db, 'staff', user.uid));
      const staff = staffSnap.exists() ? staffSnap.data() : null;
      const roles = getStaffRoles(staff).filter(r => ROLE_PANELS[r]);
      if (!staffSnap.exists() || !roles.length) {
        $('login-error').textContent = 'Your account is signed in but has no assigned role yet. Ask a Lead Admin to add you in Staff Management.';
        await signOut(auth);
        return;
      }
      currentUser = user;
      currentRoles = roles;
      applyRolePermissions(currentRoles, staff.name || user.email);
      $('login-wrap').style.display = 'none';
      $('admin-shell').classList.add('active');
      startStaffDirectorySubscription();
      initAllPanels();
      startPresenceHeartbeat();
    } catch (err) {
      console.error(err);
      $('login-error').textContent = 'Could not verify your account role. Please try again.';
      await signOut(auth);
    }
  } else {
    currentUser = null;
    currentRoles = [];
    stopPresenceHeartbeat();
    stopStaffDirectorySubscription();
    $('login-wrap').style.display = 'flex';
    $('admin-shell').classList.remove('active');
  }
});

/* ---------------- Presence (online / offline) ---------------- */
// Firestore has no built-in "disconnect" detection (that needs Realtime
// Database, a separate product), so this uses a simple heartbeat instead:
// while admin.html is open and signed in, we touch our own staff record
// every 30s. Anyone viewing the staff/messages list treats "online" as
// online === true AND lastActiveAt within the last 90 seconds — so even a
// crashed tab (no chance to mark itself offline) goes stale and shows
// offline within about a minute and a half.
let presenceTimer = null;
async function setOnlineStatus(isOnline) {
  if (!currentUser) return;
  try {
    await updateDoc(doc(db, 'staff', currentUser.uid), { online: isOnline, lastActiveAt: serverTimestamp() });
  } catch (err) { /* never block the UI on a presence write failing */ }
}
function startPresenceHeartbeat() {
  setOnlineStatus(true);
  presenceTimer = setInterval(() => setOnlineStatus(true), 30000);
  window.addEventListener('beforeunload', () => setOnlineStatus(false));
}
function stopPresenceHeartbeat() {
  if (presenceTimer) clearInterval(presenceTimer);
  presenceTimer = null;
}
function isStaffOnline(s) {
  if (!s || !s.online) return false;
  const t = s.lastActiveAt?.toDate ? s.lastActiveAt.toDate().getTime() : 0;
  return (Date.now() - t) < 90000;
}
function presenceDot(s) {
  return `<span class="presence-dot ${isStaffOnline(s) ? 'online' : 'offline'}" title="${isStaffOnline(s) ? 'Online' : 'Offline'}"></span>`;
}

/* ---------------- IMAGE UPLOAD (ImgBB) ---------------- */
// Uploads a file to ImgBB and returns its direct image URL. Used by the
// "Upload" button next to every image-URL field in this panel (Offers,
// Testimonials, Popup Banner, Profile Photo) so a staff member never has
// to host an image somewhere else and paste a link by hand.
async function uploadToImgbb(file) {
  const key = window.CLT_IMGBB_API_KEY;
  if (!key) throw new Error("Image upload isn't set up — add CLT_IMGBB_API_KEY in js/firebase-config.js.");
  const formData = new FormData();
  formData.append('image', file);
  const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(key)}`, { method: 'POST', body: formData });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || !json.success) {
    throw new Error(json?.error?.message || `Upload failed (${res.status}).`);
  }
  return json.data.url;
}

// Wires a file input + button so choosing an image and clicking Upload
// fills in the paired URL text field automatically.
function wireImageUpload(fileInputId, urlInputId, buttonId) {
  const fileInput = $(fileInputId);
  const urlInput = $(urlInputId);
  const btn = $(buttonId);
  if (!fileInput || !urlInput || !btn) return;
  btn.addEventListener('click', async () => {
    const file = fileInput.files?.[0];
    if (!file) { toast('Choose an image file first.', true); return; }
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading…';
    try {
      urlInput.value = await uploadToImgbb(file);
      toast('Image uploaded — link filled in below.');
      fileInput.value = '';
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });
}

function wireAllImageUploads() {
  wireImageUpload('offer-image-file', 'offer-image', 'offer-image-upload-btn');
  wireImageUpload('t-image-file', 't-image', 't-image-upload-btn');
  wireImageUpload('p-image-file', 'p-image', 'p-image-upload-btn');
  wireImageUpload('profile-photo-file', 'profile-photo', 'profile-photo-upload-btn');
}
wireAllImageUploads();

/* ============================================================
   MESSAGES (Direct + 5 fixed groups)
   ============================================================ */
const FIXED_GROUPS = [
  { id: 'main-office', name: 'Main Office' },
  { id: 'al-hayer', name: 'Al Hayer Branch' },
  { id: 'al-khirayr', name: 'Al Khirayr Branch' },
  { id: 'shareekath', name: 'Shareekath Branch' },
  { id: 'social-media', name: 'Social Media Update' }
];
let staffDirectory = {};   // uid -> {uid, name, email, role, phone, photoUrl, online, lastActiveAt}
let groupsDirectory = {};  // groupId -> {id, name, members: [uid,...]}
let activeThread = null;   // {type:'group', id} or {type:'dm', id: convoId, otherUid}
let unsubscribeThreadMessages = null;
let staffDirectoryReady = false;
let unsubscribeStaffDirectory = null;
const staffDirectoryListeners = [];

// Shared, panel-agnostic live copy of the staff directory — Messages,
// Enquiries (assignee picker), and Staff Management (presence dots) all
// read from this instead of each running their own separate query.
// Only started AFTER sign-in (called from onAuthStateChanged): a Firestore
// realtime listener that gets a permission-denied error (as this would,
// pre-login) does not recover on its own once auth state changes later —
// it has to be started fresh.
function startStaffDirectorySubscription() {
  if (unsubscribeStaffDirectory) return;
  unsubscribeStaffDirectory = onSnapshot(collection(db, 'staff'), (snap) => {
    staffDirectory = {};
    snap.forEach(d => { staffDirectory[d.id] = { uid: d.id, ...d.data() }; });
    staffDirectoryReady = true;
    staffDirectoryListeners.forEach(fn => fn(staffDirectory));
  }, (err) => console.warn('Could not load staff directory:', err));
}
function stopStaffDirectorySubscription() {
  if (unsubscribeStaffDirectory) unsubscribeStaffDirectory();
  unsubscribeStaffDirectory = null;
  staffDirectoryReady = false;
  staffDirectory = {};
}
function subscribeStaffDirectory(onChange) {
  staffDirectoryListeners.push(onChange);
  if (staffDirectoryReady) onChange(staffDirectory);
}

function initMessages() {
  ensureFixedGroupsExist();
  onSnapshot(collection(db, 'groups'), (snap) => {
    groupsDirectory = {};
    snap.forEach(d => { groupsDirectory[d.id] = { id: d.id, ...d.data() }; });
    renderGroupsList();
    if (activeThread?.type === 'group') renderGroupManageUI();
  }, (err) => console.error('Could not load groups:', err));

  subscribeStaffDirectory(() => { renderStaffContactList(); renderGroupManageUI(); });

  $('message-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('message-input');
    const text = input.value.trim();
    if (!text || !activeThread) return;
    input.value = '';
    const payload = {
      text,
      senderUid: currentUser.uid,
      senderName: staffDirectory[currentUser.uid]?.name || currentUser.email,
      createdAt: serverTimestamp()
    };
    try {
      const path = activeThread.type === 'group'
        ? collection(db, 'groups', activeThread.id, 'messages')
        : collection(db, 'directMessages', activeThread.id, 'messages');
      await addDoc(path, payload);
    } catch (err) {
      toast('Could not send: ' + err.message, true);
    }
  });
}

async function ensureFixedGroupsExist() {
  // Only Admin/Lead Admin can create groups per the security rules — for
  // everyone else this silently does nothing, which is fine, since one of
  // those two roles will have visited this panel already in practice.
  if (!currentRoles.some(r => GROUP_MANAGER_ROLES.includes(r))) return;
  for (const g of FIXED_GROUPS) {
    try {
      const snap = await getDoc(doc(db, 'groups', g.id));
      if (!snap.exists()) await setDoc(doc(db, 'groups', g.id), { name: g.name, members: [] });
    } catch (err) { /* ignore — non-critical bootstrap */ }
  }
}

function renderGroupsList() {
  const list = $('groups-list');
  if (!list) return;
  const groups = FIXED_GROUPS.map(g => groupsDirectory[g.id] || { id: g.id, name: g.name, members: [] });
  list.innerHTML = groups.map(g => {
    const isMine = (g.members || []).includes(currentUser?.uid);
    const active = activeThread?.type === 'group' && activeThread.id === g.id;
    return `<div class="contact-row ${active ? 'active' : ''}" data-group="${g.id}">
      <i class="fas fa-users"></i> <span>${escapeHtml(g.name)}</span>
      ${isMine ? '' : '<small class="not-member">not a member</small>'}
    </div>`;
  }).join('');
  list.querySelectorAll('[data-group]').forEach(row => row.addEventListener('click', () => openGroupThread(row.dataset.group)));
}

function renderStaffContactList() {
  const list = $('staff-contact-list');
  if (!list || !currentUser) return;
  const others = Object.values(staffDirectory).filter(s => s.uid !== currentUser.uid);
  if (!others.length) { list.innerHTML = '<p class="admin-empty">No other staff yet.</p>'; return; }
  list.innerHTML = others.map(s => {
    const convoId = dmConvoId(currentUser.uid, s.uid);
    const active = activeThread?.type === 'dm' && activeThread.id === convoId;
    return `<div class="contact-row ${active ? 'active' : ''}" data-dm="${s.uid}">
      ${presenceDot(s)}<span>${escapeHtml(s.name || s.email || 'Staff')}</span> <small style="color:#94a3b8;">(${escapeHtml(roleLabels(getStaffRoles(s)))})</small>
    </div>`;
  }).join('');
  list.querySelectorAll('[data-dm]').forEach(row => row.addEventListener('click', () => openDmThread(row.dataset.dm)));
}

function dmConvoId(uidA, uidB) { return [uidA, uidB].sort().join('_'); }

function openGroupThread(groupId) {
  const g = groupsDirectory[groupId] || FIXED_GROUPS.find(x => x.id === groupId);
  activeThread = { type: 'group', id: groupId };
  $('thread-header').textContent = g.name;
  renderGroupsList();
  renderStaffContactList();
  renderGroupManageUI();
  subscribeThreadMessages();
  $('message-form').style.display = 'flex';
}

async function openDmThread(otherUid) {
  const convoId = dmConvoId(currentUser.uid, otherUid);
  activeThread = { type: 'dm', id: convoId, otherUid };
  const other = staffDirectory[otherUid];
  $('thread-header').textContent = other?.name || other?.email || 'Direct Message';
  $('thread-manage').style.display = 'none';
  renderGroupsList();
  renderStaffContactList();
  // Ensure the conversation doc exists with both participants first — the
  // security rules for the messages subcollection check this parent doc.
  try {
    await setDoc(doc(db, 'directMessages', convoId), {
      participants: [currentUser.uid, otherUid],
      updatedAt: serverTimestamp()
    }, { merge: true });
  } catch (err) { console.error(err); }
  subscribeThreadMessages();
  $('message-form').style.display = 'flex';
}

function subscribeThreadMessages() {
  if (unsubscribeThreadMessages) unsubscribeThreadMessages();
  const body = $('thread-body');
  body.innerHTML = '<p class="admin-empty">Loading…</p>';
  const path = activeThread.type === 'group'
    ? collection(db, 'groups', activeThread.id, 'messages')
    : collection(db, 'directMessages', activeThread.id, 'messages');
  unsubscribeThreadMessages = onSnapshot(query(path, orderBy('createdAt', 'asc'), limit(200)), (snap) => {
    if (snap.empty) { body.innerHTML = '<p class="admin-empty">No messages yet — say hello!</p>'; return; }
    body.innerHTML = '';
    snap.forEach(d => {
      const m = d.data();
      const mine = m.senderUid === currentUser.uid;
      const when = m.createdAt?.toDate ? m.createdAt.toDate().toLocaleString() : 'sending…';
      const bubble = document.createElement('div');
      bubble.className = `message-bubble ${mine ? 'mine' : ''}`;
      bubble.innerHTML = `
        ${activeThread.type === 'group' && !mine ? `<div class="message-sender">${escapeHtml(m.senderName || '')}</div>` : ''}
        <div class="message-text">${escapeHtml(m.text || '')}</div>
        <div class="message-time">${escapeHtml(when)}</div>`;
      body.appendChild(bubble);
    });
    body.scrollTop = body.scrollHeight;
  }, (err) => { body.innerHTML = '<p class="admin-empty">Could not load messages. You may not be a member of this group yet.</p>'; console.error(err); });
}

function renderGroupManageUI() {
  const manageBox = $('thread-manage');
  if (!manageBox) return;
  if (!activeThread || activeThread.type !== 'group' || !currentRoles.some(r => GROUP_MANAGER_ROLES.includes(r))) {
    manageBox.style.display = 'none';
    return;
  }
  const g = groupsDirectory[activeThread.id] || { members: [] };
  const members = g.members || [];
  manageBox.style.display = 'block';
  manageBox.innerHTML = `<details><summary>Manage members (${members.length})</summary>
    <div class="member-toggle-list">
      ${Object.values(staffDirectory).map(s => `
        <label class="member-toggle"><input type="checkbox" data-member="${s.uid}" ${members.includes(s.uid) ? 'checked' : ''}> ${escapeHtml(s.name || s.email)} <small>(${escapeHtml(roleLabels(getStaffRoles(s)))})</small></label>
      `).join('')}
    </div></details>`;
  manageBox.querySelectorAll('[data-member]').forEach(cb => {
    cb.addEventListener('change', async () => {
      const uid = cb.dataset.member;
      try {
        await updateDoc(doc(db, 'groups', activeThread.id), { members: cb.checked ? arrayUnion(uid) : arrayRemove(uid) });
      } catch (err) {
        toast('Could not update group: ' + err.message, true);
        cb.checked = !cb.checked;
      }
    });
  });
}

/* ============================================================
   MY PROFILE
   ============================================================ */
function initProfile() {
  const form = $('profile-form');
  getDoc(doc(db, 'staff', currentUser.uid)).then(snap => {
    if (!snap.exists()) return;
    const s = snap.data();
    $('profile-photo').value = s.photoUrl || '';
    $('profile-name').value = s.name || '';
    $('profile-phone').value = s.phone || '';
    $('profile-role').value = roleLabels(getStaffRoles(s));
  }).catch(err => console.warn(err));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await updateDoc(doc(db, 'staff', currentUser.uid), {
        name: $('profile-name').value.trim(),
        phone: $('profile-phone').value.trim(),
        photoUrl: $('profile-photo').value.trim(),
        updatedAt: serverTimestamp()
      });
      toast('Profile saved.');
      const pill = $('role-pill');
      if (pill) pill.textContent = `${$('profile-name').value.trim()} · ${roleLabels(currentRoles)}`;
    } catch (err) {
      toast('Could not save profile: ' + err.message, true);
    }
  });
}

/* Shows/hides sidebar buttons and panels based on the UNION of every role
   the signed-in staff member holds, and lands them on the first panel they
   can actually see. */
function applyRolePermissions(roles, name) {
  const allowed = getAllowedPanels(roles);
  let firstVisible = null;
  document.querySelectorAll('.admin-nav-btn[data-panel]').forEach(btn => {
    const canSee = allowed.has(btn.dataset.panel);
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
    pill.textContent = `${name} · ${roleLabels(roles)}`;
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
  const allowed = getAllowedPanels(currentRoles);
  if (allowed.has('offers')) initOffers();
  if (allowed.has('testimonials')) initTestimonials();
  if (allowed.has('popup')) initPopup();
  if (allowed.has('video')) initVideo();
  if (allowed.has('dashboard')) initDashboard();
  if (allowed.has('enquiries')) initEnquiries();
  if (allowed.has('staff')) initStaff();
  if (allowed.has('messages')) initMessages();
  if (allowed.has('profile')) initProfile();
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
const ENQUIRY_TYPE_LABELS = { visa: 'Visa', ticket: 'Ticket', tour: 'Tour Package', other: 'Other Service' };
const ENQUIRY_CHANNEL_LABELS = { referral: 'Referral', whatsapp: 'WhatsApp', phone: 'Phone Call', walkin: 'Walk-in', social: 'Social Media', website: 'Website', other: 'Other' };
let editingEnquiryId = null;
let latestEnquiries = []; // [{id, data}], kept fresh by the enquiries onSnapshot listener, re-filtered locally on search

function renderEnquiriesList() {
  const list = $('enquiries-list');
  if (!list) return;
  const term = ($('enquiry-search')?.value || '').trim();
  const statusFilter = $('enquiry-filter-status')?.value || '';
  const typeFilter = $('enquiry-filter-type')?.value || '';

  let filtered = latestEnquiries;
  if (statusFilter) filtered = filtered.filter(({ data }) => (data.status || 'new') === statusFilter);
  if (typeFilter === 'auto') filtered = filtered.filter(({ data }) => data.source !== 'manual');
  else if (typeFilter) filtered = filtered.filter(({ data }) => data.source === 'manual' && data.type === typeFilter);
  if (term) filtered = filtered.filter(({ data }) => enquiryMatchesSearch(data, term));

  if (!latestEnquiries.length) { list.innerHTML = '<p class="admin-empty">No enquiries yet. Add one above, or they\'ll appear automatically when a visitor uses the Quick Enquiry or Contact form.</p>'; return; }
  if (!filtered.length) { list.innerHTML = '<p class="admin-empty">No enquiries match your search/filters.</p>'; return; }
  list.innerHTML = '';
  filtered.forEach(({ id, data }) => {
    list.appendChild(data.source === 'manual' ? renderManualEnquiryRow(id, data) : renderAutoEnquiryRow(id, data));
  });
}

// Matches every typed word against the enquiry (so "john visa" finds John's
// visa enquiry regardless of field order), and separately compares phone
// numbers with formatting stripped out so "0557504798" still matches
// "+971 55 750 4798". Also searches inside the auto-logged website-form
// entries' nested detail fields (route, dates, destination, etc.), not
// just their headline message.
function enquiryMatchesSearch(q, term) {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const detailValues = q.details ? Object.values(q.details).filter(v => typeof v === 'string') : [];
  const haystack = [
    q.name, q.phone, q.email, ENQUIRY_TYPE_LABELS[q.type] || q.type, q.subTag, q.notes, q.message,
    ENQUIRY_CHANNEL_LABELS[q.channel] || q.channel, q.ticketFrom, q.ticketTo, q.tourPlace, q.serviceSector,
    q.assignedToName, q.status === 'handled' ? 'handled' : 'new', ...detailValues
  ].filter(Boolean).join(' ').toLowerCase();
  const haystackDigits = haystack.replace(/[^0-9]/g, '');

  return words.every(word => {
    if (haystack.includes(word)) return true;
    const wordDigits = word.replace(/[^0-9]/g, '');
    return wordDigits.length >= 4 && haystackDigits.includes(wordDigits);
  });
}

// The loop/refresh icon on each row — logs today's (or a chosen) date as
// the last follow-up without changing the New/Handled status.
async function logFollowUp(id, existingDate) {
  const today = new Date().toISOString().slice(0, 10);
  const input = prompt('Log a follow-up date (YYYY-MM-DD):', today);
  if (input === null) return; // cancelled
  const dateStr = input.trim() || today;
  try {
    await updateDoc(doc(db, 'enquiries', id), { lastFollowUpDate: dateStr });
    toast('Follow-up logged for ' + dateStr + '.');
  } catch (err) {
    toast('Could not log follow-up: ' + err.message, true);
  }
}

function initEnquiries() {
  const list = $('enquiries-list');
  const form = $('enquiry-form');

  // Populate the "Attended By / Follow-up Person" dropdown from the shared
  // staff directory, excluding Webmaster, per how the team is set up.
  subscribeStaffDirectory((staff) => {
    const select = $('e-assigned');
    if (!select) return;
    const current = select.value;
    const options = Object.values(staff).filter(s => !getStaffRoles(s).includes('webmaster'));
    select.innerHTML = '<option value="">— Select staff —</option>' +
      options.map(s => `<option value="${s.uid}">${escapeHtml(s.name || s.email)} (${escapeHtml(roleLabels(getStaffRoles(s)))})</option>`).join('');
    if (current) select.value = current;
  });

  // Show only the fields relevant to the selected enquiry type.
  $('e-type').addEventListener('change', () => updateEnquiryTypeFields());
  updateEnquiryTypeFields();

  if (!$('e-enquired-date').value) $('e-enquired-date').value = new Date().toISOString().slice(0, 10);

  onSnapshot(query(collection(db, 'enquiries'), orderBy('createdAt', 'desc')), (snap) => {
    latestEnquiries = [];
    snap.forEach(d => latestEnquiries.push({ id: d.id, data: d.data() }));
    renderEnquiriesList();
  }, (err) => { list.innerHTML = '<p class="admin-empty">Could not load enquiries. Check your Firebase setup.</p>'; console.error(err); });

  $('enquiry-search').addEventListener('input', () => renderEnquiriesList());
  $('enquiry-filter-status').addEventListener('change', () => renderEnquiriesList());
  $('enquiry-filter-type').addEventListener('change', () => renderEnquiriesList());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const type = $('e-type').value;
    const data = {
      source: 'manual',
      name: $('e-name').value.trim(),
      channel: $('e-channel').value,
      phone: $('e-phone').value.trim(),
      email: $('e-email').value.trim(),
      type,
      subTag: $('e-subtag').value.trim(),
      ticketFrom: type === 'ticket' ? $('e-ticket-from').value.trim() : '',
      ticketTo: type === 'ticket' ? $('e-ticket-to').value.trim() : '',
      ticketDate: type === 'ticket' ? $('e-ticket-date').value : '',
      tourPlace: type === 'tour' ? $('e-tour-place').value.trim() : '',
      serviceSector: type === 'other' ? $('e-service-sector').value.trim() : '',
      assignedTo: $('e-assigned').value,
      assignedToName: $('e-assigned').selectedOptions[0]?.text.replace(/\s*\(.+\)$/, '') || '',
      enquiredDate: $('e-enquired-date').value,
      lastFollowUpDate: $('e-followup-date').value,
      notes: $('e-notes').value.trim(),
      updatedAt: serverTimestamp()
    };
    try {
      if (editingEnquiryId) {
        await updateDoc(doc(db, 'enquiries', editingEnquiryId), data);
        toast('Enquiry updated.');
      } else {
        data.status = 'new';
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, 'enquiries'), data);
        toast('Enquiry added.');
      }
      resetEnquiryForm();
    } catch (err) {
      toast('Could not save enquiry: ' + err.message, true);
    }
  });

  $('e-cancel-btn').addEventListener('click', resetEnquiryForm);
}

function updateEnquiryTypeFields() {
  const type = $('e-type').value;
  document.querySelectorAll('.enquiry-type-fields').forEach(row => {
    row.style.display = row.dataset.for === type ? 'flex' : 'none';
  });
}

function renderManualEnquiryRow(id, q) {
  const isHandled = q.status === 'handled';
  const row = document.createElement('div');
  row.className = 'admin-list-item';
  const typeDetail = q.type === 'ticket' ? `${q.ticketFrom || '?'} → ${q.ticketTo || '?'}${q.ticketDate ? ` (${q.ticketDate})` : ''}`
    : q.type === 'tour' ? (q.tourPlace || '')
    : q.type === 'other' ? (q.serviceSector || '')
    : (q.subTag || '');
  row.innerHTML = `
    <div class="icon-box"><i class="fas fa-user-tie"></i></div>
    <div class="info">
      <h4>${escapeHtml(q.name || 'Customer')} <small style="color:#94a3b8; font-weight:400;">${escapeHtml(ENQUIRY_TYPE_LABELS[q.type] || q.type || '')}${typeDetail ? ' · ' + escapeHtml(typeDetail) : ''}</small></h4>
      <p style="white-space:normal; overflow:visible; text-overflow:clip;">
        ${q.phone ? `<i class="fas fa-phone" style="width:14px;"></i> ${escapeHtml(q.phone)} &nbsp; ` : ''}${q.email ? `<i class="fas fa-envelope" style="width:14px;"></i> ${escapeHtml(q.email)} &nbsp; ` : ''}
        via ${escapeHtml(ENQUIRY_CHANNEL_LABELS[q.channel] || q.channel || 'unknown')}
        · Attended by ${escapeHtml(q.assignedToName || 'unassigned')}
        · Enquired ${escapeHtml(q.enquiredDate || '—')} · Last follow-up ${escapeHtml(q.lastFollowUpDate || '—')}
        ${q.notes ? `<br>${escapeHtml(q.notes)}` : ''}
      </p>
    </div>
    <span class="badge ${isHandled ? 'inactive' : ''}">${isHandled ? 'Handled' : 'New'}</span>
    <div class="actions">
      <button class="btn btn-secondary btn-sm" data-edit="${id}" title="Edit"><i class="fas fa-pen"></i></button>
      <button class="btn btn-secondary btn-sm" data-followup="${id}" title="Log follow-up"><i class="fas fa-rotate"></i></button>
      <button class="btn btn-secondary btn-sm" data-toggle="${id}" title="Toggle handled"><i class="fas fa-check"></i></button>
      <button class="btn btn-danger btn-sm" data-delete="${id}" title="Delete"><i class="fas fa-trash"></i></button>
    </div>`;
  row.querySelector('[data-edit]').addEventListener('click', () => editEnquiry(id, q));
  row.querySelector('[data-followup]').addEventListener('click', () => logFollowUp(id, q.lastFollowUpDate));
  row.querySelector('[data-toggle]').addEventListener('click', () => toggleEnquiryStatus(id, q.status));
  row.querySelector('[data-delete]').addEventListener('click', () => deleteEnquiry(id));
  return row;
}

function renderAutoEnquiryRow(id, q) {
  const when = q.createdAt?.toDate ? q.createdAt.toDate().toLocaleString() : '';
  const isHandled = q.status === 'handled';
  const row = document.createElement('div');
  row.className = 'admin-list-item';
  row.innerHTML = `
    <div class="icon-box"><i class="fas ${q.type === 'contact' ? 'fa-envelope' : 'fa-plane-departure'}"></i></div>
    <div class="info">
      <h4>${escapeHtml((q.type || 'enquiry').toUpperCase())} <small style="color:#94a3b8; font-weight:400;">website form · ${escapeHtml(when)}${q.lastFollowUpDate ? ` · Last follow-up ${escapeHtml(q.lastFollowUpDate)}` : ''}</small></h4>
      <p style="white-space:pre-wrap; overflow:visible; text-overflow:clip;">${escapeHtml(q.message || '')}</p>
    </div>
    <span class="badge ${isHandled ? 'inactive' : ''}">${isHandled ? 'Handled' : 'New'}</span>
    <div class="actions">
      <button class="btn btn-secondary btn-sm" data-followup="${id}" title="Log follow-up"><i class="fas fa-rotate"></i></button>
      <button class="btn btn-secondary btn-sm" data-toggle="${id}" title="Toggle handled"><i class="fas fa-check"></i></button>
      <button class="btn btn-danger btn-sm" data-delete="${id}" title="Delete"><i class="fas fa-trash"></i></button>
    </div>`;
  row.querySelector('[data-followup]').addEventListener('click', () => logFollowUp(id, q.lastFollowUpDate));
  row.querySelector('[data-toggle]').addEventListener('click', () => toggleEnquiryStatus(id, q.status));
  row.querySelector('[data-delete]').addEventListener('click', () => deleteEnquiry(id));
  return row;
}

function editEnquiry(id, q) {
  editingEnquiryId = id;
  $('e-name').value = q.name || '';
  $('e-channel').value = q.channel || 'referral';
  $('e-phone').value = q.phone || '';
  $('e-email').value = q.email || '';
  $('e-type').value = q.type || 'visa';
  updateEnquiryTypeFields();
  $('e-subtag').value = q.subTag || '';
  $('e-ticket-from').value = q.ticketFrom || '';
  $('e-ticket-to').value = q.ticketTo || '';
  $('e-ticket-date').value = q.ticketDate || '';
  $('e-tour-place').value = q.tourPlace || '';
  $('e-service-sector').value = q.serviceSector || '';
  $('e-assigned').value = q.assignedTo || '';
  $('e-enquired-date').value = q.enquiredDate || '';
  $('e-followup-date').value = q.lastFollowUpDate || '';
  $('e-notes').value = q.notes || '';
  $('e-submit-btn').innerHTML = '<i class="fas fa-save"></i> Save Changes';
  $('e-cancel-btn').style.display = 'inline-flex';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetEnquiryForm() {
  editingEnquiryId = null;
  $('enquiry-form').reset();
  $('e-enquired-date').value = new Date().toISOString().slice(0, 10);
  updateEnquiryTypeFields();
  $('e-submit-btn').innerHTML = '<i class="fas fa-plus"></i> Add Enquiry';
  $('e-cancel-btn').style.display = 'none';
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
        <div class="icon-box">${s.photoUrl ? `<img src="${s.photoUrl}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px;">` : '<i class="fas fa-user"></i>'}</div>
        <div class="info"><h4>${presenceDot(s)}${escapeHtml(s.name || 'Unnamed')} <small style="color:#94a3b8;">(${escapeHtml(s.email || '')})</small></h4><p>UID: ${escapeHtml(d.id)}${s.phone ? ` · ${escapeHtml(s.phone)}` : ''}</p></div>
        <span class="badge role-badge">${escapeHtml(roleLabels(getStaffRoles(s)))}</span>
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
    const roles = Array.from(document.querySelectorAll('.s-role-check:checked')).map(cb => cb.value);
    if (!roles.length) { toast('Tick at least one role.', true); return; }
    const data = {
      name: $('s-name').value.trim(),
      email: $('s-email').value.trim(),
      roles,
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
  const roles = getStaffRoles(s).length ? getStaffRoles(s) : ['admin'];
  document.querySelectorAll('.s-role-check').forEach(cb => { cb.checked = roles.includes(cb.value); });
  $('staff-submit-btn').innerHTML = '<i class="fas fa-save"></i> Save Changes';
  $('staff-cancel-btn').style.display = 'inline-flex';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetStaffForm() {
  $('staff-form').reset();
  $('s-uid').disabled = false;
  document.querySelectorAll('.s-role-check').forEach(cb => { cb.checked = false; });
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
