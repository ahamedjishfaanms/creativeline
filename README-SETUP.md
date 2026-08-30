# Creative Line Travels — New Site Setup Guide

This is your redesigned website: a new tropical (emerald / gold / ocean-blue)
colour theme, a faster-loading video header, a dedicated **Services** page
instead of Tours, and a full **Admin Panel** (`admin.html`) where you can
manage Special Offers, Testimonials, a Popup Banner, the background video,
and see basic analytics — without touching code.

It's still plain HTML/CSS/JS (fast, no build step) and deploys straight to
**Vercel** from **GitHub**, exactly as you asked. Instead of Supabase, the
admin content is stored in **Firebase Firestore** — a free, fast database
from Google with a generous free tier and no server to maintain.

Everything below is a one-time setup. It takes about 20–30 minutes.

---

## What's in this folder

```
index.html          Home page
about.html           About page
contact.html         Contact page
services.html        NEW — replaces the old Tours page
admin.html           NEW — your admin panel
css/styles.css       Public site styling (new colour palette)
css/admin.css        Admin panel styling
js/firebase-config.js   <-- you paste your Firebase + Cloudinary keys here
js/firebase-init.js     Firebase connection (no need to edit)
js/core.js              Site behaviour (menus, forms, animations) — works even if Firebase is down
js/dynamic.js           Loads Offers/Testimonials/Popup/Video/Enquiries from Firestore
js/admin.js              Admin panel logic (role-based)
firestore.rules      Security rules — paste into Firebase Console (role-based access)
firestore.indexes.json  Optional — for Firebase CLI users
ads.txt, robots.txt, google06...html   Unchanged from your old site
MEDIA/               You need to copy your existing images/video folder here
```

---

## Step 1 — Add your images

This project doesn't include your photos/logo (they weren't part of what you
uploaded to me). Copy your existing `MEDIA` folder from your old site into
this project folder, replacing the empty `MEDIA` folder here. All the same
filenames are used (`logo.png`, `about.jpg`, `georgia.webp`, the
`testimonial*.jpg` files, `partners/*.png`, etc.) so nothing else needs to
change.

Two new optional images make the page feel instant while the video loads:
- `MEDIA/hero-poster.jpg` — a still photo for the home page header
- `MEDIA/about-poster.jpg` — a still photo for the about page header

If you skip these, the header still looks fine (it falls back to a colour
gradient) — they're just a nice touch.

**Note:** the old `header.mp4` / `headerabout.mp4` files are no longer
needed in this project — the header video now comes from Cloudinary (Step 4)
so your GitHub repo stays small and fast.

---

## Step 2 — Create your free Firebase project

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and sign in with any Google account.
2. Click **Add project**, name it e.g. `creative-line-travels`, and finish the wizard (you can turn off Google Analytics in the wizard — optional).
3. In the left menu, click **Build → Firestore Database → Create database**. Choose **Production mode** and pick a location close to the UAE (e.g. `europe-west` or `asia-south1`), then **Enable**.
4. In the left menu, click **Build → Authentication → Get started**. Under **Sign-in method**, enable **Email/Password**.
5. Go to the **Users** tab and click **Add user**. Enter the email + password *you* want to use as the very first **Lead Admin** login for `admin.html`. Keep it private. Copy the **User UID** shown next to the new user — you'll need it in the next step.
6. Click the gear icon (top left) → **Project settings**. Scroll to "Your apps" → click the **`</>`** (Web) icon → register an app (any nickname) → it shows a `firebaseConfig` object.
7. Copy those values into `js/firebase-config.js` in this project (replace every `REPLACE_WITH_...` placeholder).

### Set the security rules

Still in Firebase Console: **Firestore Database → Rules** tab. Delete the
default contents and paste in everything from `firestore.rules` in this
project, then click **Publish**.

This makes offers/testimonials/settings publicly readable (so your website
works), but write access is now **role-based** — see below.

### Create your first Lead Admin record

The admin panel looks up each signed-in user's role from a `staff`
collection in Firestore — but only a Lead Admin can normally create staff
records, which means the very first one has to be added by hand:

1. In Firebase Console, go to **Firestore Database → Data**.
2. Click **Start collection**, name it exactly `staff`.
3. For the **Document ID**, paste the **User UID** you copied in step 5 above (not an email — the actual UID string).
4. Add three fields: `name` (string, your name), `email` (string, the same email you used in step 5), and `role` (string, exactly `leadAdmin`).
5. Click **Save**.

Now when you sign into `admin.html` with that email/password, you'll see
every panel, including **Staff Management**, where you can add the rest of
your team from now on without touching Firebase Console again for their
role record (you'll still create their Authentication login there — see
Step 7 below).

---

## Step 3 — Add your first content (optional but recommended)

You can skip straight to deploying — the site works fine with zero offers
or testimonials (it shows friendly placeholder text). Whenever you're
ready, open `admin.html` locally or after deploying, sign in, and add:

- **Special Offers** → shows in the "Special Offers" section on the home page
- **Testimonials** → choose Home, About, or Both — replaces the sample reviews
- **Popup Banner** → toggle on when you have an announcement
- **Video Background** → paste your Cloudinary video URL here any time (see Step 4) — no code changes needed

---

## Step 4 — Fast video hosting with Cloudinary (free)

Uploading a video straight into your GitHub repo is what was making your
old site slow — GitHub isn't a CDN and large files download in full before
they can play. Cloudinary fixes this for free:

1. Create a free account at [cloudinary.com](https://cloudinary.com) (no card required for the free tier).
2. In your Cloudinary dashboard, click **Media Library → Upload** and upload your travel/plane header video.
3. Click the uploaded video → **Copy URL**. For extra speed, edit the URL and add `q_auto,f_auto` right after `/upload/`, e.g.:
   `https://res.cloudinary.com/YOURCLOUD/video/upload/q_auto,f_auto/header.mp4`
   This tells Cloudinary to auto-compress and pick the best format per visitor's browser — usually 60–80% smaller with no visible quality loss.
4. Paste that URL into **Admin Panel → Video Background → Home page header video URL** (and About page, if you have a second clip). Save.

Until you do this, the site automatically shows a free, pre-compressed
stock travel video so it never looks unfinished.

You can also just fill in `CLT_CLOUDINARY_CLOUD_NAME` in
`js/firebase-config.js` for reference — the admin panel URL always takes
priority, so that's the only field you actually need to keep updated.

---

## Step 5 — Push to GitHub

If this is a new repo:

```bash
cd creative-line-travels
git init
git add .
git commit -m "New tropical redesign with admin panel"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

If you're replacing files in your existing `creativelinetravels` GitHub
repo, just copy these files over the old ones (keeping your `MEDIA` folder),
commit, and push.

---

## Step 6 — Deploy on Vercel (free)

1. Go to [vercel.com](https://vercel.com), sign in with your GitHub account.
2. Click **Add New → Project**, select your repo.
3. Framework preset: choose **Other** (this is a plain static site — no build command, no output directory needed).
4. Click **Deploy**. You'll have a live `.vercel.app` URL in under a minute.
5. Optional: **Project Settings → Domains** to connect your own domain (e.g. `creativelinetravels.com`).

Every time you `git push`, Vercel automatically redeploys — no extra steps.

---

## Step 7 — Using the Admin Panel

Visit `yourdomain.com/admin.html` and sign in. Each staff member sees a
different set of panels, based on their **role**:

| Role | Can access |
|---|---|
| **Lead Admin** | Everything — all content, video/technical settings, Enquiries, Staff Management, Messages (every group), and Dashboard |
| **Admin** | Special Offers, Testimonials, Popup Banner, Messages (incl. adding/removing group members), My Profile |
| **Webmaster** | Special Offers, Testimonials, Popup Banner, **and** Video Background, Dashboard & Analytics, Messages, My Profile |
| **Accounts** | Dashboard & Analytics (read-only), Messages, My Profile |
| **Ticketing Staff** | Enquiries, Dashboard & Analytics, Messages, My Profile |

Messages and My Profile are available to every role — they're internal team tools, not content permissions.

The panels themselves:

- **Dashboard & Analytics** — built-in page view counter, active offer/testimonial counts, and whether the popup is on.
- **Messages** — direct 1:1 chat with any staff member, plus 5 fixed team/branch groups (Main Office, Al Hayer Branch, Al Khirayr Branch, Shareekath Branch, Social Media Update). Only Admin and Lead Admin can add or remove people from a group — open a group and click "Manage members." Lead Admin can see and post in every group even without being added, for oversight.
- **My Profile** — update your own display name, contact number, and photo (upload a file directly — see "Uploading images" below). Your green/gray dot elsewhere in the panel shows whether you're currently online; it updates automatically while `admin.html` is open in your browser and goes gray again roughly 90 seconds after you close the tab.
- **Special Offers** — add/edit/delete cards shown in the home page's Special Offers section. Turn "Active" off to hide one instantly without deleting it.
- **Testimonials** — add/edit/delete reviews; pick Home, About, or Both.
- **Popup Banner** — write a title/message/image/button, toggle it on, and choose whether it shows once per visit or every page load.
- **Video Background** — paste your Cloudinary (or any direct .mp4) URL for the home and about page headers.
- **Enquiries** — every Quick Enquiry and Contact form submission is logged here automatically (in addition to the instant WhatsApp message the customer's browser opens as before). It's also a lightweight follow-up CRM: use "Add Enquiry" to log a lead that came in another way (referral, WhatsApp, phone, walk-in, social media). Pick an Enquiry Type — Visa, Ticket, Tour Package, or Other Service — and the form shows the fields relevant to that type (route + travel date for tickets, destination for tour packages, sector for other services), plus a Sub Tag, who's attending/following up (any staff member except Webmaster), the enquired date, and last follow-up date. Edit an entry any time to update its status or follow-up date.
- **Staff Management** (Lead Admin only) — add or update staff records: paste a Firebase User UID + name/email, then tick as many roles as that person should have. A staff member with multiple roles ticked gets the combined access of all of them (e.g. Admin + Accounts sees both content panels and Dashboard & Analytics). See "Adding a new staff member" below.

### Uploading images

Every image field in the admin panel (Offer photo, Testimonial photo, Popup image, Profile photo) has an **Upload** button next to its URL field — choose a file and click it, and the direct link is filled in for you automatically via [ImgBB](https://imgbb.com), a free image host. You don't need to host images anywhere yourself or paste links by hand unless you want to use one from elsewhere on the web. The API key this uses lives in `js/firebase-config.js` as `CLT_IMGBB_API_KEY` — swap it for a different ImgBB key any time by editing that one line.

All changes appear on the live site within a few seconds — no redeploy
needed, since this content comes from Firestore, not from files in GitHub.

### Adding a new staff member

There are two separate steps, on purpose — this keeps every password
stored only inside Firebase Authentication, never in the Firestore database:

1. **Create their login.** In Firebase Console → Authentication → Users → **Add user**, enter their email and a password for them. Firebase generates a **User UID** for the new account — copy it.
2. **Assign their role.** In `admin.html` → **Staff Management**, paste that UID along with their name, email, and role, then save.

They can now sign into `admin.html` with the email/password from step 1,
and will immediately see only the panels their role allows.

To remove someone, delete their record in Staff Management (removes their
role/permissions) and, if they're leaving for good, also delete their login
in Firebase Console → Authentication so they can no longer sign in at all.

No staff member has a "forgot password" link or email verification step in
`admin.html`, by design — if someone forgets their password, reset it for
them directly in Firebase Console → Authentication → (their user) → **Reset password**.

---

## Step 8 — Deeper analytics (optional)

The Admin Dashboard gives you a simple built-in page-view count. For real
analytics (traffic sources, device types, live visitor count, geography),
connect free **Google Analytics 4**:

1. Create a property at [analytics.google.com](https://analytics.google.com) and grab your Measurement ID (`G-XXXXXXX`).
2. Add this snippet just before `</head>` in `index.html`, `about.html`, `contact.html`, and `services.html`:

```html
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-XXXXXXX');
</script>
```

3. Push to GitHub — Vercel redeploys automatically, and Google Analytics starts collecting data within a day.

---

## Troubleshooting

**"Missing or insufficient permissions" in the browser console** — you
haven't pasted the Firestore Security Rules yet (Step 2), or you're not
signed into `admin.html` while trying to save content.

**A query error mentions "requires an index"** — the first time each
dynamic section runs, Firestore may ask you to create a composite index.
The error message includes a direct link — click it, wait about a minute
for it to finish building, then refresh. (`firestore.indexes.json` in this
project defines these in advance for anyone using the Firebase CLI.)

**Offers/testimonials don't show on the live site** — double check they're
marked **Active** in the admin panel, and that you clicked Publish on the
Firestore Rules.

**Video doesn't play** — confirm the URL in Admin → Video Background is a
direct link ending in `.mp4` (not a YouTube/Vimeo page link).

**"Your account is signed in but has no assigned role yet"** — the email
you signed in with doesn't have a matching record in the `staff`
collection (or its `role` field is missing/misspelled). Ask a Lead Admin to
add you in Staff Management, or if you're setting this up for the first
time, revisit "Create your first Lead Admin record" in Step 2 above.

---

## What changed vs. your old site

- New tropical colour palette (emerald / gold / ocean blue) across every page, built around your existing green/red logo.
- "Tours" navigation and dropdown removed; replaced with a dedicated **Services** page listing everything from the old Services section.
- Header video now loads from a CDN instead of your GitHub repo, and loads lazily after first paint so it never delays the page — this is the main speed fix.
- Special Offers section (new) on the home page, fully admin-editable.
- Testimonials/Happy Customers are now admin-editable per page instead of hard-coded in HTML.
- New popup banner, admin-editable, on/off toggle.
- New `admin.html` control panel with login, backed by Firebase (free, no Supabase).
- Multi-staff logins with 5 custom roles (Lead Admin, Admin, Webmaster, Accounts, Ticketing Staff), each seeing only the panels relevant to their job — no shared password.
- Every Quick Enquiry / Contact form submission is now also logged to a database Enquiries list for Ticketing Staff, in addition to the instant WhatsApp message.
- Fixed a small bug in the old `contact.html` (a form nested inside another form, which is invalid HTML and could cause submit issues in some browsers).
- Added `loading="lazy"` to below-the-fold images, `preconnect` hints, and cache headers (`vercel.json`) for faster repeat visits.
