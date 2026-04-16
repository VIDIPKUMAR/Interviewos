/**
 * InterviewOS — Next.js Middleware
 *
 * Clerk's middleware runs on every matched request.
 * Public routes (landing page, API routes) are accessible without auth.
 * All other routes require a Clerk session.
 *
 * Clerk handles the redirect-to-sign-in automatically when a user
 * hits a protected route without a valid session.
 */

import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

// Routes that are accessible without signing in
const isPublicRoute = createRouteMatcher([
  '/',              // Landing page
  '/api/health',   // Backend health check
]);

export default clerkMiddleware(async (auth, req) => {
  // Protect everything except public routes
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Run on all paths except Next.js internals and static files
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
