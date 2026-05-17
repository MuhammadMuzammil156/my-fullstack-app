async function testLogin() {
  try {
    console.log('🔍 Testing login for dua123@gmail.com...\n');
    
    // Try to login - adjust password if needed
    const res = await fetch('http://localhost:5001/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'dua123@gmail.com',
        password: 'password123'  // Updated password
      })
    });

    const data = await res.json();

    if (res.ok) {
      console.log('✅ Login successful!');
      console.log('\n📦 Response data:');
      console.log(JSON.stringify(data, null, 2));

      if (data.user) {
        console.log('\n👤 User object contains:');
        console.log(`  - username: ${data.user.username}`);
        console.log(`  - email: ${data.user.email}`);
        console.log(`  - isAdmin: ${data.user.isAdmin}`);
        console.log(`  - balance: ${data.user.balance}`);
      }

      if (data.token) {
        console.log('\n🔐 Token received (first 20 chars): ' + data.token.substring(0, 20) + '...');
      }
    } else {
      console.log('❌ Login failed');
      console.log('Status:', res.status);
      console.log('Response:', JSON.stringify(data, null, 2));
    }

  } catch (err) {
    console.log('❌ Error:', err.message);
  }
}

testLogin();
