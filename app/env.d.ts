declare namespace Cloudflare {
  interface Env {
    BETTER_AUTH_SECRET: string;
    HELLOASSO_CLIENT_ID?: string;
    HELLOASSO_CLIENT_SECRET?: string;
    HELLOASSO_ORGANIZATION?: string;
    TURNSTILE_SECRET_KEY: string;
    // 32 random bytes, base64. Encrypts the Vault passwords; each Super Administrator keeps a copy.
    VAULT_KEY: string;
  }
}
