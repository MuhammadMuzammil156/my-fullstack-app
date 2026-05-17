const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Stock = require('./models/Stock');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = "your_secret_key_123";

// 1. Connect to Local MongoDB Compass
mongoose.connect("mongodb://127.0.0.1:27017/shareMarketDB")
  .then(() => console.log("✅ MongoDB Connected to Compass"))
  .catch(err => console.log("❌ DB Error:", err));

// Middleware to verify admin access
const verifyAdmin = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: "No token provided" });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.id;
    next();
  } catch (err) {
    res.status(401).json({ error: "Invalid token" });
  }
};

const checkAdmin = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user || !user.isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
};

// Lightweight token verification (no admin check)
const verifyToken = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.id;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// Initialize stocks from mock data if collection is empty
const initializeStocks = async () => {
  const count = await Stock.countDocuments();
  if (count === 0) {
    const mockStocks = [
      { symbol: "AAPL", name: "Apple Inc.", price: 175.50 },
      { symbol: "TSLA", name: "Tesla, Inc.", price: 240.20 },
      { symbol: "GOOGL", name: "Alphabet Inc.", price: 140.10 },
      { symbol: "AMZN", name: "Amazon.com, Inc.", price: 130.45 },
      { symbol: "MSFT", name: "Microsoft", price: 330.15 }
    ];
    await Stock.insertMany(mockStocks);
  }
};

initializeStocks();

// Get all stocks
app.get('/api/stocks', async (req, res) => {
  try {
    const stocks = await Stock.find();
    res.json(stocks);
  } catch (err) {
    res.status(500).json({ error: "Could not fetch stocks" });
  }
});

// 2. Register Route
app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Encrypt the password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      username,
      email,
      password: hashedPassword
    });

    await newUser.save();
    res.status(201).json({ message: "User Created Successfully!" });
  } catch (err) {
    res.status(500).json({ error: "Registration failed. Email/Username might exist." });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // 1. Find user by email
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: "User not found" });

    // 2. Compare passwords
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: "Invalid credentials" });

    // 3. Create a Token
    const token = jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '1h' });

    res.json({
      token,
      user: { 
        id: user._id, 
        username: user.username, 
        balance: user.balance,
        isAdmin: user.isAdmin 
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add or Remove stock from Watchlist
app.post('/api/watchlist/toggle', async (req, res) => {
  const { userId, symbol } = req.body;
  try {
    const user = await User.findById(userId);

    // Safety check: if watchlist doesn't exist yet, make it an empty array
    if (!user.watchlist) user.watchlist = [];

    const index = user.watchlist.indexOf(symbol);

    if (index > -1) {
      user.watchlist.splice(index, 1); // Remove if exists
      await user.save();
      return res.json({ message: "Removed from watchlist" });
    } else {
      user.watchlist.push(symbol); // Add if doesn't exist
      await user.save();
      return res.json({ message: "Added to watchlist" });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

app.post('/api/trade/sell', async (req, res) => {
  const { userId, symbol, quantity, price } = req.body;

  try {
    const user = await User.findById(userId);

    // 1. Find the stock in the user's portfolio
    const stockIndex = user.portfolio.findIndex(s => s.symbol === symbol);

    if (stockIndex === -1 || user.portfolio[stockIndex].quantity < quantity) {
      return res.status(400).json({ error: "You don't have enough shares to sell!" });
    }

    // 2. Add the money back to balance
    const totalCredit = price * quantity;
    user.balance += totalCredit;

    // 3. Subtract the quantity or remove if zero
    user.portfolio[stockIndex].quantity -= quantity;

    if (user.portfolio[stockIndex].quantity === 0) {
      user.portfolio.splice(stockIndex, 1); // Remove stock from list if 0 shares left
    }

    await user.save();
    res.json({ message: `Successfully sold ${quantity} shares of ${symbol}`, balance: user.balance });
  } catch (err) {
    res.status(500).json({ error: "Transaction failed" });
  }
});

app.get('/api/user/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: "Could not fetch user data" });
  }
});

// Simple authenticated endpoint to return current user info
app.get('/api/me', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: 'Could not fetch user' });
  }
});

app.post('/api/deposit', verifyToken, async (req, res) => {
  try {
    const { amount, method, cardInfo } = req.body;
    const depositAmount = Number(amount);

    if (!depositAmount || depositAmount <= 0) {
      return res.status(400).json({ error: 'Enter a valid deposit amount' });
    }

    if (method === 'card') {
      if (!cardInfo || !cardInfo.number || !cardInfo.expiry || !cardInfo.cvv || !cardInfo.name) {
        return res.status(400).json({ error: 'Card details are required for card payment' });
      }
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.balance = (user.balance || 0) + depositAmount;
    await user.save();

    res.json({ message: 'Deposit successful', user: { id: user._id, username: user.username, email: user.email, balance: user.balance, isAdmin: user.isAdmin } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Deposit failed' });
  }
});

app.post('/api/admin/stocks', verifyAdmin, checkAdmin, async (req, res) => {
  try {
    const { symbol, name, price } = req.body;

    if (!symbol || !name || !price) {
      return res.status(400).json({ error: "Symbol, name, and price are required" });
    }

    const existingStock = await Stock.findOne({ symbol: symbol.toUpperCase() });
    if (existingStock) {
      return res.status(400).json({ error: "Stock already exists" });
    }

    const newStock = new Stock({
      symbol: symbol.toUpperCase(),
      name,
      price: parseFloat(price),
      priceHistory: [{ price: parseFloat(price) }]
    });

    await newStock.save();
    res.status(201).json({ message: "Stock created successfully", stock: newStock });
  } catch (err) {
    res.status(500).json({ error: "Could not create stock" });
  }
});

// ADMIN: Update stock
app.put('/api/admin/stocks/:id', verifyAdmin, checkAdmin, async (req, res) => {
  try {
    const { name, price } = req.body;
    const stock = await Stock.findById(req.params.id);
    
    if (!stock) {
      return res.status(404).json({ error: "Stock not found" });
    }

    stock.name = name || stock.name;
    if (price) {
      stock.priceHistory.push({ price: parseFloat(price), date: Date.now() });
      stock.price = parseFloat(price);
    }
    stock.updatedAt = Date.now();
    await stock.save();

    res.json({ message: "Stock updated successfully", stock });
  } catch (err) {
    res.status(500).json({ error: "Could not update stock" });
  }
});

// ADMIN: Delete stock
app.delete('/api/admin/stocks/:id', verifyAdmin, checkAdmin, async (req, res) => {
  try {
    const stock = await Stock.findByIdAndDelete(req.params.id);
    if (!stock) {
      return res.status(404).json({ error: "Stock not found" });
    }
    res.json({ message: "Stock deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: "Could not delete stock" });
  }
});

// ADMIN: Get analytics
app.get('/api/admin/analytics', verifyAdmin, checkAdmin, async (req, res) => {
  try {
    const totalStocks = await Stock.countDocuments();
    const totalUsers = await User.countDocuments();
    const adminUsers = await User.countDocuments({ isAdmin: true });
    const stocks = await Stock.find();

    res.json({
      totalStocks,
      totalUsers,
      adminUsers,
      stocks,
      timestamp: Date.now()
    });
  } catch (err) {
    res.status(500).json({ error: "Could not fetch analytics" });
  }
});

// ADMIN: Make user admin
app.post('/api/admin/make-admin/:userId', verifyAdmin, checkAdmin, async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.userId,
      { isAdmin: true },
      { new: true }
    );
    res.json({ message: "User is now an admin", user });
  } catch (err) {
    res.status(500).json({ error: "Could not update user" });
  }
});

// ADMIN: Get all users
app.get('/api/admin/users', verifyAdmin, checkAdmin, async (req, res) => {
  try {
    const users = await User.find().select('-password');
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: "Could not fetch users" });
  }
});

// Backward compatibility
app.post('/api/admin/add-stock', async (req, res) => {
  try {
    const { symbol, company, price } = req.body;
    
    res.status(201).json({ message: "Stock listing deployed successfully." });
  } catch (err) {
    res.status(500).json({ error: "Could not publish stock item data." });
  }
});

app.post('/api/trade/buy', async (req, res) => {
  const { userId, symbol, quantity, price } = req.body;
  const totalCost = price * quantity;

  try {
    const user = await User.findById(userId);

    // 1. Check balance
    if (user.balance < totalCost) {
      return res.status(400).json({ error: "Insufficient funds!" });
    }

    // 2. Subtract Money
    user.balance -= totalCost;

    // 3. Add to Portfolio
    const stockIndex = user.portfolio.findIndex(s => s.symbol === symbol);
    if (stockIndex > -1) {
      // User already owns this stock, increase quantity
      user.portfolio[stockIndex].quantity += quantity;
    } else {
      // New stock for user
      user.portfolio.push({ symbol, quantity, avgPrice: price });
    }

    await user.save();
    res.json({ message: `Successfully bought ${quantity} shares of ${symbol}`, balance: user.balance });
  } catch (err) {
    res.status(500).json({ error: "Transaction failed" });
  }
});
app.listen(5001, () => console.log("Server running on port 5001"));