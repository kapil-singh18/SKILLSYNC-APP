# SkillSync UX Audit — Typing & Focus Stability (Item 2)

Date: 2026-12-19  
Scope: Every `<input>`, `<textarea>`, `Input`, and `Textarea` across SkillSync client components (including auth, profile/settings, chat, global search, projects, opportunities, application tracker, resumes, jobs, assessments, mentoring sessions, modals, and drawers).

## Root Causes Found

1. **Modal & Drawer focus-stealing effect (`client/src/components/ui/Overlay.jsx`)**
   - **Cause**: `Modal` and `Drawer` declared `useEffect(..., [open, onClose])` where callers pass inline arrow functions (`onClose={() => ...}`). Every keystroke re-rendered the parent, produced a new `onClose` reference, re-ran the focus effect, and moved focus back to the dialog container or first focusable element—dropping focus from the active text field after a single character.
   - **Fix**: Stored `onClose` in a `useRef` updated inside an effect without dependencies, and changed the open/focus/keydown effect dependency array to `[open]` only. Added proper `Tab` / `Shift+Tab` focus trapping and restored focus to the previously active element on close.

2. **Mutable `key` props on editors & modal dialogs**
   - **`client/src/components/projects/TaskDrawer.jsx`** *(Module 9)*: Used `key={`${task.id}-${task.version}`}`. Whenever a background save, poll, or optimistic update bumped `task.version`, React unmounted and remounted the entire form, clearing focus and interrupting typing. Changed `resetKey` to `String(task.id)`.
   - **`client/src/components/projects/ProjectFormModal.jsx`** *(Module 9)*: Included `initialProject.version` in `resetKey`. Removed `.version` so the key is stable for the lifetime of editing a project.
   - **`client/src/components/opportunities/OpportunityFormModal.jsx`**: Used `initialData?.version` inside `key`. Removed `.version` so edits never remount the form.
   - **`client/src/components/applications/TrackerModal.jsx`**: Used `item?.updatedAt` inside `key`. Removed `.updatedAt` so edits never remount the modal form.
   - **`client/src/components/chat/RoomInfoDrawer.jsx`** *(Module 7)*: `EditRoomForm` used `key={`${room.id}-${room.updatedAt}`}`. Any room metadata update or socket event bumped `updatedAt` and unmounted the form mid-typing. Changed to `key={room.id}`.

3. **Missing ESLint guard against inline component definitions**
   - **Cause**: No static check prevented nested component definitions inside render functions (which remount subtrees and drop input focus on every parent state update).
   - **Fix**: Added `eslint-plugin-react` to `client/eslint.config.js` with `react/no-unstable-nested-components` set to `['error', { allowAsProps: true }]`.

## Verified Clean Areas

- **`ConnectModal.jsx`** *(Module 6)*: Keyed strictly on `${targetUser.id}-${type}` (stable while open).
- **`SessionsPage.jsx` modals**: Keyed strictly on session `id` (and static `mode` for finalize).
- **Auth forms** (`LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage`): Controlled inputs with module-scoped components and stable keys.
- **Global Search (`GlobalSearch.jsx`)**, **Chat message composer (`ChatPage.jsx`)**, **Jobs search (`JobsPage.jsx`)**, **Resumes rename**, and **Assessments**: Module-scoped components, no mutable keys on input wrappers.

## Automated Regression Coverage

- `client/src/test/typingRegression.test.jsx`: Types 15-character strings via `@testing-library/user-event` into fixed fields (`Modal`, `Drawer`, `TaskDrawer`, `ProjectFormModal`, `OpportunityFormModal`, `TrackerModal`, `GlobalSearch`) and asserts both the complete resulting value and that `document.activeElement` remains the exact same DOM node throughout typing.
- `npm --prefix client run lint` enforces `react/no-unstable-nested-components` as an error.
