document.head.appendChild(Object.assign(document.createElement("script"), {
  type: "application/ld+json",
  textContent: JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "Yukimalのホームページ",
    "url": "https://yukimaldayo.github.io"
  })
}));
