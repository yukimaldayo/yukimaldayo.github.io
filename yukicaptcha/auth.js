// YukiCAPTCHA サイト登録用: Yukimal ID（Firebase Auth）ログイン状態の確認
// 同じドメイン（yukimaldayo.github.io）の /yukimalid/ でログインしていれば、そのまま使えます。
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyD4M-o7M8zPnoN2Ix8pYHA4PxUNgJw9AV0",
  authDomain: "yukimal-id.firebaseapp.com",
  projectId: "yukimal-id",
  storageBucket: "yukimal-id.firebasestorage.app",
  messagingSenderId: "900105392815",
  appId: "1:900105392815:web:70b424c3f67487b7f23a5a"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

function setRegisterEnabled(enabled) {
  ["regName", "regOrigins", "regBtn"].forEach(function (id) {
    document.getElementById(id).disabled = !enabled;
  });
}

onAuthStateChanged(auth, function (user) {
  window.__ycUser = user || null;
  var status = document.getElementById("authStatus");
  var guide = document.getElementById("authLoginGuide");
  if (user) {
    status.textContent = "Yukimal IDでログイン中です。サイトを登録していただけます。";
    guide.hidden = true;
    setRegisterEnabled(true);
  } else {
    status.textContent = "サイト登録にはYukimal IDでのログインが必要です。";
    guide.hidden = false;
    setRegisterEnabled(false);
  }
});
