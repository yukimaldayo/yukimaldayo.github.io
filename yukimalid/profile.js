import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";

const firebaseConfig = {
  apiKey: "AIzaSyD4M-o7M8zPnoN2Ix8pYHA4PxUNgJw9AV0",
  authDomain: "yukimal-id.firebaseapp.com",
  projectId: "yukimal-id",
  storageBucket: "yukimal-id.firebasestorage.app",
  messagingSenderId: "900105392815",
  appId: "1:900105392815:web:70b424c3f67487b7f23a5a"
};
const app = initializeApp(firebaseConfig);
initializeAppCheck(app, {
  provider: new ReCaptchaV3Provider("6LcF_0UuAAAAADXgbguj3Pn9JHX0I4X7ueLLwdxW"),
  isTokenAutoRefreshEnabled: true
});
const db = getFirestore(app);

const loading = document.getElementById("loading");
const msg = document.getElementById("msg");

async function showProfile() {
  const params = new URLSearchParams(location.search);
  const name = (params.get("u") || "").trim().toLowerCase();
  if (!name) {
    loading.hidden = true;
    msg.textContent = "ユーザー名が指定されていません。URLの末尾に ?u=ユーザー名 を付けてください。";
    return;
  }
  try {
    const nameSnap = await getDoc(doc(db, "usernames", name));
    if (!nameSnap.exists()) {
      loading.hidden = true;
      msg.textContent = "そのユーザー名のプロフィールは見つかりませんでした。";
      return;
    }
    const profileSnap = await getDoc(doc(db, "profiles", nameSnap.data().uid));
    if (!profileSnap.exists()) {
      loading.hidden = true;
      msg.textContent = "そのユーザー名のプロフィールは見つかりませんでした。";
      return;
    }
    const p = profileSnap.data();
    const displayName = p.displayName || p.username;
    document.title = displayName + " (@" + p.username + ") - Yukimal ID";
    document.getElementById("displayName").textContent = displayName;
    document.getElementById("username").textContent = "@" + p.username;
    document.getElementById("developer").hidden = !p.isDeveloper;
    document.getElementById("bio").textContent = p.bio || "";
    const icon = document.getElementById("icon");
    const initialIcon = document.getElementById("initialIcon");
    if (p.iconData) {
      icon.src = p.iconData;
      icon.hidden = false;
      initialIcon.hidden = true;
    } else {
      icon.hidden = true;
      initialIcon.hidden = false;
      initialIcon.textContent = displayName.charAt(0).toUpperCase();
      initialIcon.style.background = "#888";
    }
    loading.hidden = true;
    document.getElementById("profileView").hidden = false;
  } catch (e) {
    loading.hidden = true;
    msg.textContent = "プロフィールを読み込めませんでした。";
  }
}

showProfile();
