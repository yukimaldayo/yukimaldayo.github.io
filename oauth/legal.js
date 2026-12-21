// プライバシーポリシー / 利用規約モーダル（登録ページ・認可ページ共通）
const TEXTS = {
  privacy: {
    title: "プライバシーポリシー",
    body: "<p>「Yukimal IDでログイン」は、ユーザーが許可した場合にのみ、ユーザー名・表示名・アイコンを連携先アプリに渡します。メールアドレスやパスワードは渡しません。</p>" +
      "<p>アプリ登録の際は、所有者確認のためYukimal IDのアカウントIDを保存します。認可コードは5分で失効し、一度だけ使用できます。</p>" +
      "<p>収集した情報は、不正利用の防止とサービスの安定運用のためにのみ利用し、第三者に販売しません。</p>"
  },
  terms: {
    title: "利用規約",
    body: "<p>「Yukimal IDでログイン」は、サイト運営者がログイン機能として利用するためのサービスです。利用者は、不正アクセスやサービスの妨害、なりすましを目的とした利用をしてはいけません。</p>" +
      "<p>clientSecretは第三者に知られないよう保管してください。漏洩した場合は、アプリを削除して再登録してください。</p>" +
      "<p>本サービスは現状有姿で提供され、完全な可用性を保証しません。利用によって生じた損害について、運営者は責任を負いません。規約は予告なく変更される場合があります。</p>"
  }
};

export function setupLegalLinks() {
  const backdrop = document.getElementById("modalBackdrop");
  if (!backdrop) return;
  function open(key) {
    document.getElementById("modalTitle").textContent = TEXTS[key].title;
    document.getElementById("modalBody").innerHTML = TEXTS[key].body;
    backdrop.hidden = false;
  }
  document.getElementById("privacyLink").addEventListener("click", function (e) {
    e.preventDefault(); open("privacy");
  });
  document.getElementById("termsLink").addEventListener("click", function (e) {
    e.preventDefault(); open("terms");
  });
  document.getElementById("modalClose").addEventListener("click", function () {
    backdrop.hidden = true;
  });
  backdrop.addEventListener("click", function (e) {
    if (e.target === backdrop) backdrop.hidden = true;
  });
}
