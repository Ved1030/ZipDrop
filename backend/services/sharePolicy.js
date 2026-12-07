const { randomInt } = require("node:crypto");

const MAX_SHARE_BYTES = 1_000_000_000;
const CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function isShareCode(value) {
  return typeof value === "string" && value.length === 4 && /^[A-Z0-9]{4}$/.test(value);
}

function isExistingShareCode(value) {
  return typeof value === "string" && value.length === 4 && /^[A-Za-z0-9]{4}$/.test(value);
}

function randomShareCode() {
  return Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

module.exports = { MAX_SHARE_BYTES, isShareCode, isExistingShareCode, randomShareCode };
