// An encrypted provider credential. Only infrastructure can open it; domain and
// application store and pass it around as an opaque value.
export interface SealedCredential {
  readonly ciphertext: string;
  readonly keyVersion: number;
}
