"""Router RF-10 completo: Inicio/Cierre de Sesión, Usuarios, Contraseñas y Roles (Marco)."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import (
    create_access_token,
    get_current_token,
    get_current_user,
    hash_password,
    require_roles,
    revoke_token,
    verify_password,
)
from app.models.entities import User
from app.schemas.domain import (
    LoginRequest,
    PasswordChangeRequest,
    RoleUpdateRequest,
    RoleType,
    TokenResponse,
    UserCreate,
    UserResponse,
    UserUpdate,
)

router = APIRouter(prefix="/api/auth", tags=["RF-10 Administración y Seguridad"])

ROLE_PERMISSIONS_MATRIX: dict[str, list[str]] = {
    "administrador": [
        "gestionar_usuarios",
        "asignar_roles",
        "configurar_umbrales",
        "crud_estaciones_y_poligonos",
        "registrar_y_editar_mediciones",
        "generar_mapas_y_analisis",
        "exportar_reportes",
    ],
    "tecnico": [
        "crud_estaciones_y_poligonos",
        "registrar_y_editar_mediciones",
        "registrar_variables_meteorologicas",
        "importar_csv_excel",
    ],
    "analista": [
        "delimitar_poligonos",
        "generar_mapas_y_analisis",
        "comparar_periodos",
        "exportar_reportes",
    ],
    "consulta": [
        "visualizar_mapas_2d_3d",
        "consultar_indicadores",
        "exportar_reportes",
    ],
}


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """RF-10.1: Autentica usuario activo y emite JWT con rol."""
    user = db.query(User).filter(User.email == payload.email.lower().strip(), User.is_active.is_(True)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Correo o contraseña incorrectos")
    token = create_access_token(subject=user.email, role=user.role)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/logout")
def logout(token: str = Depends(get_current_token), current_user: User = Depends(get_current_user)):
    """RF-10.1: Cierra sesión invalidando el token JWT activo."""
    revoke_token(token)
    return {"message": f"Sesión cerrada correctamente para {current_user.email}"}


@router.get("/me")
def get_my_profile(current_user: User = Depends(get_current_user)):
    """Devuelve el usuario autenticado junto con sus permisos efectivos (RF-10.3)."""
    return {
        "user": UserResponse.model_validate(current_user),
        "permissions": ROLE_PERMISSIONS_MATRIX.get(current_user.role, []),
    }


@router.get("/roles")
def list_roles_and_permissions():
    """Expone los 4 roles del sistema y las acciones permitidas para la UI."""
    return ROLE_PERMISSIONS_MATRIX


@router.get("/users", response_model=list[UserResponse])
def list_users(
    role: RoleType | None = Query(default=None),
    only_active: bool = Query(default=False),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador")),
):
    """RF-10.2: Lista usuarios registrados (exclusivo Administrador)."""
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    if only_active:
        query = query.filter(User.is_active.is_(True))
    return query.order_by(User.id).all()


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador")),
):
    """RF-10.2 y RF-10.3: Crea un nuevo usuario asignándole su rol."""
    normalized_email = payload.email.lower().strip()
    if db.query(User).filter(User.email == normalized_email).first():
        raise HTTPException(status_code=400, detail="El correo electrónico ya está registrado")
    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.put("/users/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("administrador")),
):
    """RF-10.2: Modifica datos generales o estado activo de un usuario."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    if payload.is_active is False and user.id == current_admin.id:
        raise HTTPException(status_code=400, detail="No puedes desactivar tu propia cuenta de administrador")

    if payload.email is not None:
        new_email = payload.email.lower().strip()
        existing = db.query(User).filter(User.email == new_email, User.id != user_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Ese correo ya pertenece a otro usuario")
        user.email = new_email

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.is_active is not None:
        user.is_active = payload.is_active

    db.commit()
    db.refresh(user)
    return user


@router.patch("/users/{user_id}/role", response_model=UserResponse)
def assign_user_role(
    user_id: int,
    payload: RoleUpdateRequest,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("administrador")),
):
    """RF-10.3: Cambia el rol y permisos asociados a un usuario."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if user.id == current_admin.id and payload.role != "administrador":
        raise HTTPException(status_code=400, detail="No puedes quitarte el rol de administrador a ti mismo")

    user.role = payload.role
    db.commit()
    db.refresh(user)
    return user


@router.patch("/users/{user_id}/password")
def change_user_password(
    user_id: int,
    payload: PasswordChangeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-10.2: Permite a un usuario actualizar su contraseña o a un Administrador restablecerla."""
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    is_admin = current_user.role == "administrador"
    if not is_admin and current_user.id != target_user.id:
        raise HTTPException(status_code=403, detail="Solo puedes cambiar tu propia contraseña")

    if not is_admin:
        if not payload.current_password or not verify_password(payload.current_password, target_user.password_hash):
            raise HTTPException(status_code=400, detail="La contraseña actual es incorrecta")

    target_user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": f"Contraseña actualizada para {target_user.email}"}


@router.delete("/users/{user_id}")
def deactivate_or_delete_user(
    user_id: int,
    hard_delete: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("administrador")),
):
    """RF-10.2: Baja lógica (por defecto) o eliminación de cuenta de usuario."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if user.id == current_admin.id:
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propia cuenta activa")

    if hard_delete:
        db.delete(user)
        db.commit()
        return {"message": f"Usuario {user.email} eliminado permanentemente"}

    user.is_active = False
    db.commit()
    return {"message": f"Usuario {user.email} desactivado correctamente"}
