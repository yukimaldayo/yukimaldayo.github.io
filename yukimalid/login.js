import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup,
  signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyD4M-o7M8zPnoN2Ix8pYHA4PxUNgJw9AV0"",
  authDomain: "yukimal-id.firebaseapp.com",
  projectId: "yukimal-id",
  storageBucket: "yukimal-id.firebasestorage.app",
  messagingSenderId: "900105392815",
  appId: "1:900105392815:web:70b424c3f67487b7f23a5a"
};

const auth = getAuth(initializeApp(firebaseConfig));
const msg = document.getElementById("msg");

const errors = {
  "auth/invalid-email": "メールアドレスの形式が正しくありません。",
  "auth/missing-password": "パスワードを入力してください。",
  "auth/weak-password": "パスワードは6文字以上にしてください。",
  "auth/email-already-in-use": "そのメールアドレスは既に登録されています。ログインしてください。",
  "auth/invalid-credential": "メールアドレスまたはパスワードが正しくありません。",
  "auth/popup-closed-by-user": "Googleの画面が閉じられました。",
  "auth/unauthorized-domain": "このドメインは承認済みドメインに登録されていません。"
};
const showError = (e) => { msg.textContent = errors[e.code] || ("エラーが発生しました: " + e.code); };

document.getElementById("googleBtn").onclick = async () => {
  msg.textContent = "";
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (e) { showError(e); }
};

const email = () => document.getElementById("email").value.trim();
const password = () => document.getElementById("password").value;

document.getElementById("loginBtn").onclick = async () => {
  msg.textContent = "";
  try { await signInWithEmailAndPassword(auth, email(), password()); }
  catch (e) { showError(e); }
};

document.getElementById("registerBtn").onclick = async () => {
  msg.textContent = "";
  try { await createUserWithEmailAndPassword(auth, email(), password()); }
  catch (e) { showError(e); }
};

document.getElementById("logoutBtn").onclick = () => signOut(auth);

onAuthStateChanged(auth, (user) => {
  document.getElementById("loggedOut").hidden = !!user;
  document.getElementById("loggedIn").hidden = !user;
  if (user) {
    document.getElementById("who").textContent =
      "ログイン中です: " + (user.displayName || user.email);
  }
});
