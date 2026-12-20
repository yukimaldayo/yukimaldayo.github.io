import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getFirestore, doc, setDoc, getDoc, runTransaction, serverTimestamp, collection, getDocs } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup,
  signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile,
  sendEmailVerification, deleteUser
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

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
const auth = getAuth(app);
const db = getFirestore(app);
const msg = document.getElementById("msg");

const errors = {
  "auth/invalid-email": "メールアドレスの形式が正しくありません。",
  "auth/missing-password": "パスワードを入力してください。",
  "auth/weak-password": "パスワードは6文字以上にしてください。",
  "auth/email-already-in-use": "そのメールアドレスは既に登録されています。ログインしてください。",
  "auth/invalid-credential": "メールアドレスまたはパスワードが正しくありません。",
  "auth/popup-closed-by-user": "Googleの画面が閉じられました。",
  "auth/unauthorized-domain": "このドメインは承認済みドメインに登録されていません。",
  "auth/requires-recent-login": "安全のため、もう一度ログインしてからお試しください。"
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
  try {
    const cred = await createUserWithEmailAndPassword(auth, email(), password());
    await sendEmailVerification(cred.user);
    msg.textContent = "登録しました。確認メールを送信しましたので、メールをご確認ください。";
  } catch (e) { showError(e); }
};

document.getElementById("verifyBtn").onclick = async () => {
  msg.textContent = "";
  try {
    await sendEmailVerification(auth.currentUser);
    msg.textContent = "確認メールを送信しました。メールをご確認ください。";
  } catch (e) { showError(e); }
};

const RESERVED = new Set(["admin","support","official","yukimal-official","yukimal_id","system","moderator","staff"]);

document.getElementById("claimUsernameBtn").onclick = async () => {
  msg.textContent = "";
  const user = auth.currentUser;
  const username = document.getElementById("username").value.trim();
  const lower = username.toLowerCase();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    msg.textContent = "ユーザー名は英数字と _ の3〜20文字にしてください。"; return;
  }
  if (RESERVED.has(lower)) {
    msg.textContent = "そのユーザー名は使えません。"; return;
  }
  try {
    await runTransaction(db, async (tx) => {
      const nameRef = doc(db, "usernames", lower);
      const profileRef = doc(db, "profiles", user.uid);
      const [nameSnap, profileSnap] = await Promise.all([tx.get(nameRef), tx.get(profileRef)]);
      if (nameSnap.exists()) throw new Error("username-taken");
      if (profileSnap.exists() && profileSnap.data().username) throw new Error("already-has-username");
      tx.set(nameRef, { uid: user.uid, createdAt: serverTimestamp() });
      tx.set(profileRef, {
        username, usernameLower: lower,
        displayName: user.displayName || username,
        bio: "", iconData: "", isDeveloper: false,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp()
      });
    });
    msg.textContent = "ユーザー名を登録しました。";
    location.reload();
  } catch (e) {
    if (e.message === "username-taken") msg.textContent = "そのユーザー名は既に使われています。";
    else if (e.message === "already-has-username") msg.textContent = "既にユーザー名が登録されています。";
    else showError(e);
  }
};

document.getElementById("profileBtn").onclick = async () => {
  msg.textContent = "";
  try {
    const user = auth.currentUser;
    const patch = {
      displayName: document.getElementById("displayName").value.trim().slice(0, 40),
      bio: document.getElementById("bio").value.trim().slice(0, 300),
      isDeveloper: document.getElementById("isDeveloper").checked,
      updatedAt: serverTimestamp()
    };
    const file = document.getElementById("iconFile").files[0];
    if (file) {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = 128; canvas.height = 128;
      canvas.getContext("2d").drawImage(bitmap, 0, 0, 128, 128);
      patch.iconData = canvas.toDataURL("image/jpeg", 0.8);
      // サポート側の既存表示用にも複製する。正は profiles。
      await setDoc(doc(db, "users", user.uid), { iconData: patch.iconData }, { merge: true });
    }
    await setDoc(doc(db, "profiles", user.uid), patch, { merge: true });
    await updateProfile(user, { displayName: patch.displayName || null });
    msg.textContent = "保存しました。";
    location.reload();
  } catch (e) { showError(e); }
};

async function loadAccount(user) {
  const profileSnap = await getDoc(doc(db, "profiles", user.uid)).catch(() => null);
  const profile = profileSnap && profileSnap.exists() ? profileSnap.data() : null;
  document.getElementById("usernameSetup").hidden = !!(profile && profile.username);
  document.getElementById("profileBox").hidden = !(profile && profile.username);
  if (profile && profile.username) {
    document.getElementById("publicId").textContent = "ID: @" + profile.username;
    document.getElementById("displayName").value = profile.displayName || "";
    document.getElementById("bio").value = profile.bio || "";
    document.getElementById("isDeveloper").checked = !!profile.isDeveloper;
    if (profile.iconData) {
      const icon = document.getElementById("icon");
      icon.src = profile.iconData; icon.hidden = false;
      document.getElementById("initialIcon").hidden = true;
    }
  }
  const modSnap = await getDoc(doc(db, "moderation", user.uid)).catch(() => null);
  if (modSnap && modSnap.exists()) {
    const m = modSnap.data();
    const until = m.until && m.until.toDate ? m.until.toDate() : (m.until ? new Date(m.until) : null);
    const active = m.status && m.status !== "warned" && (!until || until > new Date());
    if (m.warnCount || active) {
      document.getElementById("moderationBox").hidden = false;
      document.getElementById("moderationText").textContent =
        "警告: " + (m.warnCount || 0) + "回" +
        (active ? " / 制限中: " + (m.scopes || []).join(", ") : "") +
        (until ? " / 期限: " + until.toLocaleString("ja-JP") : "") +
        (m.reason ? " / 理由: " + m.reason : "");
    }
  }
  const list = document.getElementById("libraryList");
  try {
    const games = await getDocs(collection(db, "library", user.uid, "games"));
    list.innerHTML = "";
    if (games.empty) {
      const li = document.createElement("li");
      li.textContent = "まだゲームがありません。";
      list.appendChild(li);
    } else {
      games.forEach((g) => {
        const li = document.createElement("li");
        li.textContent = g.id + "（" + (g.data().source || "入手") + "）";
        list.appendChild(li);
      });
    }
  } catch (e) {
    list.innerHTML = "<li>ライブラリを読み込めませんでした。</li>";
  }
}

document.getElementById("logoutBtn").onclick = () => signOut(auth);

document.getElementById("deleteBtn").onclick = async () => {
  if (!confirm("アカウントを削除しますか？この操作は取り消せません。")) return;
  msg.textContent = "";
  try {
    await deleteUser(auth.currentUser);
    msg.textContent = "アカウントを削除しました。";
  } catch (e) { showError(e); }
};

onAuthStateChanged(auth, (user) => {
  document.getElementById("loading").hidden = true;
  document.getElementById("loggedOut").hidden = !!user;
  document.getElementById("loggedIn").hidden = !user;
  if (user) {
    document.getElementById("who").textContent =
      "ログイン中です: " + (user.displayName || user.email);
    document.getElementById("verified").textContent =
      user.emailVerified ? "メールアドレスは確認済みです。" : "メールアドレスは未確認です。";
    document.getElementById("verifyBtn").hidden = user.emailVerified;
    document.getElementById("displayName").value = user.displayName || "";
    loadAccount(user);
    const icon = document.getElementById("icon");
    getDoc(doc(db, "users", user.uid)).then((snap) => {
      const data = snap.exists() ? snap.data().iconData : null;
      if (data) { icon.src = data; icon.hidden = false;
        document.getElementById("initialIcon").hidden = true; }
    }).catch(() => {});
    const initialIcon = document.getElementById("initialIcon");
    icon.hidden = !user.photoURL;
    initialIcon.hidden = !!user.photoURL;
    if (user.photoURL) {
      icon.src = user.photoURL;
    } else {
      const name = user.displayName || user.email || "?";
      initialIcon.textContent = name.charAt(0).toUpperCase();
      const colors = ["#e53935", "#8e24aa", "#3949ab", "#00897b", "#fb8c00", "#6d4c41", "#546e7a"];
      let hash = 0;
      for (const c of name) hash = (hash * 31 + c.codePointAt(0)) >>> 0;
      initialIcon.style.background = colors[hash % colors.length];
    }
  }
});
