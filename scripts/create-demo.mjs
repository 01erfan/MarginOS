import { randomBytes } from 'node:crypto';

const email = 'demo@marginos.local';
const password = randomBytes(18).toString('base64url');
try {
  const response = await fetch('http://127.0.0.1:8000/api/auth/register', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ business_name: 'فروشگاه آزمایشی حاشیه‌بان', email, password }),
  });
  if (response.status === 201) {
    console.log(`Demo account created. Email: ${email}\nPassword: ${password}`);
  } else if (response.status === 409) {
    console.log(`Demo account already exists: ${email}. Password and data unchanged.`);
  } else {
    throw new Error(`Registration failed (HTTP ${response.status}).`);
  }
} catch (error) {
  console.error(`Could not create demo account on localhost:8000: ${error.message}`);
  process.exitCode = 1;
}
