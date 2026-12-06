export enum CalendarConnectionStatus {
  ACTIVE = 'active',
  // The provider refused the stored credential (revoked access, expired testing
  // token). Events stop syncing until the owner connects the calendar again.
  REAUTH_REQUIRED = 'reauth_required',
  // Disconnected on purpose. The row stays: nothing is deleted.
  REVOKED = 'revoked',
}
