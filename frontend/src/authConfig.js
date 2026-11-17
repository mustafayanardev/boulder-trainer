export const entraClientId =
  import.meta.env.VITE_ENTRA_CLIENT_ID || "00000000-0000-0000-0000-000000000000";
export const entraTenantId =
  import.meta.env.VITE_ENTRA_TENANT_ID || "common";

export const msalConfig = {
  auth: {
    clientId: entraClientId,
    authority: `https://login.microsoftonline.com/${entraTenantId}`,
    redirectUri: window.location.origin,
    postLogoutRedirectUri: window.location.origin,
  },
  cache: {
    cacheLocation: "sessionStorage",
    storeAuthStateInCookie: false,
  },
};

export const loginRequest = {
  scopes: ["openid", "profile", "email"],
};

