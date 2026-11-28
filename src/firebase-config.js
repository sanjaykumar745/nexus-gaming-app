import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

// Public Firebase Web App configuration (safe for client-side use; never put service-account keys here)
export const firebaseConfig = {
  apiKey: 'AIzaSyDUvltYNr0n_wvD_QfHZe90pzX2VpB1TFI',
  authDomain: 'nexus-gaming-a23f6.firebaseapp.com',
  databaseURL:
    'https://nexus-gaming-a23f6-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'nexus-gaming-a23f6',
  storageBucket: 'nexus-gaming-a23f6.firebasestorage.app',
  messagingSenderId: '747873783207',
  appId: '1:747873783207:web:ac65c8414108ab8a177a82',
  measurementId: 'G-0DV7TJDB5C',
};

// Verified Admin Firebase Auth UID (matches database.rules.json)
export const ADMIN_UID = 'QPEiTtZqvAWiKI0ixjuAOIrIHcL2';

// Initialize Firebase App once
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Connect Firebase Authentication (Email/Password)
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Connect Firebase Realtime Database using the configured databaseURL
export const database = getDatabase(app, firebaseConfig.databaseURL);
