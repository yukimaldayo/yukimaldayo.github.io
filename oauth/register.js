// アプリ登録ページ（/oauth/）
// アプリ登録にはYukimal IDログインが必須です。同じドメインの /yukimalid/ で
// ログインしていれば、そのまま使えます。
// 【features3】「連携済みアプリ」（自分がログインを許可したアプリ）の一覧と
// 取り消しもこのページで扱います。自分が登録したアプリの一覧とは別物です。
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { firebaseConfig, callApi } from "./config.js";
import { setupLegalLinks } from "./legal.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
let currentUser = null;

setupLegalLinks();

function setFormEnabled(enabled) {
  ["appName", "redirectUris", "registerBtn"].forEach(function (id) {
    document.getElementById(id).disabled = !enabled;
  });
}

function showMsg(text, isError) {
  const msg = document.getElementById("registerMsg");
  msg.textContent = text;
  msg.className = "msg" + (isError ? " error" : "");
}

onAuthStateChanged(auth, function (user) {
  currentUser = user || null;
  const status = document.getElementById("authStatus");
  const guide = document.getElementById("authLoginGuide");
  if (user) {
    status.textContent = "Yukimal IDでログイン中です。アプリを登録していただけます。";
    guide.hidden = true;
    setFormEnabled(true);
    loadApps();
    loadConsents();
  } else {
    status.textContent = "アプリ登録にはYukimal IDでのログインが必要です。";
    guide.hidden = false;
    setFormEnabled(false);
    document.getElementById("appList").innerHTML =
      "<p>ログインすると、登録済みアプリが表示されます。</p>";
    document.getElementById("consentList").innerHTML =
      "<p>連携済みアプリの確認には、Yukimal IDでのログインが必要です。ログインしてから、このページに戻ってください。</p>";
    showConsentMsg("", false);
  }
});

document.getElementById("registerBtn").addEventListener("click", async function () {
  if (!currentUser) return;
  const name = document.getElementById("appName").value.trim();
  const uris = document.getElementById("redirectUris").value
    .split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
  if (!name) { showMsg("アプリ名を入力してください。", true); return; }
  if (!uris.length) { showMsg("リダイレクトURIを1つ以上入力してください。", true); return; }
  setFormEnabled(false);
  showMsg("発行しています…", false);
  try {
    const idToken = await currentUser.getIdToken();
    const res = await callApi({ action: "registerApp", idToken: idToken, name: name, redirectUris: uris });
    if (!res.ok) {
      showMsg(res.message || "登録に失敗しました。", true);
      return;
    }
    document.getElementById("issuedClientId").textContent = res.clientId;
    document.getElementById("issuedClientSecret").textContent = res.clientSecret;
    document.getElementById("issuedBox").hidden = false;
    showMsg("アプリを登録しました。", false);
    loadApps();
  } catch (e) {
    showMsg("通信に失敗しました。もう一度お試しください。", true);
  } finally {
    setFormEnabled(true);
  }
});

async function loadApps() {
  if (!currentUser) return;
  const list = document.getElementById("appList");
  try {
    const idToken = await currentUser.getIdToken();
    const res = await callApi({ action: "listApps", idToken: idToken });
    if (!res.ok) {
      list.textContent = res.message || "一覧の取得に失敗しました。";
      return;
    }
    list.innerHTML = "";
    if (!res.apps.length) {
      list.innerHTML = "<p>登録済みアプリはまだありません。</p>";
      return;
    }
    res.apps.forEach(function (appInfo) {
      const div = document.createElement("div");
      div.className = "app-item";
      const title = document.createElement("strong");
      title.textContent = appInfo.name;
      div.appendChild(title);
      const idLine = document.createElement("div");
      idLine.textContent = "clientId: " + appInfo.clientId;
      div.appendChild(idLine);
      const uriLine = document.createElement("div");
      uriLine.textContent = "リダイレクトURI: " + appInfo.redirectUris.join(" / ");
      div.appendChild(uriLine);
      const delBtn = document.createElement("button");
      delBtn.textContent = "削除する";
      delBtn.className = "danger";
      let armed = false;
      delBtn.addEventListener("click", async function () {
        if (!armed) {
          armed = true;
          delBtn.textContent = "本当に削除しますか？もう一度押してください";
          return;
        }
        delBtn.disabled = true;
        try {
          const token = await currentUser.getIdToken();
          const delRes = await callApi({ action: "deleteApp", idToken: token, clientId: appInfo.clientId });
          if (delRes.ok) {
            loadApps();
          } else {
            delBtn.disabled = false;
            delBtn.textContent = delRes.message || "削除に失敗しました";
          }
        } catch (e) {
          delBtn.disabled = false;
          delBtn.textContent = "通信に失敗しました";
        }
      });
      div.appendChild(delBtn);
      list.appendChild(div);
    });
  } catch (e) {
    list.textContent = "通信に失敗しました。";
  }
}

// ---- 連携済みアプリ（自分がログインを許可したアプリ）【features3】 ----

function showConsentMsg(text, isError) {
  const msg = document.getElementById("consentMsg");
  msg.textContent = text;
  msg.className = "msg" + (isError ? " error" : "");
}

function formatGrantedAt(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ja-JP", {
    year: "numeric", month: "long", day: "numeric"
  });
}

async function loadConsents() {
  if (!currentUser) return;
  const list = document.getElementById("consentList");
  try {
    const idToken = await currentUser.getIdToken();
    const res = await callApi({ action: "listConsents", idToken: idToken });
    if (!res.ok) {
      list.textContent = res.message || "連携済みアプリの取得に失敗しました。";
      return;
    }
    list.innerHTML = "";
    if (!res.consents.length) {
      list.innerHTML =
        "<p>連携済みアプリはまだありません。" +
        "（この一覧の機能が追加される前に連携したアプリは、記録が無いため表示されません）</p>";
      return;
    }
    res.consents.forEach(function (consent) {
      const div = document.createElement("div");
      div.className = "app-item";
      const title = document.createElement("strong");
      title.textContent = consent.appName || "（名前不明のアプリ）";
      div.appendChild(title);
      if (consent.appExists === false) {
        const goneLine = document.createElement("div");
        goneLine.textContent = "このアプリは現在存在しません（削除済みの可能性があります）。";
        div.appendChild(goneLine);
      }
      const dateText = formatGrantedAt(consent.grantedAt);
      if (dateText) {
        const dateLine = document.createElement("div");
        dateLine.textContent = "連携日: " + dateText;
        div.appendChild(dateLine);
      }
      const revokeBtn = document.createElement("button");
      revokeBtn.textContent = "連携を取り消す";
      revokeBtn.className = "danger";
      // 確認ダイアログ（ページ内表示。window.confirm は使わない既存方針に合わせる）
      const confirmBox = document.createElement("div");
      confirmBox.hidden = true;
      confirmBox.setAttribute("role", "alertdialog");
      const confirmText = document.createElement("p");
      confirmText.textContent =
        "「" + (consent.appName || "このアプリ") + "」との連携を取り消しますか？" +
        "取り消すと、このアプリではYukimal IDでログインできなくなります。";
      confirmBox.appendChild(confirmText);
      const yesBtn = document.createElement("button");
      yesBtn.textContent = "はい、取り消します";
      yesBtn.className = "danger";
      const noBtn = document.createElement("button");
      noBtn.textContent = "キャンセル";
      confirmBox.appendChild(yesBtn);
      confirmBox.appendChild(noBtn);

      revokeBtn.addEventListener("click", function () {
        revokeBtn.hidden = true;
        confirmBox.hidden = false;
      });
      noBtn.addEventListener("click", function () {
        confirmBox.hidden = true;
        revokeBtn.hidden = false;
      });
      yesBtn.addEventListener("click", async function () {
        yesBtn.disabled = true;
        noBtn.disabled = true;
        try {
          const token = await currentUser.getIdToken();
          const revokeRes = await callApi({
            action: "revokeConsent", idToken: token, clientId: consent.clientId
          });
          if (revokeRes.ok) {
            showConsentMsg(
              "「" + (consent.appName || "アプリ") + "」との連携を取り消しました。", false);
            loadConsents();
          } else {
            yesBtn.disabled = false;
            noBtn.disabled = false;
            showConsentMsg(revokeRes.message || "取り消しに失敗しました。", true);
          }
        } catch (e) {
          yesBtn.disabled = false;
          noBtn.disabled = false;
          showConsentMsg("通信に失敗しました。もう一度お試しください。", true);
        }
      });
      div.appendChild(revokeBtn);
      div.appendChild(confirmBox);
      list.appendChild(div);
    });
  } catch (e) {
    list.textContent = "通信に失敗しました。";
  }
}
