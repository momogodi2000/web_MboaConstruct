import { type RegistrationGateway } from "@/domain/identity/ports";
import { type Registration, type User } from "@/domain/identity/types";
import { type ApiClient, call } from "../api/client";
import { toUser } from "../repositories/mappers";

export class HttpRegistrationGateway implements RegistrationGateway {
  constructor(private readonly api: ApiClient) {}

  async register(d: Registration): Promise<User> {
    return toUser(
      await call(
        this.api.POST("/api/v1/auth/register/", {
          body: {
            email: d.email,
            password: d.password,
            first_name: d.firstName,
            last_name: d.lastName,
            preferred_language: d.preferredLanguage,
            timezone: d.timezone,
          },
        }),
      ),
    );
  }

  async verifyEmail(token: string): Promise<User> {
    return toUser(await call(this.api.POST("/api/v1/auth/verify-email/", { body: { token } })));
  }

  async resendVerification(email: string): Promise<void> {
    await call(this.api.POST("/api/v1/auth/resend-verification/", { body: { email } }));
  }

  async requestPasswordReset(email: string): Promise<void> {
    await call(this.api.POST("/api/v1/auth/password-reset/", { body: { email } }));
  }

  async confirmPasswordReset(token: string, newPassword: string): Promise<void> {
    await call(this.api.POST("/api/v1/auth/password-reset/confirm/", { body: { token, new_password: newPassword } }));
  }
}
