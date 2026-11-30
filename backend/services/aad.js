const FILE_AAD_VERSION = 1;
const LEGACY_AAD_VERSION = 0;
const FILE_METADATA_FORMAT = "zipdrop-file-metadata-v1";

function assertFileId(fileId) {
  if (typeof fileId !== "string" || fileId.length === 0) {
    throw new TypeError("fileId must be a non-empty string");
  }
}

function assertVersion(version) {
  if (version !== FILE_AAD_VERSION && version !== LEGACY_AAD_VERSION) {
    throw new TypeError(`Unsupported AAD version: ${version}`);
  }
}

function fileMetadataNameAad(fileId, version = FILE_AAD_VERSION) {
  assertFileId(fileId);
  assertVersion(version);
  if (version === LEGACY_AAD_VERSION) return `file:${fileId}:legacy`;
  return `file:${fileId}:name`;
}

function fileMetadataUrlAad(fileId, version = FILE_AAD_VERSION) {
  assertFileId(fileId);
  assertVersion(version);
  if (version === LEGACY_AAD_VERSION) return `file:${fileId}:legacy`;
  return `file:${fileId}:url`;
}

function fileContentAad(fileId, version = FILE_AAD_VERSION) {
  assertFileId(fileId);
  assertVersion(version);
  if (version === LEGACY_AAD_VERSION) return `file:${fileId}:legacy`;
  return `file:${fileId}:url`;
}

function legacyStorageKeyAad(fileId, storageKey) {
  assertFileId(fileId);
  if (typeof storageKey !== "string" || storageKey.length === 0) {
    throw new TypeError("storageKey must be a non-empty string");
  }
  return `file:${fileId}:${storageKey}`;
}

function legacyEncryptedUrlAad(fileId, encFileUrl) {
  assertFileId(fileId);
  if (typeof encFileUrl !== "string" || encFileUrl.length === 0) {
    throw new TypeError("encFileUrl must be a non-empty string");
  }
  return `file:${fileId}:${encFileUrl}`;
}

function fileMetadataAadCandidates(fileId, encFileUrl, hints = {}) {
  assertFileId(fileId);
  const candidates = [];
  const seen = new Set();
  const add = (name, url, version, legacy) => {
    const key = `${name}\u0000${url}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ name, url, version, legacy: Boolean(legacy) });
  };

  add(fileMetadataNameAad(fileId), fileMetadataUrlAad(fileId), FILE_AAD_VERSION, false);

  if (typeof encFileUrl === "string" && encFileUrl.length > 0) {
    const legacyAad = legacyEncryptedUrlAad(fileId, encFileUrl);
    add(legacyAad, legacyAad, LEGACY_AAD_VERSION, true);
  }

  return candidates;
}

function fileContentAadCandidates(fileId, storageKey, hints = {}) {
  assertFileId(fileId);
  const candidates = [];
  const seen = new Set();
  const add = (aad, version, legacy) => {
    if (seen.has(aad)) return;
    seen.add(aad);
    candidates.push({ aad, version, legacy: Boolean(legacy) });
  };

  add(fileContentAad(fileId), FILE_AAD_VERSION, false);

  if (typeof storageKey === "string" && storageKey.length > 0) {
    add(legacyStorageKeyAad(fileId, storageKey), LEGACY_AAD_VERSION, true);
  }

  return candidates;
}

function textAad(textId, part = null) {
  assertFileId(textId);
  if (part === null || part === undefined) return `text:${textId}`;
  if (typeof part !== "string" || part.length === 0) {
    throw new TypeError("text AAD part must be a non-empty string or null");
  }
  return `text:${textId}:${part}`;
}



function fileMetadataAadCandidatesForIds(ids, encFileUrl) {
  const candidates = [];
  const seen = new Set();
  const add = (name, url, version, legacy) => { const k = name+"\u0000"+url; if (seen.has(k)) return; seen.add(k); candidates.push({ name, url, version, legacy: Boolean(legacy) }); };
  for (const id of ids.filter(Boolean)) {
    add(fileMetadataNameAad(id), fileMetadataUrlAad(id), FILE_AAD_VERSION, false);
    if (typeof encFileUrl === "string" && encFileUrl.length > 0) { const l = legacyEncryptedUrlAad(id, encFileUrl); add(l,l,LEGACY_AAD_VERSION,true); }
  }
  return candidates;
}
function fileContentAadCandidatesForIds(ids, storageKey) {
  const candidates = [];
  const seen = new Set();
  const add = (aad, version, legacy) => { if (seen.has(aad)) return; seen.add(aad); candidates.push({ aad, version, legacy: Boolean(legacy) }); };
  for (const id of ids.filter(Boolean)) {
    add(fileContentAad(id), FILE_AAD_VERSION, false);
    if (typeof storageKey === "string" && storageKey.length > 0) add(legacyStorageKeyAad(id, storageKey), LEGACY_AAD_VERSION, true);
  }
  return candidates;
}

function textAadCandidatesForIds(ids, part = null) {
  const candidates = [];
  const seen = new Set();
  for (const id of ids.filter(Boolean)) {
    const aad = textAad(id, part);
    if (seen.has(aad)) continue;
    seen.add(aad);
    candidates.push({ aad, version: FILE_AAD_VERSION });
  }
  return candidates;
}
module.exports = {
  FILE_AAD_VERSION,
  LEGACY_AAD_VERSION,
  FILE_METADATA_FORMAT,
  fileMetadataNameAad,
  fileMetadataUrlAad,
  fileContentAad,
  legacyStorageKeyAad,
  legacyEncryptedUrlAad,
  fileMetadataAadCandidates,
  fileContentAadCandidates,
  fileMetadataAadCandidatesForIds,
  fileContentAadCandidatesForIds,
  textAad,
  textAadCandidatesForIds,
};
