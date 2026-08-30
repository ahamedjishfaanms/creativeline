// Creative Line Travels — site-wide behaviour + Firestore-driven dynamic content
import {
  db, collection, doc, getDoc, getDocs, query, where, orderBy,
  setDoc, increment, serverTimestamp
} from "./firebase-init.js";

/* ============================================================
   NAVBAR + MOBILE MENU (same behaviour as before, cleaned up)
   ============================================================ */
const navbar = document.querySelector('.navbar');
window.addEventListener('scroll', () => {
  if (!navbar) return;
  navbar.classList.toggle('scrolled', window.scrollY > 50);
}, { passive: true });

const hamburger = document.querySelector('.hamburger');
const mobileMenu = document.querySelector('.mobile-menu');
const mobileOverlay = document.querySelector('.mobile-overlay');
const mobileClose = document.querySelector('.mobile-close');
const body = document.body;

function toggleMobileMenu() {
  hamburger?.classList.toggle('active');
  mobileMenu?.classList.toggle('active');
  mobileOverlay?.classList.toggle('active');
  body.classList.toggle('no-scroll');
}
hamburger?.addEventListener('click', (e) => { e.stopPropagation(); toggleMobileMenu(); });
mobileClose?.addEventListener('click', toggleMobileMenu);
mobileOverlay?.addEventListener('click', toggleMobileMenu);

document.querySelectorAll('.nav-links .has-dropdown').forEach(parent => {
  parent.addEventListener('mouseenter', function () {
    const dd = this.querySelector('.dropdown-menu');
    if (!dd) return;
    dd.style.maxHeight = dd.scrollHeight + 'px';
    dd.classList.add('active');
    const icon = this.querySelector('.dropdown-icon');
    if (icon) icon.className = 'fas fa-chevron-up dropdown-icon';
  });
  parent.addEventListener('mouseleave', function () {
    const dd = this.querySelector('.dropdown-menu');
    if (!dd) return;
    dd.style.maxHeight = '0';
    dd.classList.remove('active');
    const icon = this.querySelector('.dropdown-icon');
    if (icon) icon.className = 'fas fa-chevron-down dropdown-icon';
  });
});

document.querySelectorAll('.dropdown-toggle').forEach(toggle => {
  toggle.addEventListener('click', function (e) {
    e.preventDefault(); e.stopPropagation();
    const parent = this.closest('.has-dropdown');
    const dd = parent.querySelector('.dropdown-menu');
    document.querySelectorAll('.mobile-menu .dropdown-menu').forEach(menu => {
      if (menu !== dd) {
        menu.classList.remove('active');
        menu.style.maxHeight = '0';
        menu.closest('.has-dropdown')?.querySelector('.dropdown-toggle i')?.classList.replace('fa-chevron-up', 'fa-chevron-down');
      }
    });
    if (dd.classList.contains('active')) {
      dd.classList.remove('active'); dd.style.maxHeight = '0';
      this.querySelector('i').className = 'fas fa-chevron-down';
    } else {
      dd.classList.add('active'); dd.style.maxHeight = dd.scrollHeight + 'px';
      this.querySelector('i').className = 'fas fa-chevron-up';
    }
  });
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.has-dropdown')) {
    document.querySelectorAll('.mobile-menu .dropdown-menu').forEach(menu => {
      menu.classList.remove('active'); menu.style.maxHeight = '0';
      const icon = menu.closest('.has-dropdown')?.querySelector('.dropdown-toggle i');
      if (icon) icon.className = 'fas fa-chevron-down';
    });
  }
});

document.querySelectorAll('.mobile-menu-content a:not(.dropdown-toggle)').forEach(link => {
  link.addEventListener('click', toggleMobileMenu);
});

window.addEventListener('resize', () => {
  if (window.innerWidth > 992) {
    hamburger?.classList.remove('active');
    mobileMenu?.classList.remove('active');
    mobileOverlay?.classList.remove('active');
    body.classList.remove('no-scroll');
  }
});

/* ============================================================
   STATS COUNTER
   ============================================================ */
function animateCounters() {
  document.querySelectorAll('.stat-number').forEach(el => {
    const target = +el.getAttribute('data-count');
    const durationMs = 1400;
    const startTime = performance.now();
    function tick(now) {
      const progress = Math.min((now - startTime) / durationMs, 1);
      el.innerText = Math.ceil(target * progress).toLocaleString();
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}
const aboutSection = document.querySelector('.about-section');
if (aboutSection) {
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { animateCounters(); obs.unobserve(entry.target); }
    });
  }, { threshold: 0.1 });
  obs.observe(aboutSection);
}

/* ============================================================
   DESTINATION CARDS REVEAL
   ============================================================ */
const destinationCards = document.querySelectorAll('.destination-card');
if (destinationCards.length) {
  const cardObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const index = Array.from(destinationCards).indexOf(entry.target);
        setTimeout(() => { entry.target.classList.add('visible'); observer.unobserve(entry.target); }, index * 90);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
  destinationCards.forEach(card => cardObserver.observe(card));
}

/* ============================================================
   ENQUIRY TICKET FORM
   ============================================================ */
function initEnquiryForm() {
  const tabButtons = document.querySelectorAll('.tab-btn');
  const forms = document.querySelectorAll('.ticket-form');
  const enquireBtn = document.querySelector('.enquire-btn');
  if (!tabButtons.length || !enquireBtn) return;

  tabButtons.forEach(button => {
    button.addEventListener('click', function () {
      const tabId = this.getAttribute('data-tab');
      tabButtons.forEach(btn => btn.classList.remove('active'));
      this.classList.add('active');
      forms.forEach(form => form.classList.toggle('active', form.classList.contains(`${tabId}-form`)));
    });
  });

  const swapBtn = document.querySelector('.swap-btn');
  swapBtn?.addEventListener('click', () => {
    const fromInput = document.getElementById('flight-from');
    const toInput = document.getElementById('flight-to');
    const temp = fromInput.value; fromInput.value = toInput.value; toInput.value = temp;
  });

  enquireBtn.addEventListener('click', () => {
    const activeTab = document.querySelector('.tab-btn.active')?.getAttribute('data-tab') || 'flight';
    let message = "Hi Creative Line Travels, I'm interested in:\n\n";
    const val = (id) => document.getElementById(id)?.value || '';

    switch (activeTab) {
      case 'flight':
        message += `*Flight Enquiry*\nFrom: ${val('flight-from')}\nTo: ${val('flight-to')}\nDeparture: ${val('departure-date')}\n`;
        if (val('return-date')) message += `Return: ${val('return-date')}\n`;
        message += `Passengers: ${val('passengers')}\nClass: ${val('flight-class')}`;
        break;
      case 'hotel':
        message += `*Hotel Enquiry*\nDestination: ${val('hotel-destination')}\nCheck-in: ${val('check-in')}\nCheck-out: ${val('check-out')}\nRooms: ${val('rooms')}\nHotel Type: ${val('hotel-type')}`;
        break;
      case 'tour':
        message += `*Package Enquiry*\nDestination: ${val('tour-destination')}\nTour Type: ${val('tour-type')}\nTravel Dates: ${val('tour-dates')}\nNumber of People: ${val('tour-pax')}\nBudget: ${val('tour-budget')}`;
        break;
      case 'govt':
        message += `*Government Service Enquiry*\nService Type: ${val('service-type')}\nDetails: ${val('service-details')}\nUrgency: ${val('urgency')}`;
        break;
    }
    window.open(`https://wa.me/971557504798?text=${encodeURIComponent(message)}`, '_blank');
  });
}

function initContactForm() {
  const contactForm = document.getElementById('contact-form');
  if (!contactForm) return;
  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (id) => document.getElementById(id)?.value || '';
    const fullText = `*New Contact Inquiry*\n\n*Name:* ${val('name')}\n*Email:* ${val('email')}\n*Phone:* ${val('phone')}\n*Subject:* ${val('subject')}\n*Message:* ${val('message')}`;
    window.open(`https://wa.me/971557504798?text=${encodeURIComponent(fullText)}`, '_blank');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initEnquiryForm();
  initContactForm();
});

/* ============================================================
   DYNAMIC: VIDEO BACKGROUND (fast-loading, admin editable)
   ============================================================ */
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
  if (posterEl) posterEl.src = poster;

  // Load video lazily once the browser is idle so it never blocks first paint / LCP
  const startVideo = () => {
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

/* ============================================================
   DYNAMIC: SPECIAL OFFERS
   ============================================================ */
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

/* ============================================================
   DYNAMIC: TESTIMONIALS / HAPPY CUSTOMERS
   ============================================================ */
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
      if (snap.empty) continue; // keep any static fallback markup already in the HTML
      track.innerHTML = '';
      const items = [];
      snap.forEach(docSnap => items.push(docSnap.data()));
      // duplicate the set once for a seamless infinite scroll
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

/* ============================================================
   DYNAMIC: POPUP BANNER
   ============================================================ */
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

/* ============================================================
   LIGHTWEIGHT PAGEVIEW ANALYTICS (best-effort, non-blocking)
   ============================================================ */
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

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
