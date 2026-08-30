/* ============================================================
   FIREBASE CONFIG — FILL THIS IN WITH YOUR OWN PROJECT KEYS
   ============================================================
   1. Go to https://console.firebase.google.com
   2. Create a free project (e.g. "creative-line-travels")
   3. Add a "Web App" inside the project
   4. Copy the config object it gives you and paste the values below
   5. Enable "Firestore Database" (start in production mode)
   6. Enable "Authentication" -> Sign-in method -> Email/Password
   7. Create one Authentication user for yourself (this becomes your
      admin login for admin.html)
   Full walkthrough: see README-SETUP.md in this project.
   ============================================================ */

window.CLT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCfy45VeznCHQm8RGKRD52v1mv3YlYbvZ4",
  authDomain: "creative-line-travels.firebaseapp.com",
  projectId: "creative-line-travels",
  storageBucket: "creative-line-travels.firebasestorage.app",
  messagingSenderId: "763510859163",
  appId: "1:763510859163:web:822d86eac58e264ecc6d3e"
};

/* ============================================================
   CLOUDINARY (for the fast-loading header background video)
   ============================================================
   1. Create a free account at https://cloudinary.com
   2. Upload your header video (any travel/plane/scenery clip)
   3. Copy your "cloud name" from the Cloudinary dashboard
   4. Paste it below. Leave DEFAULT_VIDEO_URL as-is to use the
      built-in fast stock travel video until you upload your own —
      you can also just paste a full video URL directly in the
      Admin Panel -> Video Background tab at any time, which
      overrides everything below without touching this file.
   ============================================================ */

window.CLT_CLOUDINARY_CLOUD_NAME = "REPLACE_WITH_YOUR_CLOUD_NAME";

// Fallback video used until an admin sets a custom one in Firestore.
// This is a free, CDN-hosted, pre-compressed stock travel clip so the
// site looks complete on day one and loads fast on mobile.
window.CLT_DEFAULT_VIDEO_URL =
  "https://res.cloudinary.com/demo/video/upload/q_auto,f_auto,w_1920/samples/sea-turtle.mp4";
window.CLT_DEFAULT_POSTER_URL = "MEDIA/hero-poster.jpg";

/* ============================================================
   IMGBB (for the "Upload" button next to every image field in
   the admin panel — Offers, Testimonials, Popup, Profile Photo)
   ============================================================
   Paste an image, click Upload, and the direct link is filled in for you
   automatically — no separate image hosting step needed.
   You shared 4 keys with me; the other 3 in case you ever want to swap
   this out are:
     c200352d7a2f43877997c7850109bb72
     be17e1ee63672e8cd989d57ad5153495 (used twice in what you sent — only
     counts once)
   Get/verify a key any time at https://api.imgbb.com/ (log in -> your key
   is on that page).
   ============================================================ */
window.CLT_IMGBB_API_KEY = "ab7046d1bd0dba5881b9e2ff84be6a6c";
