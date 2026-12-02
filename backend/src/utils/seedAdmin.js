require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

const ADMIN = {
  name: "Manish",
  email: "manish@gmail.com",
  password: "M@nish9198",
};

const seedAdmin = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const exists = await User.findOne({ email: ADMIN.email });
    if (exists) {
      console.log(`Admin ${ADMIN.email} already exists`);
    } else {
      await User.create({
        name: ADMIN.name,
        email: ADMIN.email,
        password: await bcrypt.hash(ADMIN.password, 10),
        role: "admin",
      });
      console.log(`Admin ${ADMIN.email} created`);
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};

seedAdmin();
