module.exports = new Proxy({}, { get: (_, key) => typeof key === 'string'
  ? "@font-face { font-family: 'Inter'; font-style: normal; font-weight: 100 900; src: url(/zipdrop-review-inter.woff2) format('woff2'); }" : undefined });
