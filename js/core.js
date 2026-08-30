// Creative Line Travels — CORE site behaviour (navbar, menus, forms, animations)
// Deliberately has ZERO dependency on Firebase or any external network call.
// This guarantees navigation, the mobile menu, and the enquiry/contact forms
// keep working even if Firestore/Cloudinary/the visitor's network blocks the
// dynamic-content script (js/dynamic.js). Load this before dynamic.js.

/* ============================================================
   NAVBAR + MOBILE MENU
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
if (aboutSection && 'IntersectionObserver' in window) {
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { animateCounters(); obs.unobserve(entry.target); }
    });
  }, { threshold: 0.1 });
  obs.observe(aboutSection);
} else if (aboutSection) {
  animateCounters(); // no IntersectionObserver support — just show the numbers
}

/* ============================================================
   DESTINATION CARDS REVEAL (with a safety net)
   ============================================================ */
const destinationCards = document.querySelectorAll('.destination-card');
if (destinationCards.length) {
  if ('IntersectionObserver' in window) {
    const cardObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const index = Array.from(destinationCards).indexOf(entry.target);
          setTimeout(() => { entry.target.classList.add('visible'); observer.unobserve(entry.target); }, index * 90);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
    destinationCards.forEach(card => cardObserver.observe(card));
    // Safety net: if for any reason a card is never intersected/observed
    // (e.g. it's already in the viewport on load in an unusual layout),
    // force it visible after 4s so it can never get permanently stuck hidden.
    setTimeout(() => destinationCards.forEach(c => c.classList.add('visible')), 4000);
  } else {
    destinationCards.forEach(c => c.classList.add('visible'));
  }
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
    let details = {};

    switch (activeTab) {
      case 'flight':
        details = { from: val('flight-from'), to: val('flight-to'), departure: val('departure-date'), return: val('return-date'), passengers: val('passengers'), flightClass: val('flight-class') };
        message += `*Flight Enquiry*\nFrom: ${details.from}\nTo: ${details.to}\nDeparture: ${details.departure}\n`;
        if (details.return) message += `Return: ${details.return}\n`;
        message += `Passengers: ${details.passengers}\nClass: ${details.flightClass}`;
        break;
      case 'hotel':
        details = { destination: val('hotel-destination'), checkIn: val('check-in'), checkOut: val('check-out'), rooms: val('rooms'), hotelType: val('hotel-type') };
        message += `*Hotel Enquiry*\nDestination: ${details.destination}\nCheck-in: ${details.checkIn}\nCheck-out: ${details.checkOut}\nRooms: ${details.rooms}\nHotel Type: ${details.hotelType}`;
        break;
      case 'tour':
        details = { destination: val('tour-destination'), tourType: val('tour-type'), dates: val('tour-dates'), pax: val('tour-pax'), budget: val('tour-budget') };
        message += `*Package Enquiry*\nDestination: ${details.destination}\nTour Type: ${details.tourType}\nTravel Dates: ${details.dates}\nNumber of People: ${details.pax}\nBudget: ${details.budget}`;
        break;
      case 'govt':
        details = { serviceType: val('service-type'), serviceDetails: val('service-details'), urgency: val('urgency') };
        message += `*Government Service Enquiry*\nService Type: ${details.serviceType}\nDetails: ${details.serviceDetails}\nUrgency: ${details.urgency}`;
        break;
    }
    window.open(`https://wa.me/971557504798?text=${encodeURIComponent(message)}`, '_blank');

    // Also log this enquiry to the database (handled by js/dynamic.js, if it
    // loaded successfully) so Ticketing Staff can see it in the admin panel.
    // This is a fire-and-forget event: it never delays or blocks the
    // WhatsApp link above, and if Firebase is unavailable it's simply a
    // silent no-op — the WhatsApp behaviour above is unaffected either way.
    window.dispatchEvent(new CustomEvent('clt:enquiry', {
      detail: { type: activeTab, source: 'quick-enquiry', message, details, page: document.body.getAttribute('data-page') || location.pathname }
    }));
  });
}

function initContactForm() {
  const contactForm = document.getElementById('contact-form');
  if (!contactForm) return;
  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (id) => document.getElementById(id)?.value || '';
    const fields = { name: val('name'), email: val('email'), phone: val('phone'), subject: val('subject'), message: val('message') };
    const fullText = `*New Contact Inquiry*\n\n*Name:* ${fields.name}\n*Email:* ${fields.email}\n*Phone:* ${fields.phone}\n*Subject:* ${fields.subject}\n*Message:* ${fields.message}`;
    window.open(`https://wa.me/971557504798?text=${encodeURIComponent(fullText)}`, '_blank');

    window.dispatchEvent(new CustomEvent('clt:enquiry', {
      detail: { type: 'contact', source: 'contact-form', message: fullText, details: fields, page: document.body.getAttribute('data-page') || location.pathname }
    }));
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initEnquiryForm();
  initContactForm();
});
