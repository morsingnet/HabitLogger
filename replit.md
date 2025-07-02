# Habit Tracker Application

## Overview

This is a full-stack habit tracking application built with React frontend and Express backend. The application allows users to track daily habits, mark completions, take daily notes, and view their progress in a weekly format. It uses TypeScript throughout the stack for type safety and includes a modern UI built with shadcn/ui components.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite for fast development and optimized builds
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: TanStack Query (React Query) for server state management
- **UI Framework**: shadcn/ui components built on Radix UI primitives
- **Styling**: Tailwind CSS with CSS variables for theming

### Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ES modules
- **Database**: PostgreSQL with Drizzle ORM
- **Database Provider**: Neon Database (serverless PostgreSQL)
- **Session Management**: In-memory storage with PostgreSQL session store support

### Development Setup
- **Package Manager**: npm with lockfile version 3
- **Development Server**: Vite dev server with hot module replacement
- **Build Process**: Vite for client build, esbuild for server bundling
- **TypeScript**: Strict mode enabled with path mapping for imports

## Key Components

### Database Schema (`shared/schema.ts`)
- **Users**: Basic user authentication (id, username, password)
- **Habits**: User habits with ordering support (id, name, userId, order)
- **Habit Completions**: Daily completion tracking (id, habitId, date, completed)
- **Daily Notes**: Date-specific notes (id, date, notes, userId)

### API Endpoints (`server/routes.ts`)
- `GET /api/habits` - Fetch user habits
- `PATCH /api/habits/:id` - Update habit name
- `GET /api/habit-completions` - Fetch completions for date range
- `POST /api/habit-completions` - Toggle habit completion
- `GET /api/daily-notes` - Fetch notes for date range
- `POST /api/daily-notes` - Update daily notes

### Storage Layer (`server/storage.ts`)
- **Interface**: IStorage defining all database operations
- **Implementation**: MemStorage for development (in-memory storage)
- **Future**: DrizzleStorage for production PostgreSQL integration

### Frontend Features
- **Weekly View**: Habit tracking in 7-day grid format
- **Habit Management**: Add, edit, and reorder habits
- **Daily Notes**: Rich text notes for each day
- **Navigation**: Week-by-week navigation
- **Export**: CSV export functionality for data portability

## Data Flow

1. **Client Requests**: React components use TanStack Query hooks
2. **API Layer**: Express routes handle HTTP requests with validation
3. **Storage Layer**: Abstract storage interface for data persistence
4. **Database**: PostgreSQL with Drizzle ORM for type-safe queries
5. **Response**: JSON responses with error handling

The application uses optimistic updates for habit completions and implements proper loading states throughout the UI.

## External Dependencies

### Core Dependencies
- **@neondatabase/serverless**: Serverless PostgreSQL database driver
- **drizzle-orm**: Type-safe SQL ORM with PostgreSQL dialect
- **@tanstack/react-query**: Server state management and caching
- **express**: Web application framework
- **zod**: Runtime type validation and schema parsing

### UI Dependencies
- **@radix-ui/***: Headless UI components for accessibility
- **tailwindcss**: Utility-first CSS framework
- **class-variance-authority**: Component variant management
- **lucide-react**: Icon library

### Development Dependencies
- **vite**: Build tool and development server
- **typescript**: Static type checking
- **@replit/vite-plugin-***: Replit-specific development tools

## Deployment Strategy

### Development Environment
- Vite dev server on port 5173 (default)
- Express API server with middleware for static file serving
- Hot module replacement for fast development cycles
- Replit-specific plugins for cloud development

### Production Build
1. **Client Build**: `vite build` outputs to `dist/public`
2. **Server Build**: `esbuild` bundles server to `dist/index.js`
3. **Database**: Drizzle migrations in `migrations/` directory
4. **Environment**: DATABASE_URL required for PostgreSQL connection

### Environment Variables
- `DATABASE_URL`: PostgreSQL connection string (required)
- `NODE_ENV`: development/production mode
- `REPL_ID`: Replit-specific identifier

## Changelog

- July 02, 2025. Initial setup

## User Preferences

Preferred communication style: Simple, everyday language.