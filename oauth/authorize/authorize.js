// 認可ページ（/oauth/authorize/?client_id=...&redirect_uri=...&state=...）
// redirect_uri が登録値と完全一致する場合のみ、許可後にリダイレクトします。
// 一致しない場合はリダイレクトを一切行いません（オープンリダイレクト防止）。
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { firebaseConfig, callApi } from "../config.js";
import { setupLegalLinks } from "../legal.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

setupLegalLinks();

const params = new URLSearchParams(location.search);
const clientId = params.get("client_id") || "";
const redirectUri = params.get("redirect_uri") || "";
const state = params.get("state") || "";

const statusMsg = document.getElementById("statusMsg");
const errorMsg = document.getElementById("errorMsg");
let currentUser = null;
let myProfile = null;
let appVerified = false;

function showError(text) {
  statusMsg.hidden = true;
  document.getElementById("consentBox").hidden = true;
  errorMsg.textContent = text;
}

function redirectBack(extra) {
  const url = new URL(redirectUri);
  Object.keys(extra).forEach(function (key) {
    url.searchParams.set(key, extra[key]);
  });
  if (state) url.searchParams.set("state", state);
  location.href = url.toString();
}

async function init() {
  if (!clientId || !redirectUri) {
    showError("パラメータが不足しています（client_id / redirect_uri）。");
    return;
  }
  try {
    const res = await callApi({ action: "getApp", clientId: clientId, redirectUri: redirectUri });
    if (!res.ok) {
      showError(res.message || "アプリを確認できませんでした。");
      return;
    }
    appVerified = true;
    document.getElementById("appNameText").textContent = res.name;
    maybeShowConsent();
  } catch (e) {
    showError("通信に失敗しました。もう一度お試しください。");
  }
}

function maybeShowConsent() {
  if (!appVerified) return;
  if (!currentUser) {
    statusMsg.hidden = true;
    document.getElementById("loginGuide").hidden = false;
    return;
  }
  if (!myProfile) return; // プロフィール読み込み待ち
  statusMsg.hidden = true;
  document.getElementById("loginGuide").hidden = true;
  document.getElementById("consentBox").hidden = false;
  document.getElementById("profileDisplayName").textContent =
    myProfile.displayName || myProfile.username || "";
  document.getElementById("profileUsername").textContent =
    myProfile.username ? "@" + myProfile.username : "";
  const icon = document.getElementById("profileIcon");
  if (myProfile.iconData) icon.src = myProfile.iconData;
}

onAuthStateChanged(auth, async function (user) {
  currentUser = user || null;
  if (user) {
    try {
      const snap = await getDoc(doc(db, "profiles", user.uid));
      myProfile = snap.exists() ? snap.data() : {};
    } catch (e) {
      myProfile = {};
    }
  } else {
    myProfile = null;
  }
  maybeShowConsent();
});

document.getElementById("allowBtn").addEventListener("click", async function () {
  if (!currentUser || !appVerified) return;
  const allowBtn = document.getElementById("allowBtn");
  const denyBtn = document.getElementById("denyBtn");
  allowBtn.disabled = true;
  denyBtn.disabled = true;
  try {
    const idToken = await currentUser.getIdToken();
    const res = await callApi({
      action: "authorize",
      idToken: idToken,
      clientId: clientId,
      redirectUri: redirectUri,
      // 非公開アカウントの場合の代替検証用（バックエンドが所有を確認します）
      profile: {
        username: (myProfile && myProfile.username) || "",
        displayName: (myProfile && myProfile.displayName) || "",
        icon: (myProfile && myProfile.iconData) || ""
      }
    });
    if (!res.ok) {
      showError(res.message || "認可に失敗しました。");
      return;
    }
    redirectBack({ code: res.code });
  } catch (e) {
    allowBtn.disabled = false;
    denyBtn.disabled = false;
    errorMsg.textContent = "通信に失敗しました。もう一度お試しください。";
  }
});

document.getElementById("denyBtn").addEventListener("click", function () {
  if (!appVerified) return;
  redirectBack({ error: "access_denied" });
});

init();
