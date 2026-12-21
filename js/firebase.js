import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
const firebaseConfig={apiKey:"AIzaSyB_jJZdMdVIhy9OT8R9Z8XsbRTNCJpgtsY",authDomain:"lumina-82c5e.firebaseapp.com",projectId:"lumina-82c5e",storageBucket:"lumina-82c5e.firebasestorage.app",messagingSenderId:"941054906075",appId:"1:941054906075:web:bd4e4741a9c3c87a5a86fe"};
export const app=initializeApp(firebaseConfig); export const auth=getAuth(app); export const db=getFirestore(app); export const storage=getStorage(app);