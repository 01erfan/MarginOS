from sqlalchemy import select
import pytest

from app.models import User
from app.platform_admin import create_admin, reset_admin


def test_local_password_reset_preserves_admin_and_revokes_old_login(client):
    email = 'private@example.org'
    old, new = 'old-test-password-123', 'new-test-password-456'
    def login(password):
        return client.post('/api/auth/login', json={'email': email, 'password': password})
    with client.test_session_factory.begin() as db:
        create_admin(db, email, old)
    old_headers = {'Authorization': 'Bearer '+login(old).json()['access_token']}
    with client.test_session_factory.begin() as db:
        reset_admin(db, email, new)
    assert login(old).status_code == 401
    assert client.get('/api/admin/users', headers=old_headers).status_code == 401
    new_headers = {'Authorization':'Bearer '+login(new).json()['access_token']}
    assert client.get('/api/admin/users', headers=new_headers).json()['total'] == 1


def test_directory_is_private_and_only_returns_account_metadata(client):
    route = '/api/admin/users'
    def register(name, email):
        response = client.post('/api/auth/register', json={'business_name': name, 'email': email, 'password': 'private-test-pass', 'role': 'PlatformAdmin'})
        assert response.status_code == 201
        return {'Authorization': 'Bearer '+response.json()['access_token']}

    owner = register('Northern shop', 'owner@example.org')
    register('South 10% shop', 'other@example.org')
    assert client.get(route).status_code == 401
    assert client.get(route, headers=owner).status_code == 403
    assert client.get('/api/auth/me', headers=owner).json()['is_platform_admin'] is False
    with client.test_session_factory.begin() as db:
        with pytest.raises(ValueError, match='already registered'):
            create_admin(db, 'OWNER@example.org', 'private-admin-test-password')
        create_admin(db, 'operator@example.org', 'private-admin-test-password')
    login = client.post('/api/auth/login', json={'email':'operator@example.org', 'password':'private-admin-test-password'})
    headers = {'Authorization':'Bearer '+login.json()['access_token']}
    assert client.get('/api/auth/me', headers=headers).json()['is_platform_admin'] is True
    page = client.get(route, headers=headers, params={'offset':1, 'limit':1})
    assert page.status_code == 200 and 'no-store' in page.headers['cache-control']
    data = page.json()
    assert data['total'] == 3 and len(data['users']) == 1
    assert set(data['users'][0]) == {'id','tenant_id','role','business_name','email'}
    assert data['users'][0]['email'] == 'other@example.org'
    for q in ['OTher@', '10%', '%']:
        assert client.get(route, headers=headers, params={'q':q}).json()['total'] == 1
    with client.test_session_factory.begin() as db:
        db.scalar(select(User).where(User.email=='operator@example.org')).role = 'Owner'
    assert client.get(route, headers=headers).status_code == 403
