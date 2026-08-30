// Creative Line Travels — DYNAMIC content (Firebase-powered)
// Loads Special Offers, Testimonials, Popup Banner, Video Background and
// lightweight analytics from Firestore. Loaded as a separate script from
// js/core.js on purpose: if Firebase/Cloudinary/Firestore is ever
// unreachable (network issue, ad blocker, outage), this file fails
// gracefully on its own and never breaks navigation, menus, or forms.

(async () => {
  let fb;
  try {
    fb = await import('./firebase-init.js');
  } catch (err) {
    console.warn('Dynamic content unavailable (Firebase failed to load):', err);
    // core.js already handles navigation/menus/forms — just tidy up any
    // sections that were left showing a "Loading…" placeholder so nothing
    // looks permanently stuck.
    const offersGrid = document.getElementById('offers-grid');
    if (offersGrid) offersGrid.innerHTML = '<p class="offers-empty">Special offers will appear here soon.</p>';
    return;
  }

  const {
    db, collection, doc, getDoc, getDocs, addDoc, query, where, orderBy,
    setDoc, increment, serverTimestamp
  } = fb;

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------------- ENQUIRY LOGGING ---------------- */
  // core.js dispatches this event immediately AFTER opening the WhatsApp
  // link, for both the Quick Enquiry ticket form and the Contact page form.
  // We log it here so Ticketing Staff have a record of it in the admin
  // panel. This never delays or blocks the WhatsApp deep link (which
  // already happened in core.js before this listener even runs), and if
  // Firebase is unreachable this whole file never loaded in the first
  // place — so the WhatsApp behaviour is completely unaffected either way.
  window.addEventListener('clt:enquiry', async (e) => {
    try {
      await addDoc(collection(db, 'enquiries'), {
        type: e.detail?.type || 'unknown',
        source: e.detail?.source || 'unknown',
        message: e.detail?.message || '',
        details: e.detail?.details || {},
        page: e.detail?.page || '',
        status: 'new',
        createdAt: serverTimestamp()
      });
    } catch (err) {
      console.warn('Could not log enquiry to the database (WhatsApp still opened fine):', err);
    }
  });

  /* ---------------- VIDEO BACKGROUND ---------------- */
  async function loadVideoBackground(sectionKey) {
    const videoEl = document.querySelector(`.header-video[data-section="${sectionKey}"]`);
    if (!videoEl) return;
    let url = window.CLT_DEFAULT_VIDEO_URL;
    let poster = window.CLT_DEFAULT_POSTER_URL;
    try {
      const snap = await getDoc(doc(db, 'settings', 'videoBackground'));
      if (snap.exists()) {
        const data = snap.data();
        url = data[`${sectionKey}Url`] || data.url || url;
        poster = data.posterUrl || poster;
      }
    } catch (err) {
      console.warn('Video settings unavailable, using default:', err);
    }
    const posterEl = videoEl.parentElement.querySelector('.header-poster');
    if (posterEl && poster) posterEl.src = poster;

    const startVideo = () => {
      if (!url) return;
      const source = document.createElement('source');
      source.src = url;
      source.type = 'video/mp4';
      videoEl.appendChild(source);
      videoEl.load();
      videoEl.play().catch(() => {});
    };
    if ('requestIdleCallback' in window) {
      requestIdleCallback(startVideo, { timeout: 2000 });
    } else {
      setTimeout(startVideo, 300);
    }
  }
  loadVideoBackground('home');
  loadVideoBackground('about');

  /* ---------------- SPECIAL OFFERS ---------------- */
  async function loadOffers() {
    const grid = document.getElementById('offers-grid');
    if (!grid) return;
    try {
      const q = query(collection(db, 'offers'), where('active', '==', true), orderBy('order', 'asc'));
      const snap = await getDocs(q);
      if (snap.empty) {
        grid.innerHTML = '<p class="offers-empty">New special offers are coming soon — check back shortly!</p>';
        return;
      }
      grid.innerHTML = '';
      snap.forEach(docSnap => {
        const o = docSnap.data();
        const card = document.createElement('div');
        card.className = 'offer-card';
        card.innerHTML = `
          <div class="offer-image">
            <img src="${o.imageUrl || 'MEDIA/about.jpg'}" alt="${escapeHtml(o.title || 'Special Offer')}" loading="lazy">
            ${o.discount ? `<span class="offer-tag">${escapeHtml(o.discount)}</span>` : ''}
          </div>
          <div class="offer-body">
            <h3>${escapeHtml(o.title || '')}</h3>
            <p>${escapeHtml(o.description || '')}</p>
            ${o.price ? `<div class="offer-price">${o.oldPrice ? `<span class="old-price">${escapeHtml(o.oldPrice)}</span>` : ''}${escapeHtml(o.price)}</div>` : ''}
            <a class="offer-cta" href="${o.ctaLink || ('https://wa.me/971557504798?text=' + encodeURIComponent('Hi, I\'m interested in the offer: ' + (o.title || '')))}" target="_blank" rel="noopener">Enquire Now</a>
          </div>`;
        grid.appendChild(card);
      });
    } catch (err) {
      console.warn('Could not load offers:', err);
      grid.innerHTML = '<p class="offers-empty">Special offers will appear here soon.</p>';
    }
  }
  loadOffers();

  /* ---------------- TESTIMONIALS ---------------- */
  async function loadTestimonials() {
    const tracks = document.querySelectorAll('.customer-track[data-page]');
    for (const track of tracks) {
      const pageKey = track.getAttribute('data-page');
      try {
        const q = query(
          collection(db, 'testimonials'),
          where('active', '==', true),
          where('page', 'in', [pageKey, 'both']),
          orderBy('order', 'asc')
        );
        const snap = await getDocs(q);
        if (snap.empty) continue; // keep the static fallback markup already in the HTML
        track.innerHTML = '';
        const items = [];
        snap.forEach(docSnap => items.push(docSnap.data()));
        [...items, ...items].forEach(t => {
          const item = document.createElement('div');
          item.className = 'customer-item';
          item.innerHTML = `
            <div class="customer-frame">
              <img src="${t.imageUrl || 'MEDIA/about.jpg'}" alt="${escapeHtml(t.name || 'Happy traveler')}" loading="lazy">
              ${t.package ? `<div class="package-badge">${escapeHtml(t.package)}</div>` : ''}
            </div>
            <div class="customer-quote">
              ${t.rating ? `<div class="rating">${'★'.repeat(Math.min(5, Math.round(t.rating)))}${'☆'.repeat(5 - Math.min(5, Math.round(t.rating)))}</div>` : ''}
              <p>"${escapeHtml(t.quote || '')}"</p>
              <div class="customer-name">- ${escapeHtml(t.name || 'Happy Traveler')}</div>
            </div>`;
          track.appendChild(item);
        });
      } catch (err) {
        console.warn('Could not load testimonials for', pageKey, err);
      }
    }
  }
  loadTestimonials();

  /* ---------------- POPUP BANNER ---------------- */
  async function loadPopupBanner() {
    const root = document.getElementById('popup-root');
    if (!root) return;
    try {
      const snap = await getDoc(doc(db, 'settings', 'popupBanner'));
      if (!snap.exists()) return;
      const p = snap.data();
      if (!p.enabled) return;
      if (p.showOncePerSession && sessionStorage.getItem('clt_popup_seen')) return;

      root.innerHTML = `
        <div class="popup-overlay" id="popup-overlay">
          <div class="popup-banner">
            <div class="popup-close" id="popup-close"><i class="fas fa-times"></i></div>
            ${p.imageUrl ? `<img src="${p.imageUrl}" alt="${escapeHtml(p.title || 'Special announcement')}">` : ''}
            <div class="popup-body">
              <h3>${escapeHtml(p.title || '')}</h3>
              <p>${escapeHtml(p.message || '')}</p>
              ${p.ctaLink ? `<a class="cta-button" href="${p.ctaLink}" target="_blank" rel="noopener">${escapeHtml(p.ctaText || 'Learn More')}</a>` : ''}
            </div>
          </div>
        </div>`;
      const overlay = document.getElementById('popup-overlay');
      const close = () => { overlay.classList.remove('active'); sessionStorage.setItem('clt_popup_seen', '1'); };
      document.getElementById('popup-close').addEventListener('click', close);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
      setTimeout(() => overlay.classList.add('active'), 800);
    } catch (err) {
      console.warn('Popup banner unavailable:', err);
    }
  }
  loadPopupBanner();

  /* ---------------- LIGHTWEIGHT PAGEVIEW ANALYTICS ---------------- */
  async function trackPageview() {
    const page = document.body.getAttribute('data-page') || location.pathname;
    try {
      await setDoc(doc(db, 'analytics', page), {
        views: increment(1),
        lastUpdated: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      // Fail silently — analytics should never break the site for visitors
    }
  }
  if ('requestIdleCallback' in window) {
    requestIdleCallback(trackPageview, { timeout: 3000 });
  } else {
    setTimeout(trackPageview, 500);
  }
})();
