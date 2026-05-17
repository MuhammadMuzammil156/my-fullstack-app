const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');

mongoose.connect('mongodb://127.0.0.1:27017/shareMarketDB')
  .then(async () => {
    try {
      const password = 'password123';
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const user = await User.findOneAndUpdate(
        { email: 'dua123@gmail.com' },
        { password: hashedPassword },
        { new: true }
      );

      if (user) {
        console.log(`✅ Password reset for ${user.username}`);
        console.log(`📧 Email: ${user.email}`);
        console.log(`🔑 New password: ${password}`);
        console.log(`👑 Is Admin: ${user.isAdmin}`);
      } else {
        console.log('❌ User not found');
      }
      process.exit(0);
    } catch (err) {
      console.error('Error:', err);
      process.exit(1);
    }
  });
