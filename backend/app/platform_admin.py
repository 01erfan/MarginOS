"""Local-only provisioning for the read-only cross-tenant account directory."""
import argparse
import re
from getpass import getpass

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import SessionLocal, Tenant, User

PLATFORM_ROLE = 'PlatformAdmin'


def _new_hash(password: str) -> str:
    from .main import hash_password

    if not 16 <= len(password) <= 128 or password.isspace():
        raise ValueError('Use a private password between 16 and 128 characters.')
    return hash_password(password)


def reset_admin(db: Session, email: str, password: str) -> None:
    user = db.scalar(select(User).where(User.email == email.strip().lower(), User.role == PLATFORM_ROLE))
    if user is None:
        raise ValueError('No platform administrator with this email. No account changed.')
    user.password_hash = _new_hash(password)


def create_admin(db: Session, email: str, password: str) -> User:
    email = email.strip().lower()
    if len(email) > 255 or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
        raise ValueError('Invalid email address.')
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise ValueError('Email already registered. Existing accounts are never promoted or reset.')
    tenant = Tenant(name='مدیریت سامانه')
    db.add(tenant)
    db.flush()
    user = User(tenant_id=tenant.id, email=email, password_hash=_new_hash(password), role=PLATFORM_ROLE)
    db.add(user)
    db.flush()
    return user


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('email', help='Platform administrator email')
    parser.add_argument('--reset-password', action='store_true', help='Reset only an existing platform administrator password')
    args = parser.parse_args()
    password = getpass('Private admin password (16-128 characters): ')
    if password != getpass('Repeat password: '):
        parser.exit(1, 'Passwords did not match. No account changed.\n')
    try:
        with SessionLocal.begin() as db:
            if args.reset_password:
                reset_admin(db, args.email, password)
            else:
                create_admin(db, args.email, password)
    except ValueError as error:
        parser.exit(1, f'{error}\n')
    print('Password reset. Sign in with the new password.' if args.reset_password else
          'Platform administrator created. Sign in through the normal login page.')


if __name__ == '__main__':
    main()
