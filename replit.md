# D&D AI Tabletop

## Overview

This is an AI-powered Dungeons & Dragons tabletop application that combines traditional D&D gameplay with artificial intelligence to enhance the gaming experience. The application provides character creation, game session management, and an AI Dungeon Master assistant that helps guide gameplay, maintain game state, and provide rules context.

The system integrates with D&D 5e API resources (Open5e and dnd5eapi) to provide comprehensive access to spells, monsters, classes, races, equipment, and magic items. Players can create characters, join game sessions, and interact with an AI DM through a chat interface while visualizing the game on a hex-based grid map.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React 18 with TypeScript using Vite as the build tool and development server

**UI Component Library**: Shadcn/ui (built on Radix UI primitives) with a custom fantasy-themed design system featuring:
- Parchment-style cards and backgrounds
- Medieval/fantasy fonts (Cinzel, MedievalSharp, Lato)
- Dark wood and gold color palette optimized for a D&D aesthetic
- Tailwind CSS v4 for styling with custom CSS variables

**State Management**: 
- TanStack Query (React Query) for server state management and caching
- Local React state for UI interactions
- Session storage for game session persistence

**Routing**: Wouter for client-side routing (lightweight React router alternative)

**Key Pages**:
- Home: Landing page with campaign hosting and character creation options
- Character Creator: Multi-step wizard for creating D&D characters with race/class selection
- Game Table: Main gameplay interface with hex grid, chat, initiative tracker, and compendium

**Major Components**:
- HexGrid: Canvas-based hexagonal grid for tactical combat visualization with token movement
- ChatInterface: Real-time chat with AI DM integration
- Compendium: Searchable D&D reference material (spells, monsters, magic items)
- InitiativeTracker: Visual turn order display for combat encounters

### Backend Architecture

**Framework**: Express.js with TypeScript running on Node.js

**API Design**: RESTful API with the following resource endpoints:
- `/api/characters` - Character CRUD operations
- `/api/sessions` - Game session management
- `/api/chat` - Chat message handling and AI integration
- `/api/game-state` - Game state persistence
- `/api/dnd/*` - Proxy endpoints for D&D 5e API data

**Development Server**: Custom Vite middleware integration for HMR in development mode with special Replit-specific plugins for runtime error handling and development banners

**Static File Serving**: Serves the built React application from the `dist/public` directory in production

**Build Process**: 
- ESBuild bundles server code with selective dependency bundling (allowlist approach)
- Vite builds client application
- Single combined production build outputs to `dist/`

### Data Storage

**Database**: PostgreSQL (via Neon serverless driver)

**ORM**: Drizzle ORM with schema-first TypeScript definitions

**Schema Design**:
- `users` - User authentication and profiles
- `characters` - D&D character sheets with ability scores and metadata
- `gameSessions` - Campaign/session metadata with DM assignment
- `gameStates` - Serialized game state (map positions, combat data) stored as JSONB
- `chatMessages` - Chat history with sender type (player/dm/system)

**Migration Strategy**: Schema migrations managed through Drizzle Kit using `db:push` command

**Session Management**: PostgreSQL-backed session storage using connect-pg-simple for Express sessions

### External Dependencies

**AI Integration**: 
- OpenAI API for AI Dungeon Master responses
- Custom context building with D&D rules and game state
- Configurable through `AI_INTEGRATIONS_OPENAI_API_KEY` and `AI_INTEGRATIONS_OPENAI_BASE_URL` environment variables

**D&D Content APIs**:
- Open5e API (api.open5e.com) - Primary source for spells, monsters, classes, races
- D&D 5e API (dnd5eapi.co) - Fallback/supplementary D&D content
- Client-side proxy pattern to avoid CORS issues

**Database Provider**: 
- Neon (serverless PostgreSQL)
- Connection via `DATABASE_URL` environment variable

**Development Tools (Replit-specific)**:
- @replit/vite-plugin-runtime-error-modal - Runtime error overlay
- @replit/vite-plugin-cartographer - Code mapping
- @replit/vite-plugin-dev-banner - Development environment indicator

**Image Assets**: Generated AI images stored in `attached_assets/generated_images/` for character portraits and map backgrounds

**Form Validation**: Zod schemas for runtime type validation with Drizzle-Zod integration for automatic schema generation from database models

**Deployment Considerations**: 
- Custom meta image plugin updates OpenGraph images with correct Replit deployment URLs
- Environment-based build modes (development vs production)
- Session persistence across server restarts via database storage

## Recent Changes (December 2025)

### PHB-Accurate Character Sheet Enhancements

**Encumbrance System**:
- Full PHB Variant Encumbrance rules implementation
- Size-based carrying capacity adjustments (Tiny ×0.5, Small/Medium ×1, Large ×2, Huge ×4, Gargantuan ×8)
- Powerful Build trait support (counts as one size larger)
- Automatic weight tracking for weapons, armor, shields, gear packs, and coins (50 coins = 1 lb)
- Visual progress bar with color-coded encumbrance status (green/yellow/red)
- Encumbrance thresholds: Normal < STR×5, Encumbered < STR×10, Heavily Encumbered < STR×15

**Movement Speed Penalties**:
- Speed reduced by 10 ft when encumbered
- Speed reduced by 20 ft when heavily encumbered
- Speed 0 when overloaded
- Movement card changes to yellow with penalty indicator when affected

**AC Breakdown Improvements**:
- Light armor: adds full DEX modifier
- Medium armor: DEX modifier capped at +2
- Heavy armor: no DEX modifier

**Text Visibility Fix**:
- Replaced constrained ScrollArea components with expandable details elements
- All racial traits, subclass features, and background descriptions now fully visible
- Click to expand/collapse for organized display