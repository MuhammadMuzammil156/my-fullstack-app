const mongoose = require('mongoose');
const User = require('./models/User');

mongoose.connect('mongodb://127.0.0.1:27017/shareMarketDB')
  .then(async () => {
    const users = await User.find().select('username email isAdmin');
    if (users.length === 0) {
      console.log('No users found');
    } else {
      users.forEach(u => console.log(`${u.username} <${u.email}> isAdmin=${u.isAdmin}`));
    }
    process.exit(0);
  })
  .catch(err => {
    console.error('DB error', err);
    process.exit(1);
  });
