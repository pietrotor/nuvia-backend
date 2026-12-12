export const PASSWORD_MIN_LENGTH = 8;
// bcrypt ignores everything past 72 bytes.
export const PASSWORD_MAX_LENGTH = 72;
export const PASSWORD_PATTERN =
  /^(?=.*[A-Z])(?=.*[a-z])(?=.*(?:\d|[^A-Za-z0-9\s]))[^\r\n]+$/;
