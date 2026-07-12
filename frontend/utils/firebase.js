// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_APIKEY,
  authDomain: "cortexai-d1548.firebaseapp.com",
  projectId: "cortexai-d1548",
  storageBucket: "cortexai-d1548.firebasestorage.app",
  messagingSenderId: "1011286011526",
  appId: "1:1011286011526:web:fa3ac2d50a7b936aaaeb07"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth=getAuth(app)
export const googleProvider=new GoogleAuthProvider()
