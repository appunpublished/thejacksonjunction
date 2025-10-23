/**
 * firebase-init.js
 * Uses Firebase compat (easy for plain HTML/JS without bundlers)
 *
 * This file reads window.APP_CONFIG.firebaseConfig and creates
 * window.firebaseApp, window.auth, window.db
 */

(function(){
  if (!window.APP_CONFIG || !window.APP_CONFIG.firebaseConfig) {
    console.warn('APP_CONFIG missing. Please populate js/config.js with your Firebase config.');
    return;
  }
  try {
    window.firebaseApp = firebase.initializeApp(window.APP_CONFIG.firebaseConfig);
    window.auth = firebase.auth();
    window.db = firebase.firestore();
    console.log('Firebase initialized.');
  } catch (err) {
    console.error('Firebase init error:', err);
  }
})();
