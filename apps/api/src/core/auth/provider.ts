export interface AuthenticatedProfile {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  sectionCode: string;
  section: string;
  country: string;
  avatarUrl: string | null;
}

export interface AuthProvider {
  readonly name: string;
  getLoginUrl(serviceCallbackUrl: string): string;
  validateCallback(
    params: URLSearchParams,
    serviceCallbackUrl: string,
  ): Promise<AuthenticatedProfile>;
}
