"use strict";

function api(payload) {
  return fetch(window.YUKICAPTCHA_API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  }).then(function (res) { return res.json(); });
}

document.getElementById("regBtn").addEventListener("click", function () {
  var name = document.getElementById("regName").value.trim();
  var origins = document.getElementById("regOrigins").value
    .split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
  var errEl = document.getElementById("regError");
  errEl.textContent = "";
  if (!window.__ycUser) {
    errEl.textContent = "サイト登録にはYukimal IDでのログインが必要です。ログインしてからもう一度お試しください";
    return;
  }
  window.__ycUser.getIdToken().then(function (idToken) {
    return api({ action: "register", name: name, origins: origins, idToken: idToken });
  }).then(function (data) {
    if (!data || !data.ok) {
      errEl.textContent = (data && data.message) || "登録できませんでした。入力内容をご確認ください";
      return;
    }
    document.getElementById("regResult").hidden = false;
    document.getElementById("siteKeyOut").textContent = data.siteKey;
    document.getElementById("secretKeyOut").textContent = data.secretKey;
    document.getElementById("demoSiteKey").value = data.siteKey;
    document.getElementById("verifySecret").value = data.secretKey;
  }).catch(function () {
    errEl.textContent = "通信エラーが発生いたしました。少し待ってからもう一度お試しください";
  });
});

document.getElementById("demoLoadBtn").addEventListener("click", function () {
  var siteKey = document.getElementById("demoSiteKey").value.trim();
  var wrap = document.getElementById("demoWidget");
  wrap.innerHTML = "";
  var el = document.createElement("div");
  el.className = "yukicaptcha";
  el.setAttribute("data-sitekey", siteKey);
  wrap.appendChild(el);
  window.YukiCaptcha.render();
});

document.addEventListener("yukicaptcha-success", function (e) {
  var out = document.getElementById("demoToken");
  out.hidden = false;
  out.textContent = "トークン: " + e.detail.token + "（2分間有効・一度きりです）";
  document.getElementById("verifyToken").value = e.detail.token;
});

document.getElementById("verifyBtn").addEventListener("click", function () {
  var secret = document.getElementById("verifySecret").value.trim();
  var token = document.getElementById("verifyToken").value.trim();
  var out = document.getElementById("verifyResult");
  api({ action: "verify", secret: secret, token: token }).then(function (data) {
    out.hidden = false;
    out.textContent = JSON.stringify(data, null, 2);
  }).catch(function () {
    out.hidden = false;
    out.textContent = "通信エラーが発生いたしました。少し待ってからもう一度お試しください";
  });
});
