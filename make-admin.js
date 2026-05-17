const mongoose = require('mongoose');
const User = require('./models/User');

// Connect to MongoDB
mongoose.connect("mongodb://127.0.0.1:27017/shareMarketDB")
  .then(() => {
    console.log("✅ MongoDB Connected");
    makeUserAdmin();
  })
  .catch(err => {
    console.log("❌ DB Error:", err);
    process.exit(1);
  });

async function makeUserAdmin() {
  try {
    const email = process.argv[2];

    if (!email) {
      console.log("❌ Please provide email address as argument");
      console.log("Usage: node make-admin.js your-email@example.com");
      process.exit(1);
    }

    const user = await User.findOne({ email });

    if (!user) {
      console.log(`❌ User with email ${email} not found`);
      process.exit(1);
    }

    user.isAdmin = true;
    await user.save();

    console.log(`✅ User ${user.username} (${email}) is now an admin!`);
    process.exit(0);
  } catch (err) {
    console.log("❌ Error:", err.message);
    process.exit(1);
  }
}
