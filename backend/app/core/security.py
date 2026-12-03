"""Autenticación JWT, revocación de sesión y RBAC para los 4 roles del RF-10 (Marco)."""
from datetime import datetime, timedelta, timezone
from typing import Callable
from uuid import uuid4

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jwt.exceptions import InvalidTokenError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.entities import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

# Lista de tokens cerrados explícitamente con /api/auth/logout (RF-10.1)
REVOKED_TOKEN_JTIS: set[str] = set()


def hash_password(password: str) -> str:
    """Genera hash seguro bcrypt compatible con Python 3.12 y 3.13."""
    pw_bytes = password.encode("utf-8")[:72]
    return bcrypt.hashpw(pw_bytes, bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifica contraseña en texto plano contra el hash bcrypt almacenado."""
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8")[:72], hashed_password.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(subject: str, role: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": subject,
        "role": role,
        "jti": str(uuid4()),
        "exp": expire,
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def revoke_token(token: str) -> None:
    """Invalida el identificador único (jti) de un token al cerrar sesión."""
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        jti = payload.get("jti")
        if jti:
            REVOKED_TOKEN_JTIS.add(jti)
    except InvalidTokenError:
        pass


def get_current_token(token: str | None = Depends(oauth2_scheme)) -> str:
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token no proporcionado")
    return token


def get_current_user(token: str = Depends(get_current_token), db: Session = Depends(get_db)) -> User:
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        email: str | None = payload.get("sub")
        jti: str | None = payload.get("jti")
        if email is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
        if jti and jti in REVOKED_TOKEN_JTIS:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="La sesión ya fue cerrada")
    except InvalidTokenError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expirado o inválido") from exc

    user = db.query(User).filter(User.email == email, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Usuario no encontrado o inactivo")
    return user


def require_roles(*allowed_roles: str) -> Callable:
    """Restringe endpoints según matriz de permisos RF-10.3:
    administrador, tecnico, analista, consulta.
    """
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permiso denegado para el rol '{current_user.role}'. Se requiere uno de: {allowed_roles}",
            )
        return current_user

    return role_checker
