import urllib.request, json

req = urllib.request.Request(
    'http://localhost:8000/api/v1/auth/login',
    data=json.dumps({'email': 'admin@demo.com', 'password': 'Admin@123'}).encode('utf-8'),
    headers={'Content-Type': 'application/json'}
)
with urllib.request.urlopen(req) as resp:
    token = json.loads(resp.read().decode())['access_token']

import time
role_name = f"Tester Squad {int(time.time())}"
role_req = urllib.request.Request(
    'http://localhost:8000/api/v1/roles',
    data=json.dumps({
        'role_name': role_name,
        'description': 'QA Testing team role',
        'permissions': {'issues:create': True, 'test_cases:create': True}
    }).encode('utf-8'),
    headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {token}'}
)
try:
    with urllib.request.urlopen(role_req) as resp:
        print('Create Role Status:', resp.status, resp.read().decode())
except urllib.error.HTTPError as e:
    print('Create Role Error:', e.code, e.read().decode())
