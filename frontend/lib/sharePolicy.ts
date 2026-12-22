export const MAX_SHARE_BYTES = 1_000_000_000;
export const MAX_GOOGLE_DRIVE_IMPORT_BYTES = 1_000_000_000;
export const SHARE_CODE_MESSAGE = "Enter the four-character code to receive files.";

export function isShareCode(value: unknown): value is string {
  return typeof value === "string" && value.length === 4 && /^[A-Z0-9]{4}$/.test(value);
}

export function isExistingShareCode(value: unknown): value is string {
  return typeof value === "string" && value.length === 4 && /^[A-Za-z0-9]{4}$/.test(value);
}

export function sharingErrorMessage(status: number, body: unknown, action: "send" | "text" | "receive") {
  const code = typeof body === "object" && body !== null && "code" in body ? body.code : undefined;
  if (status === 0) return "Could not connect to ZipDrop. Check your connection and try again.";
  if (status === 429) return "Too many attempts. Wait a moment and try again.";
  if (status === 507) return "ZipDrop is short on storage right now. Please try again later.";
  if (status === 410) return "This share has expired. Ask the sender to share it again.";
  if (status === 409) return "That code is already in use. Try sharing again.";
  if (status === 413) return action === "text"
    ? "This text is too large to share. Try sending a shorter message."
    : "This selection is too large for temporary server storage. Selections above 1 GB use direct transfer when your browser and network support it.";
  if (code === "TEXT_REQUIRED") return "Enter some text to share.";
  if (code === "INVALID_CODE_FORMAT") return SHARE_CODE_MESSAGE;
  if (status === 408) return "The request timed out. Please try again.";
  if (status === 404 && action === "receive") return "No active share was found for that code. Check the letters, numbers, and capitalization.";
  return action === "receive" ? "This share could not be opened. Please try again."
    : "ZipDrop could not create the share. Please try again later.";
}
