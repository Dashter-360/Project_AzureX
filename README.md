# AzureX Paradise

AzureX Paradise is the public website and management application for the AzureX Minecraft community. It brings the public server pages, player account area, store and owner tools into one React application.

## Application features

- Public home page with server connection details and live status information.
- Public events and announcements.
- Store catalogue with categories, product pricing, discounts, coupons and cart.
- Player authentication, dashboard, profile and purchase history.
- Owner tools for products, orders, events, announcements, players, bank accounts and settings.
- Rich-text descriptions with image uploads for supported store, event and announcement content.
- Responsive layouts for desktop and mobile.

## Technology

- React and TypeScript
- Vite
- React Router
- Supabase for authentication, database access and storage
- Plain CSS stylesheets

## Requirements

- Node.js compatible with the versions specified by the project dependencies.
- npm
- A configured Supabase project.

## Local development

1. Clone the repository and open the project directory.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a local `.env` file and configure the Supabase values:

   ```env
   VITE_SUPABASE_URL=your_supabase_project_url
   VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server. |
| `npm run build` | Run the TypeScript project build and create the production bundle. |
| `npm run lint` | Run ESLint checks. |
| `npm run preview` | Preview the production build locally. |

## Production build

Run:

```bash
npm run build
```

The production files are generated in the `dist` directory. Deploy that directory using the hosting provider configured for the project.

## Configuration and security

- Keep local environment files and private credentials out of version control.
- Configure Supabase Row Level Security policies and storage permissions in the Supabase project.
- Owner-only operations must remain protected by the application's owner authorization checks and the corresponding database policies.
- Do not expose Supabase service-role keys in browser code.

## Project structure

- `src/App.tsx` — application routes and public site composition.
- `src/pages/` — public pages, player pages and owner management screens.
- `src/components/` — shared interface components.
- `src/lib/` — shared utilities and Supabase client configuration.
- `public/` — static images, icons and hosting redirect configuration.

## Maintenance

Keep application behavior, database schema, Supabase policies and storage configuration aligned when changing features. Verify changes with the production build and test the affected user flows before deploying.
