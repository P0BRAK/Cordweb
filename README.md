# Cordweb — Guitar Chords & Lyrics Web App

A fast, mobile-friendly guitar chord and lyric manager built with **React, TypeScript, Tailwind CSS v4, and Firebase** (Hosting + Firestore + Google Auth on the free Spark tier).

## Features
- **Instant Song Search:** Filter by title, artist, original key, tags, or any lyric line (diacritic-insensitive).
- **Live Key Transposition (`-` / `+`):** Transpose the whole song instantly with smart sharp/flat enharmonic spelling, slash-chord handling (`D/F#` → `E/G#`), `N.C.` support, and automatic **Capo** suggestions for barre-heavy keys.
- **Automatic Landscape Reformatting:** Rotating a phone or tablet to landscape automatically switches from single-column reading to horizontal **Section Cards** (Verse / Chorus / Bridge side-by-side). Tap **Phrases** to split lyrics into crisp, easy-to-read horizontal phrase rows without breaking words or detaching chords.
- **User Playlists & Sharing:** Signed-in users can create playlists, save a custom transposed key per song, reorder songs, toggle Public/Private visibility, and copy shareable `/playlist/<id>` links. Guests can open any public playlist and use Prev/Next setlist navigation.
- **Admin-Only Song Management:** Only admins can add, edit, or delete songs (enforced both in UI and in `firestore.rules`). Includes a **Plain-Text Chords → ChordPro Converter** and live side-by-side preview.
- **Hands-Free Playing:** Adjustable font size, smooth auto-scroll with speed slider, **Paper Light / Stage Dark** theme toggle, and installable PWA manifest.
- **Zero-Config Local Demo Mode:** Runs immediately with `localStorage` and 6 sample songs before connecting Firebase.

## Local Development

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
npm test
npm run build
```

## Deploy to Firebase
See [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) for step-by-step instructions on creating a free Firebase Spark project, configuring admin access, deploying with `firebase deploy`, and connecting a subdomain from WordPress.com.
