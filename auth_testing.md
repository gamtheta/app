# Auth Testing Playbook - Options Analyzer

## Mechanism
- Custom JWT auth with `Authorization: Bearer <token>` header (mobile-optimized, no cookies)
- Tokens stored in AsyncStorage on the client
- 7-day token expiry

## Test Credentials
See `/app/memory/test_credentials.md`

## Step 1: Register a user
```bash
curl -X POST $BACKEND_URL/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"newuser@test.com","password":"Test1234!","name":"New User"}'
```
Expect: `{ user: {id, email, name, role}, access_token: "..." }`

## Step 2: Login
```bash
curl -X POST $BACKEND_URL/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@options.app","password":"Admin123!"}'
```
Expect: same shape as register.

## Step 3: Authenticated request
```bash
TOKEN=<paste token>
curl $BACKEND_URL/api/auth/me -H "Authorization: Bearer $TOKEN"
```
Expect: user object.

## Step 4: Protected resource
```bash
curl -X POST $BACKEND_URL/api/watchlist \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"symbol":"AAPL"}'
```
