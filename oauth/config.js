// Yukimal IDでログイン 共通設定
// TODO: Apps Scriptをデプロイしたら、ウェブアプリURLをここに設定してください。
export const OAUTH_API_URL = "https://script.google.com/macros/s/AKfycbzi0iMS9AeAIZrtpdTVxwtr6WhZ9woJKVZH_5IEZOGenFH78S1TLgs17j00-GHpqHvNvw/exec";

export const firebaseConfig = {
  apiKey: "AIzaSyD4M-o7M8zPnoN2Ix8pYHA4PxUNgJw9AV0",
  authDomain: "yukimal-id.firebaseapp.com",
  projectId: "yukimal-id",
  storageBucket: "yukimal-id.firebasestorage.app",
  messagingSenderId: "900105392815",
  appId: "1:900105392815:web:70b424c3f67487b7f23a5a"
};

export async function callApi(payload) {
  const res = await fetch(OAUTH_API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
  return res.json();
}
