const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

function daysLeftInTrash(deletedAt) {
  if (!deletedAt) return 0;
  const purgeAt = new Date(deletedAt.getTime() + TRASH_RETENTION_MS);
  const ms = purgeAt.getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

function isTrashExpired(deletedAt) {
  if (!deletedAt) return false;
  return Date.now() - deletedAt.getTime() >= TRASH_RETENTION_MS;
}

module.exports = { TRASH_RETENTION_MS, daysLeftInTrash, isTrashExpired };
