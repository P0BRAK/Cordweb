# Firebase Setup & Hosting Guide (Free Spark Plan)

Cordweb is built to run completely on **Firebase's free Spark tier** (no credit card required for Hosting, Firestore, and Google Authentication).

When `.env` is empty or missing, Cordweb automatically runs in **Local Demo Mode** (`localStorage`) so you can explore everything immediately. Follow the steps below to connect your live Firebase project.

---

## 1. Create a Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/) and click **Create a project**.
2. Name it (e.g. `cordweb-chords`). Google Analytics is optional.
3. Keep the project on the **Spark (Free)** plan.

## 2. Enable Google Authentication
1. In the left menu, open **Build → Authentication → Get started**.
2. Under **Sign-in method**, click **Google**, toggle **Enable**, pick a support email, and click **Save**.

## 3. Create Cloud Firestore Database
1. Open **Build → Firestore Database → Create database**.
2. Choose **Start in production mode** (we will deploy `firestore.rules` in step 6).
3. Select the region closest to you (e.g. `asia-southeast1`).

## 4. Register the Web App & Configure `.env`
1. Open **Project Settings** (gear icon) → **General** → **Your apps** → click the **Web (`</>`)** icon.
2. Register the app (e.g. `Cordweb Web`), then copy the `firebaseConfig` values.
3. Copy `.env.example` to `.env` in this folder and fill in the values:

```env
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef

VITE_ADMIN_EMAILS=you@gmail.com
```

## 5. Grant Admin Access (Required for Adding/Editing Songs)
Admin song permissions are enforced server-side by `firestore.rules` — only emails listed under `/admins/{email}` can create, edit, or delete songs:

1. In **Firestore Database → Data**, click **Start collection**.
2. Collection ID: `admins`
3. Document ID: **your exact Google email in lowercase** (e.g. `you@gmail.com`).
4. Add a field: `role` = `admin` (string) and save.

> Note: Regular signed-in users can still create, reorder, transpose, and share their own **playlists**.

## 6. Deploy Rules, Indexes & Website
Install the Firebase CLI once (if you haven't already):

```bash
npm install -g firebase-tools
firebase login
firebase use --add   # select your Firebase project
```

Build and deploy everything:

```bash
npm run build
firebase deploy
```

After deploying, visit your live `https://<project-id>.web.app` URL, sign in with your admin Google account, open **Admin**, and click **Seed Samples** to populate the starter songs!

## 7. Connect a Subdomain from Your WordPress.com Domain (Optional)
You can keep your WordPress.com Personal plan site as your main website and run Cordweb on a subdomain like `chords.yourdomain.com`:

1. In Firebase Console → **Build → Hosting → Add custom domain**.
2. Enter `chords.yourdomain.com`.
3. Firebase will give you **A / TXT DNS records**.
4. In WordPress.com → **Upgrades → Domains → yourdomain.com → DNS Records**, add the exact records Firebase provides.
5. Wait for DNS propagation (usually 15 min – a few hours). Firebase automatically provisions a free SSL (`https://`) certificate.
6. Finally, add `chords.yourdomain.com` to **Authentication → Settings → Authorized domains** in Firebase Console so Google Sign-In works on your custom subdomain.

## 8. Photo Import Setup (Optional, Free Tier)
Admins can upload or paste chord sheet photos (Thai or English, including `chordtabs.in.th`-style screenshots) and automatically save them to Firestore using **Google Gemini Vision** in **Auto — Best Free-Tier Model** mode (automatically picks between active free-tier Flash / Flash-Lite models if one hits a rate limit or isn't enabled for your key):

1. Visit [Google AI Studio API Keys](https://aistudio.google.com/apikey) and create a **free** API key.
2. Sign into Cordweb as Admin, open **Admin → Import from Photo**.
3. Click **Setup API Key**, paste your key, and click **Save Key in Browser** (you can also click **Check Models** to discover which Flash models are active for your key).
   - The key is stored **only in your browser (`localStorage`)** and is never deployed in the public website bundle.
   - Leave **Auto-add to database after scan** checked to save extracted songs directly to Firestore.
   - Works 100% on the **Firebase Spark (Free)** plan (no Cloud Functions needed).
