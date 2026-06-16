# CodeSync

CodeSync is a collaborative code editor with real-time chat, video, whiteboard, and code execution support.

## Project layout

- `backend/` - Express server, MongoDB models, Socket.io, execution and AI services.
- `frontend/` - React + Vite UI, Monaco editor, socket client, collaboration views.

## Quick start

### Backend

1. Copy `.env.example` to `backend/.env` and fill in values.
2. Install dependencies:
   ```bash
   cd backend
   npm install
   ```
3. Start the backend:
   ```bash
   npm run dev
   ```

### Frontend

1. Copy `frontend/.env.example` to `frontend/.env` and update `VITE_API_URL` if your backend runs elsewhere.
2. Install dependencies:
   ```bash
   cd frontend
   npm install
   ```
3. Start the frontend:
   ```bash
   npm run dev
   ```

## Required environment variables

### Backend

- `MONGO_URI` - MongoDB connection string.
- `AUTH_SECRET` - Secret used for auth token signing.
- `FRONTEND_URL` - Public URL of the deployed frontend.
- `CORS_ORIGINS` - Comma-separated allowed origins for browser requests.

### Optional but recommended for production

- `TURN_URLS` - Comma-separated TURN server URLs for WebRTC reliability.
- `TURN_USERNAME` - TURN username.
- `TURN_CREDENTIAL` - TURN password.
- `JUDGE0_URL` - Judge0 endpoint for code execution.
- `JUDGE0_TOKEN` - Judge0 auth token if required.
- `PISTON_URL` - Piston endpoint for code execution.
- `PISTON_TOKEN` - Piston auth token if required.
- `GROQ_API_KEY` - API key for AI review and completion features.
- `GROQ_MODEL` - Optional model id for Groq chat completions.

### Frontend

- `VITE_API_URL` - Backend API URL, e.g. `http://localhost:5000/api`.

## Deployment notes

### CORS and frontend origin

The backend validates `FRONTEND_URL` and `CORS_ORIGINS`. In production, set `FRONTEND_URL` to the published frontend URL and add the same origin to `CORS_ORIGINS`.

### TURN server support

Video calls in production should use TURN servers. Set `TURN_URLS`, `TURN_USERNAME`, and `TURN_CREDENTIAL` to improve connectivity behind firewalls and strict NATs.

### Real code execution

The backend uses configured execution providers:

- `JUDGE0_URL`
- `PISTON_URL`

At least one execution provider is required in production. If none are configured, the run/code execution route returns an error rather than relying on AI simulation.

### AI features and security

- `GROQ_API_KEY` is only used on the backend.
- The frontend does not expose the AI key.
- Review and completion requests are proxied through backend API routes.

## Security and hardening

- Auth tokens are signed with `AUTH_SECRET`.
- Room settings enforce owner-only actions for kicking and deletion.
- Read-only mode prevents edits for non-owners.
- Rate limiting is enabled for auth and execution routes.
- CORS is restricted to configured origins.

## Recommended manual test flow

1. Register or log in from the frontend.
2. Create a new room.
3. Join the room from another browser or device.
4. Collaborate on code, send chat messages, and verify notifications.
5. Run code with stdin input.
6. Open the video call panel and verify ICE server connectivity.
7. Use the whiteboard panel to draw and confirm other clients see strokes.
8. Test room owner controls: read-only mode, kick user, and delete room.

## Notes

- If a production deployment uses `NODE_ENV=production`, the backend will require `MONGO_URI`, `AUTH_SECRET`, and `FRONTEND_URL`.
- Keep API secrets out of frontend source; only backend environment variables should contain provider keys.
