import mongoose from 'mongoose';
import User from './models/User.js';
import dotenv from 'dotenv';
dotenv.config();

const seedUser = async () => {
    try {
        await mongoose.connect('mongodb://127.0.0.1:27017/mobsfDB');
        console.log('MongoDB Connected for Seeding');

        // Check if user exists
        const existingUser = await User.findOne({ email: 'user@gmail.com' });
        if (existingUser) {
            console.log('Test user already exists.');
        } else {
            // Create user (Mongoose pre-save hook handles hashing)
            await User.create({
                username: 'Test User',
                email: 'user@gmail.com',
                password: 'password'
            });
            console.log('Successfully seeded user@gmail.com / password');
        }

        process.exit(0);
    } catch (error) {
        console.error('Seeding Error:', error);
        process.exit(1);
    }
};

seedUser();
