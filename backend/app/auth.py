import os
import logging
from typing import Dict, Any
import jwt
from jwt import PyJWKClient
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

logger = logging.getLogger(__name__)

security = HTTPBearer()

_jwks_client: PyJWKClient | None = None


def get_jwks_client(tenant_id: str) -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        jwks_url = f"https://login.microsoftonline.com/{tenant_id}/discovery/v2.0/keys"
        _jwks_client = PyJWKClient(jwks_url, cache_keys=True)
    return _jwks_client


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> Dict[str, Any]:
    """
    Validate the Microsoft Entra ID JWT token from the Authorization Bearer header.
    Verifies signature against Microsoft's JWKS endpoint, audience, and issuer.
    """
    token = credentials.credentials
    tenant_id = os.getenv("ENTRA_TENANT_ID", "").strip()
    client_id = os.getenv("ENTRA_CLIENT_ID", "").strip()

    if not tenant_id or not client_id:
        logger.error("ENTRA_TENANT_ID or ENTRA_CLIENT_ID is not configured.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Server authentication configuration is incomplete.",
        )

    valid_issuers = [
        f"https://login.microsoftonline.com/{tenant_id}/v2.0",
        f"https://sts.windows.net/{tenant_id}/",
    ]
    valid_audiences = [
        client_id,
        f"api://{client_id}",
    ]

    try:
        jwks_client = get_jwks_client(tenant_id)
        signing_key = jwks_client.get_signing_key_from_jwt(token)

        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=valid_audiences,
            issuer=valid_issuers,
            options={"verify_exp": True, "verify_aud": True, "verify_iss": True},
        )

        user_id = payload.get("oid") or payload.get("sub")
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token missing user identifier claim (oid/sub).",
            )

        return {
            "user_id": user_id,
            "name": payload.get("name") or payload.get("preferred_username") or "Climber",
            "email": payload.get("preferred_username") or payload.get("email") or "",
            "claims": payload,
        }
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        )
    except jwt.InvalidTokenError as exc:
        logger.warning("JWT validation failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid authentication token: {str(exc)}",
        )
    except Exception as exc:
        logger.error("Unexpected error validating JWT: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials.",
        )

