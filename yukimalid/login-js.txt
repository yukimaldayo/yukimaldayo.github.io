import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getFirestore, doc, setDoc, getDoc, runTransaction, serverTimestamp, collection, addDoc, query, orderBy, limit, getDocs } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";
import {
  getAuth, GoogleAuthProvider, GithubAuthProvider, signInWithPopup,
  signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile,
  sendEmailVerification, sendPasswordResetEmail, deleteUser,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
  linkWithPopup, unlink, reload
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
  "auth/requires-recent-login": "安全のため、もう一度ログインしてからお試しください。",
  "auth/wrong-password": "現在のパスワードが正しくありません。",
  "auth/user-not-found": "そのメールアドレスのアカウントが見つかりませんでした。",
  "auth/too-many-requests": "試行回数が多すぎます。しばらく待ってからお試しください。",
  "auth/operation-not-allowed": "このログイン方法はまだ有効化されていません（未設定です）。",
  "auth/account-exists-with-different-credential": "同じメールアドレスのアカウントが、別のログイン方法で既に登録されています。先にその方法でログインしてから、アカウントページで連携してください。",
  "auth/credential-already-in-use": "そのアカウントは既に別のYukimal IDに連携されています。",
  "auth/provider-already-linked": "そのアカウントは既に連携されています。",
  "auth/no-such-provider": "その連携は見つかりませんでした。",
  "auth/popup-blocked": "ポップアップがブロックされました。ブラウザの設定で許可してください。",
  "auth/cancelled-popup-request": "ログイン画面がキャンセルされました。",
  "auth/network-request-failed": "通信に失敗しました。接続を確認してください。"
};
const showError = (e) => { msg.textContent = errors[e.code] || ("エラーが発生しました: " + e.code); };


// ---- ログイン履歴 ----
function shortUserAgent() {
  const ua = navigator.userAgent || "";
  let browser = "ブラウザ不明";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/.test(ua)) browser = "Opera";
  else if (/Firefox\//.test(ua)) browser = "Firefox";
  else if (/Chrome\//.test(ua)) browser = "Chrome";
  else if (/Safari\//.test(ua)) browser = "Safari";
  let os = "OS不明";
  if (/Windows/.test(ua)) os = "Windows";
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
  else if (/Android/.test(ua)) os = "Android";
  else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";
  return (browser + " / " + os).slice(0, 120);
}
// 記録に失敗してもログイン自体は止めない。IPアドレスは記録しない。
async function recordLogin(user, method) {
  try {
    await addDoc(collection(db, "loginHistory", user.uid, "entries"), {
      at: serverTimestamp(), ua: shortUserAgent(), method
    });
  } catch (e) { /* 履歴記録の失敗は無視する */ }
}
async function loadLoginHistory(user) {
  const list = document.getElementById("loginHistoryList");
  const empty = document.getElementById("loginHistoryEmpty");
  list.textContent = "";
  try {
    const snap = await getDocs(query(
      collection(db, "loginHistory", user.uid, "entries"),
      orderBy("at", "desc"), limit(20)));
    empty.hidden = !snap.empty;
    const methodNames = { password: "メール／パスワード", google: "Google", github: "GitHub" };
    snap.forEach((d) => {
      const v = d.data();
      const li = document.createElement("li");
      const when = v.at && v.at.toDate ? v.at.toDate().toLocaleString("ja-JP") : "日時不明";
      li.textContent = when + " ・ " + (methodNames[v.method] || v.method || "不明")
        + " ・ " + (v.ua || "");
      list.appendChild(li);
    });
  } catch (e) {
    empty.hidden = false;
    empty.textContent = "ログイン履歴を読み込めませんでした。";
  }
}

document.getElementById("googleBtn").onclick = async () => {
  msg.textContent = "";
  try {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    await recordLogin(cred.user, "google");
  } catch (e) { showError(e); }
};

const email = () => document.getElementById("email").value.trim();
const password = () => document.getElementById("password").value;

document.getElementById("loginBtn").onclick = async () => {
  msg.textContent = "";
  try {
    const cred = await signInWithEmailAndPassword(auth, email(), password());
    await recordLogin(cred.user, "password");
  } catch (e) { showError(e); }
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


document.getElementById("githubBtn").onclick = async () => {
  msg.textContent = "";
  try {
    const cred = await signInWithPopup(auth, new GithubAuthProvider());
    await recordLogin(cred.user, "github");
  } catch (e) { showError(e); }
};

// ---- パスワード再設定（ログイン画面） ----
document.getElementById("forgotBtn").onclick = () => {
  const box = document.getElementById("resetBox");
  box.hidden = !box.hidden;
  if (!box.hidden) {
    document.getElementById("resetEmail").value = email();
    document.getElementById("resetEmail").focus();
  }
};
document.getElementById("resetBtn").onclick = async () => {
  msg.textContent = "";
  const addr = document.getElementById("resetEmail").value.trim();
  if (!addr) { msg.textContent = "メールアドレスを入力してください。"; return; }
  try {
    await sendPasswordResetEmail(auth, addr);
    msg.textContent = "登録がある場合は、再設定用のメールを送信しました。メールをご確認ください。";
  } catch (e) { showError(e); }
};

// ---- メール確認の再確認 ----
document.getElementById("verifyReloadBtn").onclick = async () => {
  msg.textContent = "";
  try {
    await reload(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      msg.textContent = "メールアドレスの確認が完了しました。";
      location.reload();
    } else {
      msg.textContent = "まだ確認が完了していないようです。メールのリンクを開いてから、もう一度押してください。";
    }
  } catch (e) { showError(e); }
};

// ---- パスワード変更 ----
document.getElementById("changePasswordBtn").onclick = async () => {
  msg.textContent = "";
  const user = auth.currentUser;
  const current = document.getElementById("currentPassword").value;
  const next = document.getElementById("newPassword").value;
  const confirm = document.getElementById("newPasswordConfirm").value;
  if (!current) { msg.textContent = "現在のパスワードを入力してください。"; return; }
  if (next.length < 6) { msg.textContent = "新しいパスワードは6文字以上にしてください。"; return; }
  if (next !== confirm) { msg.textContent = "新しいパスワードと確認入力が一致しません。"; return; }
  try {
    const cred = EmailAuthProvider.credential(user.email, current);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, next);
    document.getElementById("currentPassword").value = "";
    document.getElementById("newPassword").value = "";
    document.getElementById("newPasswordConfirm").value = "";
    msg.textContent = "パスワードを変更しました。";
  } catch (e) { showError(e); }
};

// ---- アカウント連携 ----
const PROVIDERS = [
  { id: "password", name: "メール／パスワード" },
  { id: "google.com", name: "Google" },
  { id: "github.com", name: "GitHub" }
];
function refreshProviders(user) {
  const linked = new Set((user.providerData || []).map((v) => v.providerId));
  document.getElementById("providersText").textContent =
    "連携中: " + PROVIDERS.filter((v) => linked.has(v.id)).map((v) => v.name).join("、");
  document.getElementById("linkGoogleBtn").hidden = linked.has("google.com");
  document.getElementById("linkGithubBtn").hidden = linked.has("github.com");
  document.getElementById("unlinkGoogleBtn").hidden = !linked.has("google.com");
  document.getElementById("unlinkGithubBtn").hidden = !linked.has("github.com");
  const hasPassword = linked.has("password");
  document.getElementById("passwordFields").hidden = !hasPassword;
  document.getElementById("passwordNote").textContent = hasPassword
    ? "現在のパスワードで本人確認をしてから変更します。"
    : "このアカウントにはパスワードが設定されていません（Google／GitHubログインのみ）。パスワードはログイン画面の「パスワードを忘れた方はこちら」から設定できます。";
}
async function linkProvider(provider) {
  msg.textContent = "";
  try {
    await linkWithPopup(auth.currentUser, provider);
    await reload(auth.currentUser);
    refreshProviders(auth.currentUser);
    msg.textContent = "アカウントを連携しました。";
  } catch (e) { showError(e); }
}
document.getElementById("linkGoogleBtn").onclick = () => linkProvider(new GoogleAuthProvider());
document.getElementById("linkGithubBtn").onclick = () => linkProvider(new GithubAuthProvider());
function armUnlink(btnId, providerId, label) {
  let armed = false;
  document.getElementById(btnId).onclick = async (ev) => {
    const user = auth.currentUser;
    if ((user.providerData || []).length <= 1) {
      msg.textContent = "最後のログイン方法は解除できません。先に別の方法を連携してください。";
      return;
    }
    if (!armed) {
      armed = true;
      ev.currentTarget.textContent = label + "連携を本当に解除する（もう一度押す）";
      setTimeout(() => {
        armed = false;
        document.getElementById(btnId).textContent = label + "連携を解除する";
      }, 10000);
      return;
    }
    armed = false;
    ev.currentTarget.textContent = label + "連携を解除する";
    msg.textContent = "";
    try {
      await unlink(user, providerId);
      await reload(user);
      refreshProviders(user);
      msg.textContent = label + "連携を解除しました。";
    } catch (e) { showError(e); }
  };
}
armUnlink("unlinkGoogleBtn", "google.com", "Google");
armUnlink("unlinkGithubBtn", "github.com", "GitHub");

// ---- テーマ色プリセット / 背景画像 ----
const THEME_PRESETS = ["#1d9bf0", "#16a34a", "#db2777", "#ea580c", "#7c3aed", "#0891b2", "#ca8a04", "#111827"];
{
  const wrap = document.getElementById("themePresets");
  THEME_PRESETS.forEach((color) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "theme-preset";
    b.style.background = color;
    b.title = color;
    b.setAttribute("aria-label", "テーマ色 " + color);
    b.onclick = () => { document.getElementById("themeColor").value = color; };
    wrap.appendChild(b);
  });
}
let backgroundRemoved = false;
document.getElementById("backgroundRemoveBtn").onclick = (ev) => {
  backgroundRemoved = true;
  document.getElementById("backgroundFile").value = "";
  document.getElementById("backgroundPreview").hidden = true;
  ev.currentTarget.hidden = true;
  msg.textContent = "背景画像は「プロフィールを保存する」を押すと削除されます。";
};
document.getElementById("backgroundFile").addEventListener("change", (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  backgroundRemoved = false;
  const img = document.getElementById("backgroundPreview");
  img.src = URL.createObjectURL(file);
  img.hidden = false;
  document.getElementById("backgroundRemoveBtn").hidden = false;
});
async function readBackgroundData(file) {
  if (file.type === "image/gif") {
    if (file.size > 140 * 1024) throw new Error("background-gif-too-large");
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  const bitmap = await createImageBitmap(file);
  // 幅1200px程度まで縮小し、Firestoreの上限に配慮して数百KB以内に収める
  let width = Math.min(1200, bitmap.width);
  for (let attempt = 0; attempt < 6; attempt++) {
    const height = Math.max(1, Math.round(bitmap.height * width / bitmap.width));
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
    const data = canvas.toDataURL("image/jpeg", 0.8 - attempt * 0.1);
    if (data.length <= 400000) return data;
    width = Math.round(width * 0.75);
  }
  throw new Error("background-too-large");
}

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
      themeColor: document.getElementById("themeColor").value,
      updatedAt: serverTimestamp()
    };
    const file = document.getElementById("iconFile").files[0];
    if (file) {
      if (file.type === "image/gif") {
        if (file.size > 140 * 1024) {
          msg.textContent = "GIFアイコンは140KB以下にしてください。";
          return;
        }
        patch.iconData = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      } else {
        const bitmap = await createImageBitmap(file);
        const canvas = document.createElement("canvas");
        canvas.width = 128; canvas.height = 128;
        canvas.getContext("2d").drawImage(bitmap, 0, 0, 128, 128);
        patch.iconData = canvas.toDataURL("image/jpeg", 0.8);
      }
      // サポート側の既存表示用にも複製する。正は profiles。
      await setDoc(doc(db, "users", user.uid), { iconData: patch.iconData }, { merge: true });
    }
    const bgFile = document.getElementById("backgroundFile").files[0];
    if (bgFile) {
      try { patch.backgroundData = await readBackgroundData(bgFile); }
      catch (e) {
        if (e.message === "background-gif-too-large") {
          msg.textContent = "GIFの背景画像は140KB以下にしてください。"; return;
        }
        if (e.message === "background-too-large") {
          msg.textContent = "背景画像が大きすぎます。別の画像をお試しください。"; return;
        }
        throw e;
      }
    } else if (backgroundRemoved) {
      patch.backgroundData = "";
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
    document.getElementById("myProfileLink").href = "profile.html?u=" + encodeURIComponent(profile.username);
    document.getElementById("displayName").value = profile.displayName || "";
    document.getElementById("bio").value = profile.bio || "";
    document.getElementById("isDeveloper").checked = !!profile.isDeveloper;
    if (/^#[0-9a-fA-F]{6}$/.test(profile.themeColor || "")) {
      document.getElementById("themeColor").value = profile.themeColor;
    }
    if (profile.backgroundData) {
      const preview = document.getElementById("backgroundPreview");
      preview.src = profile.backgroundData;
      preview.hidden = false;
      document.getElementById("backgroundRemoveBtn").hidden = false;
    }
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
    const expired = until && until <= new Date();
    const active = (m.status === "banned" || m.status === "restricted") && !expired;
    const warnCount = m.warningCount != null ? m.warningCount : (m.warnCount || 0);
    if (warnCount || active) {
      const scopeNames = { "support": "サポート", "store-post": "ゲーム投稿", "community": "コミュニティ" };
      const lines = [];
      if (active && m.status === "banned") lines.push("状態: BAN中（無期限）");
      else if (active) lines.push("状態: 制限中");
      else lines.push("状態: 警告のみ（現在制限はありません）");
      lines.push("警告: " + warnCount + "回");
      if (active) {
        const scopes = (m.scopes || []).map((v) => scopeNames[v] || v);
        lines.push("制限範囲: " + (scopes.length ? scopes.join("／") : "指定なし"));
        lines.push("期限: " + (m.status === "banned" ? "無期限"
          : (until ? until.toLocaleString("ja-JP") + " まで" : "未設定")));
      }
      lines.push("理由: " + (m.reason ? m.reason : "（理由の記載なし）"));
      document.getElementById("moderationBox").hidden = false;
      document.getElementById("moderationText").textContent = lines.join("\n");
    }
  }
}

document.getElementById("logoutBtn").onclick = () => signOut(auth);

let deleteArmed = false;
document.getElementById("deleteBtn").onclick = async (ev) => {
  if (!deleteArmed) {
    deleteArmed = true;
    ev.currentTarget.textContent = "本当に削除する（もう一度押すと削除します）";
    msg.textContent = "アカウント削除は取り消せません。よければもう一度押してください。";
    setTimeout(() => {
      deleteArmed = false;
      document.getElementById("deleteBtn").textContent = "アカウントを削除する";
    }, 10000);
    return;
  }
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
    document.getElementById("verifyBox").hidden = user.emailVerified;
    document.getElementById("verifiedOk").hidden = !user.emailVerified;
    if (!user.emailVerified) {
      document.getElementById("verified").textContent =
        "⚠ メールアドレスが未確認です。確認メール内のリンクを開いてください。届いていない場合は再送できます。";
    }
    refreshProviders(user);
    loadLoginHistory(user);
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
