// アプリ登録ページ（/oauth/）
// アプリ登録にはYukimal IDログインが必須です。同じドメインの /yukimalid/ で
// ログインしていれば、そのまま使えます。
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
  } else {
    status.textContent = "アプリ登録にはYukimal IDでのログインが必要です。";
    guide.hidden = false;
    setFormEnabled(false);
    document.getElementById("appList").innerHTML =
      "<p>ログインすると、登録済みアプリが表示されます。</p>";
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
