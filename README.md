# Warehouse Order Fulfillment Tracker — Web Demo

A GitHub Pages frontend connected to a free Supabase-hosted PostgreSQL database.

## 1. Create the Supabase project
1. Create a project at https://supabase.com/.
2. Open **SQL Editor**, create a new query, paste `supabase_schema.sql`, and run it.
3. Open **Project Settings → API** (or API Keys).
4. Copy the Project URL and the `anon` / publishable public key.

## 2. Configure the website
1. Open `config.js`.
2. Replace `PASTE_YOUR_SUPABASE_PROJECT_URL_HERE` with your Project URL.
3. Replace `PASTE_YOUR_SUPABASE_ANON_PUBLIC_KEY_HERE` with the anon/public key.
4. Never put a `service_role` or secret key in this file.

The anon/public key is intended for browser use. The SQL script enables Row Level Security and allows only signed-in users to access the shared order list. All authenticated demo users share the same orders.

## 3. Authentication
1. In Supabase, open **Authentication → Providers → Email** and make sure Email is enabled.
2. For a classroom demo, you can turn off email confirmation in **Authentication → Settings** if you want accounts to work immediately. Otherwise users must confirm their email before signing in.
3. Open the website and use **Create account** with an email/password, then sign in.
4. Use the same account on another device to see the same database records. Other accounts can also see the shared records after signing in.

## 4. Publish on GitHub Pages
1. Put `index.html`, `style.css`, `app.js`, `config.js`, `supabase_schema.sql`, and `README.md` in the root of your GitHub repository.
2. Commit and push the files.
3. On GitHub, open **Settings → Pages**.
4. Under Build and deployment, select **Deploy from a branch**.
5. Choose branch `main`, folder `/ (root)`, and save.
6. Wait for the deployment. Your site URL will look like `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`.

## Features
- Place orders with 1–10 item types
- Unique Order ID
- Initial status is Pending
- Status can move only Pending → Packed → Shipped
- Search by customer name and filter by status
- Shipment report shows all currently Shipped orders
- Shared online PostgreSQL database

## Important notes
- This is a student demo, not a production system.
- The original C project stores up to 300 orders in a local binary file. This web version uses an online database and does not impose the same 300-order array limit.
- The original C `daily_shipment_report()` prints every order currently marked Shipped; this web demo preserves that behavior and does not filter by calendar date.
- Free-plan quotas and features can change. Check the current Supabase dashboard for project limits.
- Never publish secret/service-role keys. Do not commit passwords or personal access tokens.
