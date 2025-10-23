/**
 * auth.js
 * Simple wrappers for admin sign in/out using firebase auth (compat)
 */

async function signIn(email, password) {
  if (!window.auth) throw new Error('Auth not initialized. Ensure firebase-init.js loaded.');
  const cred = await auth.signInWithEmailAndPassword(email, password);
  return cred;
}

async function signOutAdmin() {
  if (!window.auth) return;
  await auth.signOut();
}

/**
 * Optionally, create initial admin user programmatically from admin page if you want:
 * NOTE: For security you should create initial users in Firebase Console or via a secure server.
 * The code below is intentionally commented because creating users client-side is not recommended.
 */

// async function createAdminUser(email, password) {
//   // Using admin SDK is safer. This method is not implemented here intentionally.
// }
