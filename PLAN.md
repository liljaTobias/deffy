# Deffy — Lightweight AI nutrition tracker

## Summary

Build a small, self-hosted web app that makes logging food as easy as describing what you ate. Deffy estimates nutrition using OpenAI, lets you review the result and tracks your daily progress.

The first version supports independent user accounts, runs in a single Docker container and prioritizes speed, simplicity and a distinctive mobile-first interface. The initial audience is one or two people.

**Swedish will be the default language, with English available through built-in NLS support.** Authentication will use passwords initially, with room to introduce passkeys later.

## User experience

### Daily dashboard

The main screen contains everything needed for everyday use.

- **Daily progress** — A prominent remaining calorie count with a visual progress indicator and three smaller indicators for protein, carbohydrates and fat.
- **Food log** — A chronological list of meals with calories and expandable nutritional details.
- **Quick entry** — A persistent, thumb-accessible text input for describing food.
- **Date navigation** — Easily move between days, inspect history and log forgotten meals.
- **Repeat meals** — Reuse previous entries without making another AI request.
- **Settings** — Manage daily targets, language, OpenAI API key and account preferences.

### Logging flow

1. Type something like *“Två stekta ägg, en skiva surdegsbröd med smör och en kaffe med mjölk.”*
2. OpenAI returns individual food items, estimated portions, calories and macros.
3. An inline preview displays the estimated breakdown. Adjust portions, remove items or override nutritional values.
4. Tap **Spara måltid** to update the daily totals immediately.

Support manual entry, editing and deletion. Preserve unfinished input when estimation fails and offer retry or manual completion.

Daily targets are optional and user-defined. Without targets, the dashboard displays consumed amounts.

### Visual direction

A warm, contemporary take on a printed nutrition journal with progress at the forefront.

- Warm ivory background, dark ink typography and restrained terracotta and olive accents.
- Oversized, expressive calorie numerals with a distinctive segmented progress scale.
- Compact macro indicators, subtle dividers and generous whitespace.
- Minimal navigation, with a single primary screen and sheets for secondary actions.
- Responsive layouts with accessible contrast, keyboard support and comfortable touch targets.

Avoid excessive cards, decorative gradients, gamification and dashboard clutter. Customize shadcn components to establish a consistent identity.

## Architecture

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS, shadcn/ui, Lucide icons |
| Localization | i18next, react-i18next, native Intl API |
| Backend | Node.js, Express, TypeScript |
| Database | SQLite with Drizzle ORM |
| Validation | Zod |
| AI | Official OpenAI SDK |
| Testing | Jest, React Testing Library, Supertest |
| Deployment | Docker and Docker Compose |

Use a single repository, one npm project and three source directories for the client, server and shared types and validation schemas.

During development, Vite proxies API requests to Express. In production, Express serves both the compiled frontend and the API.

Use React's built-in state management and native fetch. Keep dependencies and abstractions minimal.

### Localization and NLS

Implement localization from the beginning so additional languages can be introduced with minimal effort.

- Swedish (`sv-SE`) as the default and fallback language.
- English (`en-GB`) as an optional language.
- Separate translation resources for each language, organized by feature.
- All user-facing strings use translation keys, including validation messages, accessibility labels, notifications and empty states.
- Use `Intl` for dates, times, numbers, decimal separators and units.
- Support Swedish decimal input such as `1,5` and English input such as `1.5`.
- Persist language preferences per account and locally for the login screen.
- Allow language switching without reloading the application.
- Return stable error codes from the backend and translate them in the frontend.
- Keep database values, API properties and source code in English.

| Swedish | English |
|---|---|
| Idag | Today |
| Kalorier kvar | Calories remaining |
| Protein | Protein |
| Kolhydrater | Carbohydrates |
| Fett | Fat |
| Vad har du ätit? | What have you eaten? |
| Spara måltid | Save meal |
| Dagliga mål | Daily goals |
| Inställningar | Settings |

AI input accepts both languages regardless of the interface language. Generated food names and descriptions follow the selected language. Existing saved entries retain their original wording when switching languages.

### Database

| Table | Responsibility |
|---|---|
| `users` | Username, password hash, locale and account settings |
| `sessions` | Authenticated sessions and expiration |
| `nutrition_goals` | Optional daily calorie and macro targets per user |
| `api_keys` | Encrypted OpenAI key per user |
| `meals` | Owner, description, local date, time and entry source |
| `meal_items` | Food name, portion, calories and macronutrients |

Calculate totals from saved meal items to prevent inconsistencies. Store local calendar dates explicitly so meals remain associated with the intended day.

Use versioned migrations, SQLite foreign keys and WAL mode.

### Backend API

Keep the API small and resource-oriented.

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/login` | Sign in |
| `POST /api/auth/logout` | Sign out |
| `GET /api/auth/me` | Restore session |
| `GET /api/meals?date=YYYY-MM-DD` | Retrieve a day's meals |
| `GET /api/meals/recent` | Find reusable meals |
| `POST /api/meals/estimate` | Generate an unsaved AI estimate |
| `POST /api/meals` | Save a reviewed meal |
| `PATCH /api/meals/:id` | Edit a meal |
| `DELETE /api/meals/:id` | Delete a meal |
| `GET/PUT /api/settings` | Read or update goals, locale and preferences |
| `PUT/DELETE /api/settings/api-key` | Replace or remove the OpenAI key |
| `GET /api/health` | Container health check |

Every private operation derives ownership from the authenticated session.

### AI integration

- Use the OpenAI Responses API with structured outputs and `gpt-5.4-mini` as the configurable default.
- Estimate each food item individually, including assumed portions and nutritional values.
- Support Swedish and English natural language, metric measurements and common Swedish serving sizes.
- Recognize expressions such as *en näve*, *en skiva*, *en matsked* and *2 dl*.
- Validate responses using Zod and calculate totals locally.
- Recalculate nutrition proportionally when users adjust portion quantities.
- Clearly identify AI estimates and surface uncertain portion assumptions.
- Send only the submitted meal description and necessary estimation instructions to OpenAI.
- Handle invalid keys, rate limits, timeouts and malformed responses gracefully.

### Authentication and privacy

- Username and password authentication.
- Private accounts created through a Docker CLI command, with no public registration.
- Password reset through a Docker CLI command.
- Argon2id password hashing and database-backed sessions using HTTP-only cookies.
- Encrypt individual API keys using AES-256-GCM and a separate application secret supplied through Docker.
- Never return stored API keys to the frontend or include credentials in logs.
- Apply request validation, login rate limiting and same-origin protections.
- Keep credential verification separate from session creation so passkeys can be added later without restructuring the application.

No passkey dependencies or WebAuthn infrastructure in the initial release.

### Docker deployment

Provide a multi-stage Dockerfile, Compose configuration, `.env.example` and concise README.

Start the application with

```bash
docker compose up -d --build
```

Create accounts using

```bash
docker compose exec app npm run user:create
```

Reset passwords using

```bash
docker compose exec app npm run user:reset-password
```

Use a persistent `/data` volume for SQLite, run migrations automatically at startup and run the application as a non-root user. Document secret generation, backups, restoration and HTTPS deployment behind a reverse proxy.

## Implementation order

1. Scaffold the TypeScript project, styling, localization, database and Docker environment.
2. Implement account creation, authentication and private settings.
3. Build the Swedish-first dashboard and complete manual meal logging.
4. Integrate OpenAI estimation and the editable review experience.
5. Add historical navigation, repeat meals and daily goals.
6. Complete English translations and verify language switching.
7. Polish responsive behavior, accessibility, error handling and deployment documentation.

## Testing and acceptance

Keep automated testing focused on the essentials.

- **Jest** — Nutrition aggregation, portion scaling, goal calculations and AI response validation.
- **API integration** — Authentication, user isolation, meal CRUD and encrypted key handling.
- **React** — Estimate, review, edit and save flow using mocked AI responses.
- **Localization** — Translation key parity, Swedish defaults, locale persistence and decimal parsing.
- **Manual verification** — Mobile and desktop layouts, both languages, empty states, failed estimates, date navigation and data persistence after container recreation.

The MVP is complete when a user can deploy Deffy, sign in, supply their own key and consistently log meals through natural language or manual entry in either supported language.

## Scope and defaults

| Decision | Default |
|---|---|
| Application name | Deffy |
| Language | Swedish |
| Secondary language | English |
| Measurements | Metric |
| First day of week | Monday |
| Time format | 24-hour |
| Authentication | Username and password |
| AI provider | OpenAI |
| Theme | Warm, paper-inspired light theme |

Keep the first release focused. Exclude passkeys, barcode scanning, photo recognition, weight tracking, exercise tracking, external food databases, social features, advanced analytics and automatic dietary recommendations.

AI-generated nutrition values are estimates. Users retain control over saved values and their own nutritional goals.
