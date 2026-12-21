/*
 * YukiCAPTCHA ウィジェット
 *
 * 使い方（scriptタグ1つ）:
 *   <div class="yukicaptcha" data-sitekey="ykc_site_XXXX"></div>
 *   <script src="https://yukimaldayo.github.io/captcha/yukicaptcha.js"
 *           data-api="https://script.google.com/macros/s/XXXX/exec" async defer></script>
 *
 * 成功すると、同じフォーム内に hidden input name="yukicaptcha-token" が入ります。
 * サイト側サーバーで secretKey と一緒に verify してください（README参照）。
 * data-callback="関数名" を付けると成功時に window[関数名](token) が呼ばれます。
 */
(function () {
  "use strict";

  var scriptEl = document.currentScript;
  var API_URL = (scriptEl && scriptEl.getAttribute("data-api")) ||
    window.YUKICAPTCHA_API_URL || "";

  var CSS = [
    ".yukicaptcha{font-family:sans-serif;color:#222}",
    ".yc-box{display:inline-flex;align-items:center;gap:12px;border:1px solid #ccc;border-radius:8px;padding:14px 16px;background:#fff;cursor:pointer;min-width:260px;box-sizing:border-box}",
    ".yc-check{width:26px;height:26px;border:2px solid #888;border-radius:4px;display:inline-flex;align-items:center;justify-content:center;font-size:20px;color:#2e7d32;flex:none;background:#fff}",
    ".yc-box.yc-done{cursor:default}",
    ".yc-box.yc-done .yc-check{border-color:#2e7d32}",
    ".yc-label{font-size:15px}",
    ".yc-brand{margin-left:auto;text-align:right;font-size:11px;color:#666;line-height:1.3}",
    ".yc-brand b{display:block;font-size:13px;color:#333}",
    ".yc-panel{margin-top:10px;border:1px solid #ccc;border-radius:8px;background:#fff;padding:14px;max-width:340px;box-sizing:border-box}",
    ".yc-prompt{font-weight:bold;margin:0 0 10px}",
    ".yc-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}",
    ".yc-tile{border:2px solid #ddd;border-radius:6px;background:#fafafa;padding:6px;cursor:pointer;aspect-ratio:1}",
    ".yc-tile.yc-selected{border-color:#1e88e5;background:#e3f2fd}",
    ".yc-textimg{border:1px solid #ddd;border-radius:6px;overflow:hidden}",
    ".yc-input{width:100%;box-sizing:border-box;padding:10px;font-size:16px;margin-top:10px;border:1px solid #ccc;border-radius:6px}",
    ".yc-actions{display:flex;gap:8px;margin-top:12px}",
    ".yc-btn{border:1px solid #bbb;background:#f5f5f5;border-radius:6px;padding:9px 14px;cursor:pointer;font-size:14px}",
    ".yc-btn-primary{background:#1e88e5;border-color:#1e88e5;color:#fff;font-weight:bold}",
    ".yc-error{color:#c62828;font-size:13px;margin:10px 0 0;min-height:1em}",
    ".yc-spin{display:inline-block;width:16px;height:16px;border:3px solid #ccc;border-top-color:#1e88e5;border-radius:50%;animation:yc-rot .8s linear infinite}",
    "@keyframes yc-rot{to{transform:rotate(360deg)}}"
  ].join("\n");

  function injectCss() {
    if (document.getElementById("yukicaptcha-css")) return;
    var style = document.createElement("style");
    style.id = "yukicaptcha-css";
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function api(payload) {
    if (!API_URL) return Promise.reject(new Error("YukiCAPTCHA: data-api が未設定です"));
    return fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    }).then(function (res) { return res.json(); });
  }

  function Widget(el) {
    this.el = el;
    this.siteKey = el.getAttribute("data-sitekey") || "";
    this.callbackName = el.getAttribute("data-callback") || "";
    this.challenge = null;
    this.selected = {};
    this.token = "";
    this.expiryTimer = null;
    this.render();
  }

  Widget.prototype.render = function () {
    var self = this;
    this.el.innerHTML = "";
    this.box = document.createElement("div");
    this.box.className = "yc-box";
    this.box.setAttribute("role", "checkbox");
    this.box.setAttribute("aria-checked", "false");
    this.box.setAttribute("tabindex", "0");
    this.checkEl = document.createElement("span");
    this.checkEl.className = "yc-check";
    var label = document.createElement("span");
    label.className = "yc-label";
    label.textContent = "私はロボットではありません";
    var brand = document.createElement("span");
    brand.className = "yc-brand";
    var brandName = document.createElement("b");
    brandName.textContent = "YukiCAPTCHA";
    brand.appendChild(brandName);
    brand.appendChild(document.createTextNode("自作CAPTCHA"));
    this.box.appendChild(this.checkEl);
    this.box.appendChild(label);
    this.box.appendChild(brand);
    this.el.appendChild(this.box);

    this.hidden = document.createElement("input");
    this.hidden.type = "hidden";
    this.hidden.name = "yukicaptcha-token";
    this.el.appendChild(this.hidden);

    this.panel = document.createElement("div");
    this.panel.className = "yc-panel";
    this.panel.style.display = "none";
    this.el.appendChild(this.panel);

    this.box.addEventListener("click", function () { self.start(); });
    this.box.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); self.start(); }
    });
  };

  Widget.prototype.start = function () {
    if (this.token || this.loading) return;
    if (!this.siteKey) { this.showError("サイトキーが未設定です"); return; }
    this.loadChallenge();
  };

  Widget.prototype.showError = function (msg) {
    this.panel.style.display = "block";
    this.panel.innerHTML = "";
    var p = document.createElement("p");
    p.className = "yc-error";
    p.textContent = msg;
    this.panel.appendChild(p);
  };

  Widget.prototype.loadChallenge = function () {
    var self = this;
    this.loading = true;
    this.checkEl.innerHTML = "";
    var spin = document.createElement("span");
    spin.className = "yc-spin";
    this.checkEl.appendChild(spin);
    api({ action: "challenge", siteKey: this.siteKey }).then(function (data) {
      self.loading = false;
      self.checkEl.innerHTML = "";
      if (!data || !data.ok) {
        self.showError((data && data.message) || "チャレンジを取得できませんでした");
        return;
      }
      self.challenge = data;
      self.selected = {};
      self.renderChallenge("");
    }).catch(function () {
      self.loading = false;
      self.checkEl.innerHTML = "";
      self.showError("通信エラーです。もう一度お試しください");
    });
  };

  Widget.prototype.renderChallenge = function (errorMsg) {
    var self = this;
    var ch = this.challenge;
    this.panel.style.display = "block";
    this.panel.innerHTML = "";
    var prompt = document.createElement("p");
    prompt.className = "yc-prompt";
    prompt.textContent = ch.prompt;
    this.panel.appendChild(prompt);

    if (ch.type === "select") {
      var grid = document.createElement("div");
      grid.className = "yc-tiles";
      ch.tiles.forEach(function (tile) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "yc-tile" + (self.selected[tile.id] ? " yc-selected" : "");
        btn.setAttribute("aria-pressed", self.selected[tile.id] ? "true" : "false");
        // SVGはサーバー生成の図形のみ（ユーザー入力は含まれない）
        btn.innerHTML = tile.svg;
        btn.addEventListener("click", function () {
          if (self.selected[tile.id]) delete self.selected[tile.id];
          else self.selected[tile.id] = true;
          btn.classList.toggle("yc-selected", !!self.selected[tile.id]);
          btn.setAttribute("aria-pressed", self.selected[tile.id] ? "true" : "false");
        });
        grid.appendChild(btn);
      });
      this.panel.appendChild(grid);
    } else {
      var imgWrap = document.createElement("div");
      imgWrap.className = "yc-textimg";
      imgWrap.innerHTML = ch.svg; // サーバー生成SVGのみ
      this.panel.appendChild(imgWrap);
      this.textInput = document.createElement("input");
      this.textInput.className = "yc-input";
      this.textInput.type = "text";
      this.textInput.autocomplete = "off";
      this.textInput.placeholder = "文字を入力";
      this.textInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); self.solve(); }
      });
      this.panel.appendChild(this.textInput);
      this.textInput.focus();
    }

    var err = document.createElement("p");
    err.className = "yc-error";
    err.textContent = errorMsg || "";
    this.panel.appendChild(err);

    var actions = document.createElement("div");
    actions.className = "yc-actions";
    var reload = document.createElement("button");
    reload.type = "button";
    reload.className = "yc-btn";
    reload.textContent = "別の問題";
    reload.addEventListener("click", function () { self.loadChallenge(); });
    var verify = document.createElement("button");
    verify.type = "button";
    verify.className = "yc-btn yc-btn-primary";
    verify.textContent = "確認";
    verify.addEventListener("click", function () { self.solve(); });
    actions.appendChild(reload);
    actions.appendChild(verify);
    this.panel.appendChild(actions);
  };

  Widget.prototype.solve = function () {
    var self = this;
    if (!this.challenge || this.loading) return;
    var answer = this.challenge.type === "select"
      ? Object.keys(this.selected)
      : (this.textInput ? this.textInput.value : "");
    if (this.challenge.type === "select" && answer.length === 0) {
      this.renderChallenge("1つ以上選んでください");
      return;
    }
    this.loading = true;
    api({
      action: "solve",
      siteKey: this.siteKey,
      challengeId: this.challenge.challengeId,
      answer: answer
    }).then(function (data) {
      self.loading = false;
      if (data && data.ok && data.token) {
        self.onSuccess(data.token, data.expiresInSec || 120);
        return;
      }
      var msg = (data && data.message) || "確認できませんでした";
      if (data && (data.error === "challenge-expired" || data.error === "too-many-attempts")) {
        self.loadChallenge();
        setTimeout(function () {
          var err = self.panel.querySelector(".yc-error");
          if (err) err.textContent = msg;
        }, 600);
      } else {
        self.renderChallenge(msg);
      }
    }).catch(function () {
      self.loading = false;
      self.renderChallenge("通信エラーです。もう一度お試しください");
    });
  };

  Widget.prototype.onSuccess = function (token, expiresInSec) {
    var self = this;
    this.token = token;
    this.hidden.value = token;
    this.panel.style.display = "none";
    this.box.classList.add("yc-done");
    this.box.setAttribute("aria-checked", "true");
    this.checkEl.textContent = "✓";
    this.el.dispatchEvent(new CustomEvent("yukicaptcha-success", {
      bubbles: true, detail: { token: token }
    }));
    if (this.callbackName && typeof window[this.callbackName] === "function") {
      window[this.callbackName](token);
    }
    // トークン期限切れの少し前にリセットして再取得させる
    clearTimeout(this.expiryTimer);
    this.expiryTimer = setTimeout(function () { self.reset(); },
      Math.max(10, expiresInSec - 10) * 1000);
  };

  Widget.prototype.reset = function () {
    clearTimeout(this.expiryTimer);
    this.token = "";
    this.challenge = null;
    this.selected = {};
    this.hidden.value = "";
    this.box.classList.remove("yc-done");
    this.box.setAttribute("aria-checked", "false");
    this.checkEl.textContent = "";
    this.panel.style.display = "none";
    this.panel.innerHTML = "";
  };

  var widgets = [];
  function init() {
    injectCss();
    var els = document.querySelectorAll(".yukicaptcha[data-sitekey], [data-yukicaptcha-sitekey]");
    els.forEach(function (el) {
      if (el.getAttribute("data-yc-rendered")) return;
      if (!el.getAttribute("data-sitekey")) {
        el.setAttribute("data-sitekey", el.getAttribute("data-yukicaptcha-sitekey"));
      }
      el.setAttribute("data-yc-rendered", "1");
      widgets.push(new Widget(el));
    });
  }

  window.YukiCaptcha = {
    reset: function () { widgets.forEach(function (w) { w.reset(); }); },
    getToken: function () {
      for (var i = 0; i < widgets.length; i++) {
        if (widgets[i].token) return widgets[i].token;
      }
      return "";
    },
    render: init
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
