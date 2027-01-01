# Cordweb Free-Tier AI Proxy (Cloudflare Worker)

This Worker keeps your **Firebase project 100% on the free Spark plan** (no Blaze upgrade, no credit card) while securely hiding the Admin's Gemini API key on the server side.

Cloudflare Workers free tier includes **100,000 requests/day** and **free KV storage** for global AI settings.

## Deploy in 4 steps

1. **Sign in to Cloudflare** (free account, no card required):
   ```powershell
   cd c:\Users\Pobrak\Gemini\Cordweb\worker
   npx wrangler login
   ```
2. **Create the KV namespace** for global AI settings:
   ```powershell
   npx wrangler kv namespace create AI_CONFIG
   ```
   Copy the `id` printed by Wrangler and replace `REPLACE_WITH_YOUR_KV_NAMESPACE_ID` in `worker/wrangler.toml`.
3. **Deploy the Worker**:
   ```powershell
   npx wrangler deploy
   ```
   Copy the deployed Worker URL (e.g. `https://cordweb-ai-proxy.<your-subdomain>.workers.dev`).
4. **Connect Cordweb frontend**:
   Add this line to `c:\Users\Pobrak\Gemini\Cordweb\.env`:
   ```env
   VITE_AI_API_URL=https://cordweb-ai-proxy.<your-subdomain>.workers.dev
   ```
   Then rebuild and deploy Hosting (free Spark plan):
   ```powershell
   cd c:\Users\Pobrak\Gemini\Cordweb
   npm run build
   firebase deploy --only hosting,firestore:rules
   ```

Once deployed, open **`/admin/settings`** as an admin to save your global Gemini API key.

> Note: Admin access is automatically verified against your existing Firestore `admins/{email}` document using the caller's Firebase ID token. No service account key is required.
