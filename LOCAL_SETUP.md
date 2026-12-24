# Running DragonVerseAI locally

Use Node.js 22.12+ and a disposable PostgreSQL database for development. The server now uses the same PostgreSQL connection pool for authentication, gameplay and trade. It needs a direct or pooled PostgreSQL connection over TCP. A Neon HTTP-only endpoint will not work.

From the repository root in PowerShell, replace the database URL with your development connection string. Use a fresh database for the initial schema push. Never commit connection strings or keys.

```powershell
npm ci
$env:DATABASE_URL = "postgresql://USER:PASSWORD@localhost:5432/dragonverse_dev"
$env:SESSION_SECRET = node -p "require('node:crypto').randomBytes(32).toString('hex')"
$env:PORT = "5123"
npm run db:push
npm run check
node --import tsx server/index.ts
```

Open http://127.0.0.1:5123 in your browser. The server binds to all interfaces, so run on a trusted development machine. Keep the same session secret between restarts to preserve signed cookies.

In a second terminal run `node tests/smoke.mjs`. This creates an account, a character and a campaign and writes game state. Use only with a disposable local database. Rest encounters are random. The test reports interruptions and checks saved resources, party and trade data.

Without AI credentials, new solo campaigns use the built-in Forgotten Depths adventure. Live AI narration and image generation require a configured provider. Leave AI credentials unset for the smoke test to avoid paid requests. Existing Replit integration variables are supported, as is OPENAI_API_KEY for direct OpenAI use.

For deployment, run `npm run build` with the original attached_assets directory present. The production server uses secure session cookies and expects HTTPS through a trusted proxy. Review any proposed database schema changes separately before using an existing database.
