import { ErrorCode, ValidationError } from '@domain/common/exceptions';

export class InvalidVerificationCodeError extends ValidationError {
  constructor() {
    super(ErrorCode.INVALID_VERIFICATION_CODE);
  }
}

export class VerificationCodeAttemptsExceededError extends ValidationError {
  constructor() {
    super(ErrorCode.VERIFICATION_CODE_ATTEMPTS_EXCEEDED);
  }
}

export class InvalidPasswordResetTokenError extends ValidationError {
  constructor() {
    super(ErrorCode.INVALID_PASSWORD_RESET_TOKEN);
  }
}
