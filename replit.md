# Habit Tracker Application

## Overview

This is a full-stack habit tracking application built with React frontend and Express backend. The application allows users to track daily habits, mark completions, take daily notes, and view their progress in a weekly format. It uses TypeScript throughout the stack for type safety, includes a modern UI built with shadcn/ui components, and features user authentication via Replit Auth with PostgreSQL database persistence.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite for fast development and optimized builds
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: TanStack Query (React Query) for server state management
- **UI Framework**: shadcn/ui components built on Radix UI primitives
- **Styling**: Tailwind CSS with CSS variables for theming
- **Authentication**: Replit Auth with useAuth hook

### Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ES modules
- **Database**: PostgreSQL with Drizzle ORM (DatabaseStorage implementation)
- **Database Provider**: Neon Database (serverless PostgreSQL)
- **Authentication**: Replit OpenID Connect with Passport.js
- **Session Management**: PostgreSQL session store with connect-pg-simple

### Development Setup
- **Package Manager**: npm with lockfile version 3
- **Development Server**: Vite dev server with hot module replacement
- **Build Process**: Vite for client build, esbuild for server bundling
- **TypeScript**: Strict mode enabled with path mapping for imports

## Key Components

### Database Schema (`shared/schema.ts`)
- **Sessions**: PostgreSQL session storage for Replit Auth (sid, sess, expire)
- **Users**: Replit Auth user data (id, email, firstName, lastName, profileImageUrl, timestamps)
- **Habits**: User habits with ordering support (id, name, userId, order)
- **Habit Completions**: Daily completion tracking (id, habitId, date, completed)
- **Daily Notes**: Date-specific notes (id, date, notes, userId)

### API Endpoints (`server/routes.ts`)
- **Authentication**:
  - `GET /api/auth/user` - Get current authenticated user
  - `GET /api/login` - Initiate Replit Auth login
  - `GET /api/logout` - Logout and clear session
  - `GET /api/callback` - OAuth callback handler
- **Habits**: 
  - `GET /api/habits` - Fetch user habits (auto-creates defaults for new users)
  - `PATCH /api/habits/:id` - Update habit name
- **Completions**:
  - `GET /api/habit-completions` - Fetch completions for date range
  - `POST /api/habit-completions` - Toggle habit completion
- **Notes**:
  - `GET /api/daily-notes` - Fetch notes for date range
  - `POST /api/daily-notes` - Update daily notes
- **Export**:
  - `GET /api/export` - Export data for ChatGPT analysis

### Storage Layer (`server/storage.ts`)
- **Interface**: IStorage defining all database operations
- **Implementation**: DatabaseStorage using PostgreSQL with Drizzle ORM
- **Authentication Support**: User upsert operations for Replit Auth integration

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

## Recent Changes

- **August 11, 2025**: Implemented controlled automatic habit template copying
  - Fixed critical bug where clicking individual habits triggered unwanted automatic copying
  - Added intelligent habit template copying that only triggers during week navigation
  - Created separate API endpoint control with `autoTemplate=true` query parameter
  - Modified navigation functions (`handleNextWeek`, `handlePreviousWeek`) to check for empty weeks
  - When navigating to a week with no habits, system automatically copies from most recent week with habits
  - Template copying only occurs during explicit week navigation, not when interacting with individual habits
  - Added backend methods: `getHabitsForWeekWithAutoTemplate()`, `findMostRecentWeekWithHabits()`
  - Frontend includes intelligent cache invalidation to immediately show copied habits
  - Fixed race condition that caused multiple habits to be marked complete when clicking single habits
  - Individual habit completion now works correctly without triggering bulk habit creation

- **August 9, 2025**: Fixed progress chart data consistency issues
  - Resolved chart displaying incorrect percentages (72%, 50%) while main stats showed correct 69%
  - Implemented chart data override system to use main weekly progress calculations for current week
  - Chart now uses same calculation method as main stats: total completed ÷ sum of individual habit weekly targets × 100
  - Both main display and progress chart now show identical, accurate percentages based on individual habit targets
  - Ensured single source of truth for progress calculations to prevent data inconsistencies

- **August 7, 2025**: Implemented true week-scoped habit management system
  - Created `weeklyHabits` junction table to track which habits exist in which specific weeks
  - Replaced creation-date filtering with per-week habit tracking for complete independence
  - Updated API routes to use `weekStartDate` parameter for all habit operations:
    * `GET /api/pods/{podId}/members/{memberId}/habits?weekStartDate={date}` - Get habits for specific week
    * `POST /api/pods/{podId}/members/{memberId}/habits` - Create habit for specific week (requires `weekStartDate`)
    * `DELETE /api/pods/{podId}/members/{memberId}/habits/{habitId}?weekStartDate={date}` - Delete habit from specific week only
    * `PATCH /api/pods/{podId}/members/{memberId}/habits/reorder` - Reorder habits using `weeklyHabitIds` and `weekStartDate`
  - Updated frontend to work with week-scoped API endpoints with proper cache invalidation
  - Migrated 34 existing habits to new weekly habits system automatically
  - Now supports the requested behaviors:
    * Adding habits only affects the selected week (past, present, or future)
    * Deleting habits from one week doesn't affect other weeks
    * Each week can have completely independent habit lists
  - Enhanced type definitions with `WeeklyHabit` type including `weeklyHabitId` for proper drag-and-drop
  - Updated storage layer with new methods: `getHabitsForWeek()`, `createHabitForWeek()`, `deleteHabitFromWeek()`, `addExistingHabitToWeek()`, `copyHabitsToWeek()`

- **August 6, 2025**: Successfully implemented working drag-and-drop habit reordering functionality
  - Added @dnd-kit library integration with pointer and keyboard sensors with 1px activation distance
  - Created SortableHabitRow component for desktop grid layout with grip handles (⋮⋮ icon)
  - Created SortableHabitCard component for mobile card layout with grip handles
  - Added backend endpoint `PATCH /api/pods/{podId}/members/{memberId}/habits/reorder` for persisting new order
  - Fixed critical CSS Grid collision detection issue by restructuring drag components
  - Resolved `overId: undefined` issue by moving drag attributes from `contents` wrapper to habit name cell
  - Both desktop and mobile views now support smooth, intuitive drag-and-drop habit reordering
  - New habit order is automatically saved and persists across sessions with optimistic updates
  - Users can drag habits by grabbing the grip icon and dropping them in the desired position

- **August 5, 2025**: Fixed weekly progress chart calculation accuracy issues
  - Resolved bug where current week showed 9% instead of 29% (10/35 completed) on progress chart
  - Fixed discrepancy between quarterly data (incomplete) and current week data (accurate) 
  - Chart now uses main stats calculation for current week when available, overriding incomplete quarterly data
  - Resolved historical Week 5 issue where it showed different percentages when navigating between weeks
  - Each week's percentage now calculates independently and remains fixed regardless of navigation
  - Both current and historical weekly percentages are now accurate and consistent

- **August 5, 2025**: Added admin user assignment, pod deletion, and pod ownership model
  - Implemented pod ownership model where first member becomes pod owner:
    * Pod owners can modify their own pods (add/remove members, delete pod)
    * Admins can modify all pods regardless of ownership
    * Admin interface shows ownership badges and respects permissions
  - Added admin and pod owner API endpoints for user and pod management:
    * `GET /api/admin/users` - Fetch all system users (admin only)
    * `POST /api/admin/pods/:podId/members` - Add user to pod (admin or pod owner)
    * `DELETE /api/admin/pods/:podId/members/:memberId` - Remove user from pod (admin or pod owner)
    * `DELETE /api/admin/pods/:podId` - Delete entire pod with cascading data removal (admin or pod owner)
  - Enhanced admin dashboard with comprehensive management controls:
    * Permission-based UI that shows/hides actions based on user access level
    * "Assign User to Pod" button with dialog interface for user assignment
    * Pod deletion buttons with confirmation dialog and warning about data loss
    * Ownership badges showing "Admin Owner" vs "Owner" status
    * "No access" indicators for pods user cannot modify
    * Dropdown selectors for pod and user selection with validation
    * Display name input for custom pod member names
    * Validation for pod capacity (5 member limit) and duplicate membership
    * Success/error toast notifications for all operations
  - Added storage methods: `getAllUsers()`, `addUserToPod()`, `removeUserFromPod()`, `deletePod()`, `canUserModifyPod()`
  - Pod deletion cascades to remove all associated data (members, habits, completions, notes, goals)
  - Cleaned up auto-generated sample data and disabled automatic habit creation
  - Fixed infinite re-render performance issues in habit tracker
  - Fixed DOM nesting warning in delete confirmation dialog

- **January 30, 2025**: Added weekly progress chart and sample data
  - Added Recharts-powered line chart below quarterly goals showing weekly completion rates
  - Chart dynamically updates based on selected week's quarter
  - Added comprehensive sample data for "Christian's Pod" with 4 members:
    * Christian (79.9% completion rate): Morning exercise, reading, meditation, hydration
    * Sarah (89.7% completion rate): Yoga, journaling, walking, no sugar diet
    * Mike (64.7% completion rate): Gym workouts, coding practice, sleep hygiene, reduced social media
    * Emma (54.6% completion rate): Running training, Spanish learning, cooking, family calls
  - Generated realistic Q3 2025 habit completion data (1,472 records) with varying success patterns
  - Added quarterly goals and daily notes for all pod members

- **January 29, 2025**: Added quarterly goals and pod timer functionality
  - Implemented quarterly goals system with database schema and API routes
  - Added quarterly goals UI section showing current quarter (2025-Q1) with editable text area
  - Built pod timer system that divides 60 minutes evenly among pod members
  - Added timer controls (start, pause, stop) with member selection dropdown
  - Sample quarterly goals data added for test users (Alice, Bob, Charlie)
  - Timer automatically calculates time per member based on pod size

- **January 28, 2025**: Implemented multi-user pod system
  - Added pod-based architecture supporting up to 5 users per pod
  - Created pods, podMembers, and updated habits/dailyNotes schemas
  - Migrated existing single-user data to pod-based structure
  - Updated storage layer and API routes for multi-user support
  - Each user gets automatic default pod creation on first login
  - Changed from tabs to dropdowns for better pod/user selection UX

## User Preferences

- **Communication style**: Simple, everyday language
- **Database**: PostgreSQL with per-user data isolation for security and scalability